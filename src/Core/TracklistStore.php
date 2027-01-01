<?php
/**
 * Free Core manual Tracklist & basic identifier storage (`_mds_rs_tracklist`).
 *
 * Transparently falls back to legacy `_mds_md_tracklist` when present so existing
 * sites migrate with zero data loss. Extensions (e.g. MDS Metadata Pro) can filter
 * `mds_rs_sanitize_track_row` to preserve extended fields like `iswc` and `splits`.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages canonical manual tracklist metadata for Release posts.
 *
 * @since 2.2.0
 */
final class TracklistStore {

	/**
	 * Primary Core meta key for structured tracklists.
	 *
	 * @var string
	 */
	public const META_TRACKLIST = '_mds_rs_tracklist';

	/**
	 * Legacy companion meta key checked on read for zero-downtime migration.
	 *
	 * @var string
	 */
	public const LEGACY_META_TRACKLIST = '_mds_md_tracklist';

	/**
	 * Normalizes an ISO 3901 ISRC to 12 uppercase alphanumeric characters.
	 *
	 * @param string $isrc Raw ISRC string.
	 * @return string
	 */
	public static function normalize_isrc( string $isrc ): string {
		return strtoupper( preg_replace( '/[^A-Za-z0-9]/', '', trim( $isrc ) ) ?? '' );
	}

	/**
	 * Validates ISO 3901 ISRC structure (`CCXXXYYNNNNN`).
	 *
	 * @param string $isrc Raw or normalized ISRC.
	 * @return bool
	 */
	public static function is_valid_isrc( string $isrc ): bool {
		$clean = self::normalize_isrc( $isrc );
		return 1 === preg_match( '/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/', $clean );
	}

	/**
	 * Normalizes an ISO 15707 ISWC to canonical `T-NNN.NNN.NNN-C` when 10 digits follow `T`.
	 *
	 * @param string $iswc Raw ISWC string.
	 * @return string
	 */
	public static function normalize_iswc( string $iswc ): string {
		$raw = strtoupper( trim( $iswc ) );
		if ( '' === $raw ) {
			return '';
		}
		$compact = preg_replace( '/[^A-Z0-9]/', '', $raw ) ?? '';
		if ( 1 === preg_match( '/^T(\d{3})(\d{3})(\d{3})(\d)$/', $compact, $m ) ) {
			return sprintf( 'T-%s.%s.%s-%s', $m[1], $m[2], $m[3], $m[4] );
		}
		return preg_replace( '/[^A-Z0-9.\-]/', '', $raw ) ?? '';
	}

	/**
	 * Validates ISO 15707 ISWC structure (`T-NNN.NNN.NNN-C`).
	 *
	 * @param string $iswc Raw or normalized ISWC.
	 * @return bool
	 */
	public static function is_valid_iswc( string $iswc ): bool {
		$clean = self::normalize_iswc( $iswc );
		return 1 === preg_match( '/^T-\d{3}\.\d{3}\.\d{3}-\d$/', $clean );
	}

	/**
	 * Reads the structured tracklist for a Release post.
	 *
	 * @param int $post_id Release post ID.
	 * @return array<int, array<string, mixed>>
	 */
	public static function get_tracklist( int $post_id ): array {
		if ( $post_id <= 0 || ! function_exists( 'get_post_meta' ) ) {
			return array();
		}
		$raw = get_post_meta( $post_id, self::META_TRACKLIST, true );
		if ( '' === $raw || false === $raw || ( is_array( $raw ) && empty( $raw ) ) ) {
			$raw = get_post_meta( $post_id, self::LEGACY_META_TRACKLIST, true );
		}
		if ( is_string( $raw ) ) {
			$raw = json_decode( $raw, true );
		}
		$rows = is_array( $raw ) ? self::sanitize_tracklist( $raw ) : array();
		if ( ! empty( $rows ) && class_exists( TrackModel::class ) && post_type_exists( TrackModel::POST_TYPE ) ) {
			foreach ( $rows as $idx => $row ) {
				$rows[ $idx ] = TrackModel::hydrate_row_from_master( $row, 0, true );
			}
		}
		return $rows;
	}

	/**
	 * Saves the structured tracklist for a Release post.
	 *
	 * @param int   $post_id Release post ID.
	 * @param mixed $raw     Raw array or JSON string.
	 * @return array<int, array<string, mixed>>
	 */
	public static function save_tracklist( int $post_id, $raw ): array {
		if ( is_string( $raw ) ) {
			$decoded = json_decode( $raw, true );
			$raw     = is_array( $decoded ) ? $decoded : array();
		}
		$incoming = is_array( $raw ) ? $raw : array();

		// Preserve extended companion keys (splits, master_splits, credits, sync) from existing rows when not supplied by Core form.
		if ( $post_id > 0 && function_exists( 'get_post_meta' ) && array() !== $incoming ) {
			$existing_raw = get_post_meta( $post_id, self::LEGACY_META_TRACKLIST, true );
			if ( '' === $existing_raw || false === $existing_raw ) {
				$existing_raw = get_post_meta( $post_id, self::META_TRACKLIST, true );
			}
			$existing = is_string( $existing_raw ) ? json_decode( $existing_raw, true ) : $existing_raw;
			if ( is_array( $existing ) && array() !== $existing ) {
				$preserved_keys = array( 'credits', 'splits', 'master_splits', 'sync', 'streaming_links', 'soundcloud_urn', 'pro_work_ids', 'track_id' );
				foreach ( $incoming as $idx => $row ) {
					if ( ! is_array( $row ) ) {
						continue;
					}
					$match     = null;
					$row_isrc  = self::normalize_isrc( (string) ( $row['isrc'] ?? '' ) );
					$row_title = strtolower( trim( (string) ( $row['title'] ?? '' ) ) );
					foreach ( $existing as $ex ) {
						if ( ! is_array( $ex ) ) {
							continue;
						}
						if ( '' !== $row_isrc && self::normalize_isrc( (string) ( $ex['isrc'] ?? '' ) ) === $row_isrc ) {
							$match = $ex;
							break;
						}
						if ( '' !== $row_title && strtolower( trim( (string) ( $ex['title'] ?? '' ) ) ) === $row_title ) {
							$match = $ex;
							break;
						}
					}
					if ( null === $match && isset( $existing[ $idx ] ) && is_array( $existing[ $idx ] ) ) {
						$match = $existing[ $idx ];
					}
					if ( is_array( $match ) ) {
						foreach ( $preserved_keys as $pk ) {
							if ( ! array_key_exists( $pk, $row ) && array_key_exists( $pk, $match ) ) {
								$incoming[ $idx ][ $pk ] = $match[ $pk ];
							}
						}
					}
				}
			}
		}

		$clean = self::sanitize_tracklist( $incoming );
		if ( $post_id > 0 && function_exists( 'update_post_meta' ) ) {
			if ( empty( $clean ) ) {
				delete_post_meta( $post_id, self::META_TRACKLIST );
				delete_post_meta( $post_id, self::LEGACY_META_TRACKLIST );
			} else {
				$encoded = wp_slash( (string) wp_json_encode( $clean, JSON_INVALID_UTF8_SUBSTITUTE ) );
				update_post_meta( $post_id, self::META_TRACKLIST, $encoded );
				update_post_meta( $post_id, self::LEGACY_META_TRACKLIST, $encoded );
			}
			do_action( 'mds_rs_tracklist_saved', $post_id, $clean );
		}
		return $clean;
	}

	/**
	 * Sanitizes a tracklist array.
	 *
	 * @param array<int, mixed> $rows Raw track rows.
	 * @return array<int, array<string, mixed>>
	 */
	public static function sanitize_tracklist( array $rows ): array {
		$out = array();
		foreach ( $rows as $idx => $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$title = sanitize_text_field( (string) ( $row['title'] ?? '' ) );
			if ( '' === $title ) {
				continue;
			}
			$clean = array(
				'disc'              => max( 1, (int) ( $row['disc'] ?? 1 ) ),
				'number'            => max( 1, (int) ( $row['number'] ?? ( $idx + 1 ) ) ),
				'title'             => $title,
				'version_title'     => sanitize_text_field( (string) ( $row['version_title'] ?? '' ) ),
				'duration'          => max( 0, (int) ( $row['duration'] ?? 0 ) ),
				'isrc'              => self::normalize_isrc( (string) ( $row['isrc'] ?? '' ) ),
				'iswc'              => self::normalize_iswc( (string) ( $row['iswc'] ?? '' ) ),
				'explicit'          => ! empty( $row['explicit'] ),
				'featured_artists'  => sanitize_text_field( (string) ( $row['featured_artists'] ?? '' ) ),
				'remixer'           => sanitize_text_field( (string) ( $row['remixer'] ?? '' ) ),
				'preview_start_sec' => max( 0, (int) ( $row['preview_start_sec'] ?? 0 ) ),
				'language'          => sanitize_text_field( (string) ( $row['language'] ?? '' ) ),
			);

			foreach ( array( 'credits', 'splits', 'master_splits', 'sync', 'streaming_links', 'pro_work_ids' ) as $ext_key ) {
				if ( isset( $row[ $ext_key ] ) && is_array( $row[ $ext_key ] ) ) {
					$clean[ $ext_key ] = $row[ $ext_key ];
				}
			}
			if ( isset( $row['track_id'] ) && (int) $row['track_id'] > 0 ) {
				$clean['track_id'] = (int) $row['track_id'];
			}
			if ( isset( $row['soundcloud_urn'] ) && is_string( $row['soundcloud_urn'] ) && '' !== trim( $row['soundcloud_urn'] ) ) {
				$clean['soundcloud_urn'] = sanitize_text_field( $row['soundcloud_urn'] );
			}

			/**
			 * Filters a sanitized Core tracklist row so extensions can preserve additional
			 * fields (such as `iswc` and PRO `splits`).
			 *
			 * @since 2.2.0
			 * @param array<string, mixed> $clean Sanitized base row.
			 * @param array<string, mixed> $row   Original raw row.
			 */
			$filtered = apply_filters( 'mds_rs_sanitize_track_row', $clean, $row );
			$out[]    = is_array( $filtered ) ? $filtered : $clean;
		}
		return $out;
	}
}
