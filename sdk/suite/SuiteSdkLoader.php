<?php
/**
 * MDS Suite SDK — Highest-Version-Wins Shared Loader (`sdk/suite/`).
 *
 * Every MDS plugin bundles `sdk/suite/` (or loads it directly from `packages/mds-suite-sdk/` in Dev).
 * At runtime, `SuiteSdkLoader` tracks every registered copy and autoloads `MDS\SuiteSdk\*` classes
 * strictly from the single highest SemVer copy installed on the site.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.0.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\SuiteSdkLoader', false ) ) {

	/**
	 * Highest-version-wins PSR-4 loader for `MDS\SuiteSdk\*`.
	 *
	 * @since 1.0.0
	 */
	final class SuiteSdkLoader {

		public const VERSION = '1.12.0';

		/**
		 * Highest registered SemVer string.
		 *
		 * @var string
		 */
		private static string $best_version = '';

		/**
		 * Absolute path (trailing slash) to the `src/` directory of the highest copy.
		 *
		 * @var string
		 */
		private static string $best_src_path = '';

		/**
		 * Absolute active SDK base path.
		 *
		 * @var string
		 */
		private static string $best_base_path = '';
		/**
		 * Public active SDK base URL.
		 *
		 * @var string
		 */
		private static string $best_base_url = '';

		/**
		 * Whether the SPL autoloader has been registered.
		 *
		 * @var bool
		 */
		private static bool $autoloader_registered = false;

		/**
		 * Register a bundled copy of `mds-suite-sdk`. Keeps the highest SemVer path.
		 *
		 * @param string $version  SemVer string of this copy (e.g. `1.0.0`).
		 * @param string $base_dir Absolute path to the SDK root directory containing `src/`.
		 * @param string $base_url Public URL ending at the SDK root.
		 * @return void
		 */
		public static function register( string $version, string $base_dir, string $base_url = '' ): void {
			$src_dir = rtrim( str_replace( '\\', '/', $base_dir ), '/' ) . '/src/';
			if ( '' === self::$best_version || version_compare( $version, self::$best_version, '>' ) ) {
				self::$best_version   = $version;
				self::$best_src_path  = $src_dir;
				self::$best_base_path = rtrim( str_replace( '\\', '/', $base_dir ), '/' ) . '/';
				self::$best_base_url  = '' !== $base_url ? trailingslashit( $base_url ) : '';
			}

			if ( ! self::$autoloader_registered ) {
				self::$autoloader_registered = true;
				spl_autoload_register( array( self::class, 'autoload' ) );
			}
		}

		/**
		 * Returns the active winning SDK version.
		 *
		 * @return string
		 */
		public static function active_version(): string {
			return self::$best_version;
		}

		/**
		 * Associate a public URL with the active SDK copy.
		 *
		 * @param string $base_url Public URL ending at the SDK root.
		 * @return void
		 */
		public static function register_asset_url( string $base_url ): void {
			$url = trailingslashit( $base_url );
			if ( '' !== $url ) {
				self::$best_base_url = $url;
			}
		}

		/**
		 * Resolve an active SDK asset URL.
		 *
		 * @param string $relative Relative asset path.
		 * @return string
		 */
		public static function asset_url( string $relative ): string {
			$relative = ltrim( str_replace( '\\', '/', $relative ), '/' );
			return '' !== self::$best_base_url && '' !== $relative ? self::$best_base_url . $relative : '';
		}

		/**
		 * Resolve an active SDK asset path.
		 *
		 * @param string $relative Relative asset path.
		 * @return string
		 */
		public static function asset_path( string $relative ): string {
			$relative = ltrim( str_replace( '\\', '/', $relative ), '/' );
			return '' !== self::$best_base_path && '' !== $relative ? self::$best_base_path . $relative : '';
		}

		/**
		 * PSR-4 autoloader resolving `MDS\SuiteSdk\*` from the winning SDK path.
		 *
		 * @param string $class_name Fully-qualified class name.
		 * @return void
		 */
		public static function autoload( string $class_name ): void {
			$prefix = 'MDS\\SuiteSdk\\';
			$length = strlen( $prefix );
			if ( 0 !== strncmp( $class_name, $prefix, $length ) ) {
				return;
			}

			if ( '' === self::$best_src_path ) {
				return;
			}

			$relative = substr( $class_name, $length );
			$file     = self::$best_src_path . str_replace( '\\', '/', $relative ) . '.php';
			if ( file_exists( $file ) ) {
				require_once $file;
			}
		}
	}
}
