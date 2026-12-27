<?php
/**
 * Unified Readiness Evaluator for Release, Artist, and Label CPTs.
 *
 * Single source of truth for the 2-pill readiness badge (Required + Growth)
 * mirrored identically in the CPT editor preamble and CPT list views.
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
 * Evaluates and renders unified Required + Growth readiness summaries.
 *
 * @since 3.4.0
 */
final class ReadinessEvaluator {

	/**
	 * Evaluates a Release, Artist, or Label record into Required & Growth counts.
	 *
	 * @param int $post_id Post ID.
	 * @return array{required_done:int,required_total:int,growth_done:int,growth_total:int,missing_required:array<int,string>}
	 */
	public static function evaluate( int $post_id ): array {
		$post      = get_post( $post_id );
		$post_type = $post instanceof \WP_Post ? (string) $post->post_type : 'release';

		$required = array();
		$growth   = array();

		$has_title = $post instanceof \WP_Post
			&& '' !== trim( (string) $post->post_title )
			&& __( 'Auto Draft', 'mds-release-studio' ) !== $post->post_title;
		$has_art   = has_post_thumbnail( $post_id );
		$has_body  = $post instanceof \WP_Post
			&& '' !== trim( wp_strip_all_tags( (string) $post->post_content ) );

		if ( 'release' === $post_type ) {
			$has_upc    = '' !== trim( (string) get_post_meta( $post_id, 'upc_ean', true ) );
			$has_artist = '' !== trim( (string) get_post_meta( $post_id, 'artist_id', true ) );
			$tracks     = TracklistStore::get_tracklist( $post_id );
			$has_tracks = ! empty( $tracks );
			$raw_links  = get_post_meta( $post_id, 'streaming_links', true );
			$links      = is_string( $raw_links ) ? json_decode( $raw_links, true ) : $raw_links;
			$has_stream = is_array( $links ) && count( $links ) > 0;
			$raw_buy    = get_post_meta( $post_id, 'buy_now_links', true );
			$buy_links  = is_string( $raw_buy ) ? json_decode( $raw_buy, true ) : $raw_buy;
			$has_buy    = ( is_array( $buy_links ) && count( $buy_links ) > 0 )
				|| '' !== trim( (string) get_post_meta( $post_id, 'buy_now_link', true ) );

			$required = array(
				array(
					'label' => __( 'Title', 'mds-release-studio' ),
					'done'  => $has_title,
				),
				array(
					'label' => __( 'Artwork', 'mds-release-studio' ),
					'done'  => $has_art,
				),
				array(
					'label' => __( 'UPC', 'mds-release-studio' ),
					'done'  => $has_upc,
				),
				array(
					'label' => __( 'Artist', 'mds-release-studio' ),
					'done'  => $has_artist,
				),
				array(
					'label' => __( 'Tracklist', 'mds-release-studio' ),
					'done'  => $has_tracks,
				),
			);
			$growth   = array(
				array(
					'label' => __( 'About', 'mds-release-studio' ),
					'done'  => $has_body,
				),
				array(
					'label' => __( 'Streaming', 'mds-release-studio' ),
					'done'  => $has_stream,
				),
				array(
					'label' => __( 'Store Links', 'mds-release-studio' ),
					'done'  => $has_buy,
				),
			);
		} elseif ( 'artist' === $post_type ) {
			$has_website = '' !== trim( (string) get_post_meta( $post_id, 'artist_homepage_url', true ) );
			$has_booking = '' !== trim( (string) get_post_meta( $post_id, 'artist_booking_email', true ) );

			$required = array(
				array(
					'label' => __( 'Name', 'mds-release-studio' ),
					'done'  => $has_title,
				),
				array(
					'label' => __( 'Photo', 'mds-release-studio' ),
					'done'  => $has_art,
				),
				array(
					'label' => __( 'Bio', 'mds-release-studio' ),
					'done'  => $has_body,
				),
			);
			$growth   = array(
				array(
					'label' => __( 'Website', 'mds-release-studio' ),
					'done'  => $has_website,
				),
				array(
					'label' => __( 'Booking Email', 'mds-release-studio' ),
					'done'  => $has_booking,
				),
			);
		} else {
			$has_website = '' !== trim( (string) get_post_meta( $post_id, LabelModel::META_HOMEPAGE, true ) );

			$required = array(
				array(
					'label' => __( 'Name', 'mds-release-studio' ),
					'done'  => $has_title,
				),
				array(
					'label' => __( 'Artwork', 'mds-release-studio' ),
					'done'  => $has_art,
				),
			);
			$growth   = array(
				array(
					'label' => __( 'Bio', 'mds-release-studio' ),
					'done'  => $has_body,
				),
				array(
					'label' => __( 'Website', 'mds-release-studio' ),
					'done'  => $has_website,
				),
			);
		}

		$required_done    = 0;
		$missing_required = array();
		foreach ( $required as $item ) {
			if ( ! empty( $item['done'] ) ) {
				++$required_done;
			} else {
				$missing_required[] = (string) $item['label'];
			}
		}

		$growth_done    = 0;
		$missing_growth = array();
		foreach ( $growth as $item ) {
			if ( ! empty( $item['done'] ) ) {
				++$growth_done;
			} else {
				$missing_growth[] = (string) $item['label'];
			}
		}

		$summary = array(
			'required_done'    => $required_done,
			'required_total'   => count( $required ),
			'growth_done'      => $growth_done,
			'growth_total'     => count( $growth ),
			'missing_required' => $missing_required,
			'missing_growth'   => $missing_growth,
		);

		/**
		 * Filters the unified record readiness summary (Required + Growth counts).
		 *
		 * @since 3.4.0
		 * @param array<string, mixed> $summary   Evaluated readiness summary.
		 * @param int                  $post_id   Record post ID.
		 * @param string               $post_type Post type slug (`release`, `artist`, `label`).
		 */
		$filtered = apply_filters( 'mds_rs_record_readiness_summary', $summary, $post_id, $post_type );
		return is_array( $filtered ) ? array_merge( $summary, $filtered ) : $summary;
	}

	/**
	 * Maps a completion percentage (0-100) to a graduated green/orange CSS tier class.
	 *
	 * @param int $pct Completion percentage.
	 * @return string CSS modifier class.
	 */
	private static function tier_class( int $pct ): string {
		if ( $pct >= 100 ) {
			return 'is-tier-100';
		}
		if ( $pct >= 75 ) {
			return 'is-tier-75';
		}
		if ( $pct >= 40 ) {
			return 'is-tier-40';
		}
		return 'is-tier-0';
	}

	/**
	 * Renders the unified 2-pill readiness badge for either the editor preamble or CPT list view.
	 *
	 * @param int    $post_id Post ID.
	 * @param string $context Rendering context: `editor` or `list`.
	 * @return string Safe HTML markup.
	 */
	public static function render_badge( int $post_id, string $context = 'editor' ): string {
		$summary = self::evaluate( $post_id );
		$req_d   = (int) $summary['required_done'];
		$req_t   = max( 1, (int) $summary['required_total'] );
		$gro_d   = (int) $summary['growth_done'];
		$gro_t   = (int) $summary['growth_total'];
		$req_ok  = $req_d >= $req_t;
		$gro_ok  = $gro_t > 0 && $gro_d >= $gro_t;
		$req_pct = (int) round( ( $req_d / $req_t ) * 100 );
		$gro_pct = $gro_t > 0 ? (int) round( ( $gro_d / $gro_t ) * 100 ) : 0;

		$req_label = sprintf(
			/* translators: %d: percentage of required items complete. */
			__( 'Required %d%%', 'mds-release-studio' ),
			$req_pct
		);
		$req_cls  = self::tier_class( $req_pct );
		$req_icon = $req_ok ? '&#10003;' : '&#9888;';

		$pills = sprintf(
			'<span class="mds-editor-readiness-pill %1$s" data-mds-readiness-kind="required"><span aria-hidden="true">%2$s</span> %3$s</span>',
			esc_attr( $req_cls ),
			$req_icon,
			esc_html( $req_label )
		);

		if ( $gro_t > 0 ) {
			$gro_label = sprintf(
				/* translators: %d: percentage of growth items complete. */
				__( 'Growth %d%%', 'mds-release-studio' ),
				$gro_pct
			);
			$gro_cls  = self::tier_class( $gro_pct );
			$gro_icon = $gro_ok ? '&#10003;' : '&#9733;';
			$pills   .= sprintf(
				'<span class="mds-editor-readiness-pill %1$s" data-mds-readiness-kind="growth"><span aria-hidden="true">%2$s</span> %3$s</span>',
				esc_attr( $gro_cls ),
				$gro_icon,
				esc_html( $gro_label )
			);
		}

		$tooltip = sprintf(
			/* translators: 1: required done, 2: required total, 3: growth done, 4: growth total. */
			__( '%1$d/%2$d Required · %3$d/%4$d Growth — Click to open Guided Readiness Checklist', 'mds-release-studio' ),
			$req_d,
			$req_t,
			$gro_d,
			$gro_t
		);

		if ( 'list' === $context ) {
			$edit_url = get_edit_post_link( $post_id, 'raw' );
			if ( is_string( $edit_url ) && '' !== $edit_url ) {
				$checklist_url = add_query_arg( 'mds_open_checklist', '1', $edit_url );
				return sprintf(
					'<a href="%1$s" class="mds-editor-readiness-inline mds-list-readiness-link" title="%2$s">%3$s</a>',
					esc_url( $checklist_url ),
					esc_attr( $tooltip ),
					$pills
				);
			}
			return '<span class="mds-editor-readiness-inline" title="' . esc_attr( $tooltip ) . '">' . $pills . '</span>';
		}

		return sprintf(
			'<span id="mds-editor-readiness-strip" class="mds-editor-readiness-inline" role="button" tabindex="0" title="%1$s" aria-label="%1$s">%2$s</span>',
			esc_attr( $tooltip ),
			$pills
		);
	}
}
