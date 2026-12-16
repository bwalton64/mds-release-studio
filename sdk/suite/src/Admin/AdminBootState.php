<?php
/**
 * Permission-scoped browser boot-state contract.
 *
 * @package MDS\SuiteSdk\Admin
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Admin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Builds bounded initial-state payloads for MDS admin screens.
 */
final class AdminBootState {

	private const SCHEMA_VERSION = 1;
	private const MAX_BYTES      = 262144;

	/**
	 * Build a versioned admin screen payload.
	 *
	 * @param string               $screen Screen identifier.
	 * @param array<string, mixed> $resources Seeded resources.
	 * @param array<string, mixed> $commands Command metadata.
	 * @param array<string, mixed> $meta Additional safe metadata.
	 * @return array<string, mixed>
	 * @throws \InvalidArgumentException When payload limits are exceeded.
	 */
	public static function build( string $screen, array $resources = array(), array $commands = array(), array $meta = array() ): array {
		$payload = array(
			'schema_version' => self::SCHEMA_VERSION,
			'screen'         => (string) preg_replace( '/[^a-z0-9_.:-]/', '', strtolower( $screen ) ),
			'generated_at'   => time(),
			'resources'      => $resources,
			'commands'       => $commands,
			'meta'           => $meta,
		);
		$encoded = wp_json_encode( $payload, JSON_INVALID_UTF8_SUBSTITUTE );
		if ( ! is_string( $encoded ) || strlen( $encoded ) > self::MAX_BYTES ) {
			throw new \InvalidArgumentException( 'MDS admin boot state exceeds its safe payload limit.' );
		}
		return $payload;
	}

	/**
	 * Add a boot-state assignment before an enqueued script executes.
	 *
	 * @param string               $handle  Script handle.
	 * @param string               $global_name JavaScript global name.
	 * @param array<string, mixed> $payload Boot-state payload.
	 * @return bool
	 */
	public static function inline( string $handle, string $global_name, array $payload ): bool {
		$global_name = preg_replace( '/[^A-Za-z0-9_$]/', '', $global_name );
		$encoded     = wp_json_encode(
			$payload,
			JSON_INVALID_UTF8_SUBSTITUTE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
		);
		if ( '' === $global_name || ! is_string( $encoded ) ) {
			return false;
		}
		return wp_add_inline_script( $handle, 'window.' . $global_name . ' = ' . $encoded . ';', 'before' );
	}

	/**
	 * Build one resource descriptor.
	 *
	 * @param mixed              $data Safe resource data.
	 * @param array<int, string> $tags Invalidation tags.
	 * @param string             $owner Owning plugin/domain.
	 * @param string             $freshness Freshness classification.
	 * @return array<string, mixed>
	 */
	public static function resource( $data, array $tags = array(), string $owner = '', string $freshness = 'local' ): array {
		return array(
			'data'       => $data,
			'tags'       => array_values( array_filter( array_map( 'sanitize_key', $tags ) ) ),
			'owner'      => sanitize_key( $owner ),
			'freshness'  => sanitize_key( $freshness ),
			'fetched_at' => time(),
		);
	}
}
