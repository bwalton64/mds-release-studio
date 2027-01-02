<?php
/**
 * Admin-only Master Track CPT (`track`) — Single Source of Truth for ISRCs, ISWCs,
 * PRO Work IDs, SoundCloud URNs, and cross-release track deduplication.
 *
 * Releases stay the public storefront/DSP entity while referencing Master Tracks by
 * `track_id` and keeping `_mds_rs_tracklist` hydrated as a fast backwards-compatible cache.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     3.6.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages the `track` CPT, automatic Release-to-Track deduplicated migration,
 * admin columns/metabox, and cross-release PRO Work ID / ISWC propagation.
 *
 * @since 3.6.0
 */
final class TrackModel {

	public const POST_TYPE                = 'track';
	public const MIGRATED_OPTION          = 'mds_rs_tracks_migrated_v1';
	public const META_ISRC                = '_mds_track_isrc';
	public const META_ISWC                = '_mds_track_iswc';
	public const META_PRO_WORK_IDS        = '_mds_track_pro_work_ids';
	public const META_DURATION            = '_mds_track_duration';
	public const META_EXPLICIT            = '_mds_track_explicit';
	public const META_SC_URN              = '_mds_track_soundcloud_urn';
	public const META_SC_TITLE            = '_mds_track_soundcloud_title';
	public const META_LINKS               = '_mds_track_streaming_links';
	public const META_RELEASE_IDS         = '_mds_track_release_ids';
	public const META_SPLITS              = '_mds_track_splits';
	public const META_MASTER_SPLITS       = '_mds_track_master_splits';
	public const META_SYNC                = '_mds_track_sync';
	public const META_LYRICS              = '_mds_track_lyrics';
	public const META_LYRIC_ID            = '_mds_track_lyric_id';
	public const META_LYRIC_IDS           = '_mds_track_lyric_ids';
	public const META_AUDIO_ATTACHMENT_ID = '_mds_track_audio_attachment_id';
	public const META_AUDIO_EXTERNAL_URL  = '_mds_track_audio_external_url';

	/**
	 * Re-entrancy guard preventing Release -> Master Track -> Release sync loops.
	 *
	 * @var bool
	 */
	private static bool $syncing = false;

	/**
	 * Registers hooks for migration, live Release sync, admin columns, and meta box.
	 *
	 * @return void
	 */
	public static function register_hooks(): void {
		add_action( 'admin_init', array( self::class, 'maybe_migrate_existing_releases' ), 30 );
		add_action( 'mds_rs_tracklist_saved', array( self::class, 'sync_from_release_tracklist' ), 10, 2 );
		add_action( 'mds_rs_lyrics_saved', array( self::class, 'sync_from_release_lyrics' ), 10, 2 );
		add_action( 'add_meta_boxes_' . self::POST_TYPE, array( self::class, 'register_meta_boxes' ) );
		add_action( 'save_post_' . self::POST_TYPE, array( self::class, 'save_track_meta_box' ), 10, 2 );
		add_filter( 'manage_' . self::POST_TYPE . '_posts_columns', array( self::class, 'filter_columns' ) );
		add_action( 'manage_' . self::POST_TYPE . '_posts_custom_column', array( self::class, 'render_column' ), 10, 2 );
		add_action( 'restrict_manage_posts', array( self::class, 'render_list_filters' ) );
		add_action( 'pre_get_posts', array( self::class, 'apply_list_filters' ) );
		add_action( 'rest_api_init', array( self::class, 'register_rest_routes' ) );
	}

	/**
	 * One-time idempotent migration of existing Release tracklists into Master Track CPT records.
	 *
	 * @return int Number of Master Track records created or linked.
	 */
	public static function maybe_migrate_existing_releases(): int {
		if ( ! post_type_exists( self::POST_TYPE ) || get_option( self::MIGRATED_OPTION ) ) {
			return 0;
		}
		$count = self::migrate_all_releases();
		update_option( self::MIGRATED_OPTION, '1', false );
		return $count;
	}

	/**
	 * Migrates all existing Release tracklists into deduplicated Master Track CPT posts.
	 *
	 * @return int Total tracks processed.
	 */
	public static function migrate_all_releases(): int {
		$release_ids = get_posts(
			array(
				'post_type'      => 'release',
				'post_status'    => array( 'publish', 'draft', 'pending', 'future', 'private' ),
				'posts_per_page' => 100,
				'fields'         => 'ids',
			)
		);
		$processed   = 0;
		foreach ( $release_ids as $rid ) {
			$tracks = TracklistStore::get_tracklist( (int) $rid );
			if ( array() !== $tracks ) {
				self::sync_from_release_tracklist( (int) $rid, $tracks );
				$processed += count( $tracks );
			}
		}
		return $processed;
	}

	/**
	 * Syncs a saved Release tracklist into Master Track CPT records (deduplicated by ISRC / title),
	 * binds `track_id` back onto the Release rows, and propagates changes to all sibling Releases.
	 *
	 * @param int                             $release_id Release post ID.
	 * @param array<int, array<string,mixed>> $tracks     Sanitized tracklist rows.
	 * @return void
	 */
	public static function sync_from_release_tracklist( int $release_id, array $tracks ): void {
		if ( self::$syncing || $release_id <= 0 || ! post_type_exists( self::POST_TYPE ) ) {
			return;
		}
		self::$syncing = true;
		try {
			$bound_changed   = false;
			$updated_masters = array();
			foreach ( $tracks as $idx => $row ) {
				if ( ! is_array( $row ) || empty( $row['title'] ) ) {
					continue;
				}
				$tid = self::upsert_from_release_row( $release_id, $row );
				if ( $tid <= 0 ) {
					continue;
				}
				if ( (int) ( $tracks[ $idx ]['track_id'] ?? 0 ) !== $tid ) {
					$tracks[ $idx ]['track_id'] = $tid;
					$bound_changed              = true;
				}
				$hydrated = self::hydrate_row_from_master( $tracks[ $idx ], $tid );
				if ( $hydrated !== $tracks[ $idx ] ) {
					$tracks[ $idx ] = $hydrated;
					$bound_changed  = true;
				}
				$updated_masters[] = $tid;
			}

			if ( $bound_changed ) {
				$encoded = wp_slash( (string) wp_json_encode( $tracks, JSON_INVALID_UTF8_SUBSTITUTE ) );
				update_post_meta( $release_id, TracklistStore::META_TRACKLIST, $encoded );
				update_post_meta( $release_id, TracklistStore::LEGACY_META_TRACKLIST, $encoded );
			}

			foreach ( array_unique( $updated_masters ) as $master_id ) {
				self::propagate_master_to_releases( $master_id, $release_id );
			}
		} finally {
			self::$syncing = false;
		}
	}

	/**
	 * Looks up a Master Track CPT ID by normalized 12-char ISRC.
	 *
	 * @param string $isrc Normalized ISRC.
	 * @return int Master Track post ID or 0.
	 */
	public static function find_by_isrc( string $isrc ): int {
		$isrc = TracklistStore::normalize_isrc( $isrc );
		if ( '' === $isrc ) {
			return 0;
		}
		$found = get_posts(
			array(
				'post_type'      => self::POST_TYPE,
				'post_status'    => array( 'publish', 'draft', 'private' ),
				'posts_per_page' => 1,
				'fields'         => 'ids',
				'meta_key'       => self::META_ISRC, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
				'meta_value'     => $isrc, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
			)
		);
		return ! empty( $found[0] ) ? (int) $found[0] : 0;
	}

	/**
	 * Looks up a Master Track CPT ID by normalized title.
	 *
	 * @param string $normalized_title Normalized lowercase title.
	 * @return int Master Track post ID or 0.
	 */
	public static function find_by_normalized_title( string $normalized_title ): int {
		if ( '' === $normalized_title ) {
			return 0;
		}
		$posts = get_posts(
			array(
				'post_type'      => self::POST_TYPE,
				'post_status'    => array( 'publish', 'draft', 'private' ),
				'posts_per_page' => 100,
			)
		);
		foreach ( $posts as $p ) {
			if ( $p instanceof \WP_Post && self::normalize_title( (string) $p->post_title ) === $normalized_title ) {
				return (int) $p->ID;
			}
		}
		return 0;
	}

	/**
	 * Hydrates a Release tracklist row from its bound Master Track CPT (`track`).
	 * When `$authoritative` is true (every read from `TracklistStore::get_tracklist()` and
	 * `CatalogMeta::get_tracklist()`), the Master Track CPT is the 100% live SSOT for ISRC,
	 * ISWC, duration, explicit, audio, splits, master_splits, sync, streaming_links, and
	 * 1:N linked Lyric Sheets — zero split-brain.
	 *
	 * @param array<string, mixed> $row           Release track row.
	 * @param int                  $track_id      Optional Master Track CPT post ID (0 to auto-resolve).
	 * @param bool                 $authoritative True to let Master Track CPT override Release cache.
	 * @return array<string, mixed>
	 */
	public static function hydrate_row_from_master( array $row, int $track_id = 0, bool $authoritative = false ): array {
		if ( $track_id <= 0 ) {
			$track_id = (int) ( $row['track_id'] ?? 0 );
		}
		if ( $track_id <= 0 ) {
			$isrc = TracklistStore::normalize_isrc( (string) ( $row['isrc'] ?? '' ) );
			if ( '' !== $isrc ) {
				$track_id = self::find_by_isrc( $isrc );
			}
			if ( $track_id <= 0 && ! empty( $row['title'] ) ) {
				$track_id = self::find_by_normalized_title( self::normalize_title( (string) $row['title'] ) );
			}
		}
		if ( $track_id <= 0 ) {
			return $row;
		}
		$post = get_post( $track_id );
		if ( ! $post instanceof \WP_Post || self::POST_TYPE !== $post->post_type ) {
			return $row;
		}
		$row['track_id'] = $track_id;

		$m_isrc = (string) get_post_meta( $track_id, self::META_ISRC, true );
		$m_iswc = (string) get_post_meta( $track_id, self::META_ISWC, true );
		$m_dur  = (int) get_post_meta( $track_id, self::META_DURATION, true );
		$m_exp  = '1' === (string) get_post_meta( $track_id, self::META_EXPLICIT, true );
		$m_urn  = (string) get_post_meta( $track_id, self::META_SC_URN, true );
		$m_wids = self::get_json_meta( $track_id, self::META_PRO_WORK_IDS );
		$m_lnks = self::get_json_meta( $track_id, self::META_LINKS );
		$m_spl  = self::get_json_meta( $track_id, self::META_SPLITS );
		$m_mspl = self::get_json_meta( $track_id, self::META_MASTER_SPLITS );
		$m_sync = self::get_json_meta( $track_id, self::META_SYNC );
		$m_lids = self::get_linked_lyric_ids( $track_id );
		$audio  = self::resolve_audio_source( $track_id );

		if ( '' !== $m_isrc && ( $authoritative || '' === trim( (string) ( $row['isrc'] ?? '' ) ) ) ) {
			$row['isrc'] = $m_isrc;
		}
		if ( '' !== $m_iswc && ( $authoritative || '' === trim( (string) ( $row['iswc'] ?? '' ) ) ) ) {
			$row['iswc'] = $m_iswc;
		}
		if ( $m_dur > 0 && ( $authoritative || (int) ( $row['duration'] ?? 0 ) <= 0 ) ) {
			$row['duration'] = $m_dur;
		}
		if ( $authoritative ) {
			$row['explicit'] = $m_exp;
		}
		if ( '' !== $m_urn && ( $authoritative || '' === trim( (string) ( $row['soundcloud_urn'] ?? '' ) ) ) ) {
			$row['soundcloud_urn'] = $m_urn;
		}
		if ( ! empty( $m_wids ) && ( $authoritative || empty( $row['pro_work_ids'] ) ) ) {
			$row['pro_work_ids'] = $m_wids;
		}
		if ( ! empty( $m_lnks ) && ( $authoritative || empty( $row['streaming_links'] ) ) ) {
			$row['streaming_links'] = $m_lnks;
		}
		if ( $authoritative ) {
			$row['splits']                 = $m_spl;
			$row['master_splits']          = $m_mspl;
			$row['sync']                   = $m_sync;
			$row['lyric_ids']              = $m_lids;
			$row['lyric_count']            = count( $m_lids );
			$row['audio_attachment_id']    = (int) ( $audio['audio_attachment_id'] ?? 0 );
			$row['audio_external_url']     = (string) ( $audio['audio_external_url'] ?? '' );
			$row['audio_primary_url']      = (string) ( $audio['primary_url'] ?? '' );
			$row['track_edit_url']         = (string) get_edit_post_link( $track_id, 'raw' );
			$row['primary_lyric_edit_url'] = ! empty( $m_lids ) ? (string) get_edit_post_link( (int) $m_lids[0], 'raw' ) : '';
		} else {
			if ( ! empty( $m_spl ) && empty( $row['splits'] ) ) {
				$row['splits'] = $m_spl;
			}
			if ( ! empty( $m_mspl ) && empty( $row['master_splits'] ) ) {
				$row['master_splits'] = $m_mspl;
			}
			if ( ! empty( $m_sync ) && empty( $row['sync'] ) ) {
				$row['sync'] = $m_sync;
			}
		}
		return $row;
	}

	/**
	 * Propagates canonical Master Track metadata to all linked Releases (optionally skipping the origin Release).
	 * Preserves each Release's own `disc`, `number`, and `version_title`.
	 *
	 * @param int $track_id        Master Track CPT post ID.
	 * @param int $skip_release_id Optional Release post ID to skip.
	 * @return int Number of sibling Releases updated.
	 */
	public static function propagate_master_to_releases( int $track_id, int $skip_release_id = 0 ): int {
		$rids = self::get_json_meta( $track_id, self::META_RELEASE_IDS );
		if ( empty( $rids ) ) {
			return 0;
		}
		$m_isrc = (string) get_post_meta( $track_id, self::META_ISRC, true );
		$m_iswc = (string) get_post_meta( $track_id, self::META_ISWC, true );
		$m_dur  = (int) get_post_meta( $track_id, self::META_DURATION, true );
		$m_urn  = (string) get_post_meta( $track_id, self::META_SC_URN, true );
		$m_wids = self::get_json_meta( $track_id, self::META_PRO_WORK_IDS );
		$m_lnks = self::get_json_meta( $track_id, self::META_LINKS );
		$m_spl  = self::get_json_meta( $track_id, self::META_SPLITS );
		$m_mspl = self::get_json_meta( $track_id, self::META_MASTER_SPLITS );
		$m_sync = self::get_json_meta( $track_id, self::META_SYNC );
		$m_post = get_post( $track_id );
		$m_norm = $m_post instanceof \WP_Post ? self::normalize_title( (string) $m_post->post_title ) : '';

		$updated_count = 0;
		foreach ( $rids as $rid ) {
			$rid = (int) $rid;
			if ( $rid <= 0 || $rid === $skip_release_id ) {
				continue;
			}
			$rows = TracklistStore::get_tracklist( $rid );
			if ( empty( $rows ) ) {
				continue;
			}
			$changed = false;
			foreach ( $rows as $idx => $r ) {
				$r_tid  = (int) ( $r['track_id'] ?? 0 );
				$r_isrc = TracklistStore::normalize_isrc( (string) ( $r['isrc'] ?? '' ) );
				$r_norm = self::normalize_title( (string) ( $r['title'] ?? '' ) );
				$match  = ( $r_tid === $track_id )
					|| ( '' !== $m_isrc && $r_isrc === $m_isrc )
					|| ( '' !== $m_norm && $r_norm === $m_norm );
				if ( ! $match ) {
					continue;
				}
				$rows[ $idx ]['track_id'] = $track_id;
				if ( '' !== $m_isrc ) {
					$rows[ $idx ]['isrc'] = $m_isrc;
				}
				if ( '' !== $m_iswc ) {
					$rows[ $idx ]['iswc'] = $m_iswc;
				}
				if ( $m_dur > 0 ) {
					$rows[ $idx ]['duration'] = $m_dur;
				}
				if ( '' !== $m_urn ) {
					$rows[ $idx ]['soundcloud_urn'] = $m_urn;
				}
				if ( ! empty( $m_wids ) ) {
					$rows[ $idx ]['pro_work_ids'] = $m_wids;
				}
				if ( ! empty( $m_lnks ) ) {
					$rows[ $idx ]['streaming_links'] = $m_lnks;
				}
				if ( ! empty( $m_spl ) ) {
					$rows[ $idx ]['splits'] = $m_spl;
				}
				if ( ! empty( $m_mspl ) ) {
					$rows[ $idx ]['master_splits'] = $m_mspl;
				}
				if ( ! empty( $m_sync ) ) {
					$rows[ $idx ]['sync'] = $m_sync;
				}
				$changed = true;
			}
			if ( $changed ) {
				$encoded = wp_slash( (string) wp_json_encode( $rows, JSON_INVALID_UTF8_SUBSTITUTE ) );
				update_post_meta( $rid, TracklistStore::META_TRACKLIST, $encoded );
				update_post_meta( $rid, TracklistStore::LEGACY_META_TRACKLIST, $encoded );
				++$updated_count;
			}
		}
		return $updated_count;
	}

	/**
	 * Syncs saved Release lyrics onto each bound Master Track CPT and propagates to sibling Releases.
	 *
	 * @param int                  $release_id      Release post ID.
	 * @param array<string, mixed> $lyrics_envelope Sanitized lyrics envelope (`tracks => [...]`).
	 * @return void
	 */
	public static function sync_from_release_lyrics( int $release_id, array $lyrics_envelope ): void {
		if ( self::$syncing || $release_id <= 0 || ! post_type_exists( self::POST_TYPE ) ) {
			return;
		}
		$lyric_tracks = is_array( $lyrics_envelope['tracks'] ?? null ) ? $lyrics_envelope['tracks'] : array();
		if ( empty( $lyric_tracks ) ) {
			return;
		}
		self::$syncing = true;
		try {
			$rows = TracklistStore::get_tracklist( $release_id );
			foreach ( $rows as $idx => $row ) {
				$tid = self::upsert_from_release_row( $release_id, $row );
				if ( $tid <= 0 ) {
					continue;
				}
				$isrc  = TracklistStore::normalize_isrc( (string) ( $row['isrc'] ?? '' ) );
				$num   = isset( $row['number'] ) && (int) $row['number'] > 0 ? (int) $row['number'] : ( $idx + 1 );
				$entry = $lyric_tracks[ 'track_id_' . $tid ]
					?? ( '' !== $isrc ? ( $lyric_tracks[ $isrc ] ?? null ) : null )
					?? $lyric_tracks[ 'track_' . $num ]
					?? null;
				if ( ! is_array( $entry ) ) {
					continue;
				}
				$lyric_id = isset( $entry['lyric_id'] ) ? (int) $entry['lyric_id'] : (int) get_post_meta( $tid, self::META_LYRIC_ID, true );
				if ( class_exists( LyricModel::class ) && post_type_exists( LyricModel::POST_TYPE ) && LyricModel::has_content( $entry ) ) {
					$entry['iswc'] = (string) ( $row['iswc'] ?? get_post_meta( $tid, self::META_ISWC, true ) );
					$saved_lid     = LyricModel::save_entry( $lyric_id, $entry, $tid, (string) ( $row['title'] ?? '' ) );
					if ( $saved_lid > 0 ) {
						$entry['lyric_id'] = $saved_lid;
					}
				} else {
					update_post_meta( $tid, self::META_LYRICS, wp_slash( (string) wp_json_encode( $entry, JSON_INVALID_UTF8_SUBSTITUTE ) ) );
				}
			}
		} finally {
			self::$syncing = false;
		}
	}

	/**
	 * Finds an existing Master Track by `track_id`, `ISRC`, or cleaned title, or creates a new one.
	 * Non-destructive: updated non-empty values take precedence; never clears existing values.
	 *
	 * @param int                  $release_id Source Release post ID (0 if standalone).
	 * @param array<string, mixed> $row        Track row data.
	 * @return int Master Track post ID (0 on failure).
	 */
	public static function upsert_from_release_row( int $release_id, array $row ): int {
		$title = sanitize_text_field( (string) ( $row['title'] ?? '' ) );
		if ( '' === $title ) {
			return 0;
		}
		$isrc     = TracklistStore::normalize_isrc( (string) ( $row['isrc'] ?? '' ) );
		$iswc     = TracklistStore::normalize_iswc( (string) ( $row['iswc'] ?? '' ) );
		$track_id = isset( $row['track_id'] ) ? (int) $row['track_id'] : 0;

		if ( $track_id > 0 ) {
			$existing_post = get_post( $track_id );
			if ( ! $existing_post instanceof \WP_Post || self::POST_TYPE !== $existing_post->post_type ) {
				$track_id = 0;
			}
		}

		// 1. Deduplicate by valid 12-character ISRC.
		if ( $track_id <= 0 && TracklistStore::is_valid_isrc( $isrc ) ) {
			$found = get_posts(
				array(
					'post_type'      => self::POST_TYPE,
					'post_status'    => 'any',
					'posts_per_page' => 1,
					'fields'         => 'ids',
					'meta_key'       => self::META_ISRC, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
					'meta_value'     => $isrc, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
				)
			);
			if ( ! empty( $found ) ) {
				$track_id = (int) $found[0];
			}
		}

		// 2. Fallback deduplication by exact normalized title.
		if ( $track_id <= 0 ) {
			$clean_target = self::normalize_title( $title );
			$candidates   = get_posts(
				array(
					'post_type'      => self::POST_TYPE,
					'post_status'    => 'any',
					'posts_per_page' => 100,
				)
			);
			foreach ( $candidates as $cand ) {
				if ( $cand instanceof \WP_Post && self::normalize_title( (string) $cand->post_title ) === $clean_target ) {
					$track_id = (int) $cand->ID;
					break;
				}
			}
		}

		// 3. Create new Master Track CPT record if none matched.
		if ( $track_id <= 0 ) {
			$inserted = wp_insert_post(
				array(
					'post_type'   => self::POST_TYPE,
					'post_status' => 'publish',
					'post_title'  => $title,
				),
				true
			);
			if ( is_wp_error( $inserted ) ) {
				return 0;
			}
			$track_id = (int) $inserted;
		}

		// Non-destructive updates: updated non-empty values take precedence; never overwrite with empty.
		if ( '' !== $isrc ) {
			update_post_meta( $track_id, self::META_ISRC, $isrc );
		}
		if ( '' !== $iswc ) {
			update_post_meta( $track_id, self::META_ISWC, $iswc );
		}
		$dur = max( 0, (int) ( $row['duration'] ?? 0 ) );
		if ( $dur > 0 ) {
			update_post_meta( $track_id, self::META_DURATION, $dur );
		}
		if ( ! empty( $row['explicit'] ) ) {
			update_post_meta( $track_id, self::META_EXPLICIT, '1' );
		}
		if ( ! empty( $row['soundcloud_urn'] ) ) {
			update_post_meta( $track_id, self::META_SC_URN, sanitize_text_field( (string) $row['soundcloud_urn'] ) );
		}
		if ( ! empty( $row['streaming_links'] ) && is_array( $row['streaming_links'] ) ) {
			$cur_links = self::get_json_meta( $track_id, self::META_LINKS );
			$merged    = array_merge( $cur_links, $row['streaming_links'] );
			update_post_meta( $track_id, self::META_LINKS, wp_slash( (string) wp_json_encode( $merged ) ) );
		}
		if ( ! empty( $row['pro_work_ids'] ) && is_array( $row['pro_work_ids'] ) ) {
			$cur_wids = self::get_json_meta( $track_id, self::META_PRO_WORK_IDS );
			foreach ( $row['pro_work_ids'] as $soc => $wid ) {
				$s_key = strtoupper( sanitize_text_field( (string) $soc ) );
				$w_val = sanitize_text_field( (string) $wid );
				if ( '' !== $s_key && '' !== $w_val ) {
					$cur_wids[ $s_key ] = $w_val;
				}
			}
			update_post_meta( $track_id, self::META_PRO_WORK_IDS, wp_slash( (string) wp_json_encode( $cur_wids ) ) );
		}
		if ( ! empty( $row['splits'] ) && is_array( $row['splits'] ) ) {
			update_post_meta( $track_id, self::META_SPLITS, wp_slash( (string) wp_json_encode( $row['splits'], JSON_INVALID_UTF8_SUBSTITUTE ) ) );
		}
		if ( ! empty( $row['master_splits'] ) && is_array( $row['master_splits'] ) ) {
			update_post_meta( $track_id, self::META_MASTER_SPLITS, wp_slash( (string) wp_json_encode( $row['master_splits'], JSON_INVALID_UTF8_SUBSTITUTE ) ) );
		}
		if ( ! empty( $row['sync'] ) && is_array( $row['sync'] ) ) {
			update_post_meta( $track_id, self::META_SYNC, wp_slash( (string) wp_json_encode( $row['sync'], JSON_INVALID_UTF8_SUBSTITUTE ) ) );
		}
		if ( $release_id > 0 ) {
			$rids = self::get_json_meta( $track_id, self::META_RELEASE_IDS );
			if ( ! in_array( $release_id, $rids, true ) ) {
				$rids[] = $release_id;
				update_post_meta( $track_id, self::META_RELEASE_IDS, wp_slash( (string) wp_json_encode( array_values( $rids ) ) ) );
			}
		}

		return $track_id;
	}

	/**
	 * Strips parenthetical edition tags and punctuation for fuzzy title deduplication.
	 *
	 * @param string $title Raw track title.
	 * @return string
	 */
	public static function normalize_title( string $title ): string {
		$clean = preg_replace( '/\s*[\(\[][^\)\]]*[\)\]]\s*/', ' ', html_entity_decode( $title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) ) ?? $title;
		$clean = preg_replace( '/[^a-z0-9]+/i', ' ', $clean ) ?? $clean;
		return strtolower( trim( $clean ) );
	}

	/**
	 * Reads a JSON array post meta safely.
	 *
	 * @param int    $post_id  Post ID.
	 * @param string $meta_key Meta key.
	 * @return array<mixed>
	 */
	public static function get_json_meta( int $post_id, string $meta_key ): array {
		$raw = get_post_meta( $post_id, $meta_key, true );
		if ( is_string( $raw ) && '' !== $raw ) {
			$decoded = json_decode( $raw, true );
			return is_array( $decoded ) ? $decoded : array();
		}
		return is_array( $raw ) ? $raw : array();
	}

	/**
	 * Registers the Master Track Details meta box on the admin-only `track` edit screen.
	 *
	 * @return void
	 */
	public static function register_meta_boxes(): void {
		add_meta_box(
			'mds_master_track_details',
			__( 'Master Track Identifiers & Linked Releases', 'mds-release-studio' ),
			array( self::class, 'render_track_meta_box' ),
			self::POST_TYPE,
			'normal',
			'high'
		);
	}

	/**
	 * Normalizes Dropbox and Google Drive share URLs into direct-streamable audio URLs
	 * usable by HTML5 `<audio>` players and AI audio analysis / transcription.
	 *
	 * @param string $url Raw external audio URL.
	 * @return string Normalized URL.
	 */
	public static function normalize_cloud_audio_url( string $url ): string {
		$url = trim( $url );
		if ( '' === $url ) {
			return '';
		}
		if ( false !== stripos( $url, 'dropbox.com' ) ) {
			$url = preg_replace( '/([?&])dl=0(&|$)/', '$1dl=1$2', $url ) ?? $url;
			if ( false === stripos( $url, 'dl=1' ) && false === stripos( $url, 'raw=1' ) ) {
				$url .= ( false === strpos( $url, '?' ) ? '?' : '&' ) . 'dl=1';
			}
			return esc_url_raw( $url );
		}
		if ( preg_match( '#drive\.google\.com/file/d/([A-Za-z0-9_\-]+)#', $url, $m ) ) {
			return esc_url_raw( 'https://drive.google.com/uc?export=download&id=' . $m[1] );
		}
		if ( preg_match( '#drive\.google\.com/open\?id=([A-Za-z0-9_\-]+)#', $url, $m ) ) {
			return esc_url_raw( 'https://drive.google.com/uc?export=download&id=' . $m[1] );
		}
		return esc_url_raw( $url );
	}

	/**
	 * Resolves the best available full-length audio source for a Master Track
	 * (Local Media Library -> Cloud URL (Dropbox/Google Drive/Direct) -> SoundCloud URN).
	 *
	 * @param int $track_id Master Track post ID.
	 * @return array<string, mixed>
	 */
	public static function resolve_audio_source( int $track_id ): array {
		$att_id   = (int) get_post_meta( $track_id, self::META_AUDIO_ATTACHMENT_ID, true );
		$att_url  = $att_id > 0 ? (string) wp_get_attachment_url( $att_id ) : '';
		$att_name = $att_id > 0 ? basename( (string) get_attached_file( $att_id ) ) : '';
		$ext_raw  = (string) get_post_meta( $track_id, self::META_AUDIO_EXTERNAL_URL, true );
		$ext_url  = self::normalize_cloud_audio_url( $ext_raw );
		$sc_urn   = (string) get_post_meta( $track_id, self::META_SC_URN, true );

		$primary_type = 'none';
		$primary_url  = '';
		if ( '' !== $att_url ) {
			$primary_type = 'local';
			$primary_url  = $att_url;
		} elseif ( '' !== $ext_url ) {
			$primary_type = 'cloud';
			$primary_url  = $ext_url;
		} elseif ( '' !== $sc_urn ) {
			$primary_type = 'soundcloud';
		}

		return array(
			'primary_type'         => $primary_type,
			'primary_url'          => $primary_url,
			'audio_attachment_id'  => $att_id,
			'audio_attachment_url' => $att_url,
			'audio_filename'       => $att_name,
			'audio_external_url'   => $ext_raw,
			'audio_stream_url'     => $ext_url,
			'soundcloud_urn'       => $sc_urn,
		);
	}

	/**
	 * Returns all Lyric Sheet IDs linked to a Master Track (1:N Track -> Lyrics).
	 *
	 * @param int $track_id Master Track post ID.
	 * @return int[]
	 */
	public static function get_linked_lyric_ids( int $track_id ): array {
		$ids     = self::get_json_meta( $track_id, self::META_LYRIC_IDS );
		$ids     = array_values( array_unique( array_filter( array_map( 'intval', $ids ) ) ) );
		$primary = (int) get_post_meta( $track_id, self::META_LYRIC_ID, true );
		if ( $primary > 0 && ! in_array( $primary, $ids, true ) ) {
			array_unshift( $ids, $primary );
		}
		return $ids;
	}

	/**
	 * Builds the boot payload for `js/track-editor.js` and `GET /mds/v1/tracks/{id}`.
	 *
	 * @param int $post_id Master Track post ID.
	 * @return array<string, mixed>
	 */
	public static function get_editor_boot_data( int $post_id ): array {
		$isrc     = $post_id > 0 ? (string) get_post_meta( $post_id, self::META_ISRC, true ) : '';
		$iswc     = $post_id > 0 ? (string) get_post_meta( $post_id, self::META_ISWC, true ) : '';
		$dur      = $post_id > 0 ? (int) get_post_meta( $post_id, self::META_DURATION, true ) : 0;
		$explicit = $post_id > 0 && '1' === (string) get_post_meta( $post_id, self::META_EXPLICIT, true );
		$work_ids = $post_id > 0 ? self::get_json_meta( $post_id, self::META_PRO_WORK_IDS ) : array();
		$rids     = $post_id > 0 ? array_values( array_unique( array_filter( array_map( 'intval', self::get_json_meta( $post_id, self::META_RELEASE_IDS ) ) ) ) ) : array();
		$lids     = $post_id > 0 ? self::get_linked_lyric_ids( $post_id ) : array();
		$splits   = $post_id > 0 ? self::get_json_meta( $post_id, self::META_SPLITS ) : array();
		$msplits  = $post_id > 0 ? self::get_json_meta( $post_id, self::META_MASTER_SPLITS ) : array();
		$sync     = $post_id > 0 ? self::get_json_meta( $post_id, self::META_SYNC ) : array();
		$audio    = $post_id > 0 ? self::resolve_audio_source( $post_id ) : self::resolve_audio_source( 0 );
		$title    = $post_id > 0 ? html_entity_decode( (string) get_the_title( $post_id ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) : '';

		$artist_name = '';
		if ( ! empty( $rids ) ) {
			$first_rid = (int) $rids[0];
			$aid       = (int) get_post_meta( $first_rid, 'artist_id', true );
			if ( $aid > 0 ) {
				$artist_name = html_entity_decode( (string) get_the_title( $aid ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
			}
		}

		$all_releases = array();
		$rel_posts    = get_posts(
			array(
				'post_type'      => 'release',
				'post_status'    => array( 'publish', 'draft', 'pending', 'future', 'private' ),
				'posts_per_page' => 100,
				'orderby'        => 'title',
				'order'          => 'ASC',
			)
		);
		foreach ( $rel_posts as $rp ) {
			if ( $rp instanceof \WP_Post ) {
				$all_releases[] = array(
					'id'       => (int) $rp->ID,
					'title'    => html_entity_decode( (string) $rp->post_title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
					'edit_url' => (string) get_edit_post_link( $rp->ID, 'raw' ),
				);
			}
		}

		$all_lyrics = class_exists( LyricModel::class ) ? LyricModel::list_all() : array();

		$all_artists = array();
		$art_posts   = get_posts(
			array(
				'post_type'      => 'artist',
				'post_status'    => array( 'publish', 'draft', 'private' ),
				'posts_per_page' => 100,
				'orderby'        => 'title',
				'order'          => 'ASC',
			)
		);
		foreach ( $art_posts as $ap ) {
			if ( ! $ap instanceof \WP_Post ) {
				continue;
			}
			$pro_terms = wp_get_post_terms( $ap->ID, RoyaltySocietyTaxonomy::TAXONOMY, array( 'fields' => 'names' ) );
			$pro_name  = ( is_array( $pro_terms ) && ! empty( $pro_terms ) ) ? (string) $pro_terms[0] : (string) get_post_meta( $ap->ID, '_mds_artist_pro', true );
			$all_artists[] = array(
				'id'   => (int) $ap->ID,
				'name' => html_entity_decode( (string) $ap->post_title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
				'ipi'  => (string) get_post_meta( $ap->ID, '_mds_artist_ipi', true ),
				'pro'  => $pro_name,
			);
		}

		$all_labels = array();
		$lbl_posts  = get_posts(
			array(
				'post_type'      => 'label',
				'post_status'    => array( 'publish', 'draft', 'private' ),
				'posts_per_page' => 100,
				'orderby'        => 'title',
				'order'          => 'ASC',
			)
		);
		foreach ( $lbl_posts as $lp ) {
			if ( ! $lp instanceof \WP_Post ) {
				continue;
			}
			$all_labels[] = array(
				'id'   => (int) $lp->ID,
				'name' => html_entity_decode( (string) $lp->post_title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
				'ipi'  => (string) get_post_meta( $lp->ID, LabelModel::META_IPI, true ),
				'pro'  => (string) get_post_meta( $lp->ID, '_mds_label_pro', true ),
			);
		}

		$split_roles = class_exists( SplitRoleTaxonomy::class )
			? SplitRoleTaxonomy::get_grouped_roles()
			: array(
				'composition' => array(),
				'master'      => array(),
			);

		$linked_lyrics_full = array();
		if ( class_exists( LyricModel::class ) ) {
			foreach ( $lids as $lid ) {
				$le = LyricModel::get_entry( (int) $lid );
				if ( ! empty( $le ) ) {
					$le['edit_url']       = (string) get_edit_post_link( (int) $lid, 'raw' );
					$linked_lyrics_full[] = $le;
				}
			}
		}

		return array(
			'postId'        => $post_id,
			'title'         => $title,
			'artistName'    => $artist_name,
			'restUrl'       => esc_url_raw( rest_url( 'mds/v1/tracks/' ) ),
			'nonce'         => wp_create_nonce( 'wp_rest' ),
			'newLyricUrl'   => esc_url_raw( admin_url( 'post-new.php?post_type=' . LyricModel::POST_TYPE ) ),
			'splitRolesUrl' => esc_url_raw( admin_url( 'edit-tags.php?taxonomy=' . SplitRoleTaxonomy::TAXONOMY . '&post_type=track' ) ),
			'fields'        => array(
				'isrc'                 => $isrc,
				'iswc'                 => $iswc,
				'pro_work_ids'         => $work_ids,
				'duration_seconds'     => $dur,
				'explicit'             => $explicit,
				'soundcloud_urn'       => (string) ( $audio['soundcloud_urn'] ?? '' ),
				'soundcloud_title'     => $post_id > 0 ? (string) get_post_meta( $post_id, self::META_SC_TITLE, true ) : '',
				'audio_attachment_id'  => (int) ( $audio['audio_attachment_id'] ?? 0 ),
				'audio_attachment_url' => (string) ( $audio['audio_attachment_url'] ?? '' ),
				'audio_filename'       => (string) ( $audio['audio_filename'] ?? '' ),
				'audio_external_url'   => (string) ( $audio['audio_external_url'] ?? '' ),
				'audio_primary_url'    => (string) ( $audio['primary_url'] ?? '' ),
				'lyric_ids'            => $lids,
				'release_ids'          => $rids,
				'composition_splits'   => $splits,
				'master_splits'        => $msplits,
				'sync'                 => $sync,
			),
			'allLyrics'     => $all_lyrics,
			'linkedLyrics'  => $linked_lyrics_full,
			'allReleases'   => $all_releases,
			'allArtists'    => $all_artists,
			'allLabels'     => $all_labels,
			'splitRoles'    => $split_roles,
		);
	}

	/**
	 * Registers REST routes for Master Track editing (`GET/POST /mds/v1/tracks/{id}`).
	 *
	 * @return void
	 */
	public static function register_rest_routes(): void {
		register_rest_route(
			'mds/v1',
			'/tracks/(?P<id>\d+)',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'permission_callback' => static function ( \WP_REST_Request $req ): bool {
						return current_user_can( 'edit_post', (int) $req->get_param( 'id' ) );
					},
					'callback'            => static function ( \WP_REST_Request $req ): \WP_REST_Response {
						return rest_ensure_response( self::get_editor_boot_data( (int) $req->get_param( 'id' ) ) );
					},
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'permission_callback' => static function ( \WP_REST_Request $req ): bool {
						return current_user_can( 'edit_post', (int) $req->get_param( 'id' ) );
					},
					'callback'            => array( self::class, 'handle_rest_save' ),
				),
			)
		);
	}

	/**
	 * Handles AJAX/REST save of a Master Track and propagates changes to linked Releases & Lyrics.
	 *
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response
	 */
	public static function handle_rest_save( \WP_REST_Request $request ): \WP_REST_Response {
		$post_id = (int) $request->get_param( 'id' );
		$body    = $request->get_json_params();
		if ( ! is_array( $body ) ) {
			$body = $request->get_params();
		}
		self::persist_fields( $post_id, $body );
		return rest_ensure_response(
			array(
				'saved'   => true,
				'message' => __( 'Master Track saved and synced across linked Releases.', 'mds-release-studio' ),
				'data'    => self::get_editor_boot_data( $post_id ),
			)
		);
	}

	/**
	 * Persists Master Track fields from either classic POST or REST JSON payload.
	 *
	 * @param int                  $post_id Track post ID.
	 * @param array<string, mixed> $data    Field payload.
	 * @return void
	 */
	public static function persist_fields( int $post_id, array $data ): void {
		if ( $post_id <= 0 ) {
			return;
		}
		if ( array_key_exists( 'isrc', $data ) ) {
			update_post_meta( $post_id, self::META_ISRC, TracklistStore::normalize_isrc( sanitize_text_field( (string) $data['isrc'] ) ) );
		}
		if ( array_key_exists( 'iswc', $data ) ) {
			update_post_meta( $post_id, self::META_ISWC, TracklistStore::normalize_iswc( sanitize_text_field( (string) $data['iswc'] ) ) );
		}
		if ( array_key_exists( 'duration_seconds', $data ) ) {
			update_post_meta( $post_id, self::META_DURATION, max( 0, absint( $data['duration_seconds'] ) ) );
		}
		if ( array_key_exists( 'explicit', $data ) ) {
			update_post_meta( $post_id, self::META_EXPLICIT, ! empty( $data['explicit'] ) ? '1' : '' );
		}
		if ( array_key_exists( 'soundcloud_urn', $data ) ) {
			update_post_meta( $post_id, self::META_SC_URN, sanitize_text_field( (string) $data['soundcloud_urn'] ) );
		}
		if ( array_key_exists( 'soundcloud_title', $data ) ) {
			update_post_meta( $post_id, self::META_SC_TITLE, sanitize_text_field( (string) $data['soundcloud_title'] ) );
		}
		if ( array_key_exists( 'audio_attachment_id', $data ) ) {
			$att_id = max( 0, absint( $data['audio_attachment_id'] ) );
			if ( $att_id > 0 ) {
				update_post_meta( $post_id, self::META_AUDIO_ATTACHMENT_ID, $att_id );
			} else {
				delete_post_meta( $post_id, self::META_AUDIO_ATTACHMENT_ID );
			}
		}
		if ( array_key_exists( 'audio_external_url', $data ) ) {
			$ext = trim( esc_url_raw( (string) $data['audio_external_url'] ) );
			if ( '' !== $ext ) {
				update_post_meta( $post_id, self::META_AUDIO_EXTERNAL_URL, $ext );
			} else {
				delete_post_meta( $post_id, self::META_AUDIO_EXTERNAL_URL );
			}
		}
		if ( isset( $data['pro_work_ids'] ) && is_array( $data['pro_work_ids'] ) ) {
			$clean_wids = array();
			foreach ( $data['pro_work_ids'] as $soc => $wid ) {
				$s_clean = strtoupper( sanitize_text_field( (string) $soc ) );
				$w_clean = sanitize_text_field( (string) $wid );
				if ( '' !== $s_clean && '' !== $w_clean ) {
					$clean_wids[ $s_clean ] = $w_clean;
				}
			}
			update_post_meta( $post_id, self::META_PRO_WORK_IDS, wp_slash( (string) wp_json_encode( $clean_wids ) ) );
		}
		if ( isset( $data['composition_splits'] ) && is_array( $data['composition_splits'] ) ) {
			update_post_meta( $post_id, self::META_SPLITS, wp_slash( (string) wp_json_encode( array_values( $data['composition_splits'] ), JSON_INVALID_UTF8_SUBSTITUTE ) ) );
		}
		if ( isset( $data['master_splits'] ) && is_array( $data['master_splits'] ) ) {
			update_post_meta( $post_id, self::META_MASTER_SPLITS, wp_slash( (string) wp_json_encode( array_values( $data['master_splits'] ), JSON_INVALID_UTF8_SUBSTITUTE ) ) );
		}
		if ( isset( $data['sync'] ) && is_array( $data['sync'] ) ) {
			update_post_meta( $post_id, self::META_SYNC, wp_slash( (string) wp_json_encode( $data['sync'], JSON_INVALID_UTF8_SUBSTITUTE ) ) );
		}
		if ( isset( $data['lyric_ids'] ) && is_array( $data['lyric_ids'] ) ) {
			$lids = array_values( array_unique( array_filter( array_map( 'intval', $data['lyric_ids'] ) ) ) );
			update_post_meta( $post_id, self::META_LYRIC_IDS, wp_slash( (string) wp_json_encode( $lids ) ) );
			if ( ! empty( $lids ) ) {
				update_post_meta( $post_id, self::META_LYRIC_ID, (int) $lids[0] );
			} else {
				delete_post_meta( $post_id, self::META_LYRIC_ID );
			}
			if ( class_exists( LyricModel::class ) ) {
				foreach ( $lids as $lid ) {
					LyricModel::link_track( $lid, $post_id, true );
				}
			}
		}
		if ( isset( $data['release_ids'] ) && is_array( $data['release_ids'] ) ) {
			$rids = array_values( array_unique( array_filter( array_map( 'intval', $data['release_ids'] ) ) ) );
			update_post_meta( $post_id, self::META_RELEASE_IDS, wp_slash( (string) wp_json_encode( $rids ) ) );
		}

		if ( ! self::$syncing ) {
			self::$syncing = true;
			try {
				self::propagate_master_to_releases( $post_id );
			} finally {
				self::$syncing = false;
			}
		}
	}

	/**
	 * Renders the Master Track meta box mount point for `js/track-editor.js`.
	 *
	 * @param \WP_Post $post Track post.
	 * @return void
	 */
	public static function render_track_meta_box( \WP_Post $post ): void {
		wp_nonce_field( 'mds_save_master_track', 'mds_master_track_nonce' );
		echo '<div id="mds-rs-track-editor-root" data-post-id="' . esc_attr( (string) $post->ID ) . '">';
		echo '<p class="description">' . esc_html__( 'Loading Master Track Studio…', 'mds-release-studio' ) . '</p>';
		echo '</div>';
		echo '<input type="hidden" id="mds_track_editor_payload" name="mds_track_editor_payload" value="" />';
	}

	/**
	 * Saves Master Track meta box fields (supports React JSON payload and fallback fields).
	 *
	 * @param int      $post_id Track post ID.
	 * @param \WP_Post $post    Track post object.
	 * @return void
	 */
	public static function save_track_meta_box( int $post_id, \WP_Post $post ): void {
		unset( $post );
		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}
		if ( ! isset( $_POST['mds_master_track_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['mds_master_track_nonce'] ) ), 'mds_save_master_track' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		if ( ! empty( $_POST['mds_track_editor_payload'] ) ) {
			$raw_json = sanitize_textarea_field( (string) wp_unslash( $_POST['mds_track_editor_payload'] ) );
			$decoded  = json_decode( $raw_json, true );
			if ( is_array( $decoded ) ) {
				self::persist_fields( $post_id, $decoded );
				return;
			}
		}
		if ( isset( $_POST['mds_track_isrc'] ) ) {
			$ascap_id = sanitize_text_field( (string) wp_unslash( $_POST['mds_track_ascap_work_id'] ?? '' ) );
			$wids     = self::get_json_meta( $post_id, self::META_PRO_WORK_IDS );
			if ( '' !== $ascap_id ) {
				$wids['ASCAP'] = $ascap_id;
			} else {
				unset( $wids['ASCAP'] );
			}
			self::persist_fields(
				$post_id,
				array(
					'isrc'             => sanitize_text_field( (string) wp_unslash( $_POST['mds_track_isrc'] ?? '' ) ),
					'iswc'             => sanitize_text_field( (string) wp_unslash( $_POST['mds_track_iswc'] ?? '' ) ),
					'duration_seconds' => absint( wp_unslash( $_POST['mds_track_duration'] ?? 0 ) ),
					'soundcloud_urn'   => sanitize_text_field( (string) wp_unslash( $_POST['mds_track_sc_urn'] ?? '' ) ),
					'pro_work_ids'     => $wids,
				)
			);
		}
	}

	/**
	 * Renders search and filter dropdowns above the Tracks list table.
	 *
	 * @param string $post_type Active post type.
	 * @return void
	 */
	public static function render_list_filters( string $post_type ): void {
		if ( self::POST_TYPE !== $post_type ) {
			return;
		}
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only WP list-table filter GET params.
		$f_isrc  = sanitize_key( (string) ( $_GET['mds_f_isrc'] ?? '' ) );
		$f_iswc  = sanitize_key( (string) ( $_GET['mds_f_iswc'] ?? '' ) );
		$f_audio = sanitize_key( (string) ( $_GET['mds_f_audio'] ?? '' ) );
		$f_lyric = sanitize_key( (string) ( $_GET['mds_f_lyric'] ?? '' ) );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		?>
		<select name="mds_f_isrc" aria-label="<?php esc_attr_e( 'Filter by ISRC', 'mds-release-studio' ); ?>">
			<option value=""><?php esc_html_e( 'All ISRC', 'mds-release-studio' ); ?></option>
			<option value="has" <?php selected( $f_isrc, 'has' ); ?>><?php esc_html_e( 'Has ISRC', 'mds-release-studio' ); ?></option>
			<option value="missing" <?php selected( $f_isrc, 'missing' ); ?>><?php esc_html_e( 'Missing ISRC', 'mds-release-studio' ); ?></option>
		</select>
		<select name="mds_f_iswc" aria-label="<?php esc_attr_e( 'Filter by ISWC', 'mds-release-studio' ); ?>">
			<option value=""><?php esc_html_e( 'All ISWC', 'mds-release-studio' ); ?></option>
			<option value="has" <?php selected( $f_iswc, 'has' ); ?>><?php esc_html_e( 'Has ISWC', 'mds-release-studio' ); ?></option>
			<option value="missing" <?php selected( $f_iswc, 'missing' ); ?>><?php esc_html_e( 'Missing ISWC', 'mds-release-studio' ); ?></option>
		</select>
		<select name="mds_f_audio" aria-label="<?php esc_attr_e( 'Filter by Full Audio', 'mds-release-studio' ); ?>">
			<option value=""><?php esc_html_e( 'All Audio', 'mds-release-studio' ); ?></option>
			<option value="has" <?php selected( $f_audio, 'has' ); ?>><?php esc_html_e( 'Has Full Audio', 'mds-release-studio' ); ?></option>
			<option value="missing" <?php selected( $f_audio, 'missing' ); ?>><?php esc_html_e( 'No Full Audio', 'mds-release-studio' ); ?></option>
		</select>
		<select name="mds_f_lyric" aria-label="<?php esc_attr_e( 'Filter by Lyrics', 'mds-release-studio' ); ?>">
			<option value=""><?php esc_html_e( 'All Lyrics', 'mds-release-studio' ); ?></option>
			<option value="has" <?php selected( $f_lyric, 'has' ); ?>><?php esc_html_e( 'Has Lyrics', 'mds-release-studio' ); ?></option>
			<option value="missing" <?php selected( $f_lyric, 'missing' ); ?>><?php esc_html_e( 'Missing Lyrics', 'mds-release-studio' ); ?></option>
		</select>
		<?php
	}

	/**
	 * Applies Tracks list-table dropdown filters and ISRC/ISWC/PRO search matching.
	 *
	 * @param \WP_Query $query Current query.
	 * @return void
	 */
	public static function apply_list_filters( \WP_Query $query ): void {
		if ( ! is_admin() || ! $query->is_main_query() || self::POST_TYPE !== $query->get( 'post_type' ) ) {
			return;
		}
		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only WP list-table filter GET params.
		$f_isrc  = sanitize_key( (string) ( $_GET['mds_f_isrc'] ?? '' ) );
		$f_iswc  = sanitize_key( (string) ( $_GET['mds_f_iswc'] ?? '' ) );
		$f_audio = sanitize_key( (string) ( $_GET['mds_f_audio'] ?? '' ) );
		$f_lyric = sanitize_key( (string) ( $_GET['mds_f_lyric'] ?? '' ) );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended

		$meta_query = (array) $query->get( 'meta_query' );
		if ( 'has' === $f_isrc ) {
			$meta_query[] = array(
				'key'     => self::META_ISRC,
				'value'   => '',
				'compare' => '!=',
			);
		} elseif ( 'missing' === $f_isrc ) {
			$meta_query[] = array(
				'relation' => 'OR',
				array(
					'key'     => self::META_ISRC,
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'     => self::META_ISRC,
					'value'   => '',
					'compare' => '=',
				),
			);
		}
		if ( 'has' === $f_iswc ) {
			$meta_query[] = array(
				'key'     => self::META_ISWC,
				'value'   => '',
				'compare' => '!=',
			);
		} elseif ( 'missing' === $f_iswc ) {
			$meta_query[] = array(
				'relation' => 'OR',
				array(
					'key'     => self::META_ISWC,
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'     => self::META_ISWC,
					'value'   => '',
					'compare' => '=',
				),
			);
		}
		if ( 'has' === $f_audio ) {
			$meta_query[] = array(
				'relation' => 'OR',
				array(
					'key'     => self::META_SC_URN,
					'value'   => '',
					'compare' => '!=',
				),
				array(
					'key'     => self::META_AUDIO_ATTACHMENT_ID,
					'value'   => 0,
					'compare' => '>',
					'type'    => 'NUMERIC',
				),
				array(
					'key'     => self::META_AUDIO_EXTERNAL_URL,
					'value'   => '',
					'compare' => '!=',
				),
			);
		} elseif ( 'missing' === $f_audio ) {
			$meta_query[] = array(
				'relation' => 'AND',
				array(
					'relation' => 'OR',
					array(
						'key'     => self::META_SC_URN,
						'compare' => 'NOT EXISTS',
					),
					array(
						'key'     => self::META_SC_URN,
						'value'   => '',
						'compare' => '=',
					),
				),
				array(
					'key'     => self::META_AUDIO_ATTACHMENT_ID,
					'compare' => 'NOT EXISTS',
				),
				array(
					'relation' => 'OR',
					array(
						'key'     => self::META_AUDIO_EXTERNAL_URL,
						'compare' => 'NOT EXISTS',
					),
					array(
						'key'     => self::META_AUDIO_EXTERNAL_URL,
						'value'   => '',
						'compare' => '=',
					),
				),
			);
		}
		if ( 'has' === $f_lyric ) {
			$meta_query[] = array(
				'key'     => self::META_LYRIC_ID,
				'value'   => 0,
				'compare' => '>',
				'type'    => 'NUMERIC',
			);
		} elseif ( 'missing' === $f_lyric ) {
			$meta_query[] = array(
				'relation' => 'OR',
				array(
					'key'     => self::META_LYRIC_ID,
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'     => self::META_LYRIC_ID,
					'value'   => 0,
					'compare' => '<=',
					'type'    => 'NUMERIC',
				),
			);
		}
		if ( ! empty( $meta_query ) ) {
			$query->set( 'meta_query', $meta_query );
		}
	}

	/**
	 * Custom list-table columns for Master Tracks.
	 *
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string>
	 */
	public static function filter_columns( array $columns ): array {
		return array(
			'cb'           => $columns['cb'] ?? '<input type="checkbox" />',
			'title'        => __( 'Track Title', 'mds-release-studio' ),
			'mds_isrc'     => __( 'ISRC', 'mds-release-studio' ),
			'mds_iswc'     => __( 'ISWC', 'mds-release-studio' ),
			'mds_work_ids' => __( 'PRO Work IDs', 'mds-release-studio' ),
			'mds_releases' => __( 'Releases', 'mds-release-studio' ),
			'date'         => $columns['date'] ?? __( 'Date', 'mds-release-studio' ),
		);
	}

	/**
	 * Renders Master Track custom columns.
	 *
	 * @param string $column  Column key.
	 * @param int    $post_id Track post ID.
	 * @return void
	 */
	public static function render_column( string $column, int $post_id ): void {
		if ( 'mds_isrc' === $column ) {
			$v = (string) get_post_meta( $post_id, self::META_ISRC, true );
			echo '' !== $v ? '<code>' . esc_html( $v ) . '</code>' : '—';
		} elseif ( 'mds_iswc' === $column ) {
			$v = (string) get_post_meta( $post_id, self::META_ISWC, true );
			echo '' !== $v ? '<code>' . esc_html( $v ) . '</code>' : '—';
		} elseif ( 'mds_work_ids' === $column ) {
			$wids = self::get_json_meta( $post_id, self::META_PRO_WORK_IDS );
			if ( empty( $wids ) ) {
				echo '—';
			} else {
				$parts = array();
				foreach ( $wids as $s => $id ) {
					$parts[] = esc_html( (string) $s . ': ' . (string) $id );
				}
				echo '<code>' . implode( ', ', $parts ) . '</code>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
			}
		} elseif ( 'mds_releases' === $column ) {
			$rids = self::get_json_meta( $post_id, self::META_RELEASE_IDS );
			echo esc_html( (string) count( $rids ) );
		}
	}
}
