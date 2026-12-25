<?php
/**
 * Locked Canonical Entitlement Resolver & 3-Layer Offline State Machine (`MDS\SuiteSdk`).
 *
 * Single source of runtime entitlement resolution across the MDS Suite:
 *   1. Co-located Multisite Fast Path: reads pre-resolved `mds_cg_network_tier_matrices_v1`
 *      directly from native WordPress `site_option` + global object cache (0 ms, 0 HTTP,
 *      zero `switch_to_blog()`).
 *   2. Remote Pull Path (Stale-While-Revalidate + Conditional ETag + Backoff):
 *      persists verified Gateway snapshots in durable `wp_options` (`autoload: false`),
 *      schedules background WP-Cron refreshes behind a 30s mutex, sends `If-None-Match`
 *      for edge-cached HTTP 304s, piggybacks on `X-MDS-Tiers-Version` headers, and applies
 *      exponential backoff + jitter on failures.
 *   3. 3-Layer Offline Grace Machine (`fresh` -> `grace` -> `expired`):
 *      never overwrites valid snapshots on errors; retains last verified entitlements
 *      through Gateway-configured `grace_days` and surfaces status in WP Site Health.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.2.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Licensing;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\EntitlementResolver', false ) ) {

	/**
	 * Canonical SSOT entitlement cache, sync, offline-grace, and Site Health engine.
	 *
	 * @since 1.2.0
	 */
	final class EntitlementResolver {

		public const NETWORK_SNAPSHOT_OPTION = 'mds_cg_network_tier_matrices_v1';
		public const TIERS_VERSION_OPTION    = 'mds_cg_tiers_version';
		public const DURABLE_SNAPSHOT_OPTION = 'mds_suite_entitlement_snapshot_v1';
		public const FRESH_TTL_TRANSIENT     = 'mds_suite_ent_fresh_ttl_v1';
		public const REFRESH_LOCK_TRANSIENT  = 'mds_suite_ent_refresh_lock_v1';
		public const BACKOFF_OPTION          = 'mds_suite_ent_backoff_v1';
		public const CRON_HOOK               = 'mds_suite_entitlements_async_refresh';
		public const CACHE_GROUP             = 'mds_cg_entitlements';
		public const DEFAULT_FRESH_TTL       = 21600; // 6 hours.
		public const DEFAULT_GRACE_DAYS      = 7;

		/**
		 * Exponential failure backoff schedule in seconds (5m, 15m, 1h, 6h, 12h).
		 *
		 * @var array<int, int>
		 */
		private const BACKOFF_STEPS = array( 300, 900, 3600, 21600, 43200 );

		/**
		 * Whether WordPress hooks have been registered for this request.
		 *
		 * @var bool
		 */
		private static bool $hooks_registered = false;

		/**
		 * Request-local memory cache for network snapshot reads.
		 *
		 * @var array<string, mixed>|null
		 */
		private static ?array $network_cache = null;

		/**
		 * Register global cache group, async WP-Cron refresh hook, and WP Site Health test.
		 *
		 * @return void
		 */
		public static function register_hooks(): void {
			if ( self::$hooks_registered ) {
				return;
			}
			self::$hooks_registered = true;

			if ( function_exists( 'wp_cache_add_global_groups' ) ) {
				wp_cache_add_global_groups( array( self::CACHE_GROUP ) );
			}
			if ( function_exists( 'add_action' ) ) {
				add_action( self::CRON_HOOK, array( self::class, 'run_background_refresh' ), 10, 1 );
			}
			if ( function_exists( 'add_filter' ) ) {
				add_filter( 'site_status_tests', array( self::class, 'register_site_health_test' ) );
			}
		}

		/**
		 * Flush in-memory caches (useful after saves or in tests).
		 *
		 * @return void
		 */
		public static function flush_memory_cache(): void {
			self::$network_cache = null;
		}

		/**
		 * Read pre-resolved Gateway snapshot directly via native WP Multisite `site_option`
		 * + global object cache (0 ms, zero HTTP, zero `switch_to_blog()`).
		 *
		 * @return array<string, mixed>|null
		 */
		public static function get_network_snapshot(): ?array {
			if ( null !== self::$network_cache ) {
				return ! empty( self::$network_cache['matrices'] ) ? self::$network_cache : null;
			}

			$snap = false;
			if ( function_exists( 'wp_cache_get' ) ) {
				$snap = wp_cache_get( self::NETWORK_SNAPSHOT_OPTION, self::CACHE_GROUP );
			}

			if ( ! is_array( $snap ) || empty( $snap['matrices'] ) ) {
				$snap = self::read_network_or_site_option( self::NETWORK_SNAPSHOT_OPTION, null );
				if ( is_array( $snap ) && ! empty( $snap['matrices'] ) && function_exists( 'wp_cache_set' ) ) {
					wp_cache_set( self::NETWORK_SNAPSHOT_OPTION, $snap, self::CACHE_GROUP, 0 );
				}
			}

			if ( is_array( $snap ) && ! empty( $snap['matrices'] ) ) {
				self::$network_cache = $snap;
				return $snap;
			}

			self::$network_cache = array();
			return null;
		}

		/**
		 * Return the durable remote snapshot stored in `wp_options` / `wp_sitemeta`.
		 *
		 * @return array<string, mixed>
		 */
		public static function get_durable_snapshot(): array {
			$snap = self::read_network_or_site_option( self::DURABLE_SNAPSHOT_OPTION, array() );
			return is_array( $snap ) ? $snap : array();
		}

		/**
		 * Compute the 3-layer health state (`network_local` | `fresh` | `grace` | `expired` | `unseeded`).
		 *
		 * @param int      $grace_days Offline grace window in days.
		 * @param int|null $now        Optional Unix timestamp for deterministic testing.
		 * @return array<string, mixed>
		 */
		public static function get_health_state( int $grace_days = self::DEFAULT_GRACE_DAYS, ?int $now = null ): array {
			$ts      = $now ?? time();
			$grace_d = max( 1, $grace_days );
			$backoff = self::get_backoff_state();

			$net = self::get_network_snapshot();
			if ( is_array( $net ) && ! empty( $net['matrices'] ) ) {
				return array(
					'state'            => 'network_local',
					'source'           => 'site_option',
					'tiers_version'    => (int) ( $net['tiers_version'] ?? 0 ),
					'fetched_at'       => (int) ( $net['generated_at'] ?? $ts ),
					'grace_until'      => 0,
					'days_remaining'   => $grace_d,
					'backoff_failures' => 0,
					'next_retry_at'    => 0,
				);
			}

			$snap       = self::get_durable_snapshot();
			$fetched_at = (int) ( $snap['fetched_at'] ?? 0 );
			if ( $fetched_at <= 0 || empty( $snap['matrices'] ) ) {
				return array(
					'state'            => 'unseeded',
					'source'           => 'none',
					'tiers_version'    => 0,
					'fetched_at'       => 0,
					'grace_until'      => 0,
					'days_remaining'   => 0,
					'backoff_failures' => (int) ( $backoff['failures'] ?? 0 ),
					'next_retry_at'    => (int) ( $backoff['next_retry_at'] ?? 0 ),
				);
			}

			$fresh_ttl   = self::get_fresh_ttl();
			$fresh_until = $fetched_at + $fresh_ttl;
			$grace_days  = max( $grace_d, (int) ( $snap['grace_days'] ?? $grace_d ) );
			$day_secs    = defined( 'DAY_IN_SECONDS' ) ? (int) DAY_IN_SECONDS : 86400;
			$grace_until = $fetched_at + ( $grace_days * $day_secs );

			if ( $ts <= $fresh_until ) {
				$state = 'fresh';
			} elseif ( $ts <= $grace_until ) {
				$state = 'grace';
			} else {
				$state = 'expired';
			}

			$remaining = max( 0, (int) ceil( ( $grace_until - $ts ) / $day_secs ) );

			return array(
				'state'            => $state,
				'source'           => 'remote_durable',
				'tiers_version'    => (int) ( $snap['tiers_version'] ?? 0 ),
				'fetched_at'       => $fetched_at,
				'grace_until'      => $grace_until,
				'days_remaining'   => $remaining,
				'backoff_failures' => (int) ( $backoff['failures'] ?? 0 ),
				'next_retry_at'    => (int) ( $backoff['next_retry_at'] ?? 0 ),
			);
		}

		/**
		 * Resolve a plugin's SSOT feature matrix for a given tier using the 3-layer state machine.
		 *
		 * @param string   $tier_slug   Target tier slug (`free`, `pro`, `label`, `agency`, or custom).
		 * @param string   $plugin_slug Optional plugin slug; omit to return all plugins keyed by slug.
		 * @param string   $gateway_url Optional resolved Gateway base URL for remote sync.
		 * @param int|null $now         Optional Unix timestamp for deterministic testing.
		 * @return array<string, mixed>
		 */
		public static function resolve_matrix(
			string $tier_slug = 'free',
			string $plugin_slug = '',
			string $gateway_url = '',
			?int $now = null
		): array {
			$raw_tier     = self::clean_key( $tier_slug );
			$clean_tier   = '' !== $raw_tier ? $raw_tier : 'free';
			$clean_plugin = self::clean_key( $plugin_slug );

			// Layer 0: Native Multisite / co-located pre-resolved snapshot (0 ms, 0 HTTP).
			$net = self::get_network_snapshot();
			if ( is_array( $net ) && ! empty( $net['matrices'] ) ) {
				return self::extract_from_matrices( $net['matrices'], $clean_tier, $clean_plugin );
			}

			// Layer 1-3: Durable remote snapshot with stale-while-revalidate & offline grace.
			$ts   = $now ?? time();
			$snap = self::get_durable_snapshot();

			if ( empty( $snap['matrices'] ) ) {
				if ( '' !== $gateway_url && self::can_attempt_remote_sync( $ts ) ) {
					$snap = self::sync_from_gateway( $gateway_url, false );
				}
			} elseif ( '' !== $gateway_url && self::is_stale( $snap, $ts ) && self::can_attempt_remote_sync( $ts ) ) {
				self::schedule_async_refresh( $gateway_url );
			}

			if ( empty( $snap['matrices'] ) || ! is_array( $snap['matrices'] ) ) {
				return array();
			}

			$health = self::get_health_state( (int) ( $snap['grace_days'] ?? self::DEFAULT_GRACE_DAYS ), $ts );
			if ( 'expired' === $health['state'] && 'free' !== $clean_tier ) {
				return array();
			}

			return self::extract_from_matrices( $snap['matrices'], $clean_tier, $clean_plugin );
		}

		/**
		 * Inspect `X-MDS-Tiers-Version` header from any Gateway HTTP response and trigger
		 * an immediate background refresh if the Gateway published a newer tier revision.
		 *
		 * @param array<string, mixed> $headers     HTTP response headers (case-insensitive keys).
		 * @param string               $gateway_url Gateway base URL.
		 * @return void
		 */
		public static function observe_gateway_response_headers( array $headers, string $gateway_url ): void {
			if ( '' === trim( $gateway_url ) || null !== self::get_network_snapshot() ) {
				return;
			}
			$remote_ver = 0;
			foreach ( $headers as $k => $v ) {
				if ( 'x-mds-tiers-version' === strtolower( (string) $k ) ) {
					$remote_ver = (int) ( is_array( $v ) ? reset( $v ) : $v );
					break;
				}
			}
			if ( $remote_ver <= 0 ) {
				return;
			}
			$snap      = self::get_durable_snapshot();
			$local_ver = (int) ( $snap['tiers_version'] ?? 0 );
			if ( $remote_ver > $local_ver ) {
				self::delete_ttl_transient();
				self::schedule_async_refresh( $gateway_url );
			}
		}

		/**
		 * Background WP-Cron handler for async remote tier catalog refresh.
		 *
		 * @param string $gateway_url Gateway base URL.
		 * @return void
		 */
		public static function run_background_refresh( string $gateway_url = '' ): void {
			if ( '' === trim( $gateway_url ) ) {
				return;
			}
			self::sync_from_gateway( $gateway_url, false );
		}

		/**
		 * Perform conditional HTTP GET `/mds-gw/v1/tiers` (`If-None-Match` ETag) and update
		 * the durable snapshot without ever clobbering good data on network/server failure.
		 *
		 * @param string $gateway_url Gateway base URL.
		 * @param bool   $force       Bypass ETag and backoff when true.
		 * @return array<string, mixed> Latest durable snapshot.
		 */
		public static function sync_from_gateway( string $gateway_url, bool $force = false ): array {
			$url      = rtrim( trim( $gateway_url ), '/' );
			$existing = self::get_durable_snapshot();
			if ( '' === $url || ! function_exists( 'wp_remote_get' ) ) {
				return $existing;
			}

			if ( ! $force && ! self::can_attempt_remote_sync( time() ) ) {
				return $existing;
			}

			if ( ! $force && ! self::acquire_refresh_lock() ) {
				return $existing;
			}

			try {
				$headers = array( 'Accept' => 'application/json' );
				$etag    = (string) ( $existing['etag'] ?? '' );
				if ( ! $force && '' !== $etag && ( (string) ( $existing['gateway_url'] ?? '' ) ) === $url ) {
					$headers['If-None-Match'] = $etag;
				}

				$resp = wp_remote_get(
					$url . '/wp-json/mds-gw/v1/tiers',
					array(
						'timeout' => 4,
						'headers' => $headers,
					)
				);

				if ( is_wp_error( $resp ) ) {
					self::record_sync_failure( $resp->get_error_message() );
					return $existing;
				}

				$code = (int) wp_remote_retrieve_response_code( $resp );
				if ( 304 === $code && ! empty( $existing['matrices'] ) ) {
					$existing['fetched_at'] = time();
					self::write_network_or_site_option( self::DURABLE_SNAPSHOT_OPTION, $existing );
					self::reset_backoff();
					self::set_ttl_transient();
					return $existing;
				}

				if ( 200 !== $code ) {
					self::record_sync_failure( 'HTTP ' . $code );
					return $existing;
				}

				$decoded = json_decode( (string) wp_remote_retrieve_body( $resp ), true );
				if ( ! is_array( $decoded ) || empty( $decoded['tiers'] ) || ! is_array( $decoded['tiers'] ) || empty( $decoded['feature_catalog'] ) || ! is_array( $decoded['feature_catalog'] ) ) {
					self::record_sync_failure( 'Invalid tiers payload' );
					return $existing;
				}

				$resp_etag   = (string) wp_remote_retrieve_header( $resp, 'etag' );
				$resp_ver    = (int) ( $decoded['tiers_version'] ?? wp_remote_retrieve_header( $resp, 'x-mds-tiers-version' ) );
				$sync_policy = is_array( $decoded['sync_policy'] ?? null ) ? $decoded['sync_policy'] : array();
				$dbg_policy  = is_array( $decoded['debug_policy'] ?? null ) ? $decoded['debug_policy'] : array(
					'mode'       => 'off',
					'expires_at' => 0,
				);
				$matrices    = self::compute_matrices( $decoded['tiers'], $decoded['feature_catalog'] );

				$snapshot = array(
					'tiers_version'    => max( 1, $resp_ver ),
					'etag'             => $resp_etag,
					'fetched_at'       => time(),
					'grace_days'       => max( 1, min( 30, (int) ( $sync_policy['grace_days'] ?? $existing['grace_days'] ?? self::DEFAULT_GRACE_DAYS ) ) ),
					'client_fresh_ttl' => max( 300, min( 86400, (int) ( $sync_policy['client_fresh_ttl'] ?? self::DEFAULT_FRESH_TTL ) ) ),
					'debug_policy'     => $dbg_policy,
					'gateway_url'      => $url,
					'tiers'            => $decoded['tiers'],
					'feature_catalog'  => $decoded['feature_catalog'],
					'matrices'         => $matrices,
				);

				self::write_network_or_site_option( self::DURABLE_SNAPSHOT_OPTION, $snapshot );
				self::reset_backoff();
				self::set_ttl_transient();
				return $snapshot;
			} finally {
				self::release_refresh_lock();
			}
		}

		/**
		 * Compute canonical `[tier_slug => [plugin_slug => [flag => ['tier' => min_tier, 'enabled' => bool]]]]`.
		 *
		 * @param array<int|string, mixed>            $raw_tiers       Public tier rows.
		 * @param array<string, array<string, mixed>> $feature_catalog Feature catalog grouped by plugin slug.
		 * @return array<string, array<string, array<string, array{tier: string, enabled: bool}>>>
		 */
		public static function compute_matrices( array $raw_tiers, array $feature_catalog ): array {
			$tiers = array();
			foreach ( $raw_tiers as $row ) {
				if ( is_array( $row ) && ! empty( $row['slug'] ) ) {
					$slug           = self::clean_key( (string) $row['slug'] );
					$tiers[ $slug ] = $row;
				}
			}

			uasort(
				$tiers,
				static function ( array $a, array $b ): int {
					$cmp = ( (int) ( $a['display_order'] ?? ( $a['rank'] ?? 0 ) ) ) <=> ( (int) ( $b['display_order'] ?? ( $b['rank'] ?? 0 ) ) );
					return 0 !== $cmp ? $cmp : strcmp( (string) ( $a['slug'] ?? '' ), (string) ( $b['slug'] ?? '' ) );
				}
			);

			$out = array();
			foreach ( $tiers as $active_slug => $active_row ) {
				$active_rank         = (int) ( $active_row['rank'] ?? TierRank::rank( (string) ( $active_row['access_level'] ?? $active_slug ) ) );
				$out[ $active_slug ] = array();

				foreach ( $feature_catalog as $plugin_slug => $flags ) {
					if ( ! is_array( $flags ) ) {
						continue;
					}
					$pslug   = self::clean_key( (string) $plugin_slug );
					$enabled = ( isset( $active_row['features'][ $pslug ] ) && is_array( $active_row['features'][ $pslug ] ) )
						? $active_row['features'][ $pslug ]
						: array();
					$has_all = in_array( '*', $enabled, true );
					$matrix  = array();

					foreach ( $flags as $fkey => $meta ) {
						if ( ! is_array( $meta ) ) {
							continue;
						}
						$clean_flag = self::clean_key( (string) $fkey );
						if ( '' === $clean_flag ) {
							continue;
						}
						$raw_min  = self::clean_key( (string) ( $meta['suggested'] ?? 'pro' ) );
						$min_tier = '' !== $raw_min ? $raw_min : 'pro';
						foreach ( $tiers as $t_slug => $t_row ) {
							$t_flags = ( isset( $t_row['features'][ $pslug ] ) && is_array( $t_row['features'][ $pslug ] ) )
								? $t_row['features'][ $pslug ]
								: array();
							if ( in_array( '*', $t_flags, true ) || in_array( $clean_flag, $t_flags, true ) ) {
								$min_tier = (string) $t_slug;
								break;
							}
						}
						$min_row               = $tiers[ $min_tier ] ?? array();
						$min_rank              = (int) ( $min_row['rank'] ?? TierRank::rank( $min_tier ) );
						$is_enabled            = $has_all || in_array( $clean_flag, $enabled, true ) || $active_rank >= $min_rank;
						$matrix[ $clean_flag ] = array(
							'tier'    => $min_tier,
							'enabled' => $is_enabled,
						);
					}

					$out[ $active_slug ][ $pslug ] = $matrix;
				}
			}

			return $out;
		}

		/**
		 * Register the WordPress Site Health diagnostic check (`Tools -> Site Health`).
		 *
		 * @param array<string, mixed> $tests Existing Site Health tests.
		 * @return array<string, mixed>
		 */
		public static function register_site_health_test( array $tests ): array {
			$tests['direct']['mds_entitlement_ssot'] = array(
				'label' => 'MDS Cloud Gateway Entitlement Sync',
				'test'  => array( self::class, 'run_site_health_test' ),
			);
			return $tests;
		}

		/**
		 * Execute WordPress Site Health test for Gateway SSOT sync and offline grace status.
		 *
		 * @return array<string, mixed>
		 */
		public static function run_site_health_test(): array {
			$health = self::get_health_state();
			$state  = (string) $health['state'];

			if ( 'network_local' === $state || 'fresh' === $state ) {
				return array(
					'label'       => 'MDS Cloud Gateway entitlements are synced',
					'status'      => 'good',
					'badge'       => array(
						'label' => 'MDS Suite',
						'color' => 'blue',
					),
					'description' => sprintf(
						'<p>Entitlement SSOT is healthy (mode: <code>%s</code>, tiers version: <code>%d</code>).</p>',
						esc_html( $state ),
						(int) $health['tiers_version']
					),
					'actions'     => '',
					'test'        => 'mds_entitlement_ssot',
				);
			}

			if ( 'grace' === $state ) {
				return array(
					'label'       => 'MDS Cloud Gateway is unreachable (offline grace active)',
					'status'      => 'recommended',
					'badge'       => array(
						'label' => 'MDS Suite',
						'color' => 'orange',
					),
					'description' => sprintf(
						'<p>Using cached Gateway entitlements in offline grace mode (%d day(s) remaining; %d failed sync attempt(s)). Features remain unlocked until grace expires.</p>',
						(int) $health['days_remaining'],
						(int) $health['backoff_failures']
					),
					'actions'     => '',
					'test'        => 'mds_entitlement_ssot',
				);
			}

			return array(
				'label'       => 'MDS Cloud Gateway entitlement snapshot is expired or unseeded',
				'status'      => 'critical',
				'badge'       => array(
					'label' => 'MDS Suite',
					'color' => 'red',
				),
				'description' => '<p>Could not refresh tier entitlements from MDS Cloud Gateway. Verify your Gateway URL and connectivity in MDS Backstage → License & Gateway.</p>',
				'actions'     => '',
				'test'        => 'mds_entitlement_ssot',
			);
		}

		/**
		 * Extract plugin-scoped or full tier matrix from a pre-resolved `[tier => [plugin => ...]]` map.
		 *
		 * @param array<string, mixed> $matrices    Pre-resolved matrices map.
		 * @param string               $tier_slug   Normalized tier slug.
		 * @param string               $plugin_slug Optional normalized plugin slug.
		 * @return array<string, mixed>
		 */
		private static function extract_from_matrices( array $matrices, string $tier_slug, string $plugin_slug ): array {
			$resolved_slug = $tier_slug;
			if ( ! isset( $matrices[ $resolved_slug ] ) && 'enterprise' === $resolved_slug && isset( $matrices['agency'] ) ) {
				$resolved_slug = 'agency';
			}
			if ( ! isset( $matrices[ $resolved_slug ] ) || ! is_array( $matrices[ $resolved_slug ] ) ) {
				return array();
			}
			$tier_map = $matrices[ $resolved_slug ];

			if ( '' !== $plugin_slug ) {
				return isset( $tier_map[ $plugin_slug ] ) && is_array( $tier_map[ $plugin_slug ] )
					? $tier_map[ $plugin_slug ]
					: array();
			}

			return $tier_map;
		}

		/**
		 * Determine whether the durable snapshot is past its fresh TTL.
		 *
		 * @param array<string, mixed> $snap Durable snapshot.
		 * @param int                  $now  Current Unix timestamp.
		 * @return bool
		 */
		private static function is_stale( array $snap, int $now ): bool {
			$fresh = ( function_exists( 'is_multisite' ) && is_multisite() && function_exists( 'get_site_transient' ) )
				? get_site_transient( self::FRESH_TTL_TRANSIENT )
				: ( function_exists( 'get_transient' ) ? get_transient( self::FRESH_TTL_TRANSIENT ) : false );
			if ( false !== $fresh ) {
				return false;
			}
			$fetched_at = (int) ( $snap['fetched_at'] ?? 0 );
			return ( $fetched_at + self::get_fresh_ttl() ) <= $now;
		}

		/**
		 * Return the configured Fresh TTL in seconds.
		 *
		 * @return int
		 */
		private static function get_fresh_ttl(): int {
			$snapshot = self::get_durable_snapshot();
			$ttl      = max(
				300,
				min(
					86400,
					(int) ( $snapshot['client_fresh_ttl'] ?? self::DEFAULT_FRESH_TTL )
				)
			);
			if ( function_exists( 'apply_filters' ) ) {
				$ttl = (int) apply_filters( 'mds_suite_entitlement_fresh_ttl', $ttl );
			}
			return max( 300, min( 86400, $ttl ) );
		}

		/**
		 * Schedule an asynchronous single WP-Cron event to refresh remote tiers without blocking page loads.
		 *
		 * @param string $gateway_url Gateway base URL.
		 * @return void
		 */
		private static function schedule_async_refresh( string $gateway_url ): void {
			if ( ! function_exists( 'wp_next_scheduled' ) || ! function_exists( 'wp_schedule_single_event' ) ) {
				return;
			}
			$args = array( rtrim( trim( $gateway_url ), '/' ) );
			if ( false === wp_next_scheduled( self::CRON_HOOK, $args ) ) {
				wp_schedule_single_event( time() + 1, self::CRON_HOOK, $args );
			}
		}

		/**
		 * Acquire a 30-second refresh mutex to prevent concurrent cache stampedes.
		 *
		 * @return bool
		 */
		private static function acquire_refresh_lock(): bool {
			$exists = ( function_exists( 'is_multisite' ) && is_multisite() && function_exists( 'get_site_transient' ) )
				? get_site_transient( self::REFRESH_LOCK_TRANSIENT )
				: ( function_exists( 'get_transient' ) ? get_transient( self::REFRESH_LOCK_TRANSIENT ) : false );
			if ( false !== $exists ) {
				return false;
			}
			if ( function_exists( 'is_multisite' ) && is_multisite() && function_exists( 'set_site_transient' ) ) {
				set_site_transient( self::REFRESH_LOCK_TRANSIENT, 1, 30 );
			} elseif ( function_exists( 'set_transient' ) ) {
				set_transient( self::REFRESH_LOCK_TRANSIENT, 1, 30 );
			}
			return true;
		}

		/**
		 * Release the 30-second refresh mutex.
		 *
		 * @return void
		 */
		private static function release_refresh_lock(): void {
			if ( function_exists( 'delete_site_transient' ) ) {
				delete_site_transient( self::REFRESH_LOCK_TRANSIENT );
			}
			if ( function_exists( 'delete_transient' ) ) {
				delete_transient( self::REFRESH_LOCK_TRANSIENT );
			}
		}

		/**
		 * Set the fresh TTL transient marker.
		 *
		 * @return void
		 */
		private static function set_ttl_transient(): void {
			$ttl = self::get_fresh_ttl();
			if ( function_exists( 'is_multisite' ) && is_multisite() && function_exists( 'set_site_transient' ) ) {
				set_site_transient( self::FRESH_TTL_TRANSIENT, 1, $ttl );
			} elseif ( function_exists( 'set_transient' ) ) {
				set_transient( self::FRESH_TTL_TRANSIENT, 1, $ttl );
			}
		}

		/**
		 * Clear the fresh TTL transient marker.
		 *
		 * @return void
		 */
		private static function delete_ttl_transient(): void {
			if ( function_exists( 'delete_site_transient' ) ) {
				delete_site_transient( self::FRESH_TTL_TRANSIENT );
			}
			if ( function_exists( 'delete_transient' ) ) {
				delete_transient( self::FRESH_TTL_TRANSIENT );
			}
		}

		/**
		 * Check whether exponential backoff permits a remote sync attempt right now.
		 *
		 * @param int $now Current Unix timestamp.
		 * @return bool
		 */
		private static function can_attempt_remote_sync( int $now ): bool {
			$state = self::get_backoff_state();
			return (int) ( $state['next_retry_at'] ?? 0 ) <= $now;
		}

		/**
		 * Read failure backoff state.
		 *
		 * @return array<string, mixed>
		 */
		private static function get_backoff_state(): array {
			$state = self::read_network_or_site_option( self::BACKOFF_OPTION, array() );
			return is_array( $state ) ? $state : array();
		}

		/**
		 * Record a remote sync failure and compute the next exponential backoff timestamp with +/-20% jitter.
		 *
		 * @param string $reason Diagnostic error summary.
		 * @return void
		 */
		private static function record_sync_failure( string $reason ): void {
			$state    = self::get_backoff_state();
			$failures = (int) ( $state['failures'] ?? 0 ) + 1;
			$idx      = min( $failures - 1, count( self::BACKOFF_STEPS ) - 1 );
			$base     = self::BACKOFF_STEPS[ $idx ];
			$jitter   = (int) round( $base * 0.2 );
			$delay    = $base + ( $jitter > 0 ? random_int( -$jitter, $jitter ) : 0 );

			self::write_network_or_site_option(
				self::BACKOFF_OPTION,
				array(
					'failures'      => $failures,
					'last_error'    => substr( trim( $reason ), 0, 200 ),
					'last_failed'   => time(),
					'next_retry_at' => time() + max( 60, $delay ),
				)
			);
		}

		/**
		 * Reset failure backoff state on successful sync.
		 *
		 * @return void
		 */
		private static function reset_backoff(): void {
			self::write_network_or_site_option(
				self::BACKOFF_OPTION,
				array(
					'failures'      => 0,
					'last_error'    => '',
					'last_failed'   => 0,
					'next_retry_at' => 0,
				)
			);
		}

		/**
		 * Read from `site_option` on Multisite or `option` on single-site.
		 *
		 * @param string $key     Option key.
		 * @param mixed  $fallback Default value.
		 * @return mixed
		 */
		private static function read_network_or_site_option( string $key, mixed $fallback = false ): mixed {
			if ( function_exists( 'is_multisite' ) && is_multisite() && function_exists( 'get_site_option' ) ) {
				return get_site_option( $key, $fallback );
			}
			return function_exists( 'get_option' ) ? get_option( $key, $fallback ) : $fallback;
		}

		/**
		 * Write to `site_option` on Multisite or `option` on single-site (`autoload: false`).
		 *
		 * @param string $key   Option key.
		 * @param mixed  $value Value.
		 * @return void
		 */
		private static function write_network_or_site_option( string $key, mixed $value ): void {
			if ( function_exists( 'is_multisite' ) && is_multisite() && function_exists( 'update_site_option' ) ) {
				update_site_option( $key, $value );
				return;
			}
			if ( function_exists( 'update_option' ) ) {
				update_option( $key, $value, false );
			}
		}

		/**
		 * Sanitize a slug/key without hard-requiring WordPress `sanitize_key()`.
		 *
		 * @param string $raw Raw key string.
		 * @return string
		 */
		private static function clean_key( string $raw ): string {
			return (string) preg_replace( '/[^a-z0-9_\-]/', '', strtolower( trim( $raw ) ) );
		}
	}
}
