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

		public const VERSION             = '2.32.0';
		public const STYLE_HANDLE        = 'mds-admin-ui-css';
		public const SCRIPT_HANDLE       = 'mds-admin-ui-js';
		public const TRANSPORT_HANDLE    = 'mds-admin-transport-js';
		public const ENTITLEMENTS_HANDLE = 'mds-entitlements-js';
		public const DIAGNOSTICS_HANDLE  = 'mds-diagnostics-js';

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
		 * @return bool True if assets were enqueued.
		 */
		public static function enqueue(): bool {
			if ( '' === self::$best_url || '' === self::$best_path ) {
				return false;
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

			$js_file = self::$best_path . 'mds-admin-ui.js';
			if ( file_exists( $js_file ) ) {
				wp_enqueue_script(
					self::SCRIPT_HANDLE,
					self::$best_url . 'mds-admin-ui.js',
					$ui_deps,
					self::$best_version . '.' . (string) filemtime( $js_file ),
					true
				);

				$diag_file = self::$best_path . 'mds-diagnostics.js';
				if ( file_exists( $diag_file ) ) {
					wp_enqueue_script(
						self::DIAGNOSTICS_HANDLE,
						self::$best_url . 'mds-diagnostics.js',
						array( self::SCRIPT_HANDLE, 'wp-api-fetch' ),
						self::$best_version . '.' . (string) filemtime( $diag_file ),
						true
					);
				}

				$brand   = apply_filters(
					'mds_admin_brand_config',
					array(
						'name'              => 'Musty Dungeon Studios',
						'menu_label'        => 'MDS Backstage',
						'logo_url'          => '',
						'footer_text'       => '',
						'hide_mds_branding' => false,
						'is_whitelabel'     => false,
					)
				);
				$encoded = wp_json_encode( is_array( $brand ) ? $brand : array(), JSON_INVALID_UTF8_SUBSTITUTE );
				wp_add_inline_script(
					self::SCRIPT_HANDLE,
					'window.mdsAdminBrand = ' . ( is_string( $encoded ) ? $encoded : '{}' ) . ';',
					'before'
				);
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
