<?php
/**
 * Canonical Release / Artist Entity Resolver for the MDS Unified Suite.
 *
 * `mds-release-studio` canonically stores `artist_id` on `release` posts as the
 * Artist's `_mds_artist_uuid` string, while legacy/imported records may contain a
 * numeric post ID or an array wrapper. This helper resolves all three safely.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.1.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Catalog;

use WP_Post;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Safe cross-plugin resolver for Release <-> Artist entity relationships.
 *
 * @since 1.1.0
 */
final class EntityResolver {

	/**
	 * Resolve the Artist post ID linked to a Release post.
	 *
	 * Handles:
	 * 1. Canonical `_mds_artist_uuid` string stored in `artist_id` / `related_artist`.
	 * 2. Legacy numeric Artist post ID (verified `post_type === 'artist'`).
	 * 3. Legacy single-element array wrappers.
	 *
	 * @param int $release_id Release post ID.
	 * @return int Artist post ID, or 0 if unresolved.
	 */
	public static function resolve_artist_id_for_release( int $release_id ): int {
		if ( $release_id <= 0 || ! function_exists( 'get_post_meta' ) ) {
			return 0;
		}

		$raw = get_post_meta( $release_id, 'artist_id', true );
		if ( empty( $raw ) ) {
			$raw = get_post_meta( $release_id, 'related_artist', true );
		}
		if ( is_array( $raw ) ) {
			$raw = reset( $raw );
		}
		if ( ! is_scalar( $raw ) ) {
			return 0;
		}

		$val = trim( (string) $raw );
		if ( '' === $val ) {
			return 0;
		}

		// 1. Numeric artist post ID check (only accept if strictly digits and post_type === 'artist').
		if ( ctype_digit( $val ) ) {
			$id   = (int) $val;
			$post = $id > 0 ? get_post( $id ) : null;
			if ( $post instanceof WP_Post && 'artist' === $post->post_type ) {
				return $id;
			}
		}

		// 2. Canonical UUID lookup via `_mds_artist_uuid`.
		$matches = get_posts(
			array(
				'post_type'              => 'artist',
				'post_status'            => 'any',
				'posts_per_page'         => 1,
				'fields'                 => 'ids',
				'no_found_rows'          => true,
				'update_post_term_cache' => false,
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Canonical UUID is a bounded unique lookup.
				'meta_query'             => array(
					array(
						'key'   => '_mds_artist_uuid',
						'value' => $val,
					),
				),
			)
		);

		return ! empty( $matches ) ? (int) $matches[0] : 0;
	}

	/**
	 * Resolve the display name of the Artist linked to a Release post.
	 *
	 * @param int $release_id Release post ID.
	 * @return string Decoded artist name, or empty string.
	 */
	public static function resolve_artist_name_for_release( int $release_id ): string {
		$artist_id = self::resolve_artist_id_for_release( $release_id );
		if ( $artist_id > 0 ) {
			$post = get_post( $artist_id );
			if ( $post instanceof WP_Post && '' !== $post->post_title ) {
				return html_entity_decode( (string) $post->post_title, ENT_QUOTES, 'UTF-8' );
			}
		}

		$fallback = get_post_meta( $release_id, 'artist_name', true );
		if ( is_scalar( $fallback ) && '' !== trim( (string) $fallback ) ) {
			return html_entity_decode( trim( (string) $fallback ), ENT_QUOTES, 'UTF-8' );
		}

		return '';
	}

	/**
	 * Return the canonical `_mds_artist_uuid` string for an Artist post ID (if set).
	 *
	 * @param int $artist_id Artist post ID.
	 * @return string
	 */
	public static function resolve_artist_uuid( int $artist_id ): string {
		if ( $artist_id <= 0 || ! function_exists( 'get_post_meta' ) ) {
			return '';
		}
		$uuid = get_post_meta( $artist_id, '_mds_artist_uuid', true );
		return is_scalar( $uuid ) ? trim( (string) $uuid ) : '';
	}
}
