<?php
/**
 * Administrator-only MDS Diagnostics tray for Hub and Spoke sites.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Diagnostics;

use MDS\SuiteSdk\Licensing\EntitlementResolver;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\AdminBarTray', false ) ) {

	/**
	 * Shared off-canvas Diagnostics tray.
	 */
	final class AdminBarTray {

		private const STYLE_HANDLE  = 'mds-diagnostics-tray';
		private const SCRIPT_HANDLE = 'mds-diagnostics-tray';

		/**
		 * Registered tray configuration.
		 *
		 * @var array<string, mixed>
		 */
		private static array $config = array();

		/**
		 * Whether hooks have already been registered.
		 *
		 * @var bool
		 */
		private static bool $hooked = false;

		/**
		 * Register the Diagnostics tray for the current site role.
		 *
		 * @param array<string, mixed> $config Safe tray context.
		 * @return void
		 */
		public static function register( array $config ): void {
			self::$config = array_merge( self::$config, $config );
			if ( class_exists( RequestTrace::class ) ) {
				RequestTrace::register_hooks();
			}
			if ( self::$hooked ) {
				return;
			}
			self::$hooked = true;

			add_action( 'admin_bar_menu', array( self::class, 'register_admin_bar_node' ), 85 );
			add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue_assets' ) );
			add_action( 'wp_enqueue_scripts', array( self::class, 'enqueue_assets' ) );
			add_action( 'admin_footer', array( self::class, 'render_tray' ) );
			add_action( 'wp_footer', array( self::class, 'render_tray' ) );
		}

		/**
		 * Add the Diagnostics launcher to the WordPress Admin Bar.
		 *
		 * @param \WP_Admin_Bar $wp_admin_bar WordPress Admin Bar object.
		 * @return void
		 */
		public static function register_admin_bar_node( \WP_Admin_Bar $wp_admin_bar ): void {
			if ( ! self::can_admin() ) {
				return;
			}
			$available  = self::is_launcher_available();
			$brand_icon = (string) ( self::$config['brand_icon_svg'] ?? '' );

			$wp_admin_bar->add_node(
				array(
					'id'     => 'mds-diagnostics-tray',
					'title'  => ( '' !== $brand_icon
						? '<span class="mds-diagnostics-launcher-icon" aria-hidden="true">' . wp_kses( $brand_icon, self::brand_svg_allowed_tags() ) . '</span>'
						: '<span class="ab-icon dashicons-search" aria-hidden="true"></span>' )
						. '<span class="ab-label">' . esc_html__( 'Diagnostics', 'mds-backstage' ) . '</span>',
					'href'   => '#mds-diagnostics-panel',
					'parent' => 'top-secondary',
					'meta'   => array(
						'title' => esc_attr__( 'Open Diagnostics Toolkit', 'mds-backstage' ),
						'class' => $available ? '' : 'mds-diagnostics-launcher-hidden',
					),
				)
			);
		}

		/**
		 * Enqueue tray behavior only for authorized administrators.
		 *
		 * @return void
		 */
		public static function enqueue_assets(): void {
			if ( ! self::can_admin() ) {
				return;
			}

			$version   = class_exists( '\MDS\SuiteSdk\SuiteSdkLoader' ) ? \MDS\SuiteSdk\SuiteSdkLoader::active_version() : '1.0.0';
			$ui_loader = (string) ( self::$config['ui_loader_file'] ?? '' );
			if ( '' !== $ui_loader && file_exists( $ui_loader ) ) {
				require_once $ui_loader;
				if ( class_exists( '\MDS\AdminUi\AdminUiLoader' ) ) {
					\MDS\AdminUi\AdminUiLoader::register(
						\MDS\AdminUi\AdminUiLoader::VERSION,
						(string) ( self::$config['ui_loader_url'] ?? '' ),
						(string) ( self::$config['ui_loader_path'] ?? '' )
					);
				}
			}
			if ( class_exists( '\MDS\AdminUi\AdminUiLoader' ) ) {
				\MDS\AdminUi\AdminUiLoader::enqueue();
			}
			wp_register_style( self::STYLE_HANDLE, false, array( 'admin-bar' ), $version );
			wp_enqueue_style( self::STYLE_HANDLE );
			wp_add_inline_style( self::STYLE_HANDLE, self::styles() );

			$deps = array( 'wp-api-fetch', 'wp-element' );
			if ( wp_script_is( 'mds-admin-ui-js', 'enqueued' ) ) {
				$deps[] = 'mds-admin-ui-js';
			}
			wp_register_script( self::SCRIPT_HANDLE, false, $deps, $version, true );
			wp_enqueue_script( self::SCRIPT_HANDLE );
			wp_add_inline_script( self::SCRIPT_HANDLE, self::script(), 'after' );
		}

		/**
		 * Render the tray and safe overview data.
		 *
		 * @return void
		 */
		public static function render_tray(): void {
			if ( ! self::can_admin() ) {
				return;
			}

			$overview = self::overview();
			$brand    = (string) ( self::$config['brand_icon_svg'] ?? '' );
			$version  = sanitize_text_field( (string) ( self::$config['plugin_version'] ?? 'unknown' ) );
			$product  = sanitize_text_field( (string) ( self::$config['product_name'] ?? ( 'gateway' === ( self::$config['role'] ?? '' ) ? 'Cloud Gateway' : 'System Manager' ) ) );
			?>
			<aside id="mds-diagnostics-panel" class="mds-diagnostics-tray" role="region" aria-labelledby="mds-diagnostics-title" data-core="<?php echo esc_attr( 'gateway' === ( self::$config['role'] ?? '' ) ? 'cloud-gateway' : 'system-manager' ); ?>" data-role="<?php echo esc_attr( (string) ( self::$config['role'] ?? '' ) ); ?>" data-ssot-endpoint="<?php echo esc_attr( (string) ( self::$config['ssot_endpoint'] ?? '' ) ); ?>" data-logs-endpoint="<?php echo esc_attr( (string) ( self::$config['logs_endpoint'] ?? '' ) ); ?>" data-log-workspace-endpoint="<?php echo esc_attr( (string) ( self::$config['log_workspace_endpoint'] ?? '' ) ); ?>" data-logs-purge-endpoint="<?php echo esc_attr( (string) ( self::$config['logs_purge_endpoint'] ?? '' ) ); ?>" data-tools-endpoint="<?php echo esc_attr( (string) ( self::$config['tools_endpoint'] ?? '' ) ); ?>" data-status-endpoint="<?php echo esc_attr( (string) ( self::$config['status_endpoint'] ?? '' ) ); ?>" data-enabled="<?php echo self::is_enabled() ? '1' : '0'; ?>" data-always-available="<?php echo ! empty( self::$config['always_available'] ) ? '1' : '0'; ?>" hidden>
				<header class="mds-diagnostics-header">
					<div class="mds-diagnostics-title-wrap">
						<?php if ( '' !== $brand ) : ?>
							<span class="mds-diagnostics-brand" aria-hidden="true"><?php echo wp_kses( $brand, self::brand_svg_allowed_tags() ); ?></span>
						<?php endif; ?>
						<div>
							<p class="mds-diagnostics-eyebrow"><?php esc_html_e( 'MDS Suite', 'mds-backstage' ); ?></p>
							<h2 id="mds-diagnostics-title"><?php esc_html_e( 'Diagnostics Toolkit', 'mds-backstage' ); ?></h2>
						</div>
					</div>
					<button type="button" class="mds-diagnostics-close" aria-label="<?php esc_attr_e( 'Close Diagnostics', 'mds-backstage' ); ?>">&times;</button>
				</header>
				<nav class="mds-diagnostics-tabs mds-ui-submenu-toolbar" aria-label="<?php esc_attr_e( 'Diagnostics sections', 'mds-backstage' ); ?>">
					<button type="button" class="is-active" data-mds-diagnostics-tab="tools" aria-current="page"><?php esc_html_e( 'Tools', 'mds-backstage' ); ?></button>
					<button type="button" data-mds-diagnostics-tab="about"><?php esc_html_e( 'About', 'mds-backstage' ); ?></button>
				</nav>
				<div class="mds-diagnostics-body" data-mds-diagnostics-pane="tools">
					<div class="mds-diagnostics-log-card">
						<div>
							<strong><?php esc_html_e( 'Review recent diagnostic logs', 'mds-backstage' ); ?></strong>
							<p><?php esc_html_e( 'Open the bounded, redacted CollectionView without leaving this page.', 'mds-backstage' ); ?></p>
						</div>
						<button type="button" class="button button-secondary" data-mds-diagnostics-open-logs><?php esc_html_e( 'Open Logs', 'mds-backstage' ); ?></button>
					</div>
					<div id="mds-diagnostics-tools" class="mds-diagnostics-tools" role="list"></div>
					<div id="mds-diagnostics-tools-status" class="mds-diagnostics-compare-status" role="status" aria-live="polite"></div>
				</div>
				<div class="mds-diagnostics-body" data-mds-diagnostics-pane="about" hidden>
					<p class="mds-diagnostics-intro"><?php esc_html_e( 'Reference information for this site and its active diagnostics runtime.', 'mds-backstage' ); ?></p>
					<div class="mds-diagnostics-grid">
						<?php foreach ( $overview as $item ) : ?>
							<div class="mds-diagnostics-card">
								<span class="mds-diagnostics-label"><?php echo esc_html( (string) $item['label'] ); ?></span>
								<strong class="mds-diagnostics-value<?php echo ! empty( $item['tone'] ) ? ' is-' . esc_attr( (string) $item['tone'] ) : ''; ?>"><?php echo esc_html( (string) $item['value'] ); ?></strong>
								<?php if ( ! empty( $item['detail'] ) ) : ?>
									<span class="mds-diagnostics-detail"><?php echo esc_html( (string) $item['detail'] ); ?></span>
								<?php endif; ?>
							</div>
						<?php endforeach; ?>
					</div>
					<div class="mds-diagnostics-note">
						<strong><?php esc_html_e( 'Privacy by default', 'mds-backstage' ); ?></strong>
						<p><?php esc_html_e( 'The toolkit does not expose credentials, raw request bodies, or unrestricted log files. Detailed logs remain local unless an active support workflow requests a bounded bundle.', 'mds-backstage' ); ?></p>
					</div>
					<section class="mds-diagnostics-registry" aria-labelledby="mds-diagnostics-registry-title">
						<h3 id="mds-diagnostics-registry-title"><?php esc_html_e( 'Toolkit Registry', 'mds-backstage' ); ?></h3>
						<div id="mds-diagnostics-registry-context" class="mds-diagnostics-registry-context"></div>
						<div id="mds-diagnostics-registry-tabs"></div>
						<div id="mds-diagnostics-registry-tools"></div>
					</section>
				</div>
				<div class="mds-diagnostics-body" data-mds-diagnostics-pane="ssot" data-mds-diagnostics-injected-pane="ssot" hidden>
					<p class="mds-diagnostics-intro"><?php esc_html_e( 'Compare the Distributor field across the current Release, Catalog Lookup request, Hub/Gateway SSOT, WooCommerce, and Spoke snapshots. This tool is read-only.', 'mds-backstage' ); ?></p>
					<div class="mds-diagnostics-compare-controls">
						<label>
							<span><?php esc_html_e( 'Release ID', 'mds-backstage' ); ?></span>
							<input type="number" min="1" id="mds-diagnostics-release-id" value="<?php echo esc_attr( (string) ( isset( $_GET['post'] ) ? absint( wp_unslash( $_GET['post'] ) ) : 0 ) ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>" />
						</label>
						<button type="button" class="button button-primary" id="mds-diagnostics-compare"><?php esc_html_e( 'Compare Current Values', 'mds-backstage' ); ?></button>
						<?php if ( 'hub' === (string) ( self::$config['role'] ?? '' ) ) : ?>
							<button type="button" class="button" id="mds-diagnostics-compare-spokes"><?php esc_html_e( 'Compare Spokes (Signed)', 'mds-backstage' ); ?></button>
						<?php endif; ?>
					</div>
					<div id="mds-diagnostics-compare-status" class="mds-diagnostics-compare-status" role="status" aria-live="polite"></div>
					<div id="mds-diagnostics-compare-results" class="mds-diagnostics-compare-results"></div>
					<div id="mds-diagnostics-meta-audit" class="mds-diagnostics-meta-audit"></div>
				</div>
				<footer class="mds-diagnostics-footer">
					<span>&copy; <?php echo esc_html( gmdate( 'Y' ) ); ?> <?php esc_html_e( 'Musty Dungeon Studios', 'mds-backstage' ); ?></span>
					<span><?php echo esc_html( $product . ' v' . $version ); ?></span>
				</footer>
			</aside>
			<?php
		}

		/**
		 * Build safe overview rows.
		 *
		 * @return array<int, array<string, string>>
		 */
		private static function overview(): array {
			$role = sanitize_key( (string) ( self::$config['role'] ?? 'site' ) );
			$role = 'hub' === $role ? __( 'Backstage Hub', 'mds-backstage' ) : ( 'spoke' === $role ? __( 'Backstage Spoke', 'mds-backstage' ) : __( 'MDS Site', 'mds-backstage' ) );

			$environment = DiagnosticsEngine::is_production_environment() ? __( 'Production', 'mds-backstage' ) : __( 'Non-Production', 'mds-backstage' );
			$status      = DiagnosticsEngine::get_debug_status();
			$mode        = ! empty( $status['enabled'] ) ? __( 'Active', 'mds-backstage' ) : __( 'Off', 'mds-backstage' );
			$health      = EntitlementResolver::get_health_state();

			$rows = array(
				array(
					'label' => __( 'Site role', 'mds-backstage' ),
					'value' => $role,
				),
				array(
					'label' => __( 'Environment', 'mds-backstage' ),
					'value' => $environment,
				),
				array(
					'label'  => __( 'Diagnostics policy', 'mds-backstage' ),
					'value'  => $mode,
					'detail' => (string) ( $status['source'] ?? 'off' ),
					'tone'   => ! empty( $status['enabled'] ) ? 'active' : 'neutral',
				),
				array(
					'label'  => __( 'Entitlement health', 'mds-backstage' ),
					'value'  => ucfirst( (string) ( $health['state'] ?? 'unseeded' ) ),
					'detail' => (string) ( $health['source'] ?? 'none' ),
					'tone'   => in_array( (string) ( $health['state'] ?? '' ), array( 'fresh', 'network_local' ), true ) ? 'active' : 'warning',
				),
				array(
					'label'  => __( 'Suite SDK', 'mds-backstage' ),
					'value'  => class_exists( '\MDS\SuiteSdk\SuiteSdkLoader' ) ? \MDS\SuiteSdk\SuiteSdkLoader::active_version() : __( 'Unavailable', 'mds-backstage' ),
					'detail' => __( 'Highest registered version', 'mds-backstage' ),
				),
				array(
					'label' => __( 'Plugin version', 'mds-backstage' ),
					'value' => (string) ( self::$config['plugin_version'] ?? 'unknown' ),
				),
			);

			$provider = self::$config['health_provider'] ?? null;
			if ( is_callable( $provider ) ) {
				$extra = call_user_func( $provider );
				if ( is_array( $extra ) ) {
					foreach ( $extra as $item ) {
						if ( ! is_array( $item ) || empty( $item['label'] ) || ! array_key_exists( 'value', $item ) ) {
							continue;
						}
						$rows[] = array(
							'label'  => sanitize_text_field( (string) $item['label'] ),
							'value'  => sanitize_text_field( (string) $item['value'] ),
							'detail' => sanitize_text_field( (string) ( $item['detail'] ?? '' ) ),
							'tone'   => sanitize_key( (string) ( $item['tone'] ?? '' ) ),
						);
					}
				}
			}

			return $rows;
		}

		/**
		 * Check if the current user can open Diagnostics.
		 *
		 * @return bool
		 */
		private static function can_admin(): bool {
			return is_user_logged_in() && current_user_can( 'manage_options' ) && is_admin_bar_showing();
		}

		/**
		 * Safe SVG tags for the branded inline logo.
		 *
		 * @return array<string, array<string>>
		 */
		private static function brand_svg_allowed_tags(): array {
			return array(
				'svg'  => array(
					'viewbox'        => true,
					'xmlns'          => true,
					'width'          => true,
					'height'         => true,
					'fill'           => true,
					'aria-hidden'    => true,
					'focusable'      => true,
					'stroke'         => true,
					'stroke-width'   => true,
					'stroke-linecap' => true,
				),
				'path' => array(
					'd'         => true,
					'fill'      => true,
					'stroke'    => true,
					'transform' => true,
				),
				'g'    => array(
					'fill'      => true,
					'stroke'    => true,
					'transform' => true,
				),
			);
		}

		/**
		 * Check the currently effective diagnostics activation.
		 *
		 * @return bool
		 */
		private static function is_enabled(): bool {
			$provider = self::$config['enabled_provider'] ?? null;
			if ( is_callable( $provider ) ) {
				return (bool) call_user_func( $provider );
			}
			return class_exists( DiagnosticsEngine::class )
				? DiagnosticsEngine::is_debug_enabled()
				: false;
		}

		/**
		 * Whether the launcher should be visible without active live diagnostics.
		 *
		 * @return bool
		 */
		private static function is_launcher_available(): bool {
			return ! empty( self::$config['always_available'] ) || self::is_enabled();
		}

		/**
		 * Return scoped tray styles.
		 *
		 * @return string
		 */
		private static function styles(): string {
			return <<<'CSS'
#wpadminbar #wp-admin-bar-mds-diagnostics-tray > .ab-item{display:flex!important;align-items:center;gap:5px}
#wpadminbar .mds-diagnostics-launcher-icon,#wpadminbar .mds-diagnostics-launcher-icon svg{display:inline-flex;width:18px;height:18px;color:inherit;fill:currentcolor}
#wpadminbar #wp-admin-bar-mds-diagnostics-tray.mds-diagnostics-launcher-hidden{display:none!important}
.mds-diagnostics-tray{position:fixed;top:40px;right:12px;display:flex;flex-direction:column;width:min(600px,calc(100vw - 24px));height:min(760px,calc(100vh - 52px));min-width:min(420px,calc(100vw - 24px));min-height:360px;max-width:calc(100vw - 24px);max-height:calc(100vh - 52px);z-index:99999;resize:both;background:#f0f0f1;color:#1d2327;border:1px solid #8c8f94;border-radius:6px;box-shadow:0 8px 28px rgba(0,0,0,.25);overflow:hidden;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.mds-diagnostics-tray[hidden]{display:none}
.mds-diagnostics-header{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 20px;background:#1d2327;color:#fff;border-bottom:1px solid #3c434a}
.mds-diagnostics-header{cursor:move;user-select:none}
.mds-diagnostics-title-wrap{display:flex;align-items:center;gap:12px;min-width:0}
.mds-diagnostics-brand,.mds-diagnostics-brand svg{display:inline-flex;width:40px;height:40px;flex:0 0 auto;color:#fff;fill:currentcolor}
.mds-diagnostics-header h2{margin:0;color:#fff;font-size:22px;line-height:1.2}
.mds-diagnostics-eyebrow{margin:0 0 3px;color:#c3c4c7;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.mds-diagnostics-close{border:0;background:transparent;color:#fff;font-size:30px;line-height:1;cursor:pointer}
.mds-diagnostics-tabs{display:flex;gap:6px;margin:10px 12px 0;padding:8px 10px;background:#fff;overflow:auto;flex:0 0 auto}
.mds-diagnostics-tabs button{flex:0 0 auto;border:0;border-radius:999px;padding:7px 11px;background:#f6f7f7;color:#3c434a;font-weight:600;cursor:pointer}
.mds-diagnostics-tabs button.is-active{background:#2271b1;color:#fff}
.mds-diagnostics-tabs button:disabled{opacity:.55;cursor:not-allowed}
.mds-diagnostics-body{padding:14px 18px 18px;overflow:auto;flex:1 1 auto;min-height:0}
.mds-diagnostics-intro{margin:0 0 16px;color:#50575e}
.mds-diagnostics-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
.mds-diagnostics-card{display:flex;flex-direction:column;gap:4px;padding:13px;background:#fff;border:1px solid #dcdcde;border-radius:6px}
.mds-diagnostics-label{color:#646970;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.mds-diagnostics-value{font-size:16px;word-break:break-word}
.mds-diagnostics-value.is-active{color:#007017}
.mds-diagnostics-value.is-warning{color:#8a5300}
.mds-diagnostics-detail{color:#646970;font-size:12px}
.mds-diagnostics-note{margin-top:16px;padding:14px;background:#f0f6fc;border-left:4px solid #2271b1;border-radius:4px}
.mds-diagnostics-note p{margin:4px 0 0}
.mds-diagnostics-tools{display:grid;gap:16px}
.mds-diagnostics-batch-progress{display:grid;grid-template-columns:auto minmax(100px,1fr) auto;align-items:center;gap:10px;margin-bottom:12px;padding:10px;background:#f0f6fc;border:1px solid #c3d4e7;border-radius:4px;font-size:12px}
.mds-diagnostics-batch-progress progress{width:100%;height:16px}
.mds-diagnostics-tool-collection .mds-ui-collection-filters{grid-template-columns:minmax(160px,1.4fr) repeat(3,minmax(92px,1fr));gap:6px;margin:0 0 8px}
.mds-diagnostics-tool-collection .mds-ui-collection-filters > :first-child{grid-column:auto}
.mds-diagnostics-tool-collection .components-base-control{margin-bottom:0}
.mds-diagnostics-tool-collection .components-base-control__label{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.mds-diagnostics-tool-collection .components-base-control__field{margin-bottom:0}
.mds-diagnostics-tool-collection .components-text-control__input,.mds-diagnostics-tool-collection .components-select-control__input{box-sizing:border-box;min-height:40px;height:40px;line-height:22px;padding:8px 12px;font-size:12px}
.mds-diagnostics-tool-collection .components-input-control__container{height:40px;min-height:40px}
.mds-diagnostics-tool-collection .components-base-control__field{padding-top:0;padding-bottom:0}
.mds-diagnostics-tool-collection .mds-ui-collection-scroll{overflow:visible;border:0}
.mds-diagnostics-tool-collection .mds-ui-collection-table thead{display:none}
.mds-diagnostics-tool-collection .mds-ui-collection-table,.mds-diagnostics-tool-collection .mds-ui-collection-table tbody,.mds-diagnostics-tool-collection .mds-ui-collection-table tr,.mds-diagnostics-tool-collection .mds-ui-collection-table td{display:block;width:100%;min-width:0!important;border:0;background:transparent}
.mds-diagnostics-tool-collection .mds-ui-collection-table tr{margin:0 0 10px}
.mds-diagnostics-tool-collection .mds-ui-collection-table td{padding:0}
.mds-diagnostics-tool-group{display:grid;gap:10px}
.mds-diagnostics-tool-group-title{margin:0;font-size:16px;color:#1d2327}
.mds-diagnostics-tool-group-info{margin:0;padding:10px 12px;background:#f0f6fc;border-left:4px solid #2271b1;color:#50575e;font-size:12px}
.mds-diagnostics-tool-group-list{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.mds-diagnostics-tool{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:3px 10px;padding:9px 10px;background:#fff;border:1px solid #dcdcde;border-left:3px solid #2271b1;border-radius:5px}
.mds-diagnostics-tool.is-danger{border-left-color:#b32d2e}
.mds-diagnostics-tool h3{margin:0;font-size:14px}
.mds-diagnostics-tool-heading{display:flex;align-items:center;gap:7px;min-width:0}
.mds-diagnostics-tool-owner{padding:2px 6px;border-radius:999px;background:#f0f0f1;color:#50575e;font-size:10px;font-weight:700;text-transform:uppercase}
.mds-diagnostics-tool p{margin:0;color:#50575e;font-size:12px}
.mds-diagnostics-tool-meta{grid-column:1;color:#646970;font-size:11px;line-height:1.25}
.mds-diagnostics-tool .button{grid-column:2;grid-row:1 / span 2;height:28px!important;min-height:28px!important;margin:0!important;padding:2px 9px!important;font-size:12px;line-height:1.2!important}
.mds-diagnostics-log-collection .mds-ui-collection{max-width:none}
.mds-diagnostics-compare-controls{display:flex;align-items:end;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.mds-diagnostics-compare-controls label{display:flex;flex-direction:column;gap:3px;font-weight:600}
.mds-diagnostics-compare-controls input{width:110px;padding:6px 8px}
.mds-diagnostics-compare-status{min-height:22px;margin-bottom:10px;color:#50575e}
.mds-diagnostics-compare-results{display:grid;gap:10px}
.mds-diagnostics-compare-group{padding:12px;background:#fff;border:1px solid #dcdcde;border-radius:6px}
.mds-diagnostics-compare-group h3{margin:0 0 8px;font-size:14px}
.mds-diagnostics-compare-row{display:grid;grid-template-columns:minmax(120px,1fr) minmax(120px,1.2fr);gap:8px;padding:7px 0;border-top:1px solid #f0f0f1}
.mds-diagnostics-compare-row:first-child{border-top:0}
.mds-diagnostics-compare-row code{overflow-wrap:anywhere;white-space:normal}
.mds-diagnostics-compare-row.is-warning strong{color:#8a5300}
.mds-diagnostics-compare-row.is-active strong{color:#007017}
.mds-diagnostics-meta-audit{margin-top:12px;padding:12px;background:#fff;border:1px solid #dcdcde;border-radius:6px}
.mds-diagnostics-meta-audit h3{margin:0 0 8px;font-size:14px}
.mds-diagnostics-meta-summary{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px;color:#50575e;font-size:12px}
.mds-diagnostics-meta-table{width:100%;border-collapse:collapse;font-size:12px}
.mds-diagnostics-meta-table th,.mds-diagnostics-meta-table td{padding:6px;border:1px solid #dcdcde;text-align:left}
.mds-diagnostics-meta-table th{background:#f6f7f7}
.mds-diagnostics-meta-table tr.is-warning td{background:#fff8e5}
.mds-diagnostics-spy-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}
.mds-diagnostics-spy-controls span{color:#50575e;font-size:12px;font-weight:600}
.mds-diagnostics-spy-events{margin:0;padding:0;list-style:none;display:grid;gap:8px}
.mds-diagnostics-spy-event{padding:10px 12px;background:#fff;border:1px solid #dcdcde;border-left:4px solid #2271b1;border-radius:4px}
.mds-diagnostics-spy-event.is-finish{border-left-color:#007017}
.mds-diagnostics-spy-event.is-error{border-left-color:#b32d2e}
.mds-diagnostics-spy-event-head{display:flex;justify-content:space-between;gap:10px;font-weight:600}
.mds-diagnostics-spy-event pre{max-height:160px;margin:7px 0 0;padding:8px;overflow:auto;background:#f6f7f7;font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere}
.mds-diagnostics-log-card{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:14px;padding:13px 14px;background:#fff;border:1px solid #dcdcde;border-left:4px solid #2271b1;border-radius:6px}
.mds-diagnostics-log-card p{margin:3px 0 0;color:#50575e;font-size:12px}
.mds-diagnostics-registry{margin-top:14px;padding:12px;background:#fff;border:1px solid #dcdcde;border-radius:6px}
.mds-diagnostics-registry h3{margin:0 0 8px;font-size:14px}
.mds-diagnostics-registry-context{margin-bottom:10px;padding:7px 9px;background:#f6f7f7;border-radius:4px;color:#50575e;font:12px/1.4 ui-monospace,SFMono-Regular,Consolas,monospace}
.mds-diagnostics-registry-group{margin-top:9px}
.mds-diagnostics-registry-group strong{display:block;margin-bottom:4px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#646970}
.mds-diagnostics-registry-list{display:grid;gap:4px;margin:0;padding:0;list-style:none}
.mds-diagnostics-registry-list li{display:flex;justify-content:space-between;gap:10px;padding:4px 6px;border:1px solid #f0f0f1;border-radius:3px;font-size:11.5px}
.mds-diagnostics-registry-list code{overflow-wrap:anywhere;color:#646970}
.mds-diagnostics-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:0 0 auto;padding:8px 14px;border-top:1px solid #dcdcde;background:#fff;color:#646970;font-size:11px}
.mds-diagnostics-log-modal-host .mds-ui-app-modal-frame{width:min(1280px,calc(100vw - 32px));height:min(860px,calc(100vh - 32px))}
.mds-diagnostics-log-modal-host .mds-ui-app-modal-main{min-width:0}
.mds-diagnostics-log-modal-body{height:100%;min-height:0;overflow:auto}
.mds-diagnostics-log-detail{display:grid;gap:14px;height:100%}
.mds-diagnostics-log-detail h3{margin:0}
.mds-diagnostics-log-detail .mds-cg-code-block{min-height:0;margin:0;overflow:auto}
.mds-diagnostics-log-results{display:contents}
.mds-diagnostics-workspace-tabs{display:flex;gap:6px;margin:0 0 14px;padding:8px 10px;border:1px solid #dcdcde;border-radius:6px;background:#fff;overflow:auto}
.mds-diagnostics-workspace-tabs button{flex:0 0 auto;border:0;border-radius:999px;padding:7px 12px;background:#f6f7f7;color:#3c434a;font-weight:600;cursor:pointer}
.mds-diagnostics-workspace-tabs button.is-active{background:#2271b1;color:#fff}
.mds-diagnostics-intelligence-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
.mds-diagnostics-intelligence-stat,.mds-diagnostics-problem,.mds-diagnostics-recommendation,.mds-diagnostics-policy{padding:12px;border:1px solid #dcdcde;border-radius:6px;background:#fff}
.mds-diagnostics-intelligence-stat strong{display:block;font-size:24px}
.mds-diagnostics-intelligence-columns{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,.65fr);gap:14px}
.mds-diagnostics-problem-list,.mds-diagnostics-recommendation-list{display:grid;gap:8px}
.mds-diagnostics-problem h4,.mds-diagnostics-recommendation h4{margin:0 0 4px;font-size:13px}
.mds-diagnostics-problem p,.mds-diagnostics-recommendation p,.mds-diagnostics-policy p{margin:0;color:#50575e;font-size:12px}
.mds-diagnostics-problem-meta{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;color:#646970;font-size:11px}
.mds-diagnostics-level-badge{display:inline-flex;padding:2px 7px;border-radius:999px;background:#f0f0f1;font-size:10px;font-weight:700;text-transform:uppercase}
.mds-diagnostics-level-badge.is-critical,.mds-diagnostics-level-badge.is-error{background:#fcf0f1;color:#b32d2e}
.mds-diagnostics-level-badge.is-warning{background:#fff3cd;color:#8a5300}
.mds-diagnostics-policy-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
.mds-diagnostics-overview-hero{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:12px;padding:18px;background:#fff;border:1px solid #dcdcde;border-left:5px solid #8a5300;border-radius:6px}
.mds-diagnostics-overview-hero.is-healthy{border-left-color:#007017}
.mds-diagnostics-overview-hero.is-critical{border-left-color:#b32d2e}
.mds-diagnostics-overview-hero strong{display:block;font-size:34px;line-height:1}
.mds-diagnostics-overview-hero p{margin:6px 0 0;color:#50575e}
.mds-diagnostics-health-sources{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;max-width:55%}
.mds-diagnostics-overview-section{margin:14px 0}
.mds-diagnostics-section-heading{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.mds-diagnostics-section-heading h3{margin:0}
.mds-diagnostics-section-heading span{color:#646970;font-size:11px}
.mds-diagnostics-action-list,.mds-diagnostics-activity-list{display:grid;gap:8px;margin-top:8px}
.mds-diagnostics-action-item{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:11px 12px;background:#fff;border:1px solid #dcdcde;border-left:4px solid #8a5300;border-radius:5px}
.mds-diagnostics-action-item p,.mds-diagnostics-activity p{margin:2px 0 0;color:#50575e;font-size:12px}
.mds-diagnostics-action-item code{color:#646970;font-size:11px}
.mds-diagnostics-activity{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:start;gap:8px;padding:8px 10px;background:#fff;border:1px solid #dcdcde;border-radius:4px}
.mds-diagnostics-empty-ok{padding:14px;background:#f0f6fc;border-left:4px solid #2271b1}
.mds-diagnostics-settings{display:grid;gap:14px}
.mds-diagnostics-settings-section{padding:14px;background:#fff;border:1px solid #dcdcde;border-radius:6px}
.mds-diagnostics-settings-section h3{margin:0 0 12px}
.mds-diagnostics-settings-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px 14px}
.mds-diagnostics-settings-grid .components-base-control{margin-bottom:0}
.mds-diagnostics-settings-grid .components-base-control__help{font-size:11px}
@media (max-width:560px){.mds-diagnostics-tray{width:calc(100vw - 16px);min-width:0;max-width:calc(100vw - 16px);right:8px;resize:none}.mds-diagnostics-log-card{align-items:flex-start;flex-direction:column}.mds-diagnostics-log-card .button{width:100%}.mds-diagnostics-tool-collection .mds-ui-collection-filters{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.mds-diagnostics-tool-collection .mds-ui-collection-filters > :first-child{grid-column:1 / -1}.mds-diagnostics-tool{grid-template-columns:minmax(0,1fr)}.mds-diagnostics-tool .button{grid-column:1;grid-row:auto;justify-self:start;margin-top:3px}}
@media (prefers-reduced-motion:no-preference){.mds-diagnostics-tray{animation:mdsDiagnosticsIn .18s ease-out}@keyframes mdsDiagnosticsIn{from{transform:translateX(100%)}to{transform:translateX(0)}}}
CSS;
		}

		/**
		 * Return accessible open/close behavior.
		 *
		 * @return string
		 */
		private static function script(): string {
			return <<<'JS'
(function(){
	'use strict';
	var launcher = document.querySelector('#wp-admin-bar-mds-diagnostics-tray .ab-item');
	var panel = document.getElementById('mds-diagnostics-panel');
	if (!launcher || !panel) { return; }
	var lastFocus = null;
	var endpoint = panel.dataset.ssotEndpoint || '';
	var logsEndpoint = panel.dataset.logsEndpoint || '';
	var logWorkspaceEndpoint = panel.dataset.logWorkspaceEndpoint || '';
	var logsPurgeEndpoint = panel.dataset.logsPurgeEndpoint || '';
	var toolsEndpoint = panel.dataset.toolsEndpoint || '';
	var statusEndpoint = panel.dataset.statusEndpoint || '';
	var toolkitEnabled = panel.dataset.enabled === '1';
	var toolkitAlwaysAvailable = panel.dataset.alwaysAvailable === '1';
	var toolkitCore = panel.dataset.core || '';
	var logRoot = null;
	var logModalHost = null;
	var logModalRoot = null;
	var logsModalOpen = false;
	var diagnosticsTabs = [];
	var toolsLoaded = false;
	var toolsRoot = null;
	var resolvedTools = [];
	function resetPanelGeometry() {
		panel.style.removeProperty('width');
		panel.style.removeProperty('height');
		panel.style.removeProperty('left');
		panel.style.removeProperty('top');
		panel.style.removeProperty('right');
		panel.style.removeProperty('bottom');
	}
	function openPanel(event) {
		if (event) { event.preventDefault(); }
		if (!toolkitEnabled && !toolkitAlwaysAvailable) { refreshToolkitAvailability(); return; }
		if (!panel.hidden) { closePanel(); return; }
		resetPanelGeometry();
		lastFocus = document.activeElement;
		panel.hidden = false;
		launcher.setAttribute('aria-expanded', 'true');
		panel.querySelector('.mds-diagnostics-close').focus();
		toolsLoaded = false;
		loadTools();
	}
	function closePanel() {
		panel.hidden = true;
		resetPanelGeometry();
		launcher.setAttribute('aria-expanded', 'false');
		if (lastFocus && typeof lastFocus.focus === 'function') { lastFocus.focus(); }
	}
	launcher.setAttribute('aria-controls', 'mds-diagnostics-panel');
	launcher.setAttribute('aria-expanded', 'false');
	launcher.setAttribute('aria-haspopup', 'true');
	launcher.addEventListener('click', openPanel);
	panel.querySelector('.mds-diagnostics-close').addEventListener('click', closePanel);
	var header = panel.querySelector('.mds-diagnostics-header');
	header.addEventListener('pointerdown', function(event){
		if (event.button !== 0 || event.target.closest('button')) { return; }
		var rect = panel.getBoundingClientRect();
		var startX = event.clientX;
		var startY = event.clientY;
		var startLeft = rect.left;
		var startTop = rect.top;
		panel.style.left = startLeft + 'px';
		panel.style.top = startTop + 'px';
		panel.style.right = 'auto';
		header.setPointerCapture(event.pointerId);
		function move(moveEvent) {
			panel.style.left = Math.max(8, Math.min(window.innerWidth - rect.width - 8, startLeft + moveEvent.clientX - startX)) + 'px';
			panel.style.top = Math.max(8, Math.min(window.innerHeight - 80, startTop + moveEvent.clientY - startY)) + 'px';
		}
		function end() {
			header.removeEventListener('pointermove', move);
			header.removeEventListener('pointerup', end);
			header.removeEventListener('pointercancel', end);
		}
		header.addEventListener('pointermove', move);
		header.addEventListener('pointerup', end);
		header.addEventListener('pointercancel', end);
	});
	function activeToolkitContext() {
		var state = window.MdsAdminUi && window.MdsAdminUi.screenMetaTrays
			&& typeof window.MdsAdminUi.screenMetaTrays.getActiveContext === 'function'
			? window.MdsAdminUi.screenMetaTrays.getActiveContext()
			: null;
		var stateContext = state && (state.activeTab || state.id || state.context);
		if (stateContext) { return canonicalFleetContext(stateContext); }
		var selected = document.querySelector('#mds-cg-app [data-mds-context][aria-selected="true"]')
			|| document.querySelector('#mds-cg-app .mds-cg-spa-tab[aria-selected="true"]')
			|| document.querySelector('#mds-cg-app [role="tab"][aria-selected="true"]');
		if (selected) {
			var explicit = selected.getAttribute('data-mds-context');
			if (explicit) { return canonicalFleetContext(explicit); }
			var label = (selected.textContent || '').trim().toLowerCase();
			label = label.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
			if (label) { return canonicalFleetContext(label); }
		}
		var params = new URLSearchParams(window.location.search || '');
		var tab = params.get('tab') || params.get('subtab') || '';
		if (tab) { return canonicalFleetContext(tab); }
		if (window.MdsAdminUi && window.MdsAdminUi.screenMetaTrays && typeof window.MdsAdminUi.screenMetaTrays.getActiveContext === 'function') {
			var context = window.MdsAdminUi.screenMetaTrays.getActiveContext();
			if (context && (context.id || context.slug || context.label)) {
				return canonicalFleetContext(String(context.activeTab || context.id || context.slug || context.label));
			}
		}
		return 'dashboard';
	}
	function canonicalFleetContext(value) {
		var normalized = String(value || '').trim().toLowerCase();
		return {
			'fleet-manager': 'agent-manager',
			'fleet': 'agent-manager',
			'installs': 'agent-manager',
			'agents': 'agent-manager'
		}[normalized] || normalized;
	}
	function renderRegistryList(host, title, items) {
		if (!host) { return; }
		host.textContent = '';
		var group = document.createElement('div');
		group.className = 'mds-diagnostics-registry-group';
		var heading = document.createElement('strong');
		heading.textContent = title + ' (' + items.length + ')';
		group.appendChild(heading);
		var list = document.createElement('ul');
		list.className = 'mds-diagnostics-registry-list';
		items.forEach(function(item){
			var row = document.createElement('li');
			var name = document.createElement('span');
			name.textContent = item.label || item.title || item.id || 'Unnamed';
			var meta = document.createElement('code');
			meta.textContent = [item.owner_label || item.owner, item.category, item.source].filter(Boolean).join(' · ');
			row.appendChild(name);
			row.appendChild(meta);
			list.appendChild(row);
		});
		group.appendChild(list);
		host.appendChild(group);
	}
	function refreshRegistryDebug() {
		var contextHost = document.getElementById('mds-diagnostics-registry-context');
		var tabsHost = document.getElementById('mds-diagnostics-registry-tabs');
		var toolsHost = document.getElementById('mds-diagnostics-registry-tools');
		if (contextHost) {
			contextHost.textContent = 'context=' + activeToolkitContext() + ' · core=' + toolkitCore;
		}
		var toolbarItems = [
			{ id: 'tools', label: 'Tools', owner: toolkitCore, source: 'shared-toolbar' },
			{ id: 'about', label: 'About', owner: toolkitCore, source: 'shared-toolbar' }
		].concat(diagnosticsTabs.map(function(tab){
			return Object.assign({}, tab, { source: tab.builtInPane ? 'capability-config' : 'extension-registry' });
		}));
		renderRegistryList(tabsHost, 'Registered toolbar', toolbarItems);
		renderRegistryList(toolsHost, 'Resolved tools', resolvedTools);
	}
	function selectDiagnosticsTab(target) {
		panel.querySelectorAll('[data-mds-diagnostics-tab]').forEach(function(tab){
			var selected = tab.dataset.mdsDiagnosticsTab === target;
			tab.classList.toggle('is-active', selected);
			if (selected) { tab.setAttribute('aria-current', 'page'); }
			else { tab.removeAttribute('aria-current'); }
		});
		panel.querySelectorAll('[data-mds-diagnostics-pane]').forEach(function(pane){
			pane.hidden = pane.dataset.mdsDiagnosticsPane !== target;
		});
		if (target === 'tools') { loadTools(); }
	}
	function bindDiagnosticsTab(button) {
		if (button.dataset.mdsDiagnosticsBound === '1') { return; }
		button.dataset.mdsDiagnosticsBound = '1';
		button.addEventListener('click', function(){
			selectDiagnosticsTab(button.dataset.mdsDiagnosticsTab);
		});
	}
	function refreshDiagnosticsTabs() {
		var nav = panel.querySelector('.mds-diagnostics-tabs');
		var about = nav.querySelector('[data-mds-diagnostics-tab="about"]');
		nav.querySelectorAll('[data-mds-diagnostics-injected-tab="1"]').forEach(function(node){ node.remove(); });
		panel.querySelectorAll('[data-mds-diagnostics-extension-pane="1"]').forEach(function(node){ node.remove(); });
		diagnosticsTabs = [];
		if (endpoint) {
			diagnosticsTabs.push({ id: 'ssot', label: 'SSOT Compare', builtInPane: 'ssot' });
		}
		var registry = window.MdsExtensionRegistry;
		if (registry && typeof registry.getDiagnosticsTabs === 'function') {
			diagnosticsTabs = diagnosticsTabs.concat(registry.getDiagnosticsTabs(toolkitCore, activeToolkitContext()));
		}
		diagnosticsTabs.forEach(function(tab){
			var button = document.createElement('button');
			button.type = 'button';
			button.dataset.mdsDiagnosticsTab = tab.id;
			button.dataset.mdsDiagnosticsInjectedTab = '1';
			button.textContent = tab.label || tab.title || tab.id;
			nav.insertBefore(button, about);
			bindDiagnosticsTab(button);
			if (tab.builtInPane) { return; }
			var pane = document.createElement('div');
			pane.className = 'mds-diagnostics-body';
			pane.dataset.mdsDiagnosticsPane = tab.id;
			pane.dataset.mdsDiagnosticsExtensionPane = '1';
			pane.hidden = true;
			panel.insertBefore(pane, panel.querySelector('.mds-diagnostics-footer'));
			if (typeof tab.render === 'function') {
				tab.render({ root: pane, context: activeToolkitContext(), core: toolkitCore });
			}
		});
		refreshRegistryDebug();
	}
	function refreshToolkitAvailability() {
		if (!statusEndpoint || !window.wp || !window.wp.apiFetch) { return; }
		return window.wp.apiFetch({ path: statusEndpoint });
	}
	function applyToolkitAvailability(data) {
			var policy = data.policy || data;
			toolkitEnabled = !!(policy.active || policy.enabled);
			var launcherNode = document.getElementById('wp-admin-bar-mds-diagnostics-tray');
			if (launcherNode) { launcherNode.classList.toggle('mds-diagnostics-launcher-hidden', !toolkitEnabled && !toolkitAlwaysAvailable); }
	}
	panel.querySelectorAll('[data-mds-diagnostics-tab]').forEach(bindDiagnosticsTab);
	refreshDiagnosticsTabs();
	function refreshToolkitRegistry() {
		refreshDiagnosticsTabs();
		toolsLoaded = false;
		if (toolsRoot && typeof toolsRoot.unmount === 'function') {
			toolsRoot.unmount();
		}
		toolsRoot = null;
		resolvedTools = [];
		refreshRegistryDebug();
		if (!panel.hidden) {
			loadTools();
		}
	}
	if (window.MdsExtensionRegistry && typeof window.MdsExtensionRegistry.subscribe === 'function') {
		window.MdsExtensionRegistry.subscribe(refreshToolkitRegistry);
	}
	window.addEventListener('mds:screen-context-change', refreshToolkitRegistry);
	function subscribeToolkitAvailability() {
		window.MdsAdminLiveData.subscribe('mds-diagnostics-availability', {
			path: statusEndpoint,
			intervalMs: 60000,
			maxIntervalMs: 300000,
			visibleOnly: true,
			onlineOnly: true,
			refreshOnVisible: true,
			tags: [ 'system-health-policy' ],
			getRevision: function(data) {
				var policy = data.policy || data;
				return String(!!(policy.active || policy.enabled)) + ':' + String(policy.expires_at || 0);
			}
		}, applyToolkitAvailability);
	}
	if (window.MdsAdminLiveData) {
		subscribeToolkitAvailability();
	} else {
		window.setTimeout(function() {
			if (window.MdsAdminLiveData) {
				subscribeToolkitAvailability();
			} else {
				refreshToolkitAvailability().then(applyToolkitAvailability).catch(function(){});
			}
		}, 0);
	}
	function loadTools() {
		var host = document.getElementById('mds-diagnostics-tools');
		var status = document.getElementById('mds-diagnostics-tools-status');
		if (!host || !status || toolsLoaded || !toolsEndpoint || !window.wp || !window.wp.apiFetch || !window.wp.element) {
			return;
		}
		toolsLoaded = true;
		status.textContent = 'Loading available tools…';
		var separator = toolsEndpoint.indexOf('?') === -1 ? '?' : '&';
		var context = activeToolkitContext();
		function fetchTools(path) {
			return window.wp.apiFetch({ path: path });
		}
		function normalizeEndpointTools(data) {
			return (data.tools || []).filter(function(tool){
				if (!Array.isArray(tool.contexts) || !tool.contexts.length) { return true; }
				return tool.contexts.indexOf(context) !== -1;
			}).map(function(tool){
				return Object.assign({ owner: toolkitCore, owner_label: tool.owner_label || toolkitCore, category: tool.section_title || tool.section || 'Operations', availability: tool.disabled ? 'unavailable' : 'available' }, tool);
			});
		}
		fetchTools(toolsEndpoint + separator + 'context=' + encodeURIComponent(context)).then(function(data){
			var endpointTools = normalizeEndpointTools(data);
			if (endpointTools.length) { return endpointTools; }
			return fetchTools(toolsEndpoint).then(normalizeEndpointTools);
		}).then(function(endpointTools){
			var registered = window.MdsExtensionRegistry && typeof window.MdsExtensionRegistry.getDiagnosticsTools === 'function'
				? window.MdsExtensionRegistry.getDiagnosticsTools([toolkitCore, 'system-manager', 'backstage'], activeToolkitContext())
				: [];
			var seen = {};
			var tools = endpointTools.concat(registered).filter(function(tool){
				var key = String(tool.owner || toolkitCore) + ':' + String(tool.id || '');
				if (seen[key]) { return false; }
				seen[key] = true;
				return !!tool.id && !!tool.title;
			});
			resolvedTools = tools.map(function(tool){
				return Object.assign({}, tool, { source: typeof tool.run === 'function' ? 'extension-registry' : 'owner-endpoint' });
			});
			refreshRegistryDebug();
			var el = window.wp.element.createElement;
			var CollectionView = window.MdsAdminUi && window.MdsAdminUi.CollectionView;
			function ToolsCollection() {
				var queryState = window.wp.element.useState({ search: '', owner: '', category: '', availability: '' });
				var query = queryState[0];
				var setQuery = queryState[1];
				var busyState = window.wp.element.useState('');
				var busy = busyState[0];
				var setBusy = busyState[1];
				var progressState = window.wp.element.useState(null);
				var progress = progressState[0];
				var setProgress = progressState[1];
				function watchProgress(result, tool) {
					if (!result || !result.progress_url) { return Promise.resolve(result); }
					if (window.MdsAdminLiveData) {
						var job = window.MdsAdminLiveData.waitFor({
							path: result.progress_url,
							intervalMs: 1000,
							maxIntervalMs: 5000,
							maxAttempts: 300,
							isComplete: function(data) {
								return data && data.progress && data.progress.status === 'completed';
							},
							onUpdate: function(data) {
								if (!data.progress) { throw new Error('Progress state is unavailable.'); }
								setProgress({ label: tool.title || tool.id, percent: Number(data.progress.progress || 0), processed: Number(data.progress.processed || 0), total: Number(data.progress.total || 0), status: data.progress.status || 'running' });
								status.textContent = (tool.title || tool.id) + ': ' + data.progress.processed + ' of ' + data.progress.total + ' (' + data.progress.progress + '%)';
							}
						});
						return job.promise.then(function(data) {
							return Object.assign({}, result, { progress: data.progress, message: (tool.title || tool.id) + ' completed.' });
						});
					}
					return new Promise(function(resolve, reject){
						function poll() {
							window.wp.apiFetch({ path: result.progress_url }).then(function(data){
								if (!data.progress) { throw new Error('Progress state is unavailable.'); }
								setProgress({ label: tool.title || tool.id, percent: Number(data.progress.progress || 0), processed: Number(data.progress.processed || 0), total: Number(data.progress.total || 0), status: data.progress.status || 'running' });
								status.textContent = (tool.title || tool.id) + ': ' + data.progress.processed + ' of ' + data.progress.total + ' (' + data.progress.progress + '%)';
								if (data.progress.status === 'completed') {
									resolve(Object.assign({}, result, { progress: data.progress, message: (tool.title || tool.id) + ' completed.' }));
									return;
								}
								window.setTimeout(poll, 1000);
							}).catch(reject);
						}
						poll();
					});
				}
				function execute(tool) {
					if (tool.confirm && !window.confirm(tool.confirm)) { return; }
					setBusy(tool.id);
					status.textContent = 'Running ' + (tool.title || tool.id) + '…';
					var promise = typeof tool.run === 'function'
						? Promise.resolve(tool.run({ context: activeToolkitContext(), core: toolkitCore }))
						: window.wp.apiFetch({ path: toolsEndpoint, method: 'POST', data: { action: tool.id } });
					promise.then(function(result){ return watchProgress(result, tool); }).then(function(result){
						var payload = result && result.result ? result.result : result;
						if (tool.result_action === 'copy_json' && payload) {
							return copyDiagnosticsText(JSON.stringify(payload, null, 2)).then(function(copied){
								status.textContent = copied ? 'Redacted diagnostics JSON copied to clipboard.' : 'Could not copy diagnostics JSON.';
							});
						}
						if (tool.result_action === 'download_json' && payload) {
							var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
							var url = URL.createObjectURL(blob);
							var link = document.createElement('a');
							link.href = url;
							link.download = 'mds-diagnostics-' + toolkitCore + '.json';
							document.body.appendChild(link);
							link.click();
							document.body.removeChild(link);
							URL.revokeObjectURL(url);
							status.textContent = 'Redacted diagnostics JSON downloaded.';
							return;
						}
						status.textContent = result && result.message ? result.message : (tool.title || tool.id) + ' completed.';
					}).catch(function(error){
						status.textContent = (error && error.message) || (tool.title || tool.id) + ' failed.';
					}).finally(function(){ setBusy(''); });
				}
				var term = String(query.search || '').toLowerCase();
				var filtered = tools.filter(function(tool){
					var haystack = [tool.title, tool.description, tool.owner_label || tool.owner, tool.category].join(' ').toLowerCase();
					return (!term || haystack.indexOf(term) !== -1)
						&& (!query.owner || query.owner === String(tool.owner || ''))
						&& (!query.category || query.category === String(tool.category || ''))
						&& (!query.availability || query.availability === String(tool.availability || 'available'));
				});
				var owners = Array.from(new Map(tools.map(function(tool){ return [String(tool.owner || ''), String(tool.owner_label || tool.owner || '')]; }).filter(function(entry){ return entry[0]; })).entries());
				var categories = Array.from(new Set(tools.map(function(tool){ return String(tool.category || ''); }).filter(Boolean))).sort();
				return el('div', null,
					progress ? el('div', { className: 'mds-diagnostics-batch-progress', role: 'status', 'aria-live': 'polite' },
						el('strong', null, progress.label + ': ' + progress.processed + ' / ' + progress.total),
						el('progress', { value: progress.percent, max: 100, 'aria-label': progress.label + ' progress' }),
						el('span', null, progress.percent + '%')
					) : null,
					el(CollectionView, {
						collectionId: 'diagnostics-tools',
						ariaLabel: 'Diagnostics tools',
						className: 'mds-diagnostics-tool-collection',
						items: filtered,
					fields: [{
						id: 'tool',
						label: 'Tool',
						getValue: function(tool){ return tool.title || tool.id; },
						render: function(props) {
							var tool = props.item;
							return el('article', { className: 'mds-diagnostics-tool' + (tool.dangerous ? ' is-danger' : '') },
								el('div', { className: 'mds-diagnostics-tool-heading' },
									el('h3', null, tool.title || tool.id),
									el('span', { className: 'mds-diagnostics-tool-owner' }, tool.category || 'Operations')
								),
								el('div', { className: 'mds-diagnostics-tool-meta' }, tool.description || 'Runs a bounded diagnostic operation.'),
								el('button', {
									type: 'button',
									className: 'button ' + (tool.dangerous ? 'button-secondary' : 'button-primary'),
									disabled: tool.disabled || !!busy,
									onClick: function(){ execute(tool); }
								}, busy === tool.id ? 'Running…' : (tool.label || 'Run'))
							);
						}
					}],
					search: { id: 'search', label: 'Search tools', placeholder: 'Tool, owner, or category…' },
					filters: [
						{ id: 'owner', label: 'Owner', options: [{label:'All owners',value:''}].concat(owners.map(function(entry){ return {label:entry[1],value:entry[0]}; })) },
						{ id: 'category', label: 'Category', options: [{label:'All categories',value:''}].concat(categories.map(function(value){ return {label:value,value:value}; })) },
						{ id: 'availability', label: 'Availability', options: [{label:'All tools',value:''},{label:'Available',value:'available'},{label:'Unavailable',value:'unavailable'}] }
					],
					query: query,
					onQueryChange: setQuery,
						emptyState: el('p', { className: 'description' }, 'No diagnostic tools match the active filters.')
					})
				);
			}
			host.textContent = '';
			if (!CollectionView) {
				toolsLoaded = false;
				status.textContent = 'The shared CollectionView is unavailable.';
				return;
			}
			if (window.wp.element.createRoot) {
				toolsRoot = window.wp.element.createRoot(host);
				toolsRoot.render(el(ToolsCollection));
			} else {
				toolsRoot = host;
				window.wp.element.render(el(ToolsCollection), host);
			}
			status.textContent = tools.length ? tools.length + ' diagnostic tool(s) available.' : 'No tools are available for this site role.';
		}).catch(function(error){
			toolsLoaded = false;
			status.textContent = (error && error.message) || 'Diagnostic tools could not be loaded.';
		});
	}
	function copyDiagnosticsText(value) {
		var text = String(value || '');
		function fallbackCopy() {
			var field = document.createElement('textarea');
			field.value = text;
			field.setAttribute('readonly', '');
			field.style.position = 'fixed';
			field.style.opacity = '0';
			document.body.appendChild(field);
			field.select();
			var copied = document.execCommand('copy');
			document.body.removeChild(field);
			return copied;
		}
		if (!window.navigator.clipboard || !window.navigator.clipboard.writeText) {
			return Promise.resolve(fallbackCopy());
		}
		return Promise.race([
			window.navigator.clipboard.writeText(text),
			new Promise(function(resolve, reject){ window.setTimeout(function(){ reject(new Error('clipboard-timeout')); }, 1500); })
		]).catch(function(){ return fallbackCopy(); });
	}
	function mountLogCollection(targetHost) {
		var host = targetHost || document.getElementById('mds-diagnostics-log-collection');
		if (!host || logRoot || (!logsEndpoint && !logWorkspaceEndpoint) || !window.wp || !window.wp.element || !window.wp.apiFetch) { return; }
		var CollectionView = window.MdsAdminUi && window.MdsAdminUi.CollectionView;
		if (!CollectionView) {
			host.textContent = 'The shared CollectionView is unavailable. Reload or update the MDS Admin UI SDK.';
			return;
		}
		var el = window.wp.element.createElement;
		function LogsCollection() {
			var state = window.wp.element.useState({ events: [], sources: {}, intelligence: {}, policies: {} });
			var workspace = state[0];
			var setWorkspace = state[1];
			var tabState = window.wp.element.useState('overview');
			var activeTab = tabState[0];
			var setActiveTab = tabState[1];
			var queryState = window.wp.element.useState({ search: '', level: '', source: '', event_type: '' });
			var query = queryState[0];
			var setQuery = queryState[1];
			var loadingState = window.wp.element.useState(true);
			var loading = loadingState[0];
			var setLoading = loadingState[1];
			var errorState = window.wp.element.useState('');
			var error = errorState[0];
			var setError = errorState[1];
			var detailState = window.wp.element.useState(null);
			var detail = detailState[0];
			var setDetail = detailState[1];
			var settingsDraftState = window.wp.element.useState(null);
			var settingsDraft = settingsDraftState[0];
			var setSettingsDraft = settingsDraftState[1];
			var settingsBusyState = window.wp.element.useState(false);
			var settingsBusy = settingsBusyState[0];
			var setSettingsBusy = settingsBusyState[1];
			var settingsMessageState = window.wp.element.useState('');
			var settingsMessage = settingsMessageState[0];
			var setSettingsMessage = settingsMessageState[1];
			function applyWorkspace(data) {
				setWorkspace({
					events: Array.isArray(data.events) ? data.events : [],
					sources: data.sources || {},
					intelligence: data.intelligence || {},
					policies: data.policies || {}
				});
				setSettingsDraft(function(current){ return current || data.policies || {}; });
			}
			function refresh() {
				setLoading(true);
				setError('');
				if (logWorkspaceEndpoint) {
					window.wp.apiFetch({ path: logWorkspaceEndpoint + '?limit=200' }).then(function(data){
						applyWorkspace(data);
					}).catch(function(err){ setError((err && err.message) || 'Operational logs could not be loaded.'); }).finally(function(){ setLoading(false); });
					return;
				}
				window.wp.apiFetch({ path: logsEndpoint + (logsEndpoint.indexOf('?') === -1 ? '?' : '&') + 'limit=200' }).then(function(data){
					var next = data.events || data.incidents || [];
					setWorkspace({ events: next.map(function(item,index){ return Object.assign({
						id: item.event_uuid || item.fingerprint || String(index),
						level: item.level || item.severity || 'info',
						source: item.source || item.actor_type || 'gateway',
						event_type: item.event_type || item.action || item.code || 'event',
						summary: item.summary || item.message || item.action || 'No summary.'
					}, item); }), sources: {}, intelligence: {}, policies: {} });
				}).catch(function(err){ setError((err && err.message) || 'Logs could not be loaded.'); }).finally(function(){ setLoading(false); });
			}
			window.wp.element.useEffect(function(){
				refresh();
				var LiveData = window.MdsAdminLiveData;
				if (!LiveData || !logWorkspaceEndpoint) { return undefined; }
				var subscription = LiveData.subscribe('diagnostics-log-workspace', {
					path: logWorkspaceEndpoint + '?limit=200',
					intervalMs: Number(workspace.policies.refresh_seconds || 30) * 1000,
					visibleOnly: true,
					onlineOnly: true,
					refreshOnVisible: true,
					immediate: false,
					getRevision: function(data){ return data && data.generated_at; }
				}, {
					onData: function(data){ applyWorkspace(data); setLoading(false); },
					onError: function(err){ setError((err && err.message) || 'Operational logs could not be refreshed.'); }
				});
				return function(){ subscription.unsubscribe(); };
			}, [logWorkspaceEndpoint, workspace.policies.refresh_seconds]);
			var items = (workspace.events || []).map(function(item,index){
				return Object.assign({ id: item.id || String(index), level: item.severity || item.level || 'info' }, item);
			});
			var tabs = [
				{ id: 'overview', label: 'Overview' },
				{ id: 'audit', label: 'Audit' },
				{ id: 'commands', label: 'Commands' },
				{ id: 'incidents', label: 'Incidents' },
				{ id: 'metrics', label: 'Metrics' },
				{ id: 'collection', label: 'Collection' },
				{ id: 'curation', label: 'Curation' },
				{ id: 'releases', label: 'Releases' },
				{ id: 'transport', label: 'Transport' },
				{ id: 'settings', label: 'Settings' }
			];
			var sourceOptions = Array.from(new Set(items.map(function(item){ return item.source || ''; }).filter(Boolean))).sort();
			var typeOptions = Array.from(new Set(items.map(function(item){ return item.event_type || item.code || ''; }).filter(Boolean))).sort();
			var activeItems = items.filter(function(item){
				if (activeTab === 'overview' || activeTab === 'settings') { return true; }
				if (activeTab === 'collection') { return item.source === 'collection'; }
				if (activeTab === 'curation') { return item.source === 'curation' || item.family === 'curation'; }
				if (activeTab === 'releases') { return item.family === 'releases'; }
				if (activeTab === 'transport') { return item.family === 'transport'; }
				return item.source === activeTab;
			});
			var filtered = activeItems.filter(function(item){
				var term = String(query.search || '').toLowerCase();
				var haystack = JSON.stringify([item.summary, item.message, item.code, item.event_type, item.source, item.context, item.node_id]).toLowerCase();
				return (!query.level || (item.level || '').toLowerCase() === query.level) &&
					(!query.source || item.source === query.source) &&
					(!query.event_type || (item.event_type || item.code) === query.event_type) &&
					(!term || haystack.indexOf(term) !== -1);
			});
			function dateValue(value) {
				if (!value) { return '—'; }
				var time = typeof value === 'number' ? value * 1000 : value;
				var date = new Date(time);
				return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
			}
			var intelligence = workspace.intelligence || {};
			function renderOverview() {
				var recent = intelligence.recent_activity || items.slice(0, 20);
				var sourceCounts = workspace.sources || {};
				var healthStatus = intelligence.health_status || 'attention';
				return el('div', null,
					el('div', { className: 'mds-diagnostics-overview-hero is-' + healthStatus },
						el('div', null,
							el('span', { className: 'mds-diagnostics-label' }, 'Overall log health'),
							el('strong', null, String(intelligence.health_score === undefined ? '—' : intelligence.health_score) + (intelligence.health_score === undefined ? '' : '%')),
							el('p', null, healthStatus === 'healthy' ? 'Operational logging is healthy. Continue monitoring for regressions.' : healthStatus === 'critical' ? 'Immediate investigation is recommended.' : 'Operational issues require review.')
						),
						el('div', { className: 'mds-diagnostics-health-sources' },
							Object.keys(sourceCounts).map(function(source){
								return el('span', { key: source, className: 'mds-diagnostics-level-badge' }, source + ': ' + sourceCounts[source]);
							})
						)
					),
					el('div', { className: 'mds-diagnostics-intelligence-summary' },
						el('div', { className: 'mds-diagnostics-intelligence-stat' }, el('span', null, 'Events in 24h'), el('strong', null, String(intelligence.events_24h || 0)), el('small', null, String(intelligence.event_count || 0) + ' in current window')),
						el('div', { className: 'mds-diagnostics-intelligence-stat' }, el('span', null, 'Action Items'), el('strong', null, String(intelligence.open_items || 0)), el('small', null, 'Open, failed, or blocked work')),
						el('div', { className: 'mds-diagnostics-intelligence-stat' }, el('span', null, 'Critical / Error'), el('strong', null, String(intelligence.critical_items || 0)), el('small', null, 'Requires investigation')),
						el('div', { className: 'mds-diagnostics-intelligence-stat' }, el('span', null, 'Warnings'), el('strong', null, String(intelligence.warning_items || 0)), el('small', null, 'Potential regressions'))
					),
					el('section', { className: 'mds-diagnostics-overview-section' },
						el('div', { className: 'mds-diagnostics-section-heading' }, el('h3', null, 'Action Items'), el('span', null, 'Prioritized from operational state, not log volume')),
						el('div', { className: 'mds-diagnostics-action-list' },
							(intelligence.action_items || []).length
								? (intelligence.action_items || []).map(function(item){
									return el('article', { key: item.id, className: 'mds-diagnostics-action-item' },
										el('div', null,
											el('strong', null, item.title),
											el('p', null, item.action),
											el('code', null, item.count + ' matching event(s)')
										),
										el('button', { type: 'button', className: 'button button-secondary', onClick: function(){ setActiveTab(item.source); } }, 'Review ' + item.source)
									);
								})
								: el('p', { className: 'mds-diagnostics-empty-ok' }, 'No actionable failures or blocked work in the current window.')
						)
					),
					el('div', { className: 'mds-diagnostics-intelligence-columns' },
						el('section', null,
							el('h3', null, 'Recent Activity'),
							el('div', { className: 'mds-diagnostics-activity-list' },
								recent.map(function(item,index){
									return el('article', { key: item.id || index, className: 'mds-diagnostics-activity' },
										el('span', { className: 'mds-diagnostics-level-badge is-' + (item.severity || 'info') }, item.severity || 'info'),
										el('div', null,
											el('strong', null, item.summary || item.event_type),
											el('p', null, [item.source, item.status, dateValue(item.occurred_at)].filter(Boolean).join(' · '))
										)
									);
								})
							)
						),
						el('section', null,
							el('h3', null, 'Correlated Problems'),
							el('div', { className: 'mds-diagnostics-problem-list' },
								(intelligence.clusters || []).length ? (intelligence.clusters || []).map(function(cluster){
									return el('article', { key: cluster.id, className: 'mds-diagnostics-problem' },
										el('h4', null, cluster.title || 'Operational pattern'),
										el('div', { className: 'mds-diagnostics-problem-meta' },
											el('span', { className: 'mds-diagnostics-level-badge is-' + (cluster.severity || 'info') }, cluster.severity || 'info'),
											el('span', null, String(cluster.occurrences || 0) + ' occurrence(s)'),
											el('span', null, (cluster.sources || []).join(', ') || 'unknown source'),
											cluster.node_id ? el('code', null, cluster.node_id) : null
										)
									);
								}) : el('p', { className: 'description' }, 'No correlated problems in the current bounded window.')
							)
						),
						el('section', null,
							el('h3', null, 'Recommended Actions'),
							el('div', { className: 'mds-diagnostics-recommendation-list' },
								(intelligence.recommendations || []).map(function(rec,index){
									return el('article', { key: index, className: 'mds-diagnostics-recommendation' },
										el('h4', null, rec.title),
										el('p', null, rec.detail),
										el('span', { className: 'mds-diagnostics-level-badge' }, rec.level || 'observe')
									);
								})
							)
						)
					)
				);
			}
			function renderSettings() {
				var policies = settingsDraft || workspace.policies || {};
				var retention = policies.retention || {};
				var SelectControl = window.wp.components.SelectControl;
				var ToggleControl = window.wp.components.ToggleControl;
				var TextControl = window.wp.components.TextControl;
				function update(key,value) {
					setSettingsDraft(Object.assign({}, policies, { [key]: value }));
				}
				function updateRetention(source,value) {
					setSettingsDraft(Object.assign({}, policies, { retention: Object.assign({}, retention, { [source]: Number(value) }) }));
				}
				function save() {
					setSettingsBusy(true);
					setSettingsMessage('');
					window.wp.apiFetch({ path: logWorkspaceEndpoint + '/settings', method: 'POST', data: policies }).then(function(result){
						setSettingsDraft(result.settings || policies);
						setSettingsMessage('Operational log settings saved.');
						return refresh();
					}).catch(function(err){ setSettingsMessage((err && err.message) || 'Settings could not be saved.'); }).finally(function(){ setSettingsBusy(false); });
				}
				return el('div', { className: 'mds-diagnostics-settings' },
					el('section', { className: 'mds-diagnostics-settings-section' },
						el('h3', null, 'Analysis & Recovery'),
						el('div', { className: 'mds-diagnostics-settings-grid' },
							el(SelectControl, { label: 'AI assistance', value: policies.ai_mode || 'advisory', options: [{label:'Off',value:'off'},{label:'Advisory only',value:'advisory'}], onChange: function(value){ update('ai_mode',value); }, help: 'AI may explain and rank evidence. It cannot authorize mutations.' }),
							el(SelectControl, { label: 'Self-healing mode', value: policies.healing_mode || 'disabled', options: [{label:'Disabled',value:'disabled'},{label:'Approval required',value:'approval'},{label:'Automatic safe allowlist',value:'automatic_safe'}], onChange: function(value){ update('healing_mode',value); }, help: 'No automatic remediation runs until a future policy allowlist is configured.' }),
							el(ToggleControl, { label: 'Redact site names in overview summaries', checked: !!policies.redact_site_names, onChange: function(value){ update('redact_site_names',value); } }),
							el(SelectControl, { label: 'Automatic refresh', value: String(policies.refresh_seconds || 30), options: [{label:'15 seconds',value:'15'},{label:'30 seconds',value:'30'},{label:'60 seconds',value:'60'},{label:'2 minutes',value:'120'},{label:'5 minutes',value:'300'}], onChange: function(value){ update('refresh_seconds',Number(value)); }, help: 'Uses the shared live-data broker and pauses while the browser tab is hidden or offline.' })
						)
					),
					el('section', { className: 'mds-diagnostics-settings-section' },
						el('h3', null, 'Alert Thresholds'),
						el('div', { className: 'mds-diagnostics-settings-grid' },
							el(TextControl, { type: 'number', label: 'Command failure rate (%)', value: String(policies.command_failure_pct || 20), onChange: function(value){ update('command_failure_pct',Number(value)); } }),
							el(TextControl, { type: 'number', label: 'Stuck command age (minutes)', value: String(policies.stuck_command_minutes || 120), onChange: function(value){ update('stuck_command_minutes',Number(value)); } }),
							el(TextControl, { type: 'number', label: 'Queue backlog age (minutes)', value: String(policies.queue_backlog_minutes || 15), onChange: function(value){ update('queue_backlog_minutes',Number(value)); } })
						)
					),
					el('section', { className: 'mds-diagnostics-settings-section' },
						el('h3', null, 'Per-Log Retention'),
						el('div', { className: 'mds-diagnostics-settings-grid' },
							['audit','commands','incidents','metrics','collection','curation','releases','transport'].map(function(source){
								return el(SelectControl, { key: source, label: source.charAt(0).toUpperCase()+source.slice(1), value: String(retention[source] === undefined ? 365 : retention[source]), options: [{label:'Keep until purged',value:'0'},{label:'30 days',value:'30'},{label:'90 days',value:'90'},{label:'365 days',value:'365'}], onChange: function(value){ updateRetention(source,value); } });
							})
						)
					),
					(window.MdsAdminUi && window.MdsAdminUi.ActionBar)
						? el(window.MdsAdminUi.ActionBar, { placement: 'saveBar', actions: [{id:'save',label:settingsBusy?'Saving…':'Save Settings',intent:'primary',loading:settingsBusy,disabled:settingsBusy,onClick:save}] })
						: el('button', { type:'button', className:'button button-primary', disabled:settingsBusy, onClick:save }, settingsBusy?'Saving…':'Save Settings'),
					settingsMessage ? el('p', { className:'description', role:'status' }, settingsMessage) : null
				);
			}
			function renderLogActions(item, refresh, setDetail) {
				var ActionBar = window.MdsAdminUi && window.MdsAdminUi.ActionBar;
				var StudioIcon = window.MdsAdminUi && window.MdsAdminUi.StudioIcon;
				var supportBase = logWorkspaceEndpoint ? logWorkspaceEndpoint.replace(/\/log-workspace$/, '') : '';
				var actions = [
					{ id: 'inspect', label: 'Inspect log record', intent: 'quiet', icon: StudioIcon ? el(StudioIcon, { name: 'search', size: 14 }) : '⌕', onClick: function(){ setDetail(item); } },
					item.id ? { id: 'copy-id', label: 'Copy record ID', intent: 'quiet', icon: StudioIcon ? el(StudioIcon, { name: 'links', size: 14 }) : '⧉', onClick: function(){ copyDiagnosticsText(String(item.id)); } } : null,
					item.correlation_id ? { id: 'copy-correlation', label: 'Copy correlation ID', intent: 'quiet', icon: StudioIcon ? el(StudioIcon, { name: 'transfer', size: 14 }) : '⧉', onClick: function(){ copyDiagnosticsText(String(item.correlation_id)); } } : null,
					item.source === 'incidents' && item.id && item.node_id && supportBase
						? { id: 'bundle', label: 'Generate support bundle', intent: 'secondary', icon: StudioIcon ? el(StudioIcon, { name: 'pod', size: 14 }) : '↓', onClick: function(){
							window.wp.apiFetch({ path: supportBase + '/incidents/' + encodeURIComponent(item.id) + '/bundle', method: 'POST', data: {} }).then(function(result){
								status.textContent = (result && result.message) || 'Incident diagnostic bundle requested.';
								refresh();
							}).catch(function(error){ status.textContent = (error && error.message) || 'Incident diagnostic bundle could not be requested.'; });
						} }
						: null,
					item.source === 'audit' && item.rollbackable && item.record_id && supportBase
						? { id: 'rollback', label: 'Rollback audit event', intent: 'secondary', icon: StudioIcon ? el(StudioIcon, { name: 'history', size: 14 }) : '↶', onClick: function(){
							if (!window.confirm('Rollback this audited state change?')) { return; }
							window.wp.apiFetch({ path: supportBase + '/audit/' + encodeURIComponent(item.record_id) + '/rollback', method: 'POST', data: {} }).then(function(){
								status.textContent = 'Audit rollback requested.';
								refresh();
							}).catch(function(error){ status.textContent = (error && error.message) || 'Audit rollback could not be requested.'; });
						} }
						: null,
					item.source === 'commands' && item.replayable && item.node_id && item.id && toolkitCore === 'cloud-gateway'
						? { id: 'replay', label: 'Replay dead-letter command', intent: 'secondary', icon: StudioIcon ? el(StudioIcon, { name: 'sync', size: 14 }) : '↻', onClick: function(){
							window.wp.apiFetch({ path: '/mds-gw/v1/admin/remote-support/nodes/' + encodeURIComponent(item.node_id) + '/commands/' + encodeURIComponent(item.id) + '/replay', method: 'POST', data: {} }).then(function(){
								status.textContent = 'Dead-letter command replayed.';
								refresh();
							}).catch(function(error){ status.textContent = (error && error.message) || 'Command could not be replayed.'; });
						} }
						: null
				].filter(Boolean);
				if (ActionBar) {
					return el(ActionBar, {
						placement: 'tableRow',
						display: 'icon',
						density: 'condensed',
						label: 'Log record actions',
						actions: actions
					});
				}
				return actions.map(function(action){ return el('button', { key: action.id, type: 'button', className: 'button button-small', title: action.label, 'aria-label': action.label, onClick: action.onClick }, action.icon); });
			}
			return el('div', { className: 'mds-diagnostics-log-collection' },
				detail ? el('section', { className: 'mds-diagnostics-log-detail' },
					el(window.MdsAdminUi && window.MdsAdminUi.ActionBar ? window.MdsAdminUi.ActionBar : 'div', window.MdsAdminUi && window.MdsAdminUi.ActionBar
						? {
							placement: 'toolbar',
							actions: [
								{ id: 'back', label: 'Back to log results', intent: 'quiet', icon: window.MdsAdminUi.StudioIcon ? el(window.MdsAdminUi.StudioIcon, { name: 'history', size: 14 }) : '←', onClick: function(){ setDetail(null); } }
							]
						}
						: { className: 'mds-diagnostics-compare-controls' },
						!(window.MdsAdminUi && window.MdsAdminUi.ActionBar) ? el('button', { type: 'button', className: 'button button-secondary', onClick: function(){ setDetail(null); } }, '← Back to log results') : null
					),
					el('h3', null, 'Log Detail'),
					el('pre', { className: 'mds-cg-code-block' }, JSON.stringify(detail, null, 2))
				) : null,
				!detail && el('div', { className: 'mds-diagnostics-log-results' },
				el('nav', { className: 'mds-diagnostics-workspace-tabs', 'aria-label': 'Diagnostic log views' },
					tabs.map(function(tab){
						return el('button', {
							key: tab.id,
							type: 'button',
							className: activeTab === tab.id ? 'is-active' : '',
							'aria-current': activeTab === tab.id ? 'page' : undefined,
							onClick: function(){ setActiveTab(tab.id); }
						}, tab.label);
					})
				),
				error ? el('div', { className: 'notice notice-error inline' }, el('p', null, error)) : null,
				activeTab === 'overview' ? renderOverview() :
				activeTab === 'settings' ? renderSettings() :
				el(CollectionView, {
					collectionId: 'diagnostics-logs',
					ariaLabel: activeTab + ' diagnostic events',
					items: filtered,
					fields: [
						{ id: 'occurred_at', label: 'Time', render: function(props){ return dateValue(props.item.occurred_at || props.item.created_at || props.item.last_seen); }, getValue: function(item){ return dateValue(item.occurred_at || item.created_at || item.last_seen); } },
						{ id: 'level', label: 'Level', getValue: function(item){ return String(item.level || 'info').toUpperCase(); } },
						{ id: 'source', label: 'Source', getValue: function(item){ return item.source || 'wordpress-php'; } },
						{ id: 'event_type', label: 'Event', getValue: function(item){ return item.event_type || item.code || 'event'; } },
						{ id: 'summary', label: 'Summary', getValue: function(item){ return item.summary || item.message || 'No summary.'; } },
						{ id: 'actions', label: 'Actions', render: function(props){ return renderLogActions(props.item, refresh, setDetail); } }
					],
					search: { id: 'search', label: 'Search logs', placeholder: 'Message, event, source, or detail…' },
					filters: [
						{ id: 'level', label: 'Level', options: [{label:'All levels',value:''},{label:'Critical',value:'critical'},{label:'Error',value:'error'},{label:'Warning',value:'warning'},{label:'Info',value:'info'},{label:'Debug',value:'debug'}] },
						{ id: 'source', label: 'Source', options: [{label:'All sources',value:''}].concat(sourceOptions.map(function(value){ return {label:value,value:value}; })) },
						{ id: 'event_type', label: 'Event type', options: [{label:'All event types',value:''}].concat(typeOptions.map(function(value){ return {label:value,value:value}; })) }
					],
					query: query,
					onQueryChange: setQuery,
					loading: loading,
					toolbar: null,
					emptyState: el('p', { className: 'description' }, 'No operational events match this view and filter set.')
				})
				)
			);
		}
		if (window.wp.element.createRoot) {
			var root = window.wp.element.createRoot(host);
			logRoot = root;
			root.render(el(LogsCollection));
		} else {
			logRoot = host;
			window.wp.element.render(el(LogsCollection), host);
		}
	}
	function closeLogsModal(resetOpenState) {
		if (logRoot && typeof logRoot.unmount === 'function') { logRoot.unmount(); }
		logRoot = null;
		if (logModalRoot && typeof logModalRoot.unmount === 'function') { logModalRoot.unmount(); }
		logModalRoot = null;
		if (logModalHost) { logModalHost.remove(); }
		logModalHost = null;
		if (resetOpenState !== false) {
			window.setTimeout(function(){ logsModalOpen = false; }, 0);
		}
	}
	function openLogsModal() {
		if ((!logsEndpoint && !logWorkspaceEndpoint) || !window.wp || !window.wp.element || !window.wp.components) { return; }
		closeLogsModal(false);
		logsModalOpen = true;
		var el = window.wp.element.createElement;
		var StudioModalShell = window.MdsAdminUi && window.MdsAdminUi.StudioModalShell;
		var mounted = false;
		logModalHost = document.createElement('div');
		logModalHost.className = 'mds-diagnostics-log-modal-host';
		document.body.appendChild(logModalHost);
		function LogsModal() {
			return el(StudioModalShell, {
				isOpen: true,
				title: 'Log Viewer',
				recordTitle: 'Operational Logs',
				onClose: closeLogsModal,
				iconSvg: window.mdsAdminBrand && (window.mdsAdminBrand.compact_icon_svg || window.mdsAdminBrand.icon_svg || ''),
				iconUrl: window.mdsAdminBrand && (window.mdsAdminBrand.compact_icon_url || window.mdsAdminBrand.icon_url || ''),
				footerLeft: 'Bounded operational log projection with source retention',
				footerRight: 'Log Viewer'
			}, el('div', {
				className: 'mds-diagnostics-log-modal-body',
				ref: function(node) {
					if (node && !mounted) {
						mounted = true;
						window.setTimeout(function(){ mountLogCollection(node); }, 0);
					}
				}
			}));
		}
		if (window.wp.element.createRoot) {
			logModalRoot = window.wp.element.createRoot(logModalHost);
			logModalRoot.render(el(LogsModal));
		} else {
			window.wp.element.render(el(LogsModal), logModalHost);
			logModalRoot = logModalHost;
		}
	}
	var openLogsButton = panel.querySelector('[data-mds-diagnostics-open-logs]');
	if (openLogsButton) { openLogsButton.addEventListener('click', openLogsModal); }
	function addRow(group, row) {
		var item = document.createElement('div');
		item.className = 'mds-diagnostics-compare-row' + (row.tone ? ' is-' + row.tone : '');
		var label = document.createElement('span');
		label.textContent = row.label || '';
		var value = document.createElement('strong');
		value.textContent = row.value ? String(row.value) : '—';
		item.appendChild(label);
		item.appendChild(value);
		if (row.detail) {
			var detail = document.createElement('code');
			detail.style.gridColumn = '1 / -1';
			detail.textContent = row.detail;
			item.appendChild(detail);
		}
		group.appendChild(item);
	}
	function renderCompare(data) {
		var host = document.getElementById('mds-diagnostics-compare-results');
		host.textContent = '';
		[
			{ title: 'Current layers', rows: data.layers || [] },
			{ title: 'WooCommerce products', rows: data.woocommerce || [] },
			{ title: 'Spoke snapshots', rows: data.spokes || [] }
		].forEach(function(section){
			if (!section.rows.length) { return; }
			var group = document.createElement('section');
			group.className = 'mds-diagnostics-compare-group';
			var title = document.createElement('h3');
			title.textContent = section.title;
			group.appendChild(title);
			section.rows.forEach(function(row){ addRow(group, row); });
			host.appendChild(group);
		});
		if (data.spoke_limit && data.spoke_limit.truncated) {
			var spokeLimit = document.createElement('div');
			spokeLimit.className = 'notice notice-warning inline';
			spokeLimit.textContent = 'Compared the first ' + data.spoke_limit.inspected + ' Spokes. Refine the fleet or compare additional sites individually to avoid a long-running request.';
			host.appendChild(spokeLimit);
		}
		var auditHost = document.getElementById('mds-diagnostics-meta-audit');
		auditHost.textContent = '';
		if (data.meta_audit) {
			var audit = data.meta_audit;
			var auditTitle = document.createElement('h3');
			auditTitle.textContent = 'Release Post Meta Inventory';
			auditHost.appendChild(auditTitle);
			var summary = document.createElement('div');
			summary.className = 'mds-diagnostics-meta-summary';
			summary.textContent = audit.key_count + ' keys · ' + audit.mapped_count + ' mapped · ' + audit.orphan_count + ' potential orphans · ' + audit.duplicate_rows + ' duplicate rows · ' + audit.total_bytes + ' bytes';
			auditHost.appendChild(summary);
			var table = document.createElement('table');
			table.className = 'mds-diagnostics-meta-table';
			table.innerHTML = '<thead><tr><th>Meta key</th><th>Class</th><th>Rows</th><th>Bytes</th></tr></thead>';
			var tbody = document.createElement('tbody');
			(audit.rows || []).forEach(function(row){
				var tr = document.createElement('tr');
				if (row.count > 1 || row.bytes >= 10000 || row.classification === 'potential-orphan') { tr.className = 'is-warning'; }
				[row.key, row.classification, row.count, row.bytes].forEach(function(value){
					var td = document.createElement('td');
					td.textContent = String(value);
					tr.appendChild(td);
				});
				tbody.appendChild(tr);
			});
			table.appendChild(tbody);
			auditHost.appendChild(table);
		}
	}
	function compare(includeSpokes) {
		var releaseId = parseInt(document.getElementById('mds-diagnostics-release-id').value, 10) || 0;
		var status = document.getElementById('mds-diagnostics-compare-status');
		if (!releaseId || !endpoint || !window.wp || !window.wp.apiFetch) {
			status.textContent = 'Enter a valid Release ID.';
			return;
		}
		status.textContent = includeSpokes ? 'Comparing signed Spoke snapshots…' : 'Comparing current values…';
		var params = new URLSearchParams();
		var last = window.mdsDiagnosticsLastRequest || null;
		if (last && last.postId === releaseId && last.distributor) { params.set('incoming_value', last.distributor); }
		if (includeSpokes) { params.set('include_spokes', '1'); }
		window.wp.apiFetch({ path: endpoint + releaseId + (params.toString() ? '?' + params.toString() : '') })
			.then(function(data){ renderCompare(data); status.textContent = 'Comparison complete. ' + ((last && last.distributor) ? 'Catalog Lookup request captured for this page.' : 'No Catalog Lookup request captured; reload after applying a field.'); })
			.catch(function(error){ status.textContent = (error && error.message) || 'Comparison failed.'; });
	}
	var compareButton = document.getElementById('mds-diagnostics-compare');
	var compareSpokesButton = document.getElementById('mds-diagnostics-compare-spokes');
	if (compareButton) { compareButton.addEventListener('click', function(){ compare(false); }); }
	if (compareSpokesButton) { compareSpokesButton.addEventListener('click', function(){ compare(true); }); }
	document.addEventListener('keydown', function(event){
		if (panel.hidden) { return; }
		if (event.key === 'Escape') { closePanel(); }
	});
})();
JS;
		}
	}
}
