<?php
/**
 * Admin-only Master Lyrics CPT (`lyric`) — Single Source of Truth for song lyrics,
 * clean/radio/remix variations, synced LRC, translations, and copyright ownership.
 *
 * Multiple Master Tracks (`track`) can share one Lyric Sheet (fixing a typo once updates
 * every linked recording), or a Radio Edit / Clean / Disco Mix can link to its own Lyric
 * variant even when ISRCs are identical.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     3.7.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages the `lyric` CPT, automatic migration of existing Release/Track lyrics,
 * admin columns/metabox, and bidirectional propagation to linked Master Tracks & Releases.
 *
 * @since 3.7.0
 */
final class LyricModel {

	public const POST_TYPE         = 'lyric';
	public const MIGRATED_OPTION   = 'mds_rs_lyrics_migrated_v1';
	public const META_VARIANT      = '_mds_lyric_variant';
	public const META_ISWC         = '_mds_lyric_iswc';
	public const META_OWNERSHIP    = '_mds_lyric_ownership';
	public const META_LANGUAGE     = '_mds_lyric_language';
	public const META_EXPLICIT     = '_mds_lyric_explicit';
	public const META_INSTRUMENTAL = '_mds_lyric_instrumental';
	public const META_PLAIN        = '_mds_lyric_plain';
	public const META_SYNCED_LRC   = '_mds_lyric_synced_lrc';
	public const META_EXTERNAL_URL = '_mds_lyric_external_url';
	public const META_TRANSLATIONS = '_mds_lyric_translations';
	public const META_TRACK_IDS    = '_mds_lyric_track_ids';

	/**
	 * Valid ownership modes.
	 *
	 * @var string[]
	 */
	public const OWNERSHIP_MODES = array( 'owned', 'licensed', 'link_only' );

	/**
	 * Common variation presets.
	 *
	 * @var string[]
	 */
	public const DEFAULT_VARIANTS = array(
		'Original',
		'Radio Edit',
		'Clean',
		'Explicit',
		'Acoustic',
		'Live',
		'Remix',
		'Disco Mix',
		'Extended Mix',
		'Instrumental',
	);

	/**
	 * Re-entrancy guard preventing Lyric -> Track -> Release -> Lyric loops.
	 *
	 * @var bool
	 */
	private static bool $syncing = false;

	/**
	 * Registers hooks for migration, admin columns, and meta box.
	 *
	 * @return void
	 */
	public static function register_hooks(): void {
		add_action( 'admin_init', array( self::class, 'maybe_migrate_existing_lyrics' ), 35 );
		add_action( 'add_meta_boxes_' . self::POST_TYPE, array( self::class, 'register_meta_boxes' ) );
		add_action( 'save_post_' . self::POST_TYPE, array( self::class, 'save_meta_box' ), 10, 2 );
		add_filter( 'manage_' . self::POST_TYPE . '_posts_columns', array( self::class, 'filter_columns' ) );
		add_action( 'manage_' . self::POST_TYPE . '_posts_custom_column', array( self::class, 'render_column' ), 10, 2 );
	}

	/**
	 * One-time idempotent migration of existing Track/Release lyrics into `lyric` CPT posts.
	 *
	 * @return int Number of Lyric posts created or linked.
	 */
	public static function maybe_migrate_existing_lyrics(): int {
		if ( ! post_type_exists( self::POST_TYPE ) || get_option( self::MIGRATED_OPTION ) ) {
			return 0;
		}
		$count = self::migrate_all_existing();
		update_option( self::MIGRATED_OPTION, '1', false );
		return $count;
	}

	/**
	 * Migrates existing Master Track `_mds_track_lyrics` and Release `_mds_md_lyrics`
	 * into `lyric` CPT posts and binds `lyric_id` onto Master Tracks.
	 *
	 * @return int Total lyric sheets created or linked.
	 */
	public static function migrate_all_existing(): int {
		if ( ! post_type_exists( self::POST_TYPE ) ) {
			return 0;
		}
		$migrated = 0;

		if ( post_type_exists( TrackModel::POST_TYPE ) ) {
			$track_ids = get_posts(
				array(
					'post_type'      => TrackModel::POST_TYPE,
					'post_status'    => array( 'publish', 'draft', 'private' ),
					'posts_per_page' => 250,
					'fields'         => 'ids',
				)
			);
			foreach ( $track_ids as $tid ) {
				$tid       = (int) $tid;
				$lyric_id  = (int) get_post_meta( $tid, TrackModel::META_LYRIC_ID, true );
				$raw_lyric = get_post_meta( $tid, TrackModel::META_LYRICS, true );
				$entry     = is_string( $raw_lyric ) ? json_decode( $raw_lyric, true ) : $raw_lyric;
				if ( $lyric_id > 0 || ! is_array( $entry ) || ! self::has_content( $entry ) ) {
					continue;
				}
				$title = html_entity_decode( (string) get_the_title( $tid ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
				$iswc  = (string) get_post_meta( $tid, TrackModel::META_ISWC, true );
				$entry['iswc'] = $iswc;
				$created_id    = self::save_entry( 0, $entry, $tid, $title );
				if ( $created_id > 0 ) {
					++$migrated;
				}
			}
		}

		return $migrated;
	}

	/**
	 * Checks whether a lyric entry contains meaningful content worth storing as a Lyric post.
	 *
	 * @param array<string, mixed> $entry Lyric data.
	 * @return bool
	 */
	public static function has_content( array $entry ): bool {
		return '' !== trim( (string) ( $entry['plain'] ?? '' ) )
			|| '' !== trim( (string) ( $entry['synced_lrc'] ?? $entry['lrc'] ?? '' ) )
			|| '' !== trim( (string) ( $entry['external_url'] ?? '' ) )
			|| ! empty( $entry['instrumental'] )
			|| ! empty( $entry['translations'] );
	}

	/**
	 * Returns a normalized lyric entry from a `lyric` CPT post ID.
	 *
	 * @param int $lyric_id Lyric post ID.
	 * @return array<string, mixed>
	 */
	public static function get_entry( int $lyric_id ): array {
		$post = $lyric_id > 0 ? get_post( $lyric_id ) : null;
		if ( ! $post instanceof \WP_Post || self::POST_TYPE !== $post->post_type ) {
			return array();
		}
		$trans_raw = get_post_meta( $lyric_id, self::META_TRANSLATIONS, true );
		$trans     = is_string( $trans_raw ) ? json_decode( $trans_raw, true ) : $trans_raw;
		$tids_raw  = get_post_meta( $lyric_id, self::META_TRACK_IDS, true );
		$tids      = is_string( $tids_raw ) ? json_decode( $tids_raw, true ) : $tids_raw;

		$ownership = (string) get_post_meta( $lyric_id, self::META_OWNERSHIP, true );
		if ( ! in_array( $ownership, self::OWNERSHIP_MODES, true ) ) {
			$ownership = 'owned';
		}
		$lang    = (string) get_post_meta( $lyric_id, self::META_LANGUAGE, true );
		$variant = (string) get_post_meta( $lyric_id, self::META_VARIANT, true );

		return array(
			'lyric_id'     => $lyric_id,
			'title'        => html_entity_decode( (string) $post->post_title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
			'variant'      => '' !== $variant ? $variant : 'Original',
			'iswc'         => (string) get_post_meta( $lyric_id, self::META_ISWC, true ),
			'ownership'    => $ownership,
			'language'     => '' !== $lang ? $lang : 'en',
			'explicit'     => '1' === (string) get_post_meta( $lyric_id, self::META_EXPLICIT, true ),
			'instrumental' => '1' === (string) get_post_meta( $lyric_id, self::META_INSTRUMENTAL, true ),
			'plain'        => (string) get_post_meta( $lyric_id, self::META_PLAIN, true ),
			'synced_lrc'   => (string) get_post_meta( $lyric_id, self::META_SYNCED_LRC, true ),
			'external_url' => (string) get_post_meta( $lyric_id, self::META_EXTERNAL_URL, true ),
			'translations' => is_array( $trans ) ? $trans : array(),
			'track_ids'    => is_array( $tids ) ? array_values( array_unique( array_filter( array_map( 'intval', $tids ) ) ) ) : array(),
		);
	}

	/**
	 * Creates or updates a `lyric` CPT post, links it to `$track_id` when provided,
	 * and propagates the updated lyrics to all linked Master Tracks & sibling Releases.
	 *
	 * @param int                  $lyric_id      Existing Lyric post ID (0 to create new).
	 * @param array<string, mixed> $data          Lyric fields (`plain`, `synced_lrc`, `variant`, etc.).
	 * @param int                  $track_id      Optional Master Track ID to bind.
	 * @param string               $default_title Fallback post title when creating new.
	 * @return int Lyric post ID (0 on failure).
	 */
	public static function save_entry( int $lyric_id, array $data, int $track_id = 0, string $default_title = '' ): int {
		if ( ! post_type_exists( self::POST_TYPE ) ) {
			return 0;
		}
		if ( $lyric_id > 0 ) {
			$existing = get_post( $lyric_id );
			if ( ! $existing instanceof \WP_Post || self::POST_TYPE !== $existing->post_type ) {
				$lyric_id = 0;
			}
		}

		$variant = sanitize_text_field( (string) ( $data['variant'] ?? '' ) );
		if ( '' === $variant ) {
			$existing_variant = $lyric_id > 0 ? (string) get_post_meta( $lyric_id, self::META_VARIANT, true ) : '';
			$variant          = '' !== $existing_variant ? $existing_variant : 'Original';
		}

		$title = sanitize_text_field( (string) ( $data['title'] ?? '' ) );
		if ( '' === $title ) {
			if ( $lyric_id > 0 ) {
				$title = html_entity_decode( (string) get_the_title( $lyric_id ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
			} else {
				$base  = '' !== trim( $default_title ) ? trim( $default_title ) : __( 'Untitled Lyrics', 'mds-release-studio' );
				$title = 'Original' !== $variant && false === stripos( $base, $variant ) ? $base . ' (' . $variant . ')' : $base;
			}
		}

		$was_syncing   = self::$syncing;
		self::$syncing = true;
		try {
			if ( $lyric_id <= 0 ) {
				$inserted = wp_insert_post(
					array(
						'post_type'   => self::POST_TYPE,
						'post_title'  => $title,
						'post_status' => 'publish',
					),
					true
				);
				if ( is_wp_error( $inserted ) || ! is_int( $inserted ) || $inserted <= 0 ) {
					return 0;
				}
				$lyric_id = $inserted;
			} elseif ( '' !== $title && get_the_title( $lyric_id ) !== $title ) {
				wp_update_post(
					array(
						'ID'         => $lyric_id,
						'post_title' => $title,
					)
				);
			}

			$ownership = (string) ( $data['ownership'] ?? 'owned' );
			if ( ! in_array( $ownership, self::OWNERSHIP_MODES, true ) ) {
				$ownership = 'owned';
			}
			$lang = strtolower( preg_replace( '/[^a-zA-Z\-]/', '', (string) ( $data['language'] ?? 'en' ) ) ?? 'en' );
			$iswc = TracklistStore::normalize_iswc( (string) ( $data['iswc'] ?? '' ) );

			update_post_meta( $lyric_id, self::META_VARIANT, $variant );
			if ( '' !== $iswc ) {
				update_post_meta( $lyric_id, self::META_ISWC, $iswc );
			}
			update_post_meta( $lyric_id, self::META_OWNERSHIP, $ownership );
			update_post_meta( $lyric_id, self::META_LANGUAGE, '' !== $lang ? $lang : 'en' );
			update_post_meta( $lyric_id, self::META_EXPLICIT, ! empty( $data['explicit'] ) ? '1' : '' );
			update_post_meta( $lyric_id, self::META_INSTRUMENTAL, ! empty( $data['instrumental'] ) ? '1' : '' );
			update_post_meta( $lyric_id, self::META_PLAIN, self::sanitize_multiline( (string) ( $data['plain'] ?? '' ) ) );
			update_post_meta( $lyric_id, self::META_SYNCED_LRC, self::sanitize_multiline( (string) ( $data['synced_lrc'] ?? $data['lrc'] ?? '' ) ) );
			update_post_meta( $lyric_id, self::META_EXTERNAL_URL, esc_url_raw( (string) ( $data['external_url'] ?? '' ) ) );

			$translations = array();
			if ( isset( $data['translations'] ) && is_array( $data['translations'] ) ) {
				foreach ( $data['translations'] as $t_lang => $t_text ) {
					$lcode = strtolower( preg_replace( '/[^a-zA-Z\-]/', '', (string) $t_lang ) ?? '' );
					$ltext = self::sanitize_multiline( (string) $t_text );
					if ( '' !== $lcode && '' !== $ltext ) {
						$translations[ $lcode ] = $ltext;
					}
				}
			}
			update_post_meta( $lyric_id, self::META_TRANSLATIONS, wp_slash( (string) wp_json_encode( $translations, JSON_INVALID_UTF8_SUBSTITUTE ) ) );

			if ( $track_id > 0 ) {
				self::link_track( $lyric_id, $track_id );
			}

			self::propagate_to_linked_tracks( $lyric_id );
		} finally {
			self::$syncing = $was_syncing;
		}

		return $lyric_id;
	}

	/**
	 * Links a Master Track to a Lyric CPT post (and unlinks any previous Lyric post on that Track).
	 *
	 * @param int $lyric_id Lyric post ID.
	 * @param int $track_id Master Track post ID.
	 * @return void
	 */
	public static function link_track( int $lyric_id, int $track_id ): void {
		if ( $lyric_id <= 0 || $track_id <= 0 ) {
			return;
		}
		$prev_lyric_id = (int) get_post_meta( $track_id, TrackModel::META_LYRIC_ID, true );
		if ( $prev_lyric_id > 0 && $prev_lyric_id !== $lyric_id ) {
			$prev_raw  = get_post_meta( $prev_lyric_id, self::META_TRACK_IDS, true );
			$prev_tids = is_string( $prev_raw ) ? json_decode( $prev_raw, true ) : $prev_raw;
			if ( is_array( $prev_tids ) ) {
				$prev_tids = array_values( array_diff( array_map( 'intval', $prev_tids ), array( $track_id ) ) );
				update_post_meta( $prev_lyric_id, self::META_TRACK_IDS, wp_slash( (string) wp_json_encode( $prev_tids ) ) );
			}
		}

		update_post_meta( $track_id, TrackModel::META_LYRIC_ID, $lyric_id );

		$raw  = get_post_meta( $lyric_id, self::META_TRACK_IDS, true );
		$tids = is_string( $raw ) ? json_decode( $raw, true ) : $raw;
		$tids = is_array( $tids ) ? array_map( 'intval', $tids ) : array();
		if ( ! in_array( $track_id, $tids, true ) ) {
			$tids[] = $track_id;
			update_post_meta( $lyric_id, self::META_TRACK_IDS, wp_slash( (string) wp_json_encode( array_values( array_unique( array_filter( $tids ) ) ) ) ) );
		}
	}

	/**
	 * Propagates a Lyric CPT's content to every linked Master Track and its Releases.
	 *
	 * @param int $lyric_id Lyric post ID.
	 * @return int Number of Master Tracks updated.
	 */
	public static function propagate_to_linked_tracks( int $lyric_id ): int {
		$entry = self::get_entry( $lyric_id );
		if ( empty( $entry ) ) {
			return 0;
		}
		$track_ids = $entry['track_ids'] ?? array();
		if ( empty( $track_ids ) ) {
			return 0;
		}

		$store_payload = array(
			'lyric_id'     => $lyric_id,
			'variant'      => $entry['variant'],
			'ownership'    => $entry['ownership'],
			'language'     => $entry['language'],
			'explicit'     => $entry['explicit'],
			'instrumental' => $entry['instrumental'],
			'plain'        => $entry['plain'],
			'synced_lrc'   => $entry['synced_lrc'],
			'external_url' => $entry['external_url'],
			'translations' => $entry['translations'],
		);
		$encoded       = wp_slash( (string) wp_json_encode( $store_payload, JSON_INVALID_UTF8_SUBSTITUTE ) );
		$updated       = 0;

		foreach ( $track_ids as $tid ) {
			$tid = (int) $tid;
			if ( $tid <= 0 ) {
				continue;
			}
			update_post_meta( $tid, TrackModel::META_LYRIC_ID, $lyric_id );
			update_post_meta( $tid, TrackModel::META_LYRICS, $encoded );
			++$updated;

			// Sync cached `_mds_md_lyrics` envelope on every Release referencing this Master Track.
			$rids_raw = get_post_meta( $tid, TrackModel::META_RELEASE_IDS, true );
			$rids     = is_string( $rids_raw ) ? json_decode( $rids_raw, true ) : $rids_raw;
			if ( ! is_array( $rids ) ) {
				continue;
			}
			foreach ( $rids as $rid ) {
				$rid = (int) $rid;
				if ( $rid <= 0 ) {
					continue;
				}
				$rows    = TracklistStore::get_tracklist( $rid );
				$rel_raw = get_post_meta( $rid, '_mds_md_lyrics', true );
				$rel_env = is_string( $rel_raw ) ? json_decode( $rel_raw, true ) : $rel_raw;
				if ( ! is_array( $rel_env ) ) {
					$rel_env = array(
						'schema_version' => 1,
						'tracks'         => array(),
					);
				}
				if ( ! is_array( $rel_env['tracks'] ?? null ) ) {
					$rel_env['tracks'] = array();
				}
				$changed = false;
				foreach ( $rows as $idx => $row ) {
					$row_tid = isset( $row['track_id'] ) ? (int) $row['track_id'] : 0;
					if ( $row_tid !== $tid ) {
						continue;
					}
					$key                       = 'track_id_' . $tid;
					$rel_env['tracks'][ $key ] = $store_payload;
					$changed                   = true;
				}
				if ( $changed ) {
					$encoded_rel = wp_slash( (string) wp_json_encode( $rel_env, JSON_INVALID_UTF8_SUBSTITUTE ) );
					update_post_meta( $rid, '_mds_md_lyrics', $encoded_rel );
					update_post_meta( $rid, LyricsStore::META_LYRICS, $encoded_rel );
				}
			}
		}

		return $updated;
	}

	/**
	 * Returns a lightweight catalog list of all Lyric CPT posts for dropdown pickers.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function list_all(): array {
		if ( ! post_type_exists( self::POST_TYPE ) ) {
			return array();
		}
		$posts = get_posts(
			array(
				'post_type'      => self::POST_TYPE,
				'post_status'    => array( 'publish', 'draft', 'private' ),
				'posts_per_page' => 250,
				'orderby'        => 'title',
				'order'          => 'ASC',
			)
		);
		$list  = array();
		foreach ( $posts as $p ) {
			if ( ! $p instanceof \WP_Post ) {
				continue;
			}
			$p_var  = (string) get_post_meta( $p->ID, self::META_VARIANT, true );
			$p_lang = (string) get_post_meta( $p->ID, self::META_LANGUAGE, true );
			$list[] = array(
				'id'       => $p->ID,
				'title'    => html_entity_decode( (string) $p->post_title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
				'variant'  => '' !== $p_var ? $p_var : 'Original',
				'iswc'     => (string) get_post_meta( $p->ID, self::META_ISWC, true ),
				'language' => '' !== $p_lang ? $p_lang : 'en',
				'explicit' => '1' === (string) get_post_meta( $p->ID, self::META_EXPLICIT, true ),
				'has_lrc'  => '' !== trim( (string) get_post_meta( $p->ID, self::META_SYNCED_LRC, true ) ),
			);
		}
		return $list;
	}

	/**
	 * Registers the Master Lyrics meta box on `lyric` edit screens.
	 *
	 * @return void
	 */
	public static function register_meta_boxes(): void {
		add_meta_box(
			'mds_lyric_details',
			__( 'Lyric Sheet Details & Linked Tracks', 'mds-release-studio' ),
			array( self::class, 'render_meta_box' ),
			self::POST_TYPE,
			'normal',
			'high'
		);
	}

	/**
	 * Renders the Lyric Sheet meta box.
	 *
	 * @param \WP_Post $post Lyric post.
	 * @return void
	 */
	public static function render_meta_box( \WP_Post $post ): void {
		wp_nonce_field( 'mds_lyric_save', 'mds_lyric_nonce' );
		$entry = self::get_entry( $post->ID );
		?>
		<table class="form-table" role="presentation">
			<tr>
				<th><label for="mds_lyric_variant"><?php esc_html_e( 'Variation', 'mds-release-studio' ); ?></label></th>
				<td>
					<input type="text" id="mds_lyric_variant" name="mds_lyric_variant" list="mds_lyric_variant_presets" value="<?php echo esc_attr( (string) ( $entry['variant'] ?? 'Original' ) ); ?>" class="regular-text" placeholder="Original, Radio Edit, Clean, Disco Mix" />
					<datalist id="mds_lyric_variant_presets">
						<?php foreach ( self::DEFAULT_VARIANTS as $preset ) : ?>
							<option value="<?php echo esc_attr( $preset ); ?>"></option>
						<?php endforeach; ?>
					</datalist>
				</td>
			</tr>
			<tr>
				<th><label for="mds_lyric_iswc"><?php esc_html_e( 'Composition ISWC', 'mds-release-studio' ); ?></label></th>
				<td><input type="text" id="mds_lyric_iswc" name="mds_lyric_iswc" value="<?php echo esc_attr( (string) ( $entry['iswc'] ?? '' ) ); ?>" class="regular-text code" placeholder="T-123.456.789-0" /></td>
			</tr>
			<tr>
				<th><label for="mds_lyric_ownership"><?php esc_html_e( 'Ownership & Rights Mode', 'mds-release-studio' ); ?></label></th>
				<td>
					<select id="mds_lyric_ownership" name="mds_lyric_ownership">
						<option value="owned" <?php selected( (string) ( $entry['ownership'] ?? 'owned' ), 'owned' ); ?>><?php esc_html_e( 'Original / Owned', 'mds-release-studio' ); ?></option>
						<option value="licensed" <?php selected( (string) ( $entry['ownership'] ?? 'owned' ), 'licensed' ); ?>><?php esc_html_e( 'Licensed (Cover / Co-Write)', 'mds-release-studio' ); ?></option>
						<option value="link_only" <?php selected( (string) ( $entry['ownership'] ?? 'owned' ), 'link_only' ); ?>><?php esc_html_e( 'Link Only (External)', 'mds-release-studio' ); ?></option>
					</select>
				</td>
			</tr>
			<tr>
				<th><label for="mds_lyric_language"><?php esc_html_e( 'Language (ISO 639-1)', 'mds-release-studio' ); ?></label></th>
				<td>
					<input type="text" id="mds_lyric_language" name="mds_lyric_language" value="<?php echo esc_attr( (string) ( $entry['language'] ?? 'en' ) ); ?>" class="small-text" />
					<label style="margin-left:16px;"><input type="checkbox" name="mds_lyric_explicit" value="1" <?php checked( ! empty( $entry['explicit'] ) ); ?> /> <?php esc_html_e( 'Explicit', 'mds-release-studio' ); ?></label>
					<label style="margin-left:12px;"><input type="checkbox" name="mds_lyric_instrumental" value="1" <?php checked( ! empty( $entry['instrumental'] ) ); ?> /> <?php esc_html_e( 'Instrumental', 'mds-release-studio' ); ?></label>
				</td>
			</tr>
			<tr>
				<th><label for="mds_lyric_plain"><?php esc_html_e( 'Plain Lyrics', 'mds-release-studio' ); ?></label></th>
				<td><textarea id="mds_lyric_plain" name="mds_lyric_plain" rows="10" class="large-text" style="font-family:monospace;"><?php echo esc_textarea( (string) ( $entry['plain'] ?? '' ) ); ?></textarea></td>
			</tr>
			<tr>
				<th><label for="mds_lyric_synced_lrc"><?php esc_html_e( 'Time-Synced Lyrics (LRC)', 'mds-release-studio' ); ?></label></th>
				<td><textarea id="mds_lyric_synced_lrc" name="mds_lyric_synced_lrc" rows="10" class="large-text" style="font-family:monospace;"><?php echo esc_textarea( (string) ( $entry['synced_lrc'] ?? '' ) ); ?></textarea></td>
			</tr>
			<tr>
				<th><label for="mds_lyric_external_url"><?php esc_html_e( 'External Lyrics URL', 'mds-release-studio' ); ?></label></th>
				<td><input type="url" id="mds_lyric_external_url" name="mds_lyric_external_url" value="<?php echo esc_attr( (string) ( $entry['external_url'] ?? '' ) ); ?>" class="regular-text" placeholder="https://..." /></td>
			</tr>
			<tr>
				<th><?php esc_html_e( 'Linked Master Tracks', 'mds-release-studio' ); ?></th>
				<td>
					<?php
					$tids = is_array( $entry['track_ids'] ?? null ) ? $entry['track_ids'] : array();
					if ( empty( $tids ) ) {
						echo '<em>' . esc_html__( 'No Master Tracks linked yet.', 'mds-release-studio' ) . '</em>';
					} else {
						echo '<ul style="margin:0;">';
						foreach ( $tids as $tid ) {
							$edit_url = get_edit_post_link( (int) $tid );
							$t_title  = get_the_title( (int) $tid );
							$t_isrc   = (string) get_post_meta( (int) $tid, TrackModel::META_ISRC, true );
							if ( '' !== $t_title ) {
								echo '<li><a href="' . esc_url( (string) $edit_url ) . '">' . esc_html( $t_title ) . '</a>' . ( '' !== $t_isrc ? ' <code>' . esc_html( $t_isrc ) . '</code>' : '' ) . '</li>';
							}
						}
						echo '</ul>';
					}
					?>
				</td>
			</tr>
		</table>
		<?php
	}

	/**
	 * Saves the Lyric Sheet meta box and propagates changes to all linked Master Tracks & Releases.
	 *
	 * @param int      $post_id Post ID.
	 * @param \WP_Post $post    Post object.
	 * @return void
	 */
	public static function save_meta_box( int $post_id, \WP_Post $post ): void {
		if ( self::$syncing || self::POST_TYPE !== $post->post_type || ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) ) {
			return;
		}
		if ( ! isset( $_POST['mds_lyric_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( (string) wp_unslash( $_POST['mds_lyric_nonce'] ) ), 'mds_lyric_save' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		$data = array(
			'title'        => html_entity_decode( (string) $post->post_title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
			'variant'      => sanitize_text_field( (string) wp_unslash( $_POST['mds_lyric_variant'] ?? 'Original' ) ),
			'iswc'         => sanitize_text_field( (string) wp_unslash( $_POST['mds_lyric_iswc'] ?? '' ) ),
			'ownership'    => sanitize_text_field( (string) wp_unslash( $_POST['mds_lyric_ownership'] ?? 'owned' ) ),
			'language'     => sanitize_text_field( (string) wp_unslash( $_POST['mds_lyric_language'] ?? 'en' ) ),
			'explicit'     => ! empty( $_POST['mds_lyric_explicit'] ),
			'instrumental' => ! empty( $_POST['mds_lyric_instrumental'] ),
			'plain'        => sanitize_textarea_field( (string) wp_unslash( $_POST['mds_lyric_plain'] ?? '' ) ),
			'synced_lrc'   => sanitize_textarea_field( (string) wp_unslash( $_POST['mds_lyric_synced_lrc'] ?? '' ) ),
			'external_url' => esc_url_raw( (string) wp_unslash( $_POST['mds_lyric_external_url'] ?? '' ) ),
		);
		self::save_entry( $post_id, $data );
	}

	/**
	 * Custom list-table columns for Master Lyrics.
	 *
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string>
	 */
	public static function filter_columns( array $columns ): array {
		return array(
			'cb'            => $columns['cb'] ?? '<input type="checkbox" />',
			'title'         => __( 'Lyric Sheet', 'mds-release-studio' ),
			'mds_variant'   => __( 'Variation', 'mds-release-studio' ),
			'mds_iswc'      => __( 'ISWC', 'mds-release-studio' ),
			'mds_status'    => __( 'Format', 'mds-release-studio' ),
			'mds_explicit'  => __( 'Advisory', 'mds-release-studio' ),
			'mds_tracks'    => __( 'Tracks', 'mds-release-studio' ),
			'date'          => $columns['date'] ?? __( 'Date', 'mds-release-studio' ),
		);
	}

	/**
	 * Renders custom list-table column values for Master Lyrics.
	 *
	 * @param string $column  Column key.
	 * @param int    $post_id Lyric post ID.
	 * @return void
	 */
	public static function render_column( string $column, int $post_id ): void {
		switch ( $column ) {
			case 'mds_variant':
				$v = (string) get_post_meta( $post_id, self::META_VARIANT, true );
				echo esc_html( '' !== $v ? $v : 'Original' );
				break;
			case 'mds_iswc':
				$iswc = (string) get_post_meta( $post_id, self::META_ISWC, true );
				echo '' !== $iswc ? '<code>' . esc_html( $iswc ) . '</code>' : '&mdash;';
				break;
			case 'mds_status':
				$lrc   = trim( (string) get_post_meta( $post_id, self::META_SYNCED_LRC, true ) );
				$plain = trim( (string) get_post_meta( $post_id, self::META_PLAIN, true ) );
				$inst  = '1' === (string) get_post_meta( $post_id, self::META_INSTRUMENTAL, true );
				if ( '' !== $lrc ) {
					echo esc_html__( 'Synced LRC', 'mds-release-studio' );
				} elseif ( '' !== $plain ) {
					echo esc_html__( 'Plain Text', 'mds-release-studio' );
				} elseif ( $inst ) {
					echo esc_html__( 'Instrumental', 'mds-release-studio' );
				} else {
					echo '&mdash;';
				}
				break;
			case 'mds_explicit':
				echo '1' === (string) get_post_meta( $post_id, self::META_EXPLICIT, true )
					? esc_html__( 'Explicit', 'mds-release-studio' )
					: esc_html__( 'Clean', 'mds-release-studio' );
				break;
			case 'mds_tracks':
				$raw  = get_post_meta( $post_id, self::META_TRACK_IDS, true );
				$tids = is_string( $raw ) ? json_decode( $raw, true ) : $raw;
				echo esc_html( (string) ( is_array( $tids ) ? count( $tids ) : 0 ) );
				break;
		}
	}

	/**
	 * Normalizes multiline lyric text while preserving line breaks.
	 *
	 * @param string $text Raw lyric text.
	 * @return string
	 */
	private static function sanitize_multiline( string $text ): string {
		$text = str_replace( array( "\r\n", "\r" ), "\n", $text );
		$text = wp_strip_all_tags( $text, false );
		return trim( $text );
	}
}
