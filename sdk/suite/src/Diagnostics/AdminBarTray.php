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
			$enabled = self::is_enabled();

			$wp_admin_bar->add_node(
				array(
					'id'     => 'mds-diagnostics-tray',
					'title'  => '<span class="ab-icon dashicons-search" aria-hidden="true"></span><span class="ab-label">' . esc_html__( 'Diagnostics', 'mds-backstage' ) . '</span>',
					'href'   => '#mds-diagnostics-panel',
					'parent' => 'top-secondary',
					'meta'   => array(
						'title' => esc_attr__( 'Open MDS Diagnostics', 'mds-backstage' ),
						'class' => $enabled ? '' : 'mds-diagnostics-launcher-hidden',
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
			?>
			<aside id="mds-diagnostics-panel" class="mds-diagnostics-tray" role="region" aria-labelledby="mds-diagnostics-title" data-ssot-endpoint="<?php echo esc_attr( (string) ( self::$config['ssot_endpoint'] ?? '' ) ); ?>" data-logs-endpoint="<?php echo esc_attr( (string) ( self::$config['logs_endpoint'] ?? '' ) ); ?>" data-tools-endpoint="<?php echo esc_attr( (string) ( self::$config['tools_endpoint'] ?? '' ) ); ?>" data-status-endpoint="<?php echo esc_attr( (string) ( self::$config['status_endpoint'] ?? '' ) ); ?>" data-enabled="<?php echo self::is_enabled() ? '1' : '0'; ?>" hidden>
				<header class="mds-diagnostics-header">
					<div>
						<p class="mds-diagnostics-eyebrow"><?php esc_html_e( 'MDS Suite', 'mds-backstage' ); ?></p>
						<h2 id="mds-diagnostics-title"><?php esc_html_e( 'Diagnostics', 'mds-backstage' ); ?></h2>
					</div>
					<button type="button" class="mds-diagnostics-close" aria-label="<?php esc_attr_e( 'Close Diagnostics', 'mds-backstage' ); ?>">&times;</button>
				</header>
				<nav class="mds-diagnostics-tabs" aria-label="<?php esc_attr_e( 'Diagnostics sections', 'mds-backstage' ); ?>">
					<button type="button" class="is-active" data-mds-diagnostics-tab="tools" aria-current="page"><?php esc_html_e( 'Tools', 'mds-backstage' ); ?></button>
					<button type="button" data-mds-diagnostics-tab="logs" <?php disabled( empty( self::$config['logs_endpoint'] ) ); ?>><?php esc_html_e( 'Logs', 'mds-backstage' ); ?></button>
					<button type="button" data-mds-diagnostics-tab="ssot" <?php disabled( empty( self::$config['ssot_endpoint'] ) ); ?>><?php esc_html_e( 'SSOT Compare', 'mds-backstage' ); ?></button>
					<button type="button" data-mds-diagnostics-tab="about"><?php esc_html_e( 'About', 'mds-backstage' ); ?></button>
				</nav>
				<div class="mds-diagnostics-body" data-mds-diagnostics-pane="tools">
					<p class="mds-diagnostics-intro"><?php esc_html_e( 'Run bounded connectivity, synchronization, and repair checks without leaving the current admin page.', 'mds-backstage' ); ?></p>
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
				</div>
				<div class="mds-diagnostics-body" data-mds-diagnostics-pane="logs" hidden>
					<p class="mds-diagnostics-intro"><?php esc_html_e( 'Recent bounded MDS and WordPress/PHP events. Secrets and request payloads are removed before display.', 'mds-backstage' ); ?></p>
					<div id="mds-diagnostics-log-collection"></div>
				</div>
				<div class="mds-diagnostics-body" data-mds-diagnostics-pane="ssot" hidden>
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
		 * Return scoped tray styles.
		 *
		 * @return string
		 */
		private static function styles(): string {
			return <<<'CSS'
#wpadminbar #wp-admin-bar-mds-diagnostics-tray > .ab-item{display:flex!important;align-items:center;gap:3px}
#wpadminbar #wp-admin-bar-mds-diagnostics-tray.mds-diagnostics-launcher-hidden{display:none!important}
.mds-diagnostics-tray{position:fixed;top:40px;right:12px;width:min(520px,calc(100vw - 24px));max-height:calc(100vh - 52px);z-index:99999;background:#f0f0f1;color:#1d2327;border:1px solid #8c8f94;border-radius:4px;box-shadow:0 8px 28px rgba(0,0,0,.25);overflow:auto;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.mds-diagnostics-header{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:18px 20px;background:#1d2327;color:#fff;border-bottom:1px solid #3c434a}
.mds-diagnostics-header h2{margin:0;color:#fff;font-size:22px;line-height:1.2}
.mds-diagnostics-eyebrow{margin:0 0 3px;color:#c3c4c7;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.mds-diagnostics-close{border:0;background:transparent;color:#fff;font-size:30px;line-height:1;cursor:pointer}
.mds-diagnostics-tabs{display:flex;gap:4px;padding:10px 16px;background:#fff;border-bottom:1px solid #dcdcde;overflow:auto}
.mds-diagnostics-tabs button{flex:0 0 auto;border:0;border-radius:999px;padding:7px 11px;background:#f6f7f7;color:#3c434a;font-weight:600;cursor:pointer}
.mds-diagnostics-tabs button.is-active{background:#2271b1;color:#fff}
.mds-diagnostics-tabs button:disabled{opacity:.55;cursor:not-allowed}
.mds-diagnostics-body{padding:18px 20px 28px}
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
.mds-diagnostics-tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}
.mds-diagnostics-tool{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:13px;background:#fff;border:1px solid #dcdcde;border-left:4px solid #2271b1;border-radius:6px}
.mds-diagnostics-tool.is-danger{border-left-color:#b32d2e}
.mds-diagnostics-tool h3{margin:0;font-size:14px}
.mds-diagnostics-tool p{flex:1;margin:0;color:#50575e;font-size:12px}
.mds-diagnostics-tool .button{margin-top:4px}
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
	var toolsEndpoint = panel.dataset.toolsEndpoint || '';
	var statusEndpoint = panel.dataset.statusEndpoint || '';
	var toolkitEnabled = panel.dataset.enabled === '1';
	var logRoot = null;
	var toolsLoaded = false;
	function openPanel(event) {
		if (event) { event.preventDefault(); }
		if (!toolkitEnabled) { refreshToolkitAvailability(); return; }
		if (!panel.hidden) { closePanel(); return; }
		lastFocus = document.activeElement;
		panel.hidden = false;
		launcher.setAttribute('aria-expanded', 'true');
		panel.querySelector('.mds-diagnostics-close').focus();
		loadTools();
	}
	function closePanel() {
		panel.hidden = true;
		launcher.setAttribute('aria-expanded', 'false');
		if (lastFocus && typeof lastFocus.focus === 'function') { lastFocus.focus(); }
	}
	launcher.setAttribute('aria-controls', 'mds-diagnostics-panel');
	launcher.setAttribute('aria-expanded', 'false');
	launcher.setAttribute('aria-haspopup', 'true');
	launcher.addEventListener('click', openPanel);
	panel.querySelector('.mds-diagnostics-close').addEventListener('click', closePanel);
	document.addEventListener('click', function(event){
		if (panel.hidden || panel.contains(event.target) || launcher.contains(event.target)) { return; }
		closePanel();
	});
	panel.querySelectorAll('[data-mds-diagnostics-tab]').forEach(function(button){
		button.addEventListener('click', function(){
			var target = button.dataset.mdsDiagnosticsTab;
			panel.querySelectorAll('[data-mds-diagnostics-tab]').forEach(function(tab){
				tab.classList.toggle('is-active', tab === button);
				if (tab === button) { tab.setAttribute('aria-current', 'page'); }
				else { tab.removeAttribute('aria-current'); }
			});
			function refreshToolkitAvailability() {
				if (!statusEndpoint || !window.wp || !window.wp.apiFetch) { return; }
				window.wp.apiFetch({ path: statusEndpoint }).then(function(data){
					var policy = data.policy || data;
					toolkitEnabled = !!(policy.active || policy.enabled);
					var launcherNode = document.getElementById('wp-admin-bar-mds-diagnostics-tray');
					if (launcherNode) { launcherNode.classList.toggle('mds-diagnostics-launcher-hidden', !toolkitEnabled); }
					if (!toolkitEnabled && !panel.hidden) { closePanel(); }
				}).catch(function(){});
			}
			window.setInterval(refreshToolkitAvailability, 10000);
			refreshToolkitAvailability();
			panel.querySelectorAll('[data-mds-diagnostics-pane]').forEach(function(pane){
				pane.hidden = pane.dataset.mdsDiagnosticsPane !== target;
			});
			if (target === 'tools') { loadTools(); }
			if (target === 'logs') { mountLogCollection(); }
		});
	});
	function loadTools() {
		var host = document.getElementById('mds-diagnostics-tools');
		var status = document.getElementById('mds-diagnostics-tools-status');
		if (!host || !status || toolsLoaded || !toolsEndpoint || !window.wp || !window.wp.apiFetch) {
			return;
		}
		toolsLoaded = true;
		status.textContent = 'Loading available tools…';
		window.wp.apiFetch({ path: toolsEndpoint }).then(function(data){
			host.textContent = '';
			(data.tools || []).forEach(function(tool){
				var card = document.createElement('article');
				card.className = 'mds-diagnostics-tool' + (tool.dangerous ? ' is-danger' : '');
				var title = document.createElement('h3');
				title.textContent = tool.title || tool.id;
				var description = document.createElement('p');
				description.textContent = tool.description || '';
				var button = document.createElement('button');
				button.type = 'button';
				button.className = 'button ' + (tool.dangerous ? 'button-secondary' : 'button-primary');
				button.textContent = tool.label || 'Run';
				button.addEventListener('click', function(){
					if (tool.confirm && ! window.confirm(tool.confirm)) { return; }
					button.disabled = true;
					status.textContent = 'Running ' + title.textContent + '…';
					window.wp.apiFetch({ path: toolsEndpoint, method: 'POST', data: { action: tool.id } }).then(function(result){
						status.textContent = (result.message || title.textContent + ' completed.');
					}).catch(function(error){
						status.textContent = (error && error.message) || title.textContent + ' failed.';
					}).finally(function(){ button.disabled = false; });
				});
				card.appendChild(title);
				card.appendChild(description);
				card.appendChild(button);
				host.appendChild(card);
			});
			status.textContent = host.children.length ? 'Select a tool to run a bounded check or repair.' : 'No tools are available for this site role.';
		}).catch(function(error){
			toolsLoaded = false;
			status.textContent = (error && error.message) || 'Diagnostic tools could not be loaded.';
		});
	}
	function mountLogCollection() {
		var host = document.getElementById('mds-diagnostics-log-collection');
		if (!host || logRoot || !logsEndpoint || !window.wp || !window.wp.element || !window.wp.apiFetch) { return; }
		var CollectionView = window.MdsAdminUi && window.MdsAdminUi.CollectionView;
		if (!CollectionView) {
			host.textContent = 'The shared CollectionView is unavailable. Reload or update the MDS Admin UI SDK.';
			return;
		}
		var el = window.wp.element.createElement;
		function LogsCollection() {
			var state = window.wp.element.useState([]);
			var items = state[0];
			var setItems = state[1];
			var queryState = window.wp.element.useState({ search: '', level: 'error', source: '', event_type: '' });
			var query = queryState[0];
			var setQuery = queryState[1];
			var loadingState = window.wp.element.useState(true);
			var loading = loadingState[0];
			var setLoading = loadingState[1];
			var errorState = window.wp.element.useState('');
			var error = errorState[0];
			var setError = errorState[1];
			function refresh() {
				setLoading(true);
				setError('');
				window.wp.apiFetch({ path: logsEndpoint + (logsEndpoint.indexOf('?') === -1 ? '?' : '&') + 'limit=200' }).then(function(data){
					var next = data.events || data.incidents || [];
					setItems(next.map(function(item,index){ return Object.assign({
						id: item.event_uuid || item.fingerprint || String(index),
						level: item.level || item.severity || 'info',
						source: item.source || item.actor_type || 'gateway',
						event_type: item.event_type || item.action || item.code || 'event',
						summary: item.summary || item.message || item.action || 'No summary.'
					}, item); }));
				}).catch(function(err){ setError((err && err.message) || 'Logs could not be loaded.'); }).finally(function(){ setLoading(false); });
			}
			window.wp.element.useEffect(function(){ refresh(); }, []);
			var sourceOptions = Array.from(new Set(items.map(function(item){ return item.source || ''; }).filter(Boolean))).sort();
			var typeOptions = Array.from(new Set(items.map(function(item){ return item.event_type || item.code || ''; }).filter(Boolean))).sort();
			var filtered = items.filter(function(item){
				var term = String(query.search || '').toLowerCase();
				var haystack = JSON.stringify([item.summary, item.message, item.code, item.event_type, item.source, item.context]).toLowerCase();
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
			return el('div', { className: 'mds-diagnostics-log-collection' },
				el('div', { className: 'mds-diagnostics-compare-controls' },
					el('button', { type: 'button', className: 'button button-primary', disabled: loading, onClick: refresh }, loading ? 'Loading…' : 'Refresh Logs')
				),
				error ? el('div', { className: 'notice notice-error inline' }, el('p', null, error)) : null,
				el(CollectionView, {
					collectionId: 'diagnostics-logs',
					ariaLabel: 'Diagnostic logs',
					items: filtered,
					fields: [
						{ id: 'occurred_at', label: 'Time', render: function(props){ return dateValue(props.item.occurred_at || props.item.created_at || props.item.last_seen); }, getValue: function(item){ return dateValue(item.occurred_at || item.created_at || item.last_seen); } },
						{ id: 'level', label: 'Level', getValue: function(item){ return String(item.level || 'info').toUpperCase(); } },
						{ id: 'source', label: 'Source', getValue: function(item){ return item.source || 'wordpress-php'; } },
						{ id: 'event_type', label: 'Event', getValue: function(item){ return item.event_type || item.code || 'event'; } },
						{ id: 'summary', label: 'Summary', getValue: function(item){ return item.summary || item.message || 'No summary.'; } }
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
					emptyState: el('p', { className: 'description' }, query.level === 'error' ? 'No error logs match the active filters.' : 'No logs match the active filters.')
				})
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
