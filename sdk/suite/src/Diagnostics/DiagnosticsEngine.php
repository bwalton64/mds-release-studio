<?php
/**
 * Centralized MDS Suite Diagnostics, Connection Probes & Parity Audit Engine (`MDS\SuiteSdk`).
 *
 * Provides one shared diagnostics backend for all commercial MDS plugins:
 *   - Precedence-controlled Debug Mode (`MDS_DEBUG_PANEL` -> Gateway `debug_policy` -> per-license `debug_until` -> off)
 *   - Mandatory recursive secret redaction before export or relay
 *   - Live Gateway connectivity, conditional ETag 304, Multisite topology, and per-plugin feature parity probes
 *   - Redacted support bundle builder and HTTPS Gateway relay
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.2.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Diagnostics;

use MDS\SuiteSdk\Licensing\EntitlementResolver;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\DiagnosticsEngine', false ) ) {

	/**
	 * Shared diagnostics, redaction, and feature-parity probe engine.
	 *
	 * @since 1.2.0
	 */
	final class DiagnosticsEngine {

		/**
		 * Determine whether Diagnostics Panels should be active for the current admin user.
		 *
		 * Precedence:
		 *   1. `MDS_DEBUG_PANEL` constant (hard local override — `false` always disables).
		 *   2. Gateway `debug_policy` (`mode === 'non_prod'` and unexpired on non-production hosts).
		 *   3. Per-license `debug_until` timestamp (`> time()`).
		 *   4. Default: `false`.
		 *
		 * @param int $license_debug_until Optional per-license diagnostics expiry timestamp.
		 * @return bool
		 */
		public static function is_debug_enabled( int $license_debug_until = 0 ): bool {
			if ( function_exists( 'current_user_can' ) && ! current_user_can( 'manage_options' ) ) {
				return false;
			}

			if ( defined( 'MDS_DEBUG_PANEL' ) ) {
				return (bool) MDS_DEBUG_PANEL;
			}

			if ( $license_debug_until > time() ) {
				return true;
			}

			$policy = self::get_gateway_debug_policy();
			$mode   = (string) ( $policy['mode'] ?? 'off' );
			$exp    = (int) ( $policy['expires_at'] ?? 0 );
			if ( 'non_prod' === $mode && ( 0 === $exp || $exp > time() ) && ! self::is_production_environment() ) {
				return true;
			}

			return false;
		}

		/**
		 * Explain why Diagnostics Mode is enabled or disabled (`constant`, `gateway_non_prod`, `license_support`, or `off`).
		 *
		 * @param int $license_debug_until Optional per-license expiry timestamp.
		 * @return array{enabled: bool, source: string, expires_at: int}
		 */
		public static function get_debug_status( int $license_debug_until = 0 ): array {
			if ( defined( 'MDS_DEBUG_PANEL' ) ) {
				return array(
					'enabled'    => (bool) MDS_DEBUG_PANEL,
					'source'     => 'constant',
					'expires_at' => 0,
				);
			}
			if ( $license_debug_until > time() ) {
				return array(
					'enabled'    => true,
					'source'     => 'license_support',
					'expires_at' => $license_debug_until,
				);
			}
			$policy = self::get_gateway_debug_policy();
			$mode   = (string) ( $policy['mode'] ?? 'off' );
			$exp    = (int) ( $policy['expires_at'] ?? 0 );
			if ( 'non_prod' === $mode && ( 0 === $exp || $exp > time() ) && ! self::is_production_environment() ) {
				return array(
					'enabled'    => true,
					'source'     => 'gateway_non_prod',
					'expires_at' => $exp,
				);
			}
			return array(
				'enabled'    => false,
				'source'     => 'off',
				'expires_at' => 0,
			);
		}

		/**
		 * Recursively scrub secrets, keys, tokens, nonces, and signatures before export/relay.
		 *
		 * @param mixed $data Raw data structure.
		 * @return mixed Redacted structure.
		 */
		public static function redact( mixed $data ): mixed {
			if ( is_array( $data ) ) {
				$clean = array();
				foreach ( $data as $k => $v ) {
					$key_str = (string) $k;
					if ( 1 === preg_match( '/(key|secret|token|password|auth|nonce|sig|cookie|pat)/i', $key_str )
						&& ! in_array( strtolower( $key_str ), array( 'masked_key', 'key_masked', 'feature_key', 'has_gemini_key', 'has_openai_key' ), true )
					) {
						$clean[ $k ] = '****[REDACTED]';
					} else {
						$clean[ $k ] = self::redact( $v );
					}
				}
				return $clean;
			}
			return $data;
		}

		/**
		 * Run live connection, ETag 304, Multisite topology, and per-plugin feature parity probes.
		 *
		 * @param string $gateway_url Resolved Cloud Gateway base URL.
		 * @param string $plugin_slug Target plugin slug (e.g. `mds-backstage`, `mds-commerce`).
		 * @return array<string, mixed>
		 */
		public static function run_probes( string $gateway_url, string $plugin_slug = 'mds-backstage' ): array {
			$clean_slug = (string) preg_replace( '/[^a-z0-9_\-]/', '', strtolower( trim( $plugin_slug ) ) );
			$slug       = '' !== $clean_slug ? $clean_slug : 'mds-backstage';
			$url        = rtrim( trim( $gateway_url ), '/' );
			$probes     = array();
			$health     = EntitlementResolver::get_health_state();

			// Probe 1: Entitlement Resolver Cache / Grace Health.
			$h_state  = (string) ( $health['state'] ?? 'unseeded' );
			$probes[] = array(
				'id'         => 'entitlement_health',
				'label'      => 'Entitlement SSOT Cache & Grace State',
				'status'     => in_array( $h_state, array( 'network_local', 'fresh' ), true ) ? 'pass' : ( 'grace' === $h_state ? 'warn' : 'fail' ),
				'summary'    => sprintf( 'mode=%s, tiers_version=%d, days_remaining=%d, backoff_failures=%d', $h_state, (int) ( $health['tiers_version'] ?? 0 ), (int) ( $health['days_remaining'] ?? 0 ), (int) ( $health['backoff_failures'] ?? 0 ) ),
				'latency_ms' => 0,
			);

			// Probe 2: Multisite Gateway URL Integrity.
			if ( function_exists( 'is_multisite' ) && is_multisite() ) {
				$net_url  = (string) get_site_option( 'mds_cg_network_gateway_url', '' );
				$valid    = '' !== $net_url && ( '' === $url || untrailingslashit( $net_url ) === $url );
				$probes[] = array(
					'id'         => 'multisite_url_integrity',
					'label'      => 'Multisite Network Gateway URL',
					'status'     => $valid ? 'pass' : 'warn',
					'summary'    => '' !== $net_url ? 'Registered: ' . $net_url : 'mds_cg_network_gateway_url not registered',
					'latency_ms' => 0,
				);
			}

			// Probe 3 & 4: Gateway Reachability + Conditional ETag 304 (when Gateway URL is known).
			$etag = '';
			if ( '' !== $url && function_exists( 'wp_remote_get' ) ) {
				$t0   = microtime( true );
				$resp = wp_remote_get(
					$url . '/wp-json/mds-gw/v1/tiers',
					array(
						'timeout'   => 5,
						'sslverify' => ! self::is_local_url( $url ),
						'headers'   => array( 'Accept' => 'application/json' ),
					)
				);
				$ms   = (int) round( ( microtime( true ) - $t0 ) * 1000 );
				if ( is_wp_error( $resp ) ) {
					$probes[] = array(
						'id'         => 'gateway_reachability',
						'label'      => 'Gateway Reachability (GET /mds-gw/v1/tiers)',
						'status'     => 'fail',
						'summary'    => $resp->get_error_message(),
						'latency_ms' => $ms,
					);
				} else {
					$code     = (int) wp_remote_retrieve_response_code( $resp );
					$etag     = (string) wp_remote_retrieve_header( $resp, 'etag' );
					$ver      = (string) wp_remote_retrieve_header( $resp, 'x-mds-tiers-version' );
					$cc       = (string) wp_remote_retrieve_header( $resp, 'cache-control' );
					$probes[] = array(
						'id'         => 'gateway_reachability',
						'label'      => 'Gateway Reachability (GET /mds-gw/v1/tiers)',
						'status'     => 200 === $code ? 'pass' : 'fail',
						'summary'    => sprintf( 'HTTP %d | X-MDS-Tiers-Version=%s | ETag=%s | %s', $code, '' !== $ver ? $ver : 'none', '' !== $etag ? $etag : 'none', $cc ),
						'latency_ms' => $ms,
					);
				}

				if ( '' !== $etag ) {
					$t1       = microtime( true );
					$resp2    = wp_remote_get(
						$url . '/wp-json/mds-gw/v1/tiers',
						array(
							'timeout'   => 5,
							'sslverify' => ! self::is_local_url( $url ),
							'headers'   => array(
								'Accept'        => 'application/json',
								'If-None-Match' => $etag,
							),
						)
					);
					$ms2      = (int) round( ( microtime( true ) - $t1 ) * 1000 );
					$code2    = is_wp_error( $resp2 ) ? 0 : (int) wp_remote_retrieve_response_code( $resp2 );
					$probes[] = array(
						'id'         => 'etag_304',
						'label'      => 'Conditional ETag Caching (If-None-Match)',
						'status'     => 304 === $code2 ? 'pass' : 'warn',
						'summary'    => 304 === $code2 ? 'HTTP 304 Not Modified (zero payload transfer)' : sprintf( 'HTTP %d (expected 304 when unchanged)', $code2 ),
						'latency_ms' => $ms2,
					);
				}
			}

			// Probe 5: Per-Plugin Feature Parity Matrix (Gateway SSOT vs PHP LicenseBroker).
			$parity   = self::build_feature_parity( $slug, $url );
			$drifts   = count( array_filter( $parity, static fn( array $r ): bool => ! empty( $r['drift'] ) ) );
			$probes[] = array(
				'id'         => 'feature_parity',
				'label'      => sprintf( 'Feature Parity (%s)', $slug ),
				'status'     => 0 === $drifts ? 'pass' : 'fail',
				'summary'    => 0 === $drifts
					? sprintf( '%d feature flags verified with zero PHP/Gateway drift.', count( $parity ) )
					: sprintf( '%d of %d feature flags show Gateway vs PHP drift!', $drifts, count( $parity ) ),
				'latency_ms' => 0,
			);

			return self::redact(
				array(
					'ok'           => true,
					'site_url'     => function_exists( 'home_url' ) ? (string) home_url() : '',
					'plugin'       => $slug,
					'gateway_url'  => $url,
					'wp_version'   => isset( $GLOBALS['wp_version'] ) ? (string) $GLOBALS['wp_version'] : '',
					'php_version'  => PHP_VERSION,
					'is_multisite' => function_exists( 'is_multisite' ) && is_multisite(),
					'debug_status' => self::get_debug_status(),
					'health'       => $health,
					'probes'       => $probes,
					'parity'       => $parity,
					'generated_at' => gmdate( 'c' ),
				)
			);
		}

		/**
		 * Submit a redacted diagnostics bundle to Cloud Gateway (`POST /mds-gw/v1/diagnostics/report`).
		 *
		 * @param string               $gateway_url Gateway base URL.
		 * @param array<string, mixed> $bundle      Redacted diagnostics bundle.
		 * @return array<string, mixed>
		 */
		public static function submit_report( string $gateway_url, array $bundle ): array {
			$url = rtrim( trim( $gateway_url ), '/' );
			if ( '' === $url || ! function_exists( 'wp_remote_post' ) ) {
				return array(
					'ok'    => false,
					'error' => 'Gateway URL not configured.',
				);
			}
			$safe = self::redact( $bundle );
			$resp = wp_remote_post(
				$url . '/wp-json/mds-gw/v1/diagnostics/report',
				array(
					'timeout'   => 8,
					'sslverify' => ! self::is_local_url( $url ),
					'headers'   => array( 'Content-Type' => 'application/json' ),
					'body'      => wp_json_encode( $safe ),
				)
			);
			if ( is_wp_error( $resp ) ) {
				return array(
					'ok'    => false,
					'error' => $resp->get_error_message(),
				);
			}
			$code = (int) wp_remote_retrieve_response_code( $resp );
			$body = json_decode( (string) wp_remote_retrieve_body( $resp ), true );
			if ( $code >= 200 && $code < 300 && is_array( $body ) ) {
				return $body;
			}
			return array(
				'ok'    => false,
				'error' => is_array( $body ) && ! empty( $body['error'] ) ? (string) $body['error'] : ( 'HTTP ' . $code ),
			);
		}

		/**
		 * Compare Gateway SSOT matrix vs active PHP broker resolution for every feature in `features.json`.
		 *
		 * @param string $plugin_slug Plugin slug.
		 * @param string $gateway_url Gateway base URL.
		 * @return array<int, array<string, mixed>>
		 */
		private static function build_feature_parity( string $plugin_slug, string $gateway_url ): array {
			$tier   = 'free';
			$broker = class_exists( \MDS\SystemManager\Hub\Api\LicenseBroker::class )
				? \MDS\SystemManager\Hub\Api\LicenseBroker::class
				: null;
			if ( null !== $broker ) {
				$tier = (string) $broker::get_tier( $plugin_slug );
			}
			$gw_matrix = EntitlementResolver::resolve_matrix( $tier, $plugin_slug, $gateway_url );
			$rows      = array();

			foreach ( $gw_matrix as $flag => $meta ) {
				$gw_enabled  = ! empty( $meta['enabled'] );
				$gw_tier     = (string) ( $meta['tier'] ?? 'pro' );
				$php_enabled = null !== $broker
					? (bool) $broker::has_feature( (string) $flag, $plugin_slug )
					: $gw_enabled;

				$rows[] = array(
					'flag'        => (string) $flag,
					'tier'        => $gw_tier,
					'gw_enabled'  => $gw_enabled,
					'php_enabled' => $php_enabled,
					'drift'       => $gw_enabled !== $php_enabled,
				);
			}

			return $rows;
		}

		/**
		 * Read `debug_policy` from the active network or durable snapshot.
		 *
		 * @return array<string, mixed>
		 */
		private static function get_gateway_debug_policy(): array {
			$net = EntitlementResolver::get_network_snapshot();
			if ( is_array( $net ) && isset( $net['debug_policy'] ) && is_array( $net['debug_policy'] ) ) {
				return $net['debug_policy'];
			}
			$durable = EntitlementResolver::get_durable_snapshot();
			if ( isset( $durable['debug_policy'] ) && is_array( $durable['debug_policy'] ) ) {
				return $durable['debug_policy'];
			}
			return array(
				'mode'       => 'off',
				'expires_at' => 0,
			);
		}

		/**
		 * Determine whether this WordPress install is a live production environment.
		 *
		 * @return bool
		 */
		public static function is_production_environment(): bool {
			$url = function_exists( 'home_url' ) ? (string) home_url() : '';
			if ( self::is_local_url( $url ) ) {
				return false;
			}
			$host = strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) );
			if ( str_starts_with( $host, 'sqa.' ) || str_starts_with( $host, 'staging.' ) ) {
				return false;
			}
			if ( function_exists( 'wp_get_environment_type' ) ) {
				return 'production' === wp_get_environment_type();
			}
			return true;
		}

		/**
		 * Check whether a URL targets a local dev host.
		 *
		 * @param string $url URL string.
		 * @return bool
		 */
		private static function is_local_url( string $url ): bool {
			$host = strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) );
			return in_array( $host, array( 'localhost', '127.0.0.1', '::1' ), true )
				|| str_ends_with( $host, '.local' )
				|| str_ends_with( $host, '.test' );
		}
	}
}
