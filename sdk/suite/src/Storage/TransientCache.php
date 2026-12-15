<?php
/**
 * Native WordPress transient cache helper.
 *
 * @package MDS\SuiteSdk\Storage
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Storage;

defined( 'ABSPATH' ) || exit;

/**
 * Builds bounded cache keys and selects site or network transient storage.
 */
final class TransientCache {

	/**
	 * Read one transient.
	 *
	 * @param string $scope Scope/prefix.
	 * @param string $key Key.
	 * @param bool   $network_wide Network scope.
	 * @return mixed
	 */
	public static function get( string $scope, string $key, bool $network_wide = false ) {
		$name = self::key( $scope, $key );
		return $network_wide ? get_site_transient( $name ) : get_transient( $name );
	}

	/**
	 * Store one transient.
	 *
	 * @param string $scope Scope/prefix.
	 * @param string $key Key.
	 * @param mixed  $value Value.
	 * @param int    $expiration Lifetime seconds.
	 * @param bool   $network_wide Network scope.
	 * @return bool
	 */
	public static function set( string $scope, string $key, $value, int $expiration, bool $network_wide = false ): bool {
		$name = self::key( $scope, $key );
		return $network_wide
			? set_site_transient( $name, $value, max( 1, $expiration ) )
			: set_transient( $name, $value, max( 1, $expiration ) );
	}

	/**
	 * Delete one transient.
	 *
	 * @param string $scope Scope/prefix.
	 * @param string $key Key.
	 * @param bool   $network_wide Network scope.
	 * @return bool
	 */
	public static function delete( string $scope, string $key, bool $network_wide = false ): bool {
		$name = self::key( $scope, $key );
		return $network_wide ? delete_site_transient( $name ) : delete_transient( $name );
	}

	/**
	 * Build a locale-aware, bounded transient name.
	 *
	 * @param string $scope Scope/prefix.
	 * @param string $key Key.
	 * @return string
	 */
	public static function key( string $scope, string $key ): string {
		$prefix = sanitize_key( $scope );
		$locale = sanitize_key( function_exists( 'determine_locale' ) ? determine_locale() : 'default' );
		$digest = md5( $key . '|' . $locale );
		return substr( $prefix . '_' . $locale . '_' . $digest, 0, 172 );
	}
}
