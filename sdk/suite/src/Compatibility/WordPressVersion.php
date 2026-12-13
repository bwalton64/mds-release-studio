<?php
/**
 * WordPress runtime compatibility and feature-detection helpers.
 *
 * @package MDS\SuiteSdk
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Compatibility;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Centralizes feature detection that varies between supported WordPress lanes.
 */
final class WordPressVersion {

	/**
	 * WordPress release that introduced the expanded Abilities contract.
	 *
	 * @var string
	 */
	public const ABILITIES_REQUIRED_CAPABILITIES = '7.2';

	/**
	 * Returns the active WordPress version.
	 *
	 * @return string WordPress SemVer-like version.
	 */
	public static function current(): string {
		global $wp_version;

		$version = is_string( $wp_version ?? null ) ? trim( (string) $wp_version ) : '';
		if ( '' !== $version ) {
			return $version;
		}

		return function_exists( 'get_bloginfo' ) ? (string) get_bloginfo( 'version' ) : '0.0.0';
	}

	/**
	 * Tests the active WordPress version.
	 *
	 * @param string $minimum Minimum version.
	 * @return bool Whether the active version satisfies the minimum.
	 */
	public static function at_least( string $minimum ): bool {
		return version_compare( self::current(), $minimum, '>=' );
	}

	/**
	 * Whether WordPress 7.2 is active.
	 *
	 * @return bool True on WordPress 7.2 or newer.
	 */
	public static function supports_wp_72(): bool {
		return self::at_least( '7.2' );
	}

	/**
	 * Whether native Entity Fields/Actions registration is available.
	 *
	 * @return bool True when the runtime exposes the registration API.
	 */
	public static function supports_entity_fields(): bool {
		return function_exists( 'wp_register_entity_fields' );
	}

	/**
	 * Whether the expanded Abilities capability declaration is supported.
	 *
	 * @return bool True on the WordPress 7.2 contract lane.
	 */
	public static function supports_required_abilities(): bool {
		return self::at_least( self::ABILITIES_REQUIRED_CAPABILITIES );
	}

	/**
	 * Shapes ability arguments without removing the 7.0-compatible permission callback.
	 *
	 * @param array<string, mixed> $args              Ability registration arguments.
	 * @param string[]             $required_capabilities Primitive capabilities.
	 * @return array<string, mixed> Normalized registration arguments.
	 */
	public static function prepare_ability_args( array $args, array $required_capabilities = array() ): array {
		if ( array() === $required_capabilities && isset( $args['capability'] ) && is_string( $args['capability'] ) ) {
			$required_capabilities = array( $args['capability'] );
		}

		if ( ! self::supports_required_abilities() ) {
			unset( $args['required_capabilities'] );
			return $args;
		}

		$capabilities = array_values(
			array_filter(
				array_map(
					static fn( $capability ): string => sanitize_key( (string) $capability ),
					$required_capabilities
				),
				static fn( string $capability ): bool => '' !== $capability
			)
		);

		if ( array() !== $capabilities ) {
			$args['required_capabilities'] = $capabilities;
		}

		return $args;
	}

	/**
	 * Registers an Ability while preserving cross-version argument compatibility.
	 *
	 * @param string               $name                 Fully-qualified Ability name.
	 * @param array<string, mixed> $args                 Registration arguments.
	 * @param string[]             $required_capabilities Primitive capabilities for WordPress 7.2+.
	 * @return bool Whether registration was attempted successfully.
	 */
	public static function register_ability( string $name, array $args, array $required_capabilities = array() ): bool {
		if ( ! function_exists( 'wp_register_ability' ) ) {
			return false;
		}

		$result = wp_register_ability(
			$name,
			self::prepare_ability_args( $args, $required_capabilities )
		);

		return true !== $result && false !== $result ? true : (bool) $result;
	}

	/**
	 * Returns a stable runtime lane for frontend compatibility tests.
	 *
	 * @return array{WordPress:string,wordpress_72:bool,entity_fields:bool,required_abilities:bool}
	 */
	public static function runtime_summary(): array {
		return array(
			'wordpress'          => self::current(),
			'wordpress_72'       => self::supports_wp_72(),
			'entity_fields'      => self::supports_entity_fields(),
			'required_abilities' => self::supports_required_abilities(),
		);
	}
}
