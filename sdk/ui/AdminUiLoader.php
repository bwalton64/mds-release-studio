<?php
/**
 * MDS Backstage — Version-Coordinated Shared Admin UI Loader (`sdk/ui/`).
 *
 * 100% WordPress.org-pristine (zero licensing or phone-home code).
 * Every MDS plugin bundles `sdk/ui/` so it works 100% standalone; at runtime,
 * `AdminUiLoader` tracks every registered copy and enqueues ONLY the single
 * highest version installed on the site.
 *
 * @package   MDS\AdminUi
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 */

declare(strict_types=1);

namespace MDS\AdminUi;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\AdminUiLoader', false ) ) {

	/**
	 * Highest-version-wins singleton asset loader for `mds-admin-ui`.
	 *
	 * @since 1.0.0
	 */
	final class AdminUiLoader {

		public const VERSION             = '2.46.0';
		public const STYLE_HANDLE        = 'mds-admin-ui-css';
		public const SCRIPT_HANDLE       = 'mds-admin-ui-js';
		public const DESIGN_STYLE_HANDLE = 'mds-design-studio-css';
		public const DESIGN_HANDLE       = 'mds-design-studio-js';
		public const TRANSPORT_HANDLE    = 'mds-admin-transport-js';
		public const LIVE_DATA_HANDLE    = 'mds-admin-live-data-js';
		public const ENTITLEMENTS_HANDLE = 'mds-entitlements-js';

		/**
		 * Highest registered version string.
		 *
		 * @var string
		 */
		private static string $best_version = '';

		/**
		 * Base URL (trailing slash) of the highest registered `sdk/ui/` copy.
		 *
		 * @var string
		 */
		private static string $best_url = '';

		/**
		 * Absolute directory path (trailing slash) of the highest registered `sdk/ui/` copy.
		 *
		 * @var string
		 */
		private static string $best_path = '';

		/**
		 * Registers a plugin's bundled `sdk/ui/` copy. Keeps whichever copy has the highest SemVer.
		 *
		 * @param string $version SemVer of this bundled copy (e.g. `1.0.0`).
		 * @param string $url     Public URL to the `sdk/ui/` directory.
		 * @param string $path    Filesystem path to the `sdk/ui/` directory.
		 * @return void
		 */
		public static function register( string $version, string $url, string $path ): void {
			if ( '' === self::$best_version || version_compare( $version, self::$best_version, '>' ) ) {
				self::$best_version = $version;
				self::$best_url     = trailingslashit( $url );
				self::$best_path    = trailingslashit( $path );
			}
		}

		/**
		 * Enqueues the highest registered version of `mds-admin-ui.css` and `mds-admin-ui.js`.
		 *
		 * @param string $context Product appearance context.
		 * @return bool True if assets were enqueued.
		 */
		public static function enqueue( string $context = 'backstage' ): bool {
			if ( '' === self::$best_url || '' === self::$best_path ) {
				return false;
			}
			$context = sanitize_key( $context );
			if ( ! in_array( $context, array( 'backstage', 'gateway' ), true ) ) {
				$context = 'backstage';
			}

			$css_file = self::$best_path . 'mds-admin-ui.css';
			if ( file_exists( $css_file ) ) {
				wp_enqueue_style(
					self::STYLE_HANDLE,
					self::$best_url . 'mds-admin-ui.css',
					array( 'wp-components' ),
					self::$best_version . '.' . (string) filemtime( $css_file )
				);
			}
			$design_css_file = self::$best_path . 'mds-design-studio.css';
			if ( file_exists( $design_css_file ) ) {
				wp_enqueue_style(
					self::DESIGN_STYLE_HANDLE,
					self::$best_url . 'mds-design-studio.css',
					array( self::STYLE_HANDLE ),
					self::$best_version . '.' . (string) filemtime( $design_css_file )
				);
			}

			$ent_file = self::$best_path . 'mds-entitlements.js';
			$ui_deps  = array( 'wp-element', 'wp-components', 'wp-i18n', 'wp-a11y', 'jquery-ui-sortable' );
			if ( file_exists( $ent_file ) ) {
				wp_enqueue_script(
					self::ENTITLEMENTS_HANDLE,
					self::$best_url . 'mds-entitlements.js',
					array( 'wp-data' ),
					self::$best_version . '.' . (string) filemtime( $ent_file ),
					true
				);
				$ui_deps[] = self::ENTITLEMENTS_HANDLE;
			}

			if ( self::enqueue_transport() ) {
				$ui_deps[] = self::TRANSPORT_HANDLE;
			}

			$live_data_file = self::$best_path . 'mds-admin-live-data.js';
			if ( file_exists( $live_data_file ) ) {
				$live_data_deps = self::enqueue_transport()
					? array( self::TRANSPORT_HANDLE, 'wp-api-fetch' )
					: array( 'wp-api-fetch' );
				wp_enqueue_script(
					self::LIVE_DATA_HANDLE,
					self::$best_url . 'mds-admin-live-data.js',
					$live_data_deps,
					self::$best_version . '.' . (string) filemtime( $live_data_file ),
					true
				);
				$ui_deps[] = self::LIVE_DATA_HANDLE;
			}

			$js_file = self::$best_path . 'mds-admin-ui.js';
			if ( file_exists( $js_file ) ) {
				if ( function_exists( 'wp_enqueue_media' ) ) {
					wp_enqueue_media();
				}
				wp_enqueue_script(
					self::SCRIPT_HANDLE,
					self::$best_url . 'mds-admin-ui.js',
					$ui_deps,
					self::$best_version . '.' . (string) filemtime( $js_file ),
					true
				);

				$plugin_url      = trailingslashit(
					(string) preg_replace(
						'#/(?:sdk/ui)/?$#',
						'',
						untrailingslashit( self::$best_url )
					)
				);
				$plugin_path     = trailingslashit(
					dirname( dirname( untrailingslashit( self::$best_path ) ) )
				);
				$brand_icon_url  = file_exists( $plugin_path . 'assets/icon.svg' )
					? $plugin_url . 'assets/icon.svg'
					: '';
				$default_brand   = array(
					'name'               => 'Musty Dungeon Studios',
					'brand_name'         => 'Musty Dungeon Studios',
					'product_name'       => 'gateway' === $context ? 'Cloud Gateway' : 'Backstage',
					'menu_label'         => 'gateway' === $context ? 'Cloud Gateway' : 'Backstage',
					'logo_url'           => $brand_icon_url,
					'header_logo_url'    => '',
					'compact_icon_url'   => $brand_icon_url,
					'inverse_logo_url'   => $brand_icon_url,
					'footer_text'        => '',
					'support_url'        => '',
					'vendor_attribution' => 'mds',
					'hide_mds_branding'  => false,
					'header_bg'          => '#1d2327',
					'header_text'        => '#ffffff',
					'accent_color'       => '#2271b1',
					'accent_hover'       => '#135e96',
					'surface_bg'         => '#ffffff',
					'border_color'       => '#dcdcde',
					'border_radius'      => '6px',
					'preset_id'          => 'mds-classic',
					'is_whitelabel'      => false,
					'context'            => $context,
				);
				$brand           = apply_filters(
					'mds_admin_brand_config',
					$default_brand,
					$context
				);
				$encoded         = wp_json_encode( is_array( $brand ) ? $brand : array(), JSON_INVALID_UTF8_SUBSTITUTE );
				$navigation_file = self::$best_path . 'NavigationRegistry.php';
				if ( is_readable( $navigation_file ) ) {
					require_once $navigation_file;
				}
				$navigation = class_exists( NavigationRegistry::class )
					? NavigationRegistry::all()
					: array();
				wp_add_inline_script(
					self::SCRIPT_HANDLE,
					'window.mdsAppearanceContext = ' . wp_json_encode( $context ) . '; window.mdsAdminBrand = ' . ( is_string( $encoded ) ? $encoded : '{}' ) . '; window.mdsAdminNavigation = ' . wp_json_encode( $navigation ) . ';',
					'before'
				);
				$token_map = array(
					'--mds-admin-header-bg'    => $brand['header_bg'] ?? $default_brand['header_bg'],
					'--mds-admin-header-text'  => $brand['header_text'] ?? $default_brand['header_text'],
					'--mds-admin-accent'       => $brand['accent_color'] ?? $default_brand['accent_color'],
					'--mds-admin-accent-hover' => $brand['accent_hover'] ?? $default_brand['accent_hover'],
					'--mds-admin-surface'      => $brand['surface_bg'] ?? $default_brand['surface_bg'],
					'--mds-admin-border'       => $brand['border_color'] ?? $default_brand['border_color'],
					'--mds-admin-radius'       => $brand['border_radius'] ?? $default_brand['border_radius'],
					'--mds-ui-header-bg'       => $brand['header_bg'] ?? $default_brand['header_bg'],
					'--mds-ui-header-text'     => $brand['header_text'] ?? $default_brand['header_text'],
					'--mds-ui-accent'          => $brand['accent_color'] ?? $default_brand['accent_color'],
					'--mds-ui-accent-hover'    => $brand['accent_hover'] ?? $default_brand['accent_hover'],
					'--mds-ui-surface'         => $brand['surface_bg'] ?? $default_brand['surface_bg'],
					'--mds-ui-border'          => $brand['border_color'] ?? $default_brand['border_color'],
					'--mds-ui-radius'          => $brand['border_radius'] ?? $default_brand['border_radius'],
				);
				$tokens    = '';
				foreach ( $token_map as $name => $value ) {
					$tokens .= $name . ':' . esc_attr( (string) $value ) . ';';
				}
				wp_add_inline_style(
					self::STYLE_HANDLE,
					'[data-mds-ui-context="' . esc_attr( $context ) . '"]{' . $tokens . '}'
				);
				$design_js_file = self::$best_path . 'mds-design-studio.js';
				if ( file_exists( $design_js_file ) ) {
					wp_enqueue_script(
						self::DESIGN_HANDLE,
						self::$best_url . 'mds-design-studio.js',
						array( self::SCRIPT_HANDLE, 'wp-mediaelement' ),
						self::$best_version . '.' . (string) filemtime( $design_js_file ),
						true
					);
				}
				$broker_mode = class_exists( '\MDS\SystemManager\Plugin' ) && method_exists( '\MDS\SystemManager\Plugin', 'get_booted_mode' )
					? \MDS\SystemManager\Plugin::get_booted_mode()
					: '';
				$ai_route    = array(
					'enabled'     => 'hub' === $broker_mode,
					'apiBase'     => '/mds-system-manager/v1/ai',
					'settingsUrl' => 'options-general.php?page=mds-system-manager&tab=ai',
				);
				$ai_encoded  = wp_json_encode( $ai_route, JSON_INVALID_UTF8_SUBSTITUTE );
				wp_add_inline_script(
					self::SCRIPT_HANDLE,
					'window.mdsAiRouteConfig = ' . ( is_string( $ai_encoded ) ? $ai_encoded : '{"enabled":false}' ) . ';',
					'before'
				);
				$registry_file = self::$best_path . 'ScreenMetaRegistry.php';
				if ( file_exists( $registry_file ) ) {
					require_once $registry_file;
					if ( class_exists( __NAMESPACE__ . '\ScreenMetaRegistry' ) ) {
						ScreenMetaRegistry::init();
					}
				}
			}

			return true;
		}

		/**
		 * Detect or enqueue Font Awesome using an explicit product policy.
		 *
		 * @param mixed               $source Product-owned source setting.
		 * @param array<string,mixed> $args   Optional CDN overrides.
		 * @return array{configured:string,source:string,provider:array|null,enqueued:bool}
		 */
		public static function enqueue_font_awesome( mixed $source = 'none', array $args = array() ): array {
			$file = self::$best_path . 'FontAwesome.php';
			if ( ! is_readable( $file ) ) {
				return array(
					'configured' => 'none',
					'source'     => 'none',
					'provider'   => null,
					'enqueued'   => false,
				);
			}
			require_once $file;
			return FontAwesome::enqueue( $source, $args );
		}

		/**
		 * Return Font Awesome provider and resolution status without enqueuing.
		 *
		 * @param mixed $source Product-owned source setting.
		 * @return array{configured:string,source:string,provider:array|null}
		 */
		public static function font_awesome_status( mixed $source = 'none' ): array {
			$file = self::$best_path . 'FontAwesome.php';
			if ( ! is_readable( $file ) ) {
				return array(
					'configured' => 'none',
					'source'     => 'none',
					'provider'   => null,
				);
			}
			require_once $file;
			return FontAwesome::resolve( $source );
		}

		/**
		 * Enqueue the transport without loading presentation components.
		 *
		 * @return bool
		 */
		public static function enqueue_transport(): bool {
			if ( '' === self::$best_url || '' === self::$best_path ) {
				return false;
			}
			$transport_file = self::$best_path . 'mds-admin-transport.js';
			if ( ! file_exists( $transport_file ) ) {
				return false;
			}
			wp_enqueue_script(
				self::TRANSPORT_HANDLE,
				self::$best_url . 'mds-admin-transport.js',
				array( 'wp-api-fetch' ),
				self::$best_version . '.' . (string) filemtime( $transport_file ),
				true
			);
			return true;
		}

		/**
		 * Returns the active winning version string (useful for diagnostics).
		 *
		 * @return string
		 */
		public static function active_version(): string {
			return self::$best_version;
		}
	}
}
