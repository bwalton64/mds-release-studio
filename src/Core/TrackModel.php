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

	public const POST_TYPE          = 'track';
	public const MIGRATED_OPTION    = 'mds_rs_tracks_migrated_v1';
	public const META_ISRC          = '_mds_track_isrc';
	public const META_ISWC          = '_mds_track_iswc';
	public const META_PRO_WORK_IDS  = '_mds_track_pro_work_ids';
	public const META_DURATION      = '_mds_track_duration';
	public const META_EXPLICIT      = '_mds_track_explicit';
	public const META_SC_URN        = '_mds_track_soundcloud_urn';
	public const META_LINKS         = '_mds_track_streaming_links';
	public const META_RELEASE_IDS   = '_mds_track_release_ids';
	public const META_SPLITS        = '_mds_track_splits';
	public const META_MASTER_SPLITS = '_mds_track_master_splits';
	public const META_SYNC          = '_mds_track_sync';
	public const META_LYRICS        = '_mds_track_lyrics';
	public const META_LYRIC_ID      = '_mds_track_lyric_id';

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
	 * Hydrates any empty canonical fields on a Release track row from its bound Master Track CPT.
	 *
	 * @param array<string, mixed> $row      Release track row.
	 * @param int                  $track_id Master Track CPT post ID.
	 * @return array<string, mixed>
	 */
	public static function hydrate_row_from_master( array $row, int $track_id ): array {
		$m_isrc = (string) get_post_meta( $track_id, self::META_ISRC, true );
		$m_iswc = (string) get_post_meta( $track_id, self::META_ISWC, true );
		$m_dur  = (int) get_post_meta( $track_id, self::META_DURATION, true );
		$m_urn  = (string) get_post_meta( $track_id, self::META_SC_URN, true );
		$m_wids = self::get_json_meta( $track_id, self::META_PRO_WORK_IDS );
		$m_lnks = self::get_json_meta( $track_id, self::META_LINKS );
		$m_spl  = self::get_json_meta( $track_id, self::META_SPLITS );
		$m_mspl = self::get_json_meta( $track_id, self::META_MASTER_SPLITS );
		$m_sync = self::get_json_meta( $track_id, self::META_SYNC );

		if ( '' !== $m_isrc && '' === trim( (string) ( $row['isrc'] ?? '' ) ) ) {
			$row['isrc'] = $m_isrc;
		}
		if ( '' !== $m_iswc && '' === trim( (string) ( $row['iswc'] ?? '' ) ) ) {
			$row['iswc'] = $m_iswc;
		}
		if ( $m_dur > 0 && (int) ( $row['duration'] ?? 0 ) <= 0 ) {
			$row['duration'] = $m_dur;
		}
		if ( '' !== $m_urn && '' === trim( (string) ( $row['soundcloud_urn'] ?? '' ) ) ) {
			$row['soundcloud_urn'] = $m_urn;
		}
		if ( ! empty( $m_wids ) && empty( $row['pro_work_ids'] ) ) {
			$row['pro_work_ids'] = $m_wids;
		}
		if ( ! empty( $m_lnks ) && empty( $row['streaming_links'] ) ) {
			$row['streaming_links'] = $m_lnks;
		}
		if ( ! empty( $m_spl ) && empty( $row['splits'] ) ) {
			$row['splits'] = $m_spl;
		}
		if ( ! empty( $m_mspl ) && empty( $row['master_splits'] ) ) {
			$row['master_splits'] = $m_mspl;
		}
		if ( ! empty( $m_sync ) && empty( $row['sync'] ) ) {
			$row['sync'] = $m_sync;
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
	 * Renders the Master Track meta box.
	 *
	 * @param \WP_Post $post Track post.
	 * @return void
	 */
	public static function render_track_meta_box( \WP_Post $post ): void {
		$isrc     = (string) get_post_meta( $post->ID, self::META_ISRC, true );
		$iswc     = (string) get_post_meta( $post->ID, self::META_ISWC, true );
		$dur      = (int) get_post_meta( $post->ID, self::META_DURATION, true );
		$sc_urn   = (string) get_post_meta( $post->ID, self::META_SC_URN, true );
		$work_ids = self::get_json_meta( $post->ID, self::META_PRO_WORK_IDS );
		$rids     = self::get_json_meta( $post->ID, self::META_RELEASE_IDS );
		wp_nonce_field( 'mds_save_master_track', 'mds_master_track_nonce' );
		?>
		<table class="form-table">
			<tr>
				<th><label for="mds_track_isrc"><?php esc_html_e( 'ISRC (Master Recording)', 'mds-release-studio' ); ?></label></th>
				<td><input type="text" id="mds_track_isrc" name="mds_track_isrc" value="<?php echo esc_attr( $isrc ); ?>" class="regular-text code" placeholder="USRC17607839" /></td>
			</tr>
			<tr>
				<th><label for="mds_track_iswc"><?php esc_html_e( 'ISWC (Composition)', 'mds-release-studio' ); ?></label></th>
				<td><input type="text" id="mds_track_iswc" name="mds_track_iswc" value="<?php echo esc_attr( $iswc ); ?>" class="regular-text code" placeholder="T-123.456.789-0" /></td>
			</tr>
			<tr>
				<th><label for="mds_track_ascap_work_id"><?php esc_html_e( 'PRO Work IDs', 'mds-release-studio' ); ?></label></th>
				<td>
					<p class="description" style="margin-top:0;">
						<?php
						if ( empty( $work_ids ) ) {
							esc_html_e( 'No PRO Work IDs recorded yet. Use MDS Portal Autofill on ASCAP Member Access or enter below.', 'mds-release-studio' );
						} else {
							foreach ( $work_ids as $soc => $wid ) {
								echo '<code>' . esc_html( (string) $soc . ': ' . (string) $wid ) . '</code> ';
							}
						}
						?>
					</p>
					<input type="text" id="mds_track_ascap_work_id" name="mds_track_ascap_work_id" value="<?php echo esc_attr( (string) ( $work_ids['ASCAP'] ?? '' ) ); ?>" class="regular-text code" placeholder="<?php esc_attr_e( 'ASCAP Work ID (e.g. 912345678)', 'mds-release-studio' ); ?>" />
				</td>
			</tr>
			<tr>
				<th><label for="mds_track_duration"><?php esc_html_e( 'Duration (seconds)', 'mds-release-studio' ); ?></label></th>
				<td><input type="number" id="mds_track_duration" name="mds_track_duration" min="0" value="<?php echo esc_attr( (string) $dur ); ?>" class="small-text" /></td>
			</tr>
			<tr>
				<th><label for="mds_track_sc_urn"><?php esc_html_e( 'SoundCloud Track URN', 'mds-release-studio' ); ?></label></th>
				<td><input type="text" id="mds_track_sc_urn" name="mds_track_sc_urn" value="<?php echo esc_attr( $sc_urn ); ?>" class="regular-text code" placeholder="soundcloud:tracks:123456789" /></td>
			</tr>
			<tr>
				<th><?php esc_html_e( 'Linked Lyric Sheet', 'mds-release-studio' ); ?></th>
				<td>
					<?php
					$lyric_id = (int) get_post_meta( $post->ID, self::META_LYRIC_ID, true );
					$lp       = $lyric_id > 0 ? get_post( $lyric_id ) : null;
					if ( $lp instanceof \WP_Post && LyricModel::POST_TYPE === $lp->post_type ) {
						$l_var = (string) get_post_meta( $lp->ID, LyricModel::META_VARIANT, true );
						printf(
							'<a href="%s">%s</a>%s',
							esc_url( (string) get_edit_post_link( $lp->ID ) ),
							esc_html( $lp->post_title ),
							'' !== $l_var ? ' <span class="description">(' . esc_html( $l_var ) . ')</span>' : ''
						);
					} else {
						echo '<em>' . esc_html__( 'No Lyric Sheet linked yet.', 'mds-release-studio' ) . '</em> ';
						printf(
							'<a href="%s">%s</a>',
							esc_url( admin_url( 'post-new.php?post_type=' . LyricModel::POST_TYPE ) ),
							esc_html__( 'Create Lyric Sheet', 'mds-release-studio' )
						);
					}
					?>
				</td>
			</tr>
			<tr>
				<th><?php esc_html_e( 'Used On Releases', 'mds-release-studio' ); ?></th>
				<td>
					<?php
					if ( empty( $rids ) ) {
						echo '<em>' . esc_html__( 'Not linked to any releases yet.', 'mds-release-studio' ) . '</em>';
					} else {
						foreach ( $rids as $rid ) {
							$rp = get_post( (int) $rid );
							if ( $rp instanceof \WP_Post ) {
								printf(
									'<a href="%s" style="display:inline-block;margin-right:10px;">%s</a>',
									esc_url( (string) get_edit_post_link( $rp->ID ) ),
									esc_html( $rp->post_title )
								);
							}
						}
					}
					?>
				</td>
			</tr>
		</table>
		<?php
	}

	/**
	 * Saves Master Track meta box fields.
	 *
	 * @param int      $post_id Track post ID.
	 * @param \WP_Post $post    Track post object.
	 * @return void
	 */
	public static function save_track_meta_box( int $post_id, \WP_Post $post ): void {
		unset( $post );
		if ( ! isset( $_POST['mds_master_track_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['mds_master_track_nonce'] ) ), 'mds_save_master_track' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		update_post_meta( $post_id, self::META_ISRC, TracklistStore::normalize_isrc( sanitize_text_field( (string) wp_unslash( $_POST['mds_track_isrc'] ?? '' ) ) ) );
		update_post_meta( $post_id, self::META_ISWC, TracklistStore::normalize_iswc( sanitize_text_field( (string) wp_unslash( $_POST['mds_track_iswc'] ?? '' ) ) ) );
		update_post_meta( $post_id, self::META_DURATION, max( 0, absint( wp_unslash( $_POST['mds_track_duration'] ?? 0 ) ) ) );
		update_post_meta( $post_id, self::META_SC_URN, sanitize_text_field( (string) wp_unslash( $_POST['mds_track_sc_urn'] ?? '' ) ) );

		$ascap_id = sanitize_text_field( (string) wp_unslash( $_POST['mds_track_ascap_work_id'] ?? '' ) );
		$wids     = self::get_json_meta( $post_id, self::META_PRO_WORK_IDS );
		if ( '' !== $ascap_id ) {
			$wids['ASCAP'] = $ascap_id;
		} else {
			unset( $wids['ASCAP'] );
		}
		update_post_meta( $post_id, self::META_PRO_WORK_IDS, wp_slash( (string) wp_json_encode( $wids ) ) );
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
