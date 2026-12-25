<?php
/**
 * Migrates virtual and text Label identities into the canonical Label CPT.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Provides a bounded, idempotent Label migration.
 */
final class LabelMigration {

	public const OPTION_STATUS = 'mds_rs_label_migration_status';

	/**
	 * Keeps automatic migration disabled until a reviewed migration is available.
	 */
	public static function register_hooks(): void {
		// Existing Label data must not be changed during normal admin requests.
	}

	/**
	 * Runs once per site when an administrator opens wp-admin.
	 */
	public static function maybe_migrate(): void {
		if ( ! function_exists( 'current_user_can' ) || ! current_user_can( 'manage_options' ) || ! Sync::is_hub() ) {
			return;
		}
		if ( 'complete' === (string) get_option( self::OPTION_STATUS, '' ) ) {
			return;
		}
		$result = self::run();
		update_option(
			self::OPTION_STATUS,
			empty( $result['unresolved'] ) ? 'complete' : 'needs_review',
			false
		);
		update_option( 'mds_rs_label_migration_audit', $result, false );
	}

	/**
	 * Runs the migration and returns an audit summary.
	 *
	 * @return array<string, mixed>
	 */
	public static function run(): array {
		$audit = array(
			'created_labels'   => 0,
			'linked_artists'   => 0,
			'linked_releases'  => 0,
			'legacy_unchanged' => 0,
			'unresolved'       => array(),
		);

		$organizations = self::read_organizations();
		foreach ( $organizations as $organization ) {
			if ( ! is_array( $organization ) ) {
				continue;
			}
			$name = sanitize_text_field( (string) ( $organization['name'] ?? '' ) );
			if ( '' === $name ) {
				continue;
			}
			$label_id = self::find_or_create_label( $name );
			if ( $label_id <= 0 ) {
				$audit['unresolved'][] = array(
					'kind' => 'organization',
					'name' => $name,
				);
				continue;
			}
			++$audit['created_labels'];
			update_post_meta( $label_id, LabelModel::META_IS_AGENCY, ! empty( $organization['is_agency'] ) ? '1' : '0' );
			update_post_meta( $label_id, LabelModel::META_IS_LABEL, ! empty( $organization['is_label'] ) ? '1' : '1' );
			update_post_meta( $label_id, LabelModel::META_HOMEPAGE, esc_url_raw( (string) ( $organization['site_url'] ?? '' ) ) );
			update_post_meta( $label_id, LabelModel::META_ISRC_COUNTRY, sanitize_text_field( (string) ( $organization['isrc_country'] ?? '' ) ) );
			update_post_meta( $label_id, LabelModel::META_ISRC_REGISTRANT, sanitize_text_field( (string) ( $organization['isrc_registrant'] ?? '' ) ) );
			update_post_meta( $label_id, LabelModel::META_CATALOG_PREFIX, sanitize_text_field( (string) ( $organization['catalog_prefix'] ?? '' ) ) );
			update_post_meta( $label_id, LabelModel::META_IPI, preg_replace( '/[^0-9]/', '', (string) ( $organization['ipi_number'] ?? '' ) ) ?? '' );

			foreach ( (array) ( $organization['artist_ids'] ?? array() ) as $artist_id ) {
				if ( LabelModel::set_artist_label( absint( $artist_id ), $label_id ) ) {
					++$audit['linked_artists'];
				}
			}
		}

		$existing_labels = get_posts(
			array(
				'post_type'      => 'label',
				'post_status'    => 'any',
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'no_found_rows'  => true,
			)
		);
		if ( empty( $existing_labels ) ) {
			$musty_dungeon_id = self::find_or_create_label( 'Musty Dungeon Studios' );
			if ( $musty_dungeon_id > 0 ) {
				update_post_meta( $musty_dungeon_id, LabelModel::META_IS_AGENCY, '1' );
				update_post_meta( $musty_dungeon_id, LabelModel::META_IS_LABEL, '1' );
				++$audit['created_labels'];
			}
		}

		$legacy_labels = get_posts(
			array(
				'post_type'      => 'release',
				'post_status'    => 'any',
				'posts_per_page' => -1,
				'fields'         => 'ids',
				'meta_key'       => LabelModel::LEGACY_RECORD_LABEL, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Bounded migration scans legacy Releases.
				'meta_compare'   => 'EXISTS',
				'no_found_rows'  => true,
			)
		);
		foreach ( $legacy_labels as $release_id ) {
			$name = sanitize_text_field( (string) get_post_meta( (int) $release_id, LabelModel::LEGACY_RECORD_LABEL, true ) );
			if ( '' === $name ) {
				continue;
			}
			$label_id = LabelModel::resolve_label_id( $name );
			if ( $label_id <= 0 ) {
				$label_id = self::find_or_create_label( $name );
			}
			if ( $label_id > 0 && LabelModel::set_release_label( (int) $release_id, $label_id, true ) ) {
				++$audit['linked_releases'];
			} else {
				++$audit['legacy_unchanged'];
				$audit['unresolved'][] = array(
					'kind'       => 'release_label',
					'name'       => $name,
					'release_id' => (int) $release_id,
				);
			}
		}

		return $audit;
	}

	/**
	 * Finds or creates a canonical Label by exact title.
	 *
	 * @param string $name Label title.
	 * @return int Label post ID, or zero.
	 */
	private static function find_or_create_label( string $name ): int {
		$name = sanitize_text_field( $name );
		if ( '' === $name ) {
			return 0;
		}
		$existing_id = LabelModel::find_label_id_by_title( $name );
		if ( $existing_id > 0 ) {
			return $existing_id;
		}
		$label_id = (int) wp_insert_post(
			array(
				'post_title'  => $name,
				'post_name'   => sanitize_title( $name ),
				'post_type'   => 'label',
				'post_status' => 'publish',
			),
			true
		);
		return is_wp_error( $label_id ) ? 0 : $label_id;
	}

	/**
	 * Reads the legacy organization option snapshot.
	 *
	 * @return array<int, array<string, mixed>> Organization records.
	 */
	private static function read_organizations(): array {
		if ( is_multisite() && function_exists( 'get_site_option' ) ) {
			$raw = get_site_option( 'mds_bs_organizations', array() );
		} else {
			$raw = get_option( 'mds_bs_organizations', array() );
		}
		return is_array( $raw ) ? array_values( $raw ) : array();
	}
}
