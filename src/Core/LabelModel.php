<?php
/**
 * Canonical Label identity and relationship model.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Resolves and persists Label identities and Artist/Release relationships.
 */
final class LabelModel {

	public const META_UUID                = '_mds_label_uuid';
	public const META_IS_AGENCY           = '_mds_label_is_agency';
	public const META_IS_LABEL            = '_mds_label_is_label';
	public const META_PARENT_AGENCY       = '_mds_label_parent_agency_id';
	public const META_PARENT_LABEL        = '_mds_label_parent_label_id';
	public const META_SORT_NAME           = '_mds_label_sort_name';
	public const META_DISAMBIGUATION      = '_mds_label_disambiguation';
	public const META_TYPE                = '_mds_label_type';
	public const META_AREA                = '_mds_label_area';
	public const META_FOUNDED             = '_mds_label_founded';
	public const META_ENDED               = '_mds_label_ended';
	public const META_HOMEPAGE            = 'label_homepage_url';
	public const META_LC                  = '_mds_label_lc';
	public const META_ISNI                = '_mds_label_isni';
	public const META_IPI                 = '_mds_label_ipi';
	public const META_MBID                = '_mds_label_mbid';
	public const META_DPID                = '_mds_label_dpid';
	public const META_CATALOG_PREFIX      = '_mds_label_catalog_prefix';
	public const META_ISRC_COUNTRY        = '_mds_label_isrc_country';
	public const META_ISRC_REGISTRANT     = '_mds_label_isrc_registrant';
	public const META_DEFAULT_DISTRIBUTOR = '_mds_label_default_distributor';
	public const META_DEFAULT_PRO         = '_mds_label_default_pro';
	public const META_PUBLISHER_NAME      = '_mds_label_publisher_name';
	public const META_PUBLISHER_IPI       = '_mds_label_publisher_ipi';
	public const META_CONTACT_EMAIL       = '_mds_label_contact_email';
	public const META_ARTIST_LABEL        = '_mds_artist_label_uuid';
	public const META_RELEASE_LABEL       = '_mds_release_label_uuid';
	public const LEGACY_RECORD_LABEL      = 'record_label';

	/**
	 * Registers identity lifecycle hooks.
	 */
	public static function register_hooks(): void {
		add_action( 'save_post_label', array( self::class, 'ensure_label_identity' ), 10, 3 );
	}

	/**
	 * Ensures a stable UUID exists for a published or drafted Label.
	 *
	 * @param int      $post_id Label post ID.
	 * @param \WP_Post $post    Label post object.
	 */
	public static function ensure_label_identity( int $post_id, \WP_Post $post ): void {
		if ( wp_is_post_revision( $post_id ) || 'label' !== $post->post_type || ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) ) {
			return;
		}
		if ( ! self::is_hub_context() ) {
			return;
		}

		$uuid = sanitize_text_field( (string) get_post_meta( $post_id, self::META_UUID, true ) );
		if ( '' === $uuid ) {
			$uuid = function_exists( 'wp_generate_uuid4' ) ? wp_generate_uuid4() : wp_generate_password( 36, false );
			update_post_meta( $post_id, self::META_UUID, $uuid );
		}

		if ( '' === (string) get_post_meta( $post_id, self::META_IS_LABEL, true ) ) {
			update_post_meta( $post_id, self::META_IS_LABEL, '1' );
		}
	}

	/**
	 * Resolves a Label post ID from a UUID, numeric ID, or exact title.
	 *
	 * @param mixed $reference Numeric ID, UUID, or exact title.
	 * @return int Label post ID, or zero.
	 */
	public static function resolve_label_id( mixed $reference ): int {
		if ( is_numeric( $reference ) ) {
			$post_id = absint( $reference );
			$post    = get_post( $post_id );
			return $post instanceof \WP_Post && 'label' === $post->post_type ? $post_id : 0;
		}

		$reference = sanitize_text_field( (string) $reference );
		if ( '' === $reference ) {
			return 0;
		}

		$matches = get_posts(
			array(
				'post_type'        => 'label',
				'post_status'      => 'any',
				'posts_per_page'   => 1,
				'fields'           => 'ids',
				'no_found_rows'    => true,
				'meta_key'         => self::META_UUID, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- UUID lookup is bounded to one Label.
				'meta_value'       => $reference, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value -- Exact UUID match.
				'suppress_filters' => false,
			)
		);
		if ( ! empty( $matches ) ) {
			return (int) $matches[0];
		}

		return self::find_label_id_by_title( $reference );
	}

	/**
	 * Finds a Label by exact title using WP_Query.
	 *
	 * @param string $title Exact Label title.
	 * @return int Label post ID, or zero.
	 */
	public static function find_label_id_by_title( string $title ): int {
		$title = sanitize_text_field( $title );
		if ( '' === $title ) {
			return 0;
		}
		$query   = new \WP_Query(
			array(
				'post_type'              => 'label',
				'post_status'            => 'any',
				'title'                  => $title,
				'posts_per_page'         => 1,
				'fields'                 => 'ids',
				'no_found_rows'          => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			)
		);
		$matches = $query->posts;
		return ! empty( $matches ) ? (int) $matches[0] : 0;
	}

	/**
	 * Returns the canonical UUID for a Label post ID.
	 *
	 * @param int $label_id Label post ID.
	 * @return string Canonical Label UUID.
	 */
	public static function get_label_uuid( int $label_id ): string {
		$post = get_post( $label_id );
		if ( ! $post instanceof \WP_Post || 'label' !== $post->post_type ) {
			return '';
		}
		$uuid = sanitize_text_field( (string) get_post_meta( $label_id, self::META_UUID, true ) );
		if ( '' !== $uuid ) {
			return $uuid;
		}
		$uuid = function_exists( 'wp_generate_uuid4' ) ? wp_generate_uuid4() : wp_generate_password( 36, false );
		update_post_meta( $label_id, self::META_UUID, $uuid );
		return $uuid;
	}

	/**
	 * Sets a Label UUID on an Artist as the active roster relationship.
	 *
	 * @param int   $artist_id       Artist post ID.
	 * @param mixed $label_reference Numeric post ID, UUID, or title.
	 * @return bool Whether the relationship was set.
	 */
	public static function set_artist_label( int $artist_id, mixed $label_reference ): bool {
		$label_id = self::resolve_label_id( $label_reference );
		if ( $label_id <= 0 ) {
			delete_post_meta( $artist_id, self::META_ARTIST_LABEL );
			return false;
		}
		$uuid = self::get_label_uuid( $label_id );
		if ( '' === $uuid ) {
			return false;
		}
		update_post_meta( $artist_id, self::META_ARTIST_LABEL, $uuid );
		update_post_meta( $artist_id, '_mds_artist_label_id', $label_id );
		return true;
	}

	/**
	 * Sets a Label UUID on a Release as the historical catalog relationship.
	 *
	 * @param int   $release_id          Release post ID.
	 * @param mixed $label_reference     Numeric post ID, UUID, or title.
	 * @param bool  $update_legacy_value Whether to synchronize record_label.
	 * @return bool Whether the relationship was set.
	 */
	public static function set_release_label( int $release_id, mixed $label_reference, bool $update_legacy_value = true ): bool {
		$label_id = self::resolve_label_id( $label_reference );
		if ( $label_id <= 0 ) {
			delete_post_meta( $release_id, self::META_RELEASE_LABEL );
			if ( $update_legacy_value ) {
				delete_post_meta( $release_id, self::LEGACY_RECORD_LABEL );
			}
			return false;
		}
		$uuid = self::get_label_uuid( $label_id );
		if ( '' === $uuid ) {
			return false;
		}
		update_post_meta( $release_id, self::META_RELEASE_LABEL, $uuid );
		update_post_meta( $release_id, '_mds_release_label_id', $label_id );
		if ( $update_legacy_value ) {
			update_post_meta( $release_id, self::LEGACY_RECORD_LABEL, (string) get_the_title( $label_id ) );
		}
		return true;
	}

	/**
	 * Returns canonical Label data for an Artist or Release.
	 *
	 * @param int    $post_id   Artist or Release post ID.
	 * @param string $post_type Entity post type.
	 * @return array<string, mixed> Canonical Label summary.
	 */
	public static function get_related_label( int $post_id, string $post_type ): array {
		if ( 'artist' === $post_type ) {
			$uuid = sanitize_text_field( (string) get_post_meta( $post_id, self::META_ARTIST_LABEL, true ) );
		} elseif ( 'release' === $post_type ) {
			$uuid = sanitize_text_field( (string) get_post_meta( $post_id, self::META_RELEASE_LABEL, true ) );
		} else {
			$uuid = '';
		}
		$label_id = self::resolve_label_id( $uuid );
		if ( $label_id <= 0 ) {
			$legacy   = sanitize_text_field( (string) get_post_meta( $post_id, self::LEGACY_RECORD_LABEL, true ) );
			$label_id = 'release' === $post_type ? self::resolve_label_id( $legacy ) : 0;
		}
		if ( $label_id <= 0 ) {
			return array(
				'id'   => 0,
				'uuid' => '',
				'name' => 'artist' === $post_type ? '' : sanitize_text_field( (string) get_post_meta( $post_id, self::LEGACY_RECORD_LABEL, true ) ),
			);
		}
		return array(
			'id'   => $label_id,
			'uuid' => self::get_label_uuid( $label_id ),
			'name' => (string) get_the_title( $label_id ),
		);
	}

	/**
	 * Returns whether the current site owns canonical catalog mutations.
	 *
	 * @return bool
	 */
	private static function is_hub_context(): bool {
		return class_exists( Sync::class ) ? Sync::is_hub() : true;
	}
}
