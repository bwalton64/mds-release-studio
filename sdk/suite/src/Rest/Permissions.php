<?php
/**
 * Reusable WordPress REST capability predicates.
 *
 * @package MDS\SuiteSdk\Rest
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Rest;

defined( 'ABSPATH' ) || exit;

/**
 * Provides stateless capability combinations; object checks remain domain-owned.
 */
final class Permissions {

	/**
	 * Require one capability.
	 *
	 * @param string $capability Capability.
	 * @return bool
	 */
	public static function can( string $capability ): bool {
		return current_user_can( $capability );
	}

	/**
	 * Require any listed capability.
	 *
	 * @param array<int, string> $capabilities Capabilities.
	 * @return bool
	 */
	public static function any( array $capabilities ): bool {
		foreach ( $capabilities as $capability ) {
			if ( current_user_can( $capability ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Require all listed capabilities.
	 *
	 * @param array<int, string> $capabilities Capabilities.
	 * @return bool
	 */
	public static function all( array $capabilities ): bool {
		foreach ( $capabilities as $capability ) {
			if ( ! current_user_can( $capability ) ) {
				return false;
			}
		}
		return ! empty( $capabilities );
	}
}
