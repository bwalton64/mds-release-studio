<?php
/**
 * Centralized Typed Debug Flags Registry, Production Safety Guardrails & WP Site Health Info (`MDS\SuiteSdk`).
 *
 * Manages unified debug checkboxes for both:
 *   - `gateway` (`mds_cg_debug_flags` in `mds-cloud-gateway`)
 *   - `system-manager` (`mds_sm_debug_flags` in `mds-backstage` & companion plugins)
 *
 * Enforces non-production defaults, time-limited production arming, an impossible-to-miss
 * WP Admin Bar active-override pill, a per-session non-prod Tier Simulator, and a native
 * WordPress Site Health `debug_information` section.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.3.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Diagnostics;

use MDS\SuiteSdk\Licensing\EntitlementResolver;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\DebugFlags', false ) ) {

	/**
	 * Centralized debug-flag registry and safety controller.
	 *
	 * @since 1.3.0
	 */
	final class DebugFlags {

		public const OPTION_GATEWAY        = 'mds_cg_debug_flags';
		public const OPTION_SYSTEM_MANAGER = 'mds_sm_debug_flags';
		public const USER_META_TIER        = '_mds_sm_sim_tier';

		/**
		 * Valid simulated tiers for non-production admin preview.
		 *
		 * @var array<int, string>
		 */
		public const SIM_TIERS = array( '', 'free', 'pro', 'label', 'agency', 'enterprise' );

		/**
		 * Track which scopes have already registered hooks to avoid duplicates.
		 *
		 * @var array<string, bool>
		 */
		private static array $hooked_scopes = array();

		/**
		 * Whether the Site Health Info tab has been registered.
		 *
		 * @var bool
		 */
		private static bool $site_health_hooked = false;

		/**
		 * Register WP Admin Bar override pill and Site Health `debug_information` hooks.
		 *
		 * @param string $scope Either `'gateway'` or `'system-manager'`.
		 * @return void
		 */
		public static function register_hooks( string $scope ): void {
			$scope = 'gateway' === $scope ? 'gateway' : 'system-manager';
			if ( ! empty( self::$hooked_scopes[ $scope ] ) ) {
				return;
			}
			self::$hooked_scopes[ $scope ] = true;

			add_action( 'admin_bar_menu', array( self::class, 'render_admin_bar_pill' ), 999 );

			if ( ! self::$site_health_hooked ) {
				self::$site_health_hooked = true;
				add_filter( 'debug_information', array( self::class, 'register_site_health_info' ) );
			}
		}

		/**
		 * Return the schema/defaults for a given scope (`gateway` or `system-manager`).
		 *
		 * @param string $scope Either `'gateway'` or `'system-manager'`.
		 * @return array<string, array<string, mixed>>
		 */
		public static function schema( string $scope ): array {
			if ( 'gateway' === $scope ) {
				return array(
					'verbose_php_logging'  => array(
						'default' => false,
						'label'   => __( 'Verbose PHP Structured Logging', 'mds-cloud-gateway' ),
						'desc'    => __( 'Route MdsLogger::debug() calls to Query Monitor and structured JSON debug.log entries.', 'mds-cloud-gateway' ),
						'group'   => 'telemetry',
					),
					'qm_spa_envelope'      => array(
						'default' => false,
						'label'   => __( 'Query Monitor REST ?_envelope=1 SPA Inspector', 'mds-cloud-gateway' ),
						'desc'    => __( 'Append ?_envelope=1 to Gateway Admin SPA REST calls and log Query Monitor telemetry in DevTools.', 'mds-cloud-gateway' ),
						'group'   => 'telemetry',
					),
					'allow_local_ai_fetch' => array(
						'default' => false,
						'label'   => __( 'Allow Local/Private URL Fetch in AI Proxy', 'mds-cloud-gateway' ),
						'desc'    => __( 'Permits local/dev URLs during AI audio/vision testing when base64 fallback is not used.', 'mds-cloud-gateway' ),
						'group'   => 'network',
					),
					'hmac_verbose_trace'   => array(
						'default' => false,
						'label'   => __( 'HMAC V2 Canonical Trace Logging', 'mds-cloud-gateway' ),
						'desc'    => __( 'Log hashed canonical strings (never raw secrets) to Query Monitor on HMAC verification mismatches.', 'mds-cloud-gateway' ),
						'group'   => 'network',
					),
					'ai_trace_mode'        => array(
						'default' => false,
						'label'   => __( 'AI Prompt & Failover Trace', 'mds-cloud-gateway' ),
						'desc'    => __( 'Log redacted prompts, selected models, latency, and failover events to Query Monitor.', 'mds-cloud-gateway' ),
						'group'   => 'ai',
					),
					'bypass_dsp_cache'     => array(
						'default' => false,
						'label'   => __( 'Bypass DSP & Metadata Cache (fresh=true)', 'mds-cloud-gateway' ),
						'desc'    => __( 'Force upstream DSP and metadata lookups to bypass shared server caches.', 'mds-cloud-gateway' ),
						'group'   => 'cache',
					),
				);
			}

			return array(
				'qm_spa_envelope'              => array(
					'default' => false,
					'label'   => __( 'Query Monitor REST ?_envelope=1 SPA Inspector', 'mds-backstage' ),
					'desc'    => __( 'Append ?_envelope=1 to authenticated admin REST requests and stream Query Monitor telemetry to DevTools.', 'mds-backstage' ),
					'group'   => 'telemetry',
				),
				'verbose_php_logging'          => array(
					'default' => false,
					'label'   => __( 'Verbose PHP Structured Logging', 'mds-backstage' ),
					'desc'    => __( 'Emit MdsLogger::debug() entries to Query Monitor and structured JSON debug.log.', 'mds-backstage' ),
					'group'   => 'telemetry',
				),
				'verbose_js_console'           => array(
					'default' => false,
					'label'   => __( 'Verbose Browser Console Tracing', 'mds-backstage' ),
					'desc'    => __( 'Enable grouped [MDS] console diagnostics across Backstage, Frontstage, Commerce, and Promote SPAs.', 'mds-backstage' ),
					'group'   => 'telemetry',
				),
				'spoke_audio_sslverify_bypass' => array(
					'default' => false,
					'label'   => __( 'AudioProxy TLS Verification Override (Disable sslverify)', 'mds-backstage' ),
					'desc'    => __( 'Manual override to bypass TLS certificate checks on Spoke AudioProxy Hub requests (useful for self-signed staging origins).', 'mds-backstage' ),
					'group'   => 'network',
				),
				'pod_force_test_default'       => array(
					'default' => true,
					'label'   => __( 'Force Test/Sandbox Mode on POD Test Orders', 'mds-backstage' ),
					'desc'    => __( 'Keep checked to prevent POD Test Order clicks from triggering live paid Kunaki/TrepStar shipments.', 'mds-backstage' ),
					'group'   => 'safety',
				),
				'force_fresh_dsp_lookups'      => array(
					'default' => false,
					'label'   => __( 'Force Fresh DSP & Metadata Lookups', 'mds-backstage' ),
					'desc'    => __( 'Send fresh=true on outbound metadata and audio resolution calls to bypass remote caches.', 'mds-backstage' ),
					'group'   => 'cache',
				),
				'hmac_verbose_trace'           => array(
					'default' => false,
					'label'   => __( 'Hub/Spoke HMAC V2 Trace Logging', 'mds-backstage' ),
					'desc'    => __( 'Log canonical request signatures (hashed, zero secrets) to Query Monitor for Spoke debugging.', 'mds-backstage' ),
					'group'   => 'network',
				),
			);
		}

		/**
		 * Return the option name for a scope.
		 *
		 * @param string $scope Either `'gateway'` or `'system-manager'`.
		 * @return string
		 */
		public static function option_name( string $scope ): string {
			return 'gateway' === $scope ? self::OPTION_GATEWAY : self::OPTION_SYSTEM_MANAGER;
		}

		/**
		 * Read the raw stored configuration for a scope, merged with defaults.
		 *
		 * @param string $scope Either `'gateway'` or `'system-manager'`.
		 * @return array<string, mixed>
		 */
		public static function get_state( string $scope ): array {
			$schema = self::schema( $scope );
			$raw    = get_option( self::option_name( $scope ), array() );
			$raw    = is_array( $raw ) ? $raw : array();

			$flags = array();
			foreach ( $schema as $key => $meta ) {
				$flags[ $key ] = array_key_exists( $key, $raw ) ? (bool) $raw[ $key ] : (bool) $meta['default'];
			}

			$armed_until = isset( $raw['_armed_until'] ) ? (int) $raw['_armed_until'] : 0;
			$is_prod     = DiagnosticsEngine::is_production_environment();
			$armed       = ! $is_prod || $armed_until > time() || ( defined( 'MDS_DEBUG_PANEL' ) && MDS_DEBUG_PANEL );

			return array(
				'scope'        => $scope,
				'is_prod'      => $is_prod,
				'armed'        => $armed,
				'armed_until'  => $armed_until,
				'flags'        => $flags,
				'active_count' => self::count_non_default( $scope, $flags, $armed ),
				'schema'       => $schema,
				'qm_active'    => class_exists( 'QM_Collectors', false ) || defined( 'QM_VERSION' ),
				'sim_tier'     => 'system-manager' === $scope ? self::get_simulated_tier() : '',
			);
		}

		/**
		 * Evaluate whether a specific debug flag is effectively enabled right now.
		 *
		 * On production environments, non-default overrides automatically revert to their
		 * safe default unless a timed debug window (`_armed_until`) or `MDS_DEBUG_PANEL` is active.
		 *
		 * @param string $flag  Flag key from `schema()`.
		 * @param string $scope Either `'gateway'` or `'system-manager'`.
		 * @return bool
		 */
		public static function is_enabled( string $flag, string $scope = 'system-manager' ): bool {
			$schema = self::schema( $scope );
			if ( ! isset( $schema[ $flag ] ) ) {
				return false;
			}
			$default = (bool) $schema[ $flag ]['default'];
			$state   = self::get_state( $scope );

			if ( ! $state['armed'] ) {
				return $default;
			}

			return (bool) ( $state['flags'][ $flag ] ?? $default );
		}

		/**
		 * Persist updated debug flags for a scope.
		 *
		 * @param string               $scope  Either `'gateway'` or `'system-manager'`.
		 * @param array<string, mixed> $input  Submitted flag values.
		 * @return array<string, mixed> Updated state.
		 */
		public static function save( string $scope, array $input ): array {
			$schema = self::schema( $scope );
			$raw    = get_option( self::option_name( $scope ), array() );
			$raw    = is_array( $raw ) ? $raw : array();

			foreach ( $schema as $key => $meta ) {
				if ( array_key_exists( $key, $input ) ) {
					$raw[ $key ] = (bool) $input[ $key ];
				} elseif ( ! array_key_exists( $key, $raw ) ) {
					$raw[ $key ] = (bool) $meta['default'];
				}
			}

			update_option( self::option_name( $scope ), $raw, false );

			if ( 'system-manager' === $scope && array_key_exists( 'sim_tier', $input ) ) {
				self::set_simulated_tier( (string) $input['sim_tier'] );
			}

			return self::get_state( $scope );
		}

		/**
		 * Arm a time-limited production debug window (1..168 hours) or disarm (`0`).
		 *
		 * @param string $scope Either `'gateway'` or `'system-manager'`.
		 * @param int    $hours Duration in hours (`0` to disarm).
		 * @return array<string, mixed> Updated state.
		 */
		public static function arm( string $scope, int $hours ): array {
			$hours = max( 0, min( 168, $hours ) );
			$raw   = get_option( self::option_name( $scope ), array() );
			$raw   = is_array( $raw ) ? $raw : array();

			$raw['_armed_until'] = $hours > 0 ? time() + ( $hours * HOUR_IN_SECONDS ) : 0;
			update_option( self::option_name( $scope ), $raw, false );

			return self::get_state( $scope );
		}

		/**
		 * Reset all debug flags in a scope back to their safe defaults and clear tier simulation.
		 *
		 * @param string $scope Either `'gateway'` or `'system-manager'`.
		 * @return array<string, mixed> Reset state.
		 */
		public static function reset( string $scope ): array {
			$schema = self::schema( $scope );
			$clean  = array( '_armed_until' => 0 );
			foreach ( $schema as $key => $meta ) {
				$clean[ $key ] = (bool) $meta['default'];
			}
			update_option( self::option_name( $scope ), $clean, false );

			if ( 'system-manager' === $scope ) {
				self::set_simulated_tier( '' );
			}

			return self::get_state( $scope );
		}

		/**
		 * Get the current admin user's non-production simulated tier (empty string if inactive).
		 *
		 * @return string
		 */
		public static function get_simulated_tier(): string {
			if ( DiagnosticsEngine::is_production_environment() ) {
				return '';
			}
			if ( ! function_exists( 'get_current_user_id' ) || ! function_exists( 'current_user_can' ) ) {
				return '';
			}
			$uid = get_current_user_id();
			if ( $uid <= 0 || ! current_user_can( 'manage_options' ) ) {
				return '';
			}
			$tier = sanitize_key( (string) get_user_meta( $uid, self::USER_META_TIER, true ) );
			return in_array( $tier, self::SIM_TIERS, true ) ? $tier : '';
		}

		/**
		 * Set or clear the current admin user's non-production simulated tier.
		 *
		 * @param string $tier Target tier (`''`, `free`, `pro`, `label`, `agency`, `enterprise`).
		 * @return string Saved tier.
		 */
		public static function set_simulated_tier( string $tier ): string {
			if ( DiagnosticsEngine::is_production_environment() || ! function_exists( 'get_current_user_id' ) ) {
				return '';
			}
			$uid  = get_current_user_id();
			$tier = sanitize_key( $tier );
			if ( $uid <= 0 || ! in_array( $tier, self::SIM_TIERS, true ) ) {
				return '';
			}
			if ( '' === $tier ) {
				delete_user_meta( $uid, self::USER_META_TIER );
			} else {
				update_user_meta( $uid, self::USER_META_TIER, $tier );
			}
			return $tier;
		}

		/**
		 * Count active non-default overrides in a scope.
		 *
		 * @param string              $scope Scope name.
		 * @param array<string, bool> $flags Current flags.
		 * @param bool                $armed Whether overrides are armed.
		 * @return int
		 */
		private static function count_non_default( string $scope, array $flags, bool $armed ): int {
			if ( ! $armed ) {
				return 0;
			}
			$count  = 0;
			$schema = self::schema( $scope );
			foreach ( $schema as $key => $meta ) {
				if ( isset( $flags[ $key ] ) && (bool) $flags[ $key ] !== (bool) $meta['default'] ) {
					++$count;
				}
			}
			if ( 'system-manager' === $scope && '' !== self::get_simulated_tier() ) {
				++$count;
			}
			return $count;
		}

		/**
		 * Render a compact amber WP Admin Bar pill whenever any debug override is active.
		 *
		 * @param \WP_Admin_Bar $wp_admin_bar WordPress Admin Bar instance.
		 * @return void
		 */
		public static function render_admin_bar_pill( \WP_Admin_Bar $wp_admin_bar ): void {
			if ( ! current_user_can( 'manage_options' ) ) {
				return;
			}

			$total = 0;
			$href  = class_exists( \MDS\SystemManager\Hub\Api\LicenseBroker::class )
				? admin_url( 'options-general.php?page=mds-system-manager&tab=system' )
				: admin_url( 'admin.php?page=mds-backstage' );

			if ( ! empty( self::$hooked_scopes['system-manager'] ) ) {
				$bs_state = self::get_state( 'system-manager' );
				$total   += (int) $bs_state['active_count'];
			}
			if ( ! empty( self::$hooked_scopes['gateway'] ) ) {
				$gw_state = self::get_state( 'gateway' );
				$total   += (int) $gw_state['active_count'];
				if ( empty( self::$hooked_scopes['system-manager'] ) ) {
					$href = admin_url( 'admin.php?page=mds-cloud-gateway' );
				}
			}

			if ( $total <= 0 ) {
				return;
			}

			$wp_admin_bar->add_node(
				array(
					'id'    => 'mds-debug-overrides-pill',
					'title' => sprintf(
						'<span style="background:#8a5300;color:#fff;padding:2px 8px;border-radius:10px;font-weight:600;font-size:11px;">&#9888; %s</span>',
						esc_html(
							sprintf(
								/* translators: %d: number of active debug overrides */
								_n( '%d MDS Debug Override', '%d MDS Debug Overrides', $total, 'mds-backstage' ),
								$total
							)
						)
					),
					'href'  => $href,
					'meta'  => array(
						'title' => __( 'One or more MDS debug overrides are active. Click to manage or reset.', 'mds-backstage' ),
					),
				)
			);
		}

		/**
		 * Register the "MDS System Manager Suite" section under Tools -> Site Health -> Info.
		 *
		 * @param array<string, mixed> $info Existing Site Health debug information sections.
		 * @return array<string, mixed>
		 */
		public static function register_site_health_info( array $info ): array {
			$bs_state = self::get_state( 'system-manager' );
			$gw_state = self::get_state( 'gateway' );
			$health   = class_exists( EntitlementResolver::class ) && method_exists( EntitlementResolver::class, 'get_health_state' ) ? EntitlementResolver::get_health_state() : array();

			$fields = array(
				'suite_sdk_version'        => array(
					'label' => __( 'MDS Suite SDK Version', 'mds-backstage' ),
					'value' => class_exists( '\\MDS\\SuiteSdk\\SuiteSdkLoader' ) ? \MDS\SuiteSdk\SuiteSdkLoader::active_version() : 'unknown',
				),
				'environment'              => array(
					'label' => __( 'Detected Environment', 'mds-backstage' ),
					'value' => DiagnosticsEngine::is_production_environment() ? 'production' : ( function_exists( 'wp_get_environment_type' ) ? wp_get_environment_type() : 'non-production' ),
				),
				'query_monitor'            => array(
					'label' => __( 'Query Monitor Bridge', 'mds-backstage' ),
					'value' => $bs_state['qm_active'] ? __( 'Active (MDS Suite Collector enabled)', 'mds-backstage' ) : __( 'Inactive (Zero production overhead)', 'mds-backstage' ),
				),
				'entitlement_source'       => array(
					'label' => __( 'Entitlement Authority', 'mds-backstage' ),
					'value' => (string) ( $health['source'] ?? 'unseeded' ),
				),
				'system_manager_overrides' => array(
					'label' => __( 'Active System Manager Debug Overrides', 'mds-backstage' ),
					'value' => (string) (int) $bs_state['active_count'],
				),
				'gateway_overrides'        => array(
					'label' => __( 'Active Gateway Debug Overrides', 'mds-backstage' ),
					'value' => (string) (int) $gw_state['active_count'],
				),
				'multisite'                => array(
					'label' => __( 'Multisite Topology', 'mds-backstage' ),
					'value' => is_multisite() ? sprintf( 'Multisite (Blog #%d)', get_current_blog_id() ) : 'Single-Site',
				),
			);

			$info['mds-system-manager-suite'] = array(
				'label'  => __( 'MDS System Manager Suite', 'mds-backstage' ),
				'fields' => $fields,
			);

			return $info;
		}
	}
}
