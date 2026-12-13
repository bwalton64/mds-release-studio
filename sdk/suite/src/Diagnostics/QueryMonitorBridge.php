<?php
/**
 * Query Monitor Bridge, Custom "MDS Suite" Collector & Profiling Timers (`MDS\SuiteSdk`).
 *
 * Completely dormant (zero bytes loaded for QM classes) when Query Monitor is not active
 * (such as production environments). In local/dev/staging environments where Query Monitor
 * is active, registers a custom `MDS Suite` collector & HTML output panel tracking:
 *   - Entitlement & tier resolution traces
 *   - Gateway & Spoke Proxy RPC calls (transport, latency, status)
 *   - Multisite `switch_to_blog()` balance audit
 *   - Active DebugFlags & CachePolicy state
 *   - Action Scheduler / Queue dispatches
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

if ( ! class_exists( __NAMESPACE__ . '\QueryMonitorBridge', false ) ) {

	/**
	 * Lightweight telemetry recorder & Query Monitor integration host.
	 *
	 * @since 1.3.0
	 */
	final class QueryMonitorBridge {

		/**
		 * Whether hooks have been registered on this request.
		 *
		 * @var bool
		 */
		private static bool $registered = false;

		/**
		 * Recorded Gateway/Spoke RPC calls during this request.
		 *
		 * @var array<int, array<string, mixed>>
		 */
		private static array $rpcs = array();

		/**
		 * Recorded entitlement checks during this request.
		 *
		 * @var array<int, array<string, mixed>>
		 */
		private static array $entitlement_checks = array();

		/**
		 * Recorded Multisite blog switches during this request.
		 *
		 * @var array<int, array<string, mixed>>
		 */
		private static array $blog_switches = array();

		/**
		 * Recorded async queue dispatches during this request.
		 *
		 * @var array<int, array<string, mixed>>
		 */
		private static array $queue_dispatches = array();

		/**
		 * Initial blog ID at bootstrap to verify balanced `restore_current_blog()`.
		 *
		 * @var int
		 */
		private static int $initial_blog_id = 0;

		/**
		 * Register Query Monitor collector, HTML outputter, and Multisite blog-switch observer.
		 *
		 * @return void
		 */
		public static function register_hooks(): void {
			if ( self::$registered ) {
				return;
			}
			self::$registered      = true;
			self::$initial_blog_id = function_exists( 'get_current_blog_id' ) ? (int) get_current_blog_id() : 1;

			if ( is_multisite() ) {
				add_action( 'switch_blog', array( self::class, 'on_switch_blog' ), 10, 3 );
			}

			add_filter( 'qm/collectors', array( self::class, 'register_collector' ), 20 );
			add_filter( 'qm/outputter/html', array( self::class, 'register_html_output' ), 120, 2 );
		}

		/**
		 * Start a Query Monitor profiling timer (no-op when QM is absent).
		 *
		 * @param string $timer_id Unique timer label (e.g. `mds:proxy_dispatch:audio`).
		 * @return void
		 */
		public static function start_timer( string $timer_id ): void {
			if ( function_exists( 'do_action' ) ) {
				// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound, WordPress.NamingConventions.ValidHookName.UseUnderscores -- Query Monitor native action.
				do_action( 'qm/start', $timer_id );
			}
		}

		/**
		 * Stop a Query Monitor profiling timer (no-op when QM is absent).
		 *
		 * @param string $timer_id Unique timer label.
		 * @return void
		 */
		public static function stop_timer( string $timer_id ): void {
			if ( function_exists( 'do_action' ) ) {
				// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound, WordPress.NamingConventions.ValidHookName.UseUnderscores -- Query Monitor native action.
				do_action( 'qm/stop', $timer_id );
			}
		}

		/**
		 * Record a Gateway or Spoke RPC call for the MDS Suite QM panel.
		 *
		 * @param string $target     Endpoint or service slug.
		 * @param string $transport  `in_process_switch_to_blog` or `http`.
		 * @param int    $status     HTTP status code (or 0 on WP_Error).
		 * @param float  $latency_ms Elapsed milliseconds.
		 * @param string $note       Optional redacted note.
		 * @return void
		 */
		public static function record_rpc( string $target, string $transport, int $status, float $latency_ms, string $note = '' ): void {
			if ( count( self::$rpcs ) >= 100 ) {
				return;
			}
			self::$rpcs[] = array(
				'target'     => $target,
				'transport'  => $transport,
				'status'     => $status,
				'latency_ms' => round( $latency_ms, 2 ),
				'note'       => $note,
			);
		}

		/**
		 * Record an entitlement / feature gate check.
		 *
		 * @param string $feature Feature key.
		 * @param string $tier    Resolved tier.
		 * @param bool   $allowed Whether access was granted.
		 * @param string $source  Authority source.
		 * @return void
		 */
		public static function record_entitlement( string $feature, string $tier, bool $allowed, string $source = '' ): void {
			if ( count( self::$entitlement_checks ) >= 100 ) {
				return;
			}
			self::$entitlement_checks[] = array(
				'feature' => $feature,
				'tier'    => $tier,
				'allowed' => $allowed,
				'source'  => $source,
			);
		}

		/**
		 * Record an async Action Scheduler / WP-Cron dispatch.
		 *
		 * @param string $hook  Action hook name.
		 * @param string $group Queue group (`mds-gateway` or `mds-suite`).
		 * @param string $note  Optional note.
		 * @return void
		 */
		public static function record_queue_dispatch( string $hook, string $group = 'mds-suite', string $note = '' ): void {
			if ( count( self::$queue_dispatches ) >= 100 ) {
				return;
			}
			self::$queue_dispatches[] = array(
				'hook'  => $hook,
				'group' => $group,
				'note'  => $note,
			);
		}

		/**
		 * Track WordPress Multisite `switch_blog` transitions to catch unbalanced switches.
		 *
		 * @param int    $new_blog_id Target blog ID.
		 * @param int    $prev_blog_id Previous blog ID.
		 * @param string $context     `'switch'` or `'restore'`.
		 * @return void
		 */
		public static function on_switch_blog( $new_blog_id, $prev_blog_id, $context = 'switch' ): void {
			if ( count( self::$blog_switches ) >= 100 ) {
				return;
			}
			self::$blog_switches[] = array(
				'from'    => (int) $prev_blog_id,
				'to'      => (int) $new_blog_id,
				'context' => (string) $context,
			);
		}

		/**
		 * Collect a snapshot of all MDS telemetry for this request.
		 *
		 * @return array<string, mixed>
		 */
		public static function collect_snapshot(): array {
			$current_blog = function_exists( 'get_current_blog_id' ) ? (int) get_current_blog_id() : 1;
			$health       = class_exists( EntitlementResolver::class ) && method_exists( EntitlementResolver::class, 'get_health_state' ) ? EntitlementResolver::get_health_state() : array();

			return array(
				'sdk_version'          => class_exists( '\\MDS\\SuiteSdk\\SuiteSdkLoader' ) ? \MDS\SuiteSdk\SuiteSdkLoader::active_version() : 'unknown',
				'entitlement_health'   => $health,
				'system_manager_debug' => DebugFlags::get_state( 'system-manager' ),
				'gateway_debug'        => DebugFlags::get_state( 'gateway' ),
				'rpcs'                 => self::$rpcs,
				'entitlement_checks'   => self::$entitlement_checks,
				'blog_switches'        => self::$blog_switches,
				'blog_balanced'        => 0 === self::$initial_blog_id || $current_blog === self::$initial_blog_id,
				'queue_dispatches'     => self::$queue_dispatches,
				'logs'                 => MdsLogger::get_request_buffer(),
			);
		}

		/**
		 * Register the custom `QM_Collector` when Query Monitor is active.
		 *
		 * @param array<string, \QM_Collector> $collectors Existing QM collectors.
		 * @return array<string, \QM_Collector>
		 */
		public static function register_collector( array $collectors ): array {
			if ( ! class_exists( 'QM_Collector' ) ) {
				return $collectors;
			}

			$collectors['mds_suite'] = new class() extends \QM_Collector {
				/**
				 * Collector ID.
				 *
				 * @var string
				 */
				public $id = 'mds_suite';

				/**
				 * Collector display name.
				 *
				 * @return string
				 */
				public function name() {
					return __( 'MDS Suite', 'mds-backstage' );
				}

				/**
				 * Populate collector data.
				 *
				 * @return void
				 */
				public function process() {
					$this->data = QueryMonitorBridge::collect_snapshot();
				}
			};

			return $collectors;
		}

		/**
		 * Register the custom `QM_Output_Html` panel when Query Monitor is active.
		 *
		 * @param array<string, \QM_Output> $output     Existing QM outputters.
		 * @param \QM_Collectors            $collectors QM collectors registry.
		 * @return array<string, \QM_Output>
		 */
		public static function register_html_output( array $output, $collectors ): array {
			if ( ! class_exists( 'QM_Output_Html' ) || ! is_object( $collectors ) || ! method_exists( $collectors, 'get' ) ) {
				return $output;
			}

			$collector = $collectors::get( 'mds_suite' );
			if ( ! $collector ) {
				return $output;
			}

			$output['mds_suite'] = new class( $collector ) extends \QM_Output_Html {
				/**
				 * Constructor.
				 *
				 * @param \QM_Collector $collector Collector instance.
				 */
				public function __construct( \QM_Collector $collector ) {
					parent::__construct( $collector );
					add_filter( 'qm/output/menus', array( $this, 'admin_menu' ), 120 );
				}

				/**
				 * Panel name.
				 *
				 * @return string
				 */
				public function name() {
					return __( 'MDS Suite', 'mds-backstage' );
				}

				/**
				 * Render the MDS Suite panel inside Query Monitor.
				 *
				 * @return void
				 */
				public function output() {
					$data = $this->collector->get_data();
					$this->before_tabular_output();

					echo '<thead><tr><th>' . esc_html__( 'Metric / Subsystem', 'mds-backstage' ) . '</th><th>' . esc_html__( 'Value / Details', 'mds-backstage' ) . '</th></tr></thead><tbody>';

					$health = is_array( $data['entitlement_health'] ?? null ) ? $data['entitlement_health'] : array();
					echo '<tr><td>' . esc_html__( 'Suite SDK Version', 'mds-backstage' ) . '</td><td><code>' . esc_html( (string) ( $data['sdk_version'] ?? '' ) ) . '</code></td></tr>';
					echo '<tr><td>' . esc_html__( 'Entitlement Authority', 'mds-backstage' ) . '</td><td><code>' . esc_html( (string) ( $health['source'] ?? 'unseeded' ) ) . '</code></td></tr>';
					echo '<tr><td>' . esc_html__( 'Active Debug Overrides (Backstage / Gateway)', 'mds-backstage' ) . '</td><td>' . esc_html( (int) ( $data['system_manager_debug']['active_count'] ?? 0 ) . ' / ' . (int) ( $data['gateway_debug']['active_count'] ?? 0 ) ) . '</td></tr>';
					echo '<tr><td>' . esc_html__( 'Multisite Blog Switches', 'mds-backstage' ) . '</td><td>' . esc_html( count( (array) ( $data['blog_switches'] ?? array() ) ) . ' (' . ( ! empty( $data['blog_balanced'] ) ? 'balanced' : 'UNBALANCED!' ) . ')' ) . '</td></tr>';
					echo '<tr><td>' . esc_html__( 'Gateway / Spoke RPC Calls', 'mds-backstage' ) . '</td><td>' . esc_html( (string) count( (array) ( $data['rpcs'] ?? array() ) ) ) . '</td></tr>';
					echo '<tr><td>' . esc_html__( 'Queue Dispatches', 'mds-backstage' ) . '</td><td>' . esc_html( (string) count( (array) ( $data['queue_dispatches'] ?? array() ) ) ) . '</td></tr>';
					echo '<tr><td>' . esc_html__( 'MdsLogger Entries', 'mds-backstage' ) . '</td><td>' . esc_html( (string) count( (array) ( $data['logs'] ?? array() ) ) ) . '</td></tr>';

					if ( ! empty( $data['rpcs'] ) && is_array( $data['rpcs'] ) ) {
						foreach ( $data['rpcs'] as $rpc ) {
							echo '<tr><td>RPC: <code>' . esc_html( (string) ( $rpc['target'] ?? '' ) ) . '</code></td><td>' . esc_html( sprintf( '%s | HTTP %d | %sms %s', (string) ( $rpc['transport'] ?? '' ), (int) ( $rpc['status'] ?? 0 ), (string) ( $rpc['latency_ms'] ?? '0' ), (string) ( $rpc['note'] ?? '' ) ) ) . '</td></tr>';
						}
					}

					echo '</tbody>';
					$this->after_tabular_output();
				}
			};

			return $output;
		}
	}
}
