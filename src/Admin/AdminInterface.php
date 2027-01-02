<?php
/**
 * Admin Interface Functions
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Admin;

use WP_Post;
use WP_Query;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Admin interface functionality for the release studio.
 *
 * @package MDS\ReleaseStudio
 * @since 0.9.0
 */
final class AdminInterface {

	/**
	 * Register admin hooks for release and artist management.
	 *
	 * @since 0.9.0
	 * @return void
	 */
	public static function register_hooks(): void {
		add_filter( 'manage_release_posts_columns', array( self::class, 'add_featured_image_column' ), 10 );
		add_filter( 'manage_release_posts_columns', array( self::class, 'order_release_columns' ), 99 );
		add_filter( 'default_hidden_columns', array( self::class, 'default_hidden_release_columns' ), 10, 2 );
		add_filter( 'manage_edit-release_sortable_columns', array( self::class, 'add_sortable_release_taxonomy_columns' ) );
		add_filter( 'manage_artist_posts_columns', array( self::class, 'add_artist_overview_columns' ), 10 );
		add_filter( 'manage_label_posts_columns', array( self::class, 'add_label_overview_columns' ), 10 );
		add_filter( 'views_edit-release', array( self::class, 'add_needs_attention_view' ) );
		add_action( 'pre_get_posts', array( self::class, 'prepare_release_taxonomy_sorting' ) );
		add_action( 'pre_get_posts', array( self::class, 'filter_releases_by_artist_or_readiness' ) );
		add_filter( 'posts_orderby', array( self::class, 'order_release_taxonomy_posts' ), 10, 2 );
		add_action( 'restrict_manage_posts', array( self::class, 'render_release_taxonomy_filters' ), 10, 2 );
		add_action( 'manage_release_posts_custom_column', array( self::class, 'render_release_overview_columns' ), 5, 2 );
		add_action( 'manage_artist_posts_custom_column', array( self::class, 'render_artist_overview_columns' ), 5, 2 );
		add_action( 'manage_label_posts_custom_column', array( self::class, 'render_label_overview_columns' ), 5, 2 );
		add_action( 'add_meta_boxes', array( self::class, 'add_meta_boxes' ), 10, 2 );
		add_action( 'save_post_artist', array( self::class, 'save_artist_meta_data' ) );
		add_action( 'save_post_label', array( self::class, 'save_label_meta_data' ) );
		add_action( 'admin_init', array( self::class, 'remove_legacy_artist_images' ) );
		add_action( 'save_post_release', array( self::class, 'save_release_meta_data' ) );
		add_action( 'admin_menu', array( self::class, 'register_settings_page' ) );
		add_action( 'admin_menu', array( self::class, 'register_tools_page' ) );
		add_action( 'admin_menu', array( self::class, 'register_group_launchers' ), PHP_INT_MAX - 1 );
		add_action( 'admin_menu', array( self::class, 'organize_releases_submenu' ), PHP_INT_MAX );
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue_grouped_navigation_page' ) );
		add_action( 'all_admin_notices', array( self::class, 'render_core_screen_header' ), 1 );
		add_filter( 'admin_body_class', array( self::class, 'add_catalog_body_class' ) );
	}

	/**
	 * Remove deprecated artist image URLs in bounded batches on each site.
	 *
	 * @return void
	 */
	public static function remove_legacy_artist_images(): void {
		if ( ! current_user_can( 'manage_options' ) || '1' === get_option( 'mds_rs_artist_image_cleanup_complete', '0' ) ) {
			return;
		}
		$artists = get_posts(
			array(
				'post_type'              => 'artist',
				'post_status'            => array_keys( get_post_stati() ),
				'posts_per_page'         => 100,
				'fields'                 => 'ids',
				'meta_key'               => 'artist_featured_image', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- The migration batches only artists that still have the deprecated field.
				'orderby'                => 'ID',
				'order'                  => 'ASC',
				'no_found_rows'          => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			)
		);
		foreach ( $artists as $artist_id ) {
			if ( ! delete_post_meta( $artist_id, 'artist_featured_image' ) ) {
				\MDS\ReleaseStudio\Core\Logger::report_failure( 'Could not remove deprecated image URL from artist ' . $artist_id );
				return;
			}
		}
		if ( count( $artists ) < 100 ) {
			update_option( 'mds_rs_artist_image_cleanup_complete', '1', false );
		}
	}


	/**
	 * Adds the cover art, artist, and readiness columns to release listings.
	 *
	 * @since 0.9.0
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string> The updated columns.
	 */
	public static function add_featured_image_column( array $columns ): array {
		$new_columns = array();
		foreach ( $columns as $key => $title ) {
			if ( 'title' === $key ) {
				$new_columns['mds_thumb'] = __( 'Cover', 'mds-release-studio' );
			}
			$new_columns[ $key ] = $title;
			if ( 'title' === $key ) {
				$new_columns['mds_artist']    = __( 'Artist', 'mds-release-studio' );
				$new_columns['mds_readiness'] = __( 'Readiness', 'mds-release-studio' );
			}
		}
		return $new_columns;
	}

	/**
	 * Adds photo, artist name, release count, and profile status columns to artist listings.
	 *
	 * @since 3.2.2
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string> The updated columns.
	 */
	public static function add_artist_overview_columns( array $columns ): array {
		$new_columns = array();
		foreach ( $columns as $key => $title ) {
			if ( 'title' === $key ) {
				$new_columns['mds_thumb']           = __( 'Photo', 'mds-release-studio' );
				$new_columns['title']               = __( 'Artist Name', 'mds-release-studio' );
				$new_columns['mds_artist_releases'] = __( 'Releases', 'mds-release-studio' );
				$new_columns['mds_artist_status']   = __( 'Profile Status', 'mds-release-studio' );
				continue;
			}
			$new_columns[ $key ] = $title;
		}
		return $new_columns;
	}

	/**
	 * Sets the column order for release listings.
	 *
	 * @since 0.9.0
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string> The reordered columns.
	 */
	public static function order_release_columns( array $columns ): array {
		$column_order = array( 'cb', 'mds_thumb', 'title', 'mds_artist', 'taxonomy-release_type', 'mds_readiness', 'taxonomy-release_media_format', 'taxonomy-release_tag', 'date' );
		$ordered      = array();

		foreach ( $column_order as $column ) {
			if ( isset( $columns[ $column ] ) ) {
				$ordered[ $column ] = $columns[ $column ];
			}
		}

		foreach ( $columns as $key => $title ) {
			if ( ! in_array( $key, $column_order, true ) ) {
				$ordered[ $key ] = $title;
			}
		}

		return $ordered;
	}

	/**
	 * Hides noisy taxonomy columns by default on the Releases overview (re-enable anytime in Screen Options).
	 *
	 * @since 3.2.2
	 * @param string[]   $hidden Default hidden column keys.
	 * @param \WP_Screen $screen Active admin screen.
	 * @return string[]
	 */
	public static function default_hidden_release_columns( array $hidden, \WP_Screen $screen ): array {
		if ( 'edit-release' === $screen->id ) {
			$hidden = array_values(
				array_unique(
					array_merge(
						$hidden,
						array( 'taxonomy-release_media_format', 'taxonomy-release_tag' )
					)
				)
			);
		}
		return $hidden;
	}

	/**
	 * Adds a "Needs Attention" quick filter view to the Releases list screen.
	 *
	 * @since 3.2.2
	 * @param array<string, string> $views Existing view links.
	 * @return array<string, string>
	 */
	public static function add_needs_attention_view( array $views ): array {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only view highlight check.
		$is_active = isset( $_GET['mds_readiness'] ) && 'needs_attention' === sanitize_key( (string) wp_unslash( $_GET['mds_readiness'] ) );
		$url       = add_query_arg(
			array(
				'post_type'     => 'release',
				'mds_readiness' => 'needs_attention',
			),
			admin_url( 'edit.php' )
		);

		$views['mds_needs_attention'] = sprintf(
			'<a href="%1$s"%2$s>%3$s</a>',
			esc_url( $url ),
			$is_active ? ' class="current" aria-current="page"' : '',
			esc_html__( 'Needs Attention', 'mds-release-studio' )
		);

		return $views;
	}

	/**
	 * Filters the Releases list query by artist UUID or readiness status.
	 *
	 * @since 3.2.2
	 * @param WP_Query $query Active query.
	 * @return void
	 */
	public static function filter_releases_by_artist_or_readiness( WP_Query $query ): void {
		if ( ! is_admin() || ! $query->is_main_query() || 'release' !== $query->get( 'post_type' ) ) {
			return;
		}

		$meta_query = (array) $query->get( 'meta_query' );
		$changed    = false;

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only list table filter.
		$artist_uuid = isset( $_GET['mds_artist'] ) && is_string( $_GET['mds_artist'] ) ? sanitize_text_field( wp_unslash( $_GET['mds_artist'] ) ) : '';
		if ( '' !== $artist_uuid ) {
			$meta_query[] = array(
				'key'   => 'artist_id',
				'value' => $artist_uuid,
			);
			$changed      = true;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only list table filter.
		$readiness = isset( $_GET['mds_readiness'] ) && is_string( $_GET['mds_readiness'] ) ? sanitize_key( wp_unslash( $_GET['mds_readiness'] ) ) : '';
		if ( 'needs_attention' === $readiness ) {
			$meta_query[] = array(
				'relation' => 'OR',
				array(
					'key'     => '_thumbnail_id',
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'     => 'upc_ean',
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'     => 'upc_ean',
					'value'   => '',
					'compare' => '=',
				),
				array(
					'key'     => 'artist_id',
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'     => 'artist_id',
					'value'   => '',
					'compare' => '=',
				),
			);
			$changed      = true;
		}

		if ( $changed ) {
			$query->set( 'meta_query', $meta_query );
		}
	}

	/**
	 * Makes release taxonomy columns sortable.
	 *
	 * @since 0.9.0
	 * @param array<string, string> $columns Existing sortable columns.
	 * @return array<string, string> The updated sortable columns.
	 */
	public static function add_sortable_release_taxonomy_columns( array $columns ): array {
		$columns['taxonomy-release_tag']          = 'release_tag';
		$columns['taxonomy-release_type']         = 'release_type';
		$columns['taxonomy-release_media_format'] = 'release_media_format';

		return $columns;
	}

	/**
	 * Marks taxonomy sorting requests for release list queries.
	 *
	 * @since 0.9.0
	 * @param WP_Query $query The query being modified.
	 * @return void
	 */
	public static function prepare_release_taxonomy_sorting( WP_Query $query ): void {
		if ( ! is_admin() || ! $query->is_main_query() || 'release' !== $query->get( 'post_type' ) ) {
			return;
		}

		$taxonomy = $query->get( 'orderby' );
		if ( ! in_array( $taxonomy, array( 'release_tag', 'release_type', 'release_media_format' ), true ) ) {
			return;
		}

		$query->set( 'mds_rs_sort_taxonomy', $taxonomy );
		$query->set( 'orderby', 'title' );
	}

	/**
	 * Sorts release list queries by the selected taxonomy term name.
	 *
	 * @since 0.9.0
	 * @param string   $orderby The existing ORDER BY clause.
	 * @param WP_Query $query   The query being modified.
	 * @return string The updated ORDER BY clause.
	 */
	public static function order_release_taxonomy_posts( string $orderby, WP_Query $query ): string {
		$taxonomy = $query->get( 'mds_rs_sort_taxonomy' );
		if ( ! in_array( $taxonomy, array( 'release_tag', 'release_type', 'release_media_format' ), true ) ) {
			return $orderby;
		}

		global $wpdb;

		$term_name = $wpdb->prepare(
			"( SELECT MIN( mds_rs_terms.name ) FROM {$wpdb->term_relationships} AS mds_rs_relationships INNER JOIN {$wpdb->term_taxonomy} AS mds_rs_taxonomy ON mds_rs_relationships.term_taxonomy_id = mds_rs_taxonomy.term_taxonomy_id INNER JOIN {$wpdb->terms} AS mds_rs_terms ON mds_rs_taxonomy.term_id = mds_rs_terms.term_id WHERE mds_rs_relationships.object_id = {$wpdb->posts}.ID AND mds_rs_taxonomy.taxonomy = %s )",
			$taxonomy
		);
		$direction = 'DESC' === strtoupper( $query->get( 'order' ) ) ? 'DESC' : 'ASC';

		return $term_name . ' ' . $direction . ( '' !== $orderby ? ', ' . $orderby : '' );
	}

	/**
	 * Displays taxonomy filters on the release list table.
	 *
	 * @since 0.9.0
	 * @param string $post_type The post type being displayed.
	 * @param string $which     The location of the filter controls.
	 * @return void
	 */
	public static function render_release_taxonomy_filters( string $post_type, string $which ): void {
		if ( 'release' !== $post_type || 'top' !== $which ) {
			return;
		}

		wp_nonce_field( 'mds_rs_filter_releases', '_mds_rs_filter_nonce', false );
		$has_valid_nonce = isset( $_GET['_mds_rs_filter_nonce'] )
			&& is_string( $_GET['_mds_rs_filter_nonce'] )
			&& wp_verify_nonce( sanitize_text_field( wp_unslash( $_GET['_mds_rs_filter_nonce'] ) ), 'mds_rs_filter_releases' );

		// Artist filter dropdown.
		$artists = get_posts(
			array(
				'post_type'      => 'artist',
				'post_status'    => array( 'publish', 'draft', 'private' ),
				'posts_per_page' => 200, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Bounded artist filter list.
				'orderby'        => 'title',
				'order'          => 'ASC',
				'no_found_rows'  => true,
			)
		);
		if ( ! empty( $artists ) ) {
			// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only dropdown selection state.
			$selected_artist = isset( $_GET['mds_artist'] ) && is_string( $_GET['mds_artist'] ) ? sanitize_text_field( wp_unslash( $_GET['mds_artist'] ) ) : '';
			echo '<label for="filter-by-mds-artist" class="screen-reader-text">' . esc_html__( 'Filter by Artist', 'mds-release-studio' ) . '</label>';
			echo '<select name="mds_artist" id="filter-by-mds-artist">';
			echo '<option value="">' . esc_html__( 'All Artists', 'mds-release-studio' ) . '</option>';
			foreach ( $artists as $artist_post ) {
				$a_uuid = (string) get_post_meta( $artist_post->ID, '_mds_artist_uuid', true );
				if ( '' === $a_uuid ) {
					continue;
				}
				printf(
					'<option value="%1$s"%2$s>%3$s</option>',
					esc_attr( $a_uuid ),
					selected( $selected_artist, $a_uuid, false ),
					esc_html( get_the_title( $artist_post ) )
				);
			}
			echo '</select>';
		}

		foreach ( array( 'release_type', 'release_media_format', 'release_tag' ) as $taxonomy ) {
			$taxonomy_object = get_taxonomy( $taxonomy );
			if ( ! $taxonomy_object ) {
				continue;
			}

			$selected = $has_valid_nonce && isset( $_GET[ $taxonomy ] ) && is_string( $_GET[ $taxonomy ] )
				? sanitize_text_field( wp_unslash( $_GET[ $taxonomy ] ) )
				: '';

			printf(
				'<label for="%1$s" class="screen-reader-text">%2$s</label>',
				esc_attr( 'filter-by-' . $taxonomy ),
				esc_html( sprintf( /* translators: %s: taxonomy plural label. */ __( 'Filter by %s', 'mds-release-studio' ), $taxonomy_object->labels->name ) )
			);

			wp_dropdown_categories(
				array(
					'show_option_all' => sprintf( 'All %s', $taxonomy_object->labels->name ),
					'taxonomy'        => $taxonomy,
					'name'            => $taxonomy,
					'id'              => 'filter-by-' . $taxonomy,
					'selected'        => $selected,
					'hierarchical'    => $taxonomy_object->hierarchical,
					'orderby'         => 'name',
					'hide_empty'      => false,
					'value_field'     => 'slug',
				)
			);
		}
	}

	/**
	 * Renders custom columns for the Releases overview screen.
	 *
	 * @since 3.2.2
	 * @param string $column  Column name.
	 * @param int    $post_id Post ID.
	 * @return void
	 */
	public static function render_release_overview_columns( string $column, int $post_id ): void {
		if ( 'mds_thumb' === $column ) {
			if ( has_post_thumbnail( $post_id ) ) {
				echo get_the_post_thumbnail( $post_id, array( 48, 48 ), array( 'class' => 'mds-list-thumb' ) );
			} else {
				echo '<span class="mds-list-thumb-placeholder" role="img" title="' . esc_attr__( 'No cover art yet', 'mds-release-studio' ) . '" aria-label="' . esc_attr__( 'No cover art', 'mds-release-studio' ) . '"><span class="dashicons dashicons-format-audio" aria-hidden="true"></span></span>';
			}
			return;
		}

		if ( 'mds_artist' === $column ) {
			$artist_uuid = (string) get_post_meta( $post_id, 'artist_id', true );
			if ( '' === $artist_uuid ) {
				echo '<span class="mds-muted-dash">—</span>';
				return;
			}
			static $artist_map = null;
			if ( null === $artist_map ) {
				$artist_map  = array();
				$all_artists = get_posts(
					array(
						'post_type'      => 'artist',
						'post_status'    => 'any',
						'posts_per_page' => 500, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Bounded lookup cache.
						'no_found_rows'  => true,
					)
				);
				foreach ( $all_artists as $ap ) {
					$u = (string) get_post_meta( $ap->ID, '_mds_artist_uuid', true );
					if ( '' !== $u ) {
						$artist_map[ $u ] = array(
							'id'    => (int) $ap->ID,
							'title' => get_the_title( $ap ),
						);
					}
				}
			}
			if ( isset( $artist_map[ $artist_uuid ] ) ) {
				$filter_url = add_query_arg(
					array(
						'post_type'  => 'release',
						'mds_artist' => $artist_uuid,
					),
					admin_url( 'edit.php' )
				);
				printf(
					'<a href="%1$s">%2$s</a>',
					esc_url( $filter_url ),
					esc_html( $artist_map[ $artist_uuid ]['title'] )
				);
			} else {
				echo '<span class="mds-muted-dash">—</span>';
			}
			return;
		}

		if ( 'mds_readiness' === $column ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped inside ReadinessEvaluator::render_badge().
			echo \MDS\ReleaseStudio\Core\ReadinessEvaluator::render_badge( $post_id, 'list' );
		}
	}

	/**
	 * Renders custom columns for the Artists overview screen.
	 *
	 * @since 3.2.2
	 * @param string $column  Column name.
	 * @param int    $post_id Post ID.
	 * @return void
	 */
	public static function render_artist_overview_columns( string $column, int $post_id ): void {
		if ( 'mds_thumb' === $column ) {
			if ( has_post_thumbnail( $post_id ) ) {
				echo get_the_post_thumbnail( $post_id, array( 48, 48 ), array( 'class' => 'mds-list-thumb mds-list-thumb--round' ) );
			} else {
				echo '<span class="mds-list-thumb-placeholder mds-list-thumb--round" role="img" title="' . esc_attr__( 'No artist photo yet', 'mds-release-studio' ) . '" aria-label="' . esc_attr__( 'No artist photo', 'mds-release-studio' ) . '"><span class="dashicons dashicons-admin-users" aria-hidden="true"></span></span>';
			}
			return;
		}

		if ( 'mds_artist_releases' === $column ) {
			$uuid = (string) get_post_meta( $post_id, '_mds_artist_uuid', true );
			if ( '' === $uuid ) {
				echo '<span class="mds-muted-dash">0</span>';
				return;
			}
			global $wpdb;
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Lightweight per-row count on Artists overview.
			$count = (int) $wpdb->get_var(
				$wpdb->prepare(
					"SELECT COUNT(p.ID) FROM {$wpdb->posts} p INNER JOIN {$wpdb->postmeta} pm ON p.ID = pm.post_id WHERE p.post_type = 'release' AND p.post_status NOT IN ('trash', 'auto-draft') AND pm.meta_key = 'artist_id' AND pm.meta_value = %s",
					$uuid
				)
			);
			$url   = add_query_arg(
				array(
					'post_type'  => 'release',
					'mds_artist' => $uuid,
				),
				admin_url( 'edit.php' )
			);
			printf(
				'<a href="%1$s" class="mds-count-link">%2$s</a>',
				esc_url( $url ),
				esc_html( sprintf( /* translators: %d: release count */ _n( '%d Release', '%d Releases', $count, 'mds-release-studio' ), $count ) )
			);
			return;
		}

		if ( 'mds_artist_status' === $column ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped inside ReadinessEvaluator::render_badge().
			echo \MDS\ReleaseStudio\Core\ReadinessEvaluator::render_badge( $post_id, 'list' );
		}
	}

	/**
	 * Adds the unified Readiness column to the Labels overview list table.
	 *
	 * @since 3.4.0
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string>
	 */
	public static function add_label_overview_columns( array $columns ): array {
		$new_columns = array();
		foreach ( $columns as $key => $label ) {
			$new_columns[ $key ] = $label;
			if ( 'title' === $key ) {
				$new_columns['mds_readiness'] = __( 'Readiness', 'mds-release-studio' );
			}
		}
		if ( ! isset( $new_columns['mds_readiness'] ) ) {
			$new_columns['mds_readiness'] = __( 'Readiness', 'mds-release-studio' );
		}
		return $new_columns;
	}

	/**
	 * Renders custom columns for the Labels overview screen.
	 *
	 * @since 3.4.0
	 * @param string $column  Column name.
	 * @param int    $post_id Post ID.
	 * @return void
	 */
	public static function render_label_overview_columns( string $column, int $post_id ): void {
		if ( 'mds_readiness' === $column ) {
			// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped inside ReadinessEvaluator::render_badge().
			echo \MDS\ReleaseStudio\Core\ReadinessEvaluator::render_badge( $post_id, 'list' );
		}
	}

	/**
	 * Backwards-compatible wrapper for featured image column rendering.
	 *
	 * @since 0.9.0
	 * @param string $column  Column name.
	 * @param int    $post_id Post ID.
	 * @return void
	 */
	public static function render_featured_image_column( string $column, int $post_id ): void {
		self::render_release_overview_columns( $column, $post_id );
	}


	/**
	 * Registers the release and artist meta boxes.
	 *
	 * @since 0.9.0
	 * @param string  $post_type Post type.
	 * @param WP_Post $post      Post object.
	 * @return void
	 */
	public static function add_meta_boxes( string $post_type, WP_Post $post ): void {
		if ( 'release' === $post_type ) {
			add_meta_box( 'mds_release_details', __( 'Release Details', 'mds-release-studio' ), array( self::class, 'render_release_workspace_box' ), 'release', 'normal', 'high' );
		}

		if ( 'artist' === $post_type ) {
			add_meta_box( 'mds_artist_details', __( 'Artist Details', 'mds-release-studio' ), array( self::class, 'render_artist_settings_box' ), 'artist', 'normal', 'high' );
		}

		if ( 'label' === $post_type ) {
			add_meta_box( 'mds_label_details', __( 'Label Details', 'mds-release-studio' ), array( self::class, 'render_label_details_box' ), 'label', 'normal', 'high' );
		}

		if ( in_array( $post_type, array( 'release', 'artist', 'label' ), true ) ) {
			add_meta_box(
				'mds_artwork_gallery',
				__( 'Artwork Gallery', 'mds-release-studio' ),
				array( self::class, 'render_artwork_gallery_box' ),
				$post_type,
				'side',
				'default'
			);
		}

		/**
		 * Hook: mds_rs_register_custom_meta_boxes
		 * Allows feature plugins to register custom meta boxes to the CPTs.
		 */
		do_action( 'mds_rs_register_custom_meta_boxes', $post );
	}

	/**
	 * Renders the SDK-owned Label identity editor mount.
	 *
	 * @param WP_Post $post Label post.
	 * @return void
	 */
	public static function render_label_details_box( WP_Post $post ): void {
		wp_nonce_field( 'mds_label_meta_save', 'mds_label_meta_nonce' );
		printf(
			'<div class="mds-label-workspace-wrap"><div id="mds-label-editor-root" data-post-id="%d"></div><div id="mds-label-content-editor-slot-source" hidden>',
			(int) $post->ID
		);
		wp_editor(
			(string) $post->post_content,
			'content',
			array(
				'textarea_name' => 'content',
				'media_buttons' => true,
				'textarea_rows' => 12,
				'tinymce'       => array( 'height' => 300 ),
				'quicktags'     => true,
			)
		);
		echo '</div></div>';
	}

	/**
	 * Renders the native sidebar Artwork Gallery metabox root for Release, Artist, and Label CPTs.
	 *
	 * @param WP_Post $post Current post.
	 * @return void
	 */
	public static function render_artwork_gallery_box( WP_Post $post ): void {
		printf(
			'<div id="mds-artwork-gallery-box" data-post-id="%d" data-post-type="%s"></div>',
			(int) $post->ID,
			esc_attr( (string) $post->post_type )
		);
	}

	/**
	 * Saves core Label identity state and broadcasts the Label on the Hub.
	 *
	 * @param int $post_id Label post ID.
	 * @return void
	 */
	public static function save_label_meta_data( int $post_id ): void {
		if ( ! \MDS\ReleaseStudio\Core\Sync::is_hub() ) {
			return;
		}
		if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || wp_is_post_revision( $post_id ) ) {
			return;
		}
		$post = get_post( $post_id );
		if ( ! $post instanceof WP_Post || 'label' !== $post->post_type ) {
			return;
		}
		if (
			isset( $_POST['mds_label_meta_nonce'], $_POST['mds_label_identity_json'] )
			&& wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['mds_label_meta_nonce'] ) ), 'mds_label_meta_save' )
			&& current_user_can( 'edit_post', $post_id )
		) {
			// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Decoded JSON fields are individually sanitized below.
			$raw_json = wp_unslash( (string) $_POST['mds_label_identity_json'] );
			$decoded  = json_decode( $raw_json, true );
			if ( is_array( $decoded ) ) {
				$map = array(
					'sort_name'           => \MDS\ReleaseStudio\Core\LabelModel::META_SORT_NAME,
					'disambiguation'      => \MDS\ReleaseStudio\Core\LabelModel::META_DISAMBIGUATION,
					'type'                => \MDS\ReleaseStudio\Core\LabelModel::META_TYPE,
					'area'                => \MDS\ReleaseStudio\Core\LabelModel::META_AREA,
					'founded'             => \MDS\ReleaseStudio\Core\LabelModel::META_FOUNDED,
					'ended'               => \MDS\ReleaseStudio\Core\LabelModel::META_ENDED,
					'homepage'            => \MDS\ReleaseStudio\Core\LabelModel::META_HOMEPAGE,
					'label_code'          => \MDS\ReleaseStudio\Core\LabelModel::META_LC,
					'isni'                => \MDS\ReleaseStudio\Core\LabelModel::META_ISNI,
					'ipi'                 => \MDS\ReleaseStudio\Core\LabelModel::META_IPI,
					'mbid'                => \MDS\ReleaseStudio\Core\LabelModel::META_MBID,
					'dpid'                => \MDS\ReleaseStudio\Core\LabelModel::META_DPID,
					'catalog_prefix'      => \MDS\ReleaseStudio\Core\LabelModel::META_CATALOG_PREFIX,
					'isrc_country'        => \MDS\ReleaseStudio\Core\LabelModel::META_ISRC_COUNTRY,
					'isrc_registrant'     => \MDS\ReleaseStudio\Core\LabelModel::META_ISRC_REGISTRANT,
					'default_distributor' => \MDS\ReleaseStudio\Core\LabelModel::META_DEFAULT_DISTRIBUTOR,
					'default_pro'         => \MDS\ReleaseStudio\Core\LabelModel::META_DEFAULT_PRO,
					'publisher_name'      => \MDS\ReleaseStudio\Core\LabelModel::META_PUBLISHER_NAME,
					'contact_email'       => \MDS\ReleaseStudio\Core\LabelModel::META_CONTACT_EMAIL,
				);
				foreach ( $map as $field => $meta_key ) {
					if ( array_key_exists( $field, $decoded ) ) {
						$val = 'ipi' === $field
							? ( preg_replace( '/[^0-9]/', '', sanitize_text_field( (string) $decoded[ $field ] ) ) ?? '' )
							: sanitize_text_field( (string) $decoded[ $field ] );
						update_post_meta( $post_id, $meta_key, $val );
					}
				}
				delete_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_PUBLISHER_IPI );
				if ( array_key_exists( 'is_agency', $decoded ) ) {
					update_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IS_AGENCY, ! empty( $decoded['is_agency'] ) ? '1' : '0' );
				}
				if ( array_key_exists( 'is_label', $decoded ) ) {
					update_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IS_LABEL, ! empty( $decoded['is_label'] ) ? '1' : '0' );
				}
			}
		}
		\MDS\ReleaseStudio\Core\LabelModel::ensure_label_identity( $post_id, $post );
		\MDS\ReleaseStudio\Core\Sync::broadcast_to_spokes( $post_id, 'label' );
	}

	/**
	 * Returns serialized client payload for the native React Artist Editor.
	 *
	 * @since 1.1.0
	 * @param WP_Post $post Artist post object.
	 * @return array<string, mixed>
	 */
	public static function get_artist_editor_client_data( WP_Post $post ): array {
		$uuid     = (string) get_post_meta( $post->ID, '_mds_artist_uuid', true );
		$releases = array();

		if ( '' !== $uuid ) {
			$release_posts = get_posts(
				array(
					'post_type'      => 'release',
					'post_status'    => array( 'publish', 'draft', 'pending', 'future', 'private' ),
					'posts_per_page' => 500, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Bounded artist release routing table.
					'meta_key'       => 'artist_id', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- List releases belonging to this Artist.
					'meta_value'     => $uuid, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
					'orderby'        => array(
						'date' => 'DESC',
						'ID'   => 'DESC',
					),
					'no_found_rows'  => true,
				)
			);
			if ( ! empty( $release_posts ) ) {
				$release_ids = array_values( array_map( static fn( WP_Post $r ): int => (int) $r->ID, $release_posts ) );
				/**
				 * Fires before per-release routing destinations are resolved for the Artist editor table.
				 *
				 * Extensions can batch-prime SKU/product or external URL lookups here to avoid N+1 queries.
				 *
				 * @since 2.0.0
				 * @param int[] $release_ids Release post IDs in the Artist routing table.
				 * @param int   $artist_id   Artist post ID.
				 */
				do_action( 'mds_rs_prime_routing_destinations', $release_ids, (int) $post->ID );
			}
			foreach ( $release_posts as $release ) {
				$own_mode   = \MDS\ReleaseStudio\Frontend\ArtistRouting::sanitize_release_mode( get_post_meta( $release->ID, 'release_routing_mode', true ) );
				$custom_url = (string) get_post_meta( $release->ID, 'release_routing_url', true );
				$thumb_url  = (string) get_the_post_thumbnail_url( $release->ID, 'thumbnail' );
				$releases[] = array(
					'id'        => (int) $release->ID,
					'title'     => get_the_title( $release ) ? wp_specialchars_decode( get_the_title( $release ), ENT_QUOTES ) : __( '(no title)', 'mds-release-studio' ),
					'editUrl'   => (string) get_edit_post_link( $release->ID, 'raw' ),
					'upc'       => (string) get_post_meta( $release->ID, 'upc_ean', true ),
					'thumbUrl'  => $thumb_url,
					'ownMode'   => $own_mode,
					'customUrl' => $custom_url,
					'preview'   => \MDS\ReleaseStudio\Frontend\ArtistRouting::describe_release_destination( $release->ID, $post->ID ),
				);
			}
		}

		$artist_modes = array();
		foreach ( \MDS\ReleaseStudio\Frontend\ArtistRouting::artist_release_modes() as $slug => $label ) {
			$artist_modes[] = array(
				'value' => (string) $slug,
				'label' => (string) $label,
			);
		}

		$release_modes = array();
		foreach ( \MDS\ReleaseStudio\Frontend\ArtistRouting::release_modes() as $slug => $label ) {
			$release_modes[] = array(
				'value' => (string) $slug,
				'label' => (string) $label,
			);
		}

		$artist_label = \MDS\ReleaseStudio\Core\LabelModel::get_related_label( $post->ID, 'artist' );
		$artist_ipi = trim( (string) get_post_meta( $post->ID, '_mds_artist_ipi', true ) );
		$artist_pro = trim( (string) get_post_meta( $post->ID, '_mds_artist_pro', true ) );
		if ( '' === $artist_ipi || '' === $artist_pro ) {
			$raw_rights = get_post_meta( $post->ID, '_mds_md_artist_rights', true );
			if ( '' === $raw_rights || false === $raw_rights ) {
				$raw_rights = get_post_meta( $post->ID, '_mds_artist_rights', true );
			}
			$decoded = is_string( $raw_rights ) ? json_decode( $raw_rights, true ) : $raw_rights;
			if ( is_array( $decoded ) ) {
				if ( '' === $artist_ipi && ! empty( $decoded['ipi'] ) ) {
					$artist_ipi = preg_replace( '/[^0-9]/', '', (string) $decoded['ipi'] ) ?? '';
					if ( '' !== $artist_ipi ) {
						update_post_meta( $post->ID, '_mds_artist_ipi', $artist_ipi );
					}
				}
				if ( '' === $artist_pro && ! empty( $decoded['pro'] ) ) {
					$artist_pro = sanitize_text_field( (string) $decoded['pro'] );
					if ( '' !== $artist_pro ) {
						update_post_meta( $post->ID, '_mds_artist_pro', $artist_pro );
					}
				}
			}
		}

		return array(
			'postId'                    => (int) $post->ID,
			'defaultTab'                => (string) ( Editor::get_layout_config( 'artist' )['default_tab'] ?? 'about' ),
			'restBase'                  => esc_url_raw( rest_url( 'mds/v1/' ) ),
			'nonce'                     => wp_create_nonce( 'wp_rest' ),
			'permalink'                 => (string) get_permalink( $post->ID ),
			'artistIpi'                 => $artist_ipi,
			'artistPro'                 => $artist_pro,
			'royaltySocietyOptions'     => \MDS\ReleaseStudio\Core\RoyaltySocietyTaxonomy::get_options(),
			'homepageUrl'               => (string) get_post_meta( $post->ID, 'artist_homepage_url', true ),
			'defaultStoreUrl'           => (string) get_post_meta( $post->ID, 'artist_default_store_url', true ),
			'bookingEmail'              => (string) get_post_meta( $post->ID, 'artist_booking_email', true ),
			'managementContact'         => (string) get_post_meta( $post->ID, 'artist_management_contact', true ),
			'contactNotes'              => trim( wp_strip_all_tags( (string) preg_replace( '/<\/p>\s*<p>|<br\s*\/?>/i', "\n", (string) get_post_meta( $post->ID, 'artist_contact', true ) ) ) ),
			'homepageRouting'           => '1' === (string) get_post_meta( $post->ID, 'artist_homepage_routing', true ),
			'artistReleasesRoutingMode' => \MDS\ReleaseStudio\Frontend\ArtistRouting::sanitize_artist_release_mode( get_post_meta( $post->ID, 'artist_releases_routing_mode', true ) ),
			'artistModes'               => $artist_modes,
			'releaseModes'              => $release_modes,
			'releases'                  => $releases,
			'artistLabelId'             => (int) $artist_label['id'],
			'artistLabelUuid'           => (string) $artist_label['uuid'],
			'artistLabelName'           => (string) $artist_label['name'],
			'settingsUrl'               => admin_url( 'admin.php?page=mds-release-settings' ),
		);
	}

	/**
	 * Renders the unified native React Artist Manager meta box.
	 *
	 * @since 0.9.0
	 * @param WP_Post $post The post object.
	 * @return void
	 */
	public static function render_artist_settings_box( WP_Post $post ): void {
		ob_start();
		wp_editor(
			(string) $post->post_content,
			'content',
			array(
				'textarea_name' => 'content',
				'media_buttons' => true,
				'textarea_rows' => 10,
				'tinymce'       => array( 'height' => 260 ),
			)
		);
		$content_editor_html = (string) ob_get_clean();

		$args = array(
			'nonce_field'         => wp_nonce_field( 'mds_save_artist_data', 'mds_artist_meta_nonce', true, false ),
			'content_editor_html' => $content_editor_html,
			'post_id'             => $post->ID,
		);
    // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The template escapes values and emits WordPress-generated HTML.
		echo \MDS\ReleaseStudio\Core\TemplateLoader::render_admin_view( 'artist-workspace-box.php', $args );
	}

	/**
	 * Renders the unified React Release Studio meta box.
	 *
	 * @since 1.1.0
	 * @param WP_Post $post The post object.
	 * @return void
	 */
	public static function render_release_workspace_box( WP_Post $post ): void {
		$args = self::release_box_args( $post );
		ob_start();
		wp_editor(
			(string) $post->post_content,
			'content',
			array(
				'textarea_name' => 'content',
				'media_buttons' => true,
				'textarea_rows' => 10,
				'tinymce'       => array( 'height' => 240 ),
			)
		);
		$args['content_editor_html'] = (string) ob_get_clean();

    // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- The template escapes values and emits WordPress-generated HTML.
		echo \MDS\ReleaseStudio\Core\TemplateLoader::render_admin_view( 'release-workspace-box.php', $args );
	}

	/**
	 * Returns serialized client payload for the native React Release Editor.
	 *
	 * @since 1.1.0
	 * @param WP_Post $post The release post being edited.
	 * @return array<string, mixed>
	 */
	public static function get_release_editor_client_data( WP_Post $post ): array {
		$args = self::release_box_args( $post );

		$release_types = array();
		if ( is_array( $args['all_formats'] ) ) {
			foreach ( $args['all_formats'] as $term ) {
				if ( 0 !== (int) $term->parent || ! in_array( $term->name, \MDS\ReleaseStudio\Core\ReleaseModel::MDS_RS_FORMATS, true ) ) {
					continue;
				}
				$release_types[] = array(
					'id'   => (int) $term->term_id,
					'name' => (string) $term->name,
				);
			}
		}

		$selected_type = 0;
		if ( empty( $args['format_conflict'] ) && is_array( $args['release_formats'] ) && 1 === count( $args['release_formats'] ) ) {
			$selected_type = (int) $args['release_formats'][0];
		}

		$media_formats = array();
		foreach ( (array) $args['all_media_formats'] as $term ) {
			$media_formats[] = array(
				'slug' => (string) $term->slug,
				'name' => (string) $term->name,
			);
		}

		$streaming_rows = array();
		foreach ( (array) $args['streaming_links'] as $provider => $url ) {
			$streaming_rows[] = array(
				'provider' => (string) $provider,
				'url'      => (string) $url,
			);
		}

		$current_tags = wp_get_post_terms( $post->ID, 'release_tag', array( 'fields' => 'names' ) );
		if ( is_wp_error( $current_tags ) ) {
			$current_tags = array();
		}
		$all_tags = get_terms(
			array(
				'taxonomy'   => 'release_tag',
				'hide_empty' => false,
				'fields'     => 'names',
				'number'     => 200,
			)
		);
		if ( is_wp_error( $all_tags ) ) {
			$all_tags = array();
		}

		$routing_modes = array();
		foreach ( (array) $args['release_routing_modes'] as $slug => $label ) {
			$routing_modes[] = array(
				'value' => (string) $slug,
				'label' => (string) $label,
			);
		}

		$raw_copyright = get_post_meta( $post->ID, '_mds_md_copyright_meta', true );
		if ( is_string( $raw_copyright ) ) {
			$dec           = json_decode( $raw_copyright, true );
			$raw_copyright = is_array( $dec ) ? $dec : array();
		}
		$raw_copyright = is_array( $raw_copyright ) ? $raw_copyright : array();
		$rel_year      = (string) get_the_date( 'Y', $post->ID );
		$owner_hint    = trim( (string) $args['record_label'] );
		/**
		 * Filters the suggested default copyright owner name for a Release post.
		 *
		 * @since 3.1.1
		 * @param string $owner_hint Current owner hint (defaults to Record Label).
		 * @param int    $post_id    Release post ID.
		 */
		$owner_hint     = trim( (string) apply_filters( 'mds_rs_default_copyright_owner', $owner_hint, (int) $post->ID ) );
		$copyright_meta = array(
			'p_line'            => (string) ( $raw_copyright['p_line'] ?? '' ),
			'c_line'            => (string) ( $raw_copyright['c_line'] ?? '' ),
			'first_pub_country' => (string) ( $raw_copyright['first_pub_country'] ?? '' ),
			'language'          => (string) ( $raw_copyright['language'] ?? 'eng' ),
			'suggested_p_line'  => '' !== $owner_hint ? ( '℗ ' . $rel_year . ' ' . $owner_hint ) : ( '℗ ' . $rel_year . ' ' ),
			'suggested_c_line'  => '' !== $owner_hint ? ( '© ' . $rel_year . ' ' . $owner_hint ) : ( '© ' . $rel_year . ' ' ),
		);

		$raw_ext_ids = get_post_meta( $post->ID, '_mds_md_external_ids', true );
		if ( is_string( $raw_ext_ids ) ) {
			$dec         = json_decode( $raw_ext_ids, true );
			$raw_ext_ids = is_array( $dec ) ? $dec : array();
		}
		$raw_ext_ids = is_array( $raw_ext_ids ) ? $raw_ext_ids : array();

		return array(
			'postId'              => (int) $post->ID,
			'defaultTab'          => (string) ( Editor::get_layout_config( 'release' )['default_tab'] ?? 'about' ),
			'permalink'           => (string) get_permalink( $post->ID ),
			'restBase'            => esc_url_raw( rest_url( 'mds/v1/' ) ),
			'nonce'               => wp_create_nonce( 'wp_rest' ),
			'upcEan'              => (string) $args['upc_ean'],
			'releaseType'         => $selected_type,
			'releaseTypes'        => $release_types,
			'canAssignTypes'      => current_user_can( get_taxonomy( 'release_type' )->cap->assign_terms ),
			'formatConflict'      => ! empty( $args['format_conflict'] ),
			'artistId'            => (string) $args['artist_id'],
			'artistTitle'         => (string) $args['selected_artist_title'],
			'artistEditUrl'       => (string) $args['selected_artist_edit_url'],
			'artistHomepage'      => (string) $args['artist_homepage_url'],
			'recordLabel'         => (string) $args['record_label'],
			'releaseLabelId'      => (int) ( $args['release_label_id'] ?? 0 ),
			'releaseLabelUuid'    => (string) ( $args['release_label_uuid'] ?? '' ),
			'releaseLabelName'    => (string) ( $args['release_label_name'] ?? '' ),
			'distributor'         => (string) $args['distributor'],
			'distributorOptions'  => \MDS\ReleaseStudio\Core\DistributorTaxonomy::get_options(),
			'tags'                => array_values( array_map( 'strval', (array) $current_tags ) ),
			'tagSuggestions'      => array_values( array_map( 'strval', (array) $all_tags ) ),
			'providers'           => array_values( array_map( 'strval', (array) $args['providers'] ) ),
			'providerSearchUrls'  => (array) ( $args['provider_search_urls'] ?? array() ),
			'streamingLinks'      => $streaming_rows,
			'audioPreviewUrl'     => (string) $args['audio_preview_url'],
			'tracklist'           => \MDS\ReleaseStudio\Core\TracklistStore::get_tracklist( $post->ID ),
			'mediaFormats'        => $media_formats,
			'buyNowLinks'         => array_values( (array) $args['buy_now_links'] ),
			'buyNowMode'          => (string) $args['buy_now_mode'],
			'routingMode'         => (string) $args['release_routing_mode'],
			'routingUrl'          => (string) $args['release_routing_url'],
			'routingModes'        => $routing_modes,
			'routingPreviewLabel' => (string) ( $args['release_routing_preview']['label'] ?? __( 'Default Release Page', 'mds-release-studio' ) ),
			'settingsUrl'         => (string) $args['settings_url'],
			'mediaFormatsUrl'     => (string) $args['media_formats_url'],
			'copyrightMeta'       => $copyright_meta,
			'externalIds'         => $raw_ext_ids,
		);
	}

	/**
	 * Collects the shared template arguments for the release meta boxes.
	 *
	 * The result is cached per post so each box render reuses one lookup.
	 *
	 * @since 1.0.0
	 * @param WP_Post $post The post object.
	 * @return array<string, mixed> The template arguments.
	 */
	private static function release_box_args( WP_Post $post ): array {
		static $cache = array();
		if ( isset( $cache[ $post->ID ] ) ) {
			return $cache[ $post->ID ];
		}

		$artist_id = get_post_meta( $post->ID, 'artist_id', true );
		if ( ! $artist_id ) {
			$artist_id = '';
		}

		$selected_artist_title    = '';
		$selected_artist_post_id  = 0;
		$selected_artist_edit_url = '';
		$artist_homepage_url      = '';
		if ( $artist_id ) {
			$selected_artists = get_posts(
				array(
					'post_type'      => 'artist',
					'post_status'    => 'any',
					'posts_per_page' => 1,
					'fields'         => 'ids',
					'meta_key'       => '_mds_artist_uuid', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Resolve only the currently selected Artist.
					'meta_value'     => $artist_id, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
					'no_found_rows'  => true,
				)
			);
			if ( $selected_artists ) {
				$selected_artist_post_id  = (int) $selected_artists[0];
				$selected_artist_title    = get_the_title( $selected_artist_post_id );
				$selected_artist_edit_url = (string) get_edit_post_link( $selected_artist_post_id, 'raw' );
				$artist_homepage_url      = (string) get_post_meta( $selected_artist_post_id, 'artist_homepage_url', true );
			}
		}

		$global_providers      = \MDS\ReleaseStudio\Core\Providers::defaults();
		$provider_names        = array();
		$provider_search_urls  = array();
		$release_title_decoded = html_entity_decode( (string) get_the_title( $post->ID ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		foreach ( $global_providers as $gp ) {
			if ( ! isset( $gp['name'] ) ) {
				continue;
			}
			$pname            = (string) $gp['name'];
			$provider_names[] = $pname;
			if ( ! empty( $gp['search_url'] ) && class_exists( \MDS\ReleaseStudio\Core\StreamingProviderTaxonomy::class ) ) {
				$provider_search_urls[ $pname ] = \MDS\ReleaseStudio\Core\StreamingProviderTaxonomy::build_search_url(
					(string) $gp['search_url'],
					array(
						'artist' => $selected_artist_title,
						'title'  => $release_title_decoded,
						'album'  => $release_title_decoded,
					)
				);
			}
		}

		$streaming_links_value = get_post_meta( $post->ID, 'streaming_links', true );
		$streaming_links_json  = empty( $streaming_links_value ) ? '[]' : $streaming_links_value;
		$streaming_links       = json_decode( $streaming_links_json, true );
		if ( ! is_array( $streaming_links ) ) {
			$streaming_links = array();
		}

		$upc_ean           = get_post_meta( $post->ID, 'upc_ean', true );
		$record_label      = get_post_meta( $post->ID, 'record_label', true );
		$release_label     = \MDS\ReleaseStudio\Core\LabelModel::get_related_label( $post->ID, 'release' );
		$distributor       = get_post_meta( $post->ID, 'distributor', true );
		$buy_now_link      = get_post_meta( $post->ID, 'buy_now_link', true );
		$audio_preview_url = get_post_meta( $post->ID, 'audio_preview_url', true );

		if ( empty( $upc_ean ) ) {
			$upc_ean = '';
		}
		if ( empty( $record_label ) ) {
			$record_label = '';
		}
		if ( empty( $distributor ) ) {
			$distributor = '';
		}
		if ( empty( $buy_now_link ) ) {
			$buy_now_link = '';
		}
		if ( empty( $audio_preview_url ) ) {
			$audio_preview_url = '';
		}

		$release_formats = wp_get_post_terms( $post->ID, 'release_type', array( 'fields' => 'ids' ) );

		$all_formats = get_terms(
			array(
				'taxonomy'   => 'release_type',
				'hide_empty' => false,
				'orderby'    => 'name',
			)
		);

		$all_media_formats = get_terms(
			array(
				'taxonomy'   => 'release_media_format',
				'hide_empty' => false,
				'orderby'    => 'name',
			)
		);
		if ( is_wp_error( $all_media_formats ) ) {
			$all_media_formats = array();
		}

		$buy_now_links = \MDS\ReleaseStudio\Core\ReleaseModel::get_buy_now_links( $post->ID );

		$args = array(
			'nonce_field'              => wp_nonce_field( 'mds_save_release_data', 'mds_release_meta_nonce', true, false ),
			'post'                     => $post,
			'artist_id'                => $artist_id,
			'selected_artist_title'    => $selected_artist_title,
			'selected_artist_post_id'  => $selected_artist_post_id,
			'selected_artist_edit_url' => $selected_artist_edit_url,
			'artist_homepage_url'      => $artist_homepage_url,
			'providers'                => $provider_names,
			'provider_search_urls'     => $provider_search_urls,
			'streaming_links'          => $streaming_links,
			'upc_ean'                  => $upc_ean,
			'record_label'             => $record_label,
			'release_label_id'         => (int) $release_label['id'],
			'release_label_uuid'       => (string) $release_label['uuid'],
			'release_label_name'       => (string) $release_label['name'],
			'distributor'              => $distributor,
			'buy_now_link'             => $buy_now_link,
			'buy_now_links'            => $buy_now_links,
			'buy_now_mode'             => (string) get_post_meta( $post->ID, 'buy_now_mode', true ),
			'release_routing_mode'     => \MDS\ReleaseStudio\Frontend\ArtistRouting::sanitize_release_mode( get_post_meta( $post->ID, 'release_routing_mode', true ) ),
			'release_routing_url'      => (string) get_post_meta( $post->ID, 'release_routing_url', true ),
			'release_routing_modes'    => \MDS\ReleaseStudio\Frontend\ArtistRouting::release_modes(),
			'release_routing_preview'  => \MDS\ReleaseStudio\Frontend\ArtistRouting::describe_release_destination( $post->ID ),
			'audio_preview_url'        => $audio_preview_url,
			'settings_url'             => admin_url( 'admin.php?page=mds-release-settings' ),
			'media_formats_url'        => admin_url( 'edit-tags.php?taxonomy=release_media_format&post_type=release' ),
			'release_formats'          => $release_formats,
			'all_formats'              => $all_formats,
			'all_media_formats'        => $all_media_formats,
			'format_conflict'          => \MDS\ReleaseStudio\Core\ReleaseModel::has_legacy_format_conflict( $post->ID ),
		);

		$cache[ $post->ID ] = $args;

		return $args;
	}

	/**
	 * Save Artist Meta Data.
	 *
	 * @since 0.9.0
	 * @param int $post_id Post ID.
	 * @return void
	 */
	public static function save_artist_meta_data( int $post_id ): void {
		if ( ! \MDS\ReleaseStudio\Core\Sync::is_hub() ) {
			return;
		}

		// Verify nonce first. If absent (e.g., Quick Edit, REST API, or WP-CLI), still broadcast changes from the Hub.
		$nonce = isset( $_POST['mds_artist_meta_nonce'] ) ? sanitize_text_field( wp_unslash( $_POST['mds_artist_meta_nonce'] ) ) : '';
		if ( ! wp_verify_nonce( $nonce, 'mds_save_artist_data' ) ) {
			if ( ( ! defined( 'DOING_AUTOSAVE' ) || ! DOING_AUTOSAVE )
				&& ! wp_is_post_revision( $post_id )
				&& 'auto-draft' !== get_post_status( $post_id )
				&& current_user_can( 'edit_post', $post_id )
			) {
				\MDS\ReleaseStudio\Core\Sync::broadcast_to_spokes( $post_id, 'artist' );
				\MDS\ReleaseStudio\Core\Cache::purge_post( $post_id, 'artist' );
			}
			return;
		}

		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}

		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		$uuid = get_post_meta( $post_id, '_mds_artist_uuid', true );
		if ( empty( $uuid ) ) {
			$uuid = function_exists( 'wp_generate_uuid4' ) ? wp_generate_uuid4() : wp_generate_password( 36, false );
			update_post_meta( $post_id, '_mds_artist_uuid', $uuid );
		}

		if ( isset( $_POST['artist_contact'] ) && is_string( $_POST['artist_contact'] ) ) {
			$artist_contact = wp_kses_post( wp_unslash( $_POST['artist_contact'] ) );
			update_post_meta( $post_id, 'artist_contact', $artist_contact );
		}

		if ( isset( $_POST['artist_booking_email'] ) && is_string( $_POST['artist_booking_email'] ) ) {
			update_post_meta( $post_id, 'artist_booking_email', sanitize_email( wp_unslash( $_POST['artist_booking_email'] ) ) );
		}

		if ( isset( $_POST['artist_management_contact'] ) && is_string( $_POST['artist_management_contact'] ) ) {
			update_post_meta( $post_id, 'artist_management_contact', sanitize_text_field( wp_unslash( $_POST['artist_management_contact'] ) ) );
		}

		if ( isset( $_POST['artist_ipi'] ) && is_string( $_POST['artist_ipi'] ) ) {
			$clean_ipi = preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_POST['artist_ipi'] ) ) ) ?? '';
			update_post_meta( $post_id, '_mds_artist_ipi', $clean_ipi );
		}
		if ( isset( $_POST['artist_pro'] ) && is_string( $_POST['artist_pro'] ) ) {
			$clean_pro = sanitize_text_field( wp_unslash( $_POST['artist_pro'] ) );
			\MDS\ReleaseStudio\Core\RoyaltySocietyTaxonomy::sync_entity_society( $post_id, $clean_pro, '_mds_artist_pro' );
		}

		if ( isset( $_POST['artist_homepage_url'] ) && is_string( $_POST['artist_homepage_url'] ) ) {
			update_post_meta( $post_id, 'artist_homepage_url', esc_url_raw( wp_unslash( $_POST['artist_homepage_url'] ) ) );
		}

		if ( isset( $_POST['artist_default_store_url'] ) && is_string( $_POST['artist_default_store_url'] ) ) {
			update_post_meta( $post_id, 'artist_default_store_url', esc_url_raw( wp_unslash( $_POST['artist_default_store_url'] ) ) );
		}

		if ( isset( $_POST['artist_label_id'] ) && is_string( $_POST['artist_label_id'] ) ) {
			\MDS\ReleaseStudio\Core\LabelModel::set_artist_label( $post_id, sanitize_text_field( wp_unslash( $_POST['artist_label_id'] ) ) );
		}

		update_post_meta( $post_id, 'artist_homepage_routing', isset( $_POST['artist_homepage_routing'] ) ? '1' : '0' );
		if ( isset( $_POST['artist_releases_routing_mode'] ) && is_string( $_POST['artist_releases_routing_mode'] ) ) {
			update_post_meta(
				$post_id,
				'artist_releases_routing_mode',
				\MDS\ReleaseStudio\Frontend\ArtistRouting::sanitize_artist_release_mode( sanitize_text_field( wp_unslash( $_POST['artist_releases_routing_mode'] ) ) )
			);
		}
		delete_post_meta( $post_id, 'artist_featured_image' );

		$artist_post = get_post( $post_id );
		if ( $artist_post instanceof WP_Post ) {
			/**
			 * Fires after core Artist meta is saved and before spoke synchronization.
			 *
			 * Extensions must verify their own nonce and sanitize their own POST fields.
			 *
			 * @since 2.0.0
			 * @param int     $post_id     Artist post ID.
			 * @param WP_Post $artist_post Artist post object.
			 */
			do_action( 'mds_rs_save_artist_meta', $post_id, $artist_post );
		}

		$sync_result = \MDS\ReleaseStudio\Core\Sync::broadcast_to_spokes( $post_id, 'artist' );

		\MDS\ReleaseStudio\Core\Cache::purge_post( $post_id, 'artist' );
		if ( is_wp_error( $sync_result ) ) {
			wp_die(
				esc_html(
					sprintf(
						/* translators: %s: synchronization error message */
						__( 'The artist was saved, but synchronization failed: %s', 'mds-release-studio' ),
						$sync_result->get_error_message()
					)
				),
				'',
				array(
					'response'  => 500,
					'back_link' => true,
				)
			);
		}
	}

	/**
	 * Save Release Meta Data.
	 *
	 * @since 0.9.0
	 * @param int $post_id Post ID.
	 * @return void
	 */
	public static function save_release_meta_data( int $post_id ): void {
		if ( ! \MDS\ReleaseStudio\Core\Sync::is_hub() ) {
			return;
		}

		// Verify nonce first. If absent (e.g., Quick Edit, REST API, or WP-CLI), still broadcast changes from the Hub.
		$nonce = isset( $_POST['mds_release_meta_nonce'] ) ? sanitize_text_field( wp_unslash( $_POST['mds_release_meta_nonce'] ) ) : '';
		if ( ! wp_verify_nonce( $nonce, 'mds_save_release_data' ) ) {
			if ( ( ! defined( 'DOING_AUTOSAVE' ) || ! DOING_AUTOSAVE )
				&& ! wp_is_post_revision( $post_id )
				&& 'auto-draft' !== get_post_status( $post_id )
				&& current_user_can( 'edit_post', $post_id )
			) {
				\MDS\ReleaseStudio\Core\Sync::broadcast_to_spokes( $post_id, 'release' );
				\MDS\ReleaseStudio\Core\Cache::purge_post( $post_id, 'release' );
			}
			return;
		}

		if ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) {
			return;
		}

		if ( ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}

		$locked_upc = '';
		try {
			if ( isset( $_POST['upc_ean'] ) && is_string( $_POST['upc_ean'] ) ) {
				$previous_upc = get_post_meta( $post_id, 'upc_ean', true );
				$upc_clean    = preg_replace( '/[^0-9]/', '', sanitize_text_field( wp_unslash( $_POST['upc_ean'] ) ) );
				$locked_upc   = (string) $upc_clean;
				update_post_meta( $post_id, 'upc_ean', $upc_clean );
				\MDS\ReleaseStudio\Core\ReleaseModel::remember_previous_upc( $post_id, $previous_upc, $upc_clean );
			} else {
				$locked_upc = (string) get_post_meta( $post_id, 'upc_ean', true );
			}

			if ( isset( $_POST['artist_id'] ) && is_string( $_POST['artist_id'] ) ) {
				update_post_meta( $post_id, 'artist_id', sanitize_text_field( wp_unslash( $_POST['artist_id'] ) ) );
			}

			$posted_record_label = '';
			if ( isset( $_POST['record_label'] ) && is_string( $_POST['record_label'] ) ) {
				$posted_record_label = sanitize_text_field( wp_unslash( $_POST['record_label'] ) );
				update_post_meta( $post_id, 'record_label', $posted_record_label );
			}

			if ( isset( $_POST['release_label_id'] ) && is_string( $_POST['release_label_id'] ) ) {
				$posted_label_id = sanitize_text_field( wp_unslash( $_POST['release_label_id'] ) );
				$sync_legacy     = '' !== $posted_label_id || '' === $posted_record_label;
				\MDS\ReleaseStudio\Core\LabelModel::set_release_label( $post_id, $posted_label_id, $sync_legacy );
			}

			if ( isset( $_POST['distributor'] ) && is_string( $_POST['distributor'] ) ) {
				\MDS\ReleaseStudio\Core\DistributorTaxonomy::sync_release_distributor(
					$post_id,
					sanitize_text_field( wp_unslash( $_POST['distributor'] ) )
				);
			}

			if ( isset( $_POST['mds_buy_now_url'] ) && is_array( $_POST['mds_buy_now_url'] ) ) {
				$bn_formats   = isset( $_POST['mds_buy_now_format'] ) && is_array( $_POST['mds_buy_now_format'] ) ? array_map( 'sanitize_title', wp_unslash( $_POST['mds_buy_now_format'] ) ) : array();
				$bn_stores    = isset( $_POST['mds_buy_now_store'] ) && is_array( $_POST['mds_buy_now_store'] ) ? array_map( 'sanitize_text_field', wp_unslash( $_POST['mds_buy_now_store'] ) ) : array();
				$bn_urls      = array_map( 'esc_url_raw', wp_unslash( $_POST['mds_buy_now_url'] ) );
				$primary_idx  = isset( $_POST['mds_buy_now_primary'] ) && is_scalar( $_POST['mds_buy_now_primary'] ) ? (int) $_POST['mds_buy_now_primary'] : 0;
				$raw_buy_rows = array();
				$bn_count     = count( $bn_urls );
				for ( $i = 0; $i < $bn_count; $i++ ) {
					$raw_buy_rows[] = array(
						'format'  => $bn_formats[ $i ] ?? '',
						'store'   => $bn_stores[ $i ] ?? '',
						'url'     => $bn_urls[ $i ] ?? '',
						'primary' => ( $i === $primary_idx ),
					);
				}
				$sanitized_buy_links = \MDS\ReleaseStudio\Core\ReleaseModel::sanitize_buy_now_links( $raw_buy_rows );
				if ( $sanitized_buy_links ) {
					update_post_meta( $post_id, 'buy_now_links', wp_slash( wp_json_encode( $sanitized_buy_links ) ) );
					$primary_url = '';
					$media_slugs = array();
					foreach ( $sanitized_buy_links as $row ) {
						if ( ! empty( $row['primary'] ) && '' === $primary_url ) {
							$primary_url = $row['url'];
						}
						if ( ! empty( $row['format'] ) ) {
							$media_slugs[] = $row['format'];
						}
					}
					update_post_meta( $post_id, 'buy_now_link', $primary_url ? $primary_url : $sanitized_buy_links[0]['url'] );
					wp_set_object_terms( $post_id, array_values( array_unique( $media_slugs ) ), 'release_media_format', false );
				} else {
					delete_post_meta( $post_id, 'buy_now_links' );
					delete_post_meta( $post_id, 'buy_now_link' );
					wp_set_object_terms( $post_id, array(), 'release_media_format', false );
				}
			} elseif ( isset( $_POST['buy_now_link'] ) && is_string( $_POST['buy_now_link'] ) ) {
				update_post_meta( $post_id, 'buy_now_link', esc_url_raw( wp_unslash( $_POST['buy_now_link'] ) ) );
			}

			if ( isset( $_POST['mds_buy_now_mode'] ) && is_string( $_POST['mds_buy_now_mode'] ) ) {
				$submitted_mode = sanitize_key( wp_unslash( $_POST['mds_buy_now_mode'] ) );
				if ( in_array( $submitted_mode, array( 'direct', 'picker' ), true ) ) {
					update_post_meta( $post_id, 'buy_now_mode', $submitted_mode );
				} else {
					delete_post_meta( $post_id, 'buy_now_mode' );
				}
			}

			if ( isset( $_POST['mds_release_routing_mode'] ) && is_string( $_POST['mds_release_routing_mode'] ) ) {
				$routing_mode = \MDS\ReleaseStudio\Frontend\ArtistRouting::sanitize_release_mode( sanitize_text_field( wp_unslash( $_POST['mds_release_routing_mode'] ) ) );
				$routing_url  = isset( $_POST['mds_release_routing_url'] ) && is_string( $_POST['mds_release_routing_url'] )
				? esc_url_raw( trim( wp_unslash( $_POST['mds_release_routing_url'] ) ) ) // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- esc_url_raw() sanitizes; sanitize_text_field() would strip percent-encoded octets.
				: '';
				if ( 'inherit' === $routing_mode ) {
					delete_post_meta( $post_id, 'release_routing_mode' );
					delete_post_meta( $post_id, 'release_routing_url' );
				} else {
					update_post_meta( $post_id, 'release_routing_mode', $routing_mode );
					if ( 'custom_url' === $routing_mode && '' !== $routing_url ) {
						update_post_meta( $post_id, 'release_routing_url', $routing_url );
					} else {
						delete_post_meta( $post_id, 'release_routing_url' );
					}
				}
			}

			if ( isset( $_POST['audio_preview_url'] ) && is_string( $_POST['audio_preview_url'] ) ) {
				$audio_preview_url = sanitize_text_field( wp_unslash( $_POST['audio_preview_url'] ) );
				update_post_meta( $post_id, 'audio_preview_url', esc_url_raw( $audio_preview_url ) );
			}

			if ( isset( $_POST['mds_rs_tracklist_json'] ) && is_string( $_POST['mds_rs_tracklist_json'] ) ) {
				// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- JSON payload is decoded and sanitized per-field inside TracklistStore::save_tracklist().
				$raw_tracklist_json = wp_unslash( $_POST['mds_rs_tracklist_json'] );
				\MDS\ReleaseStudio\Core\TracklistStore::save_tracklist(
					$post_id,
					$raw_tracklist_json
				);
			}

			$providers           = isset( $_POST['mds_streaming_provider'] ) && is_array( $_POST['mds_streaming_provider'] ) ? array_map( 'sanitize_text_field', wp_unslash( $_POST['mds_streaming_provider'] ) ) : array();
			$urls                = isset( $_POST['mds_streaming_url'] ) && is_array( $_POST['mds_streaming_url'] ) ? array_map( 'esc_url_raw', wp_unslash( $_POST['mds_streaming_url'] ) ) : array();
			$streaming_links_arr = array();

			$count = count( $providers );
			for ( $i = 0; $i < $count; $i++ ) {
				$p = $providers[ $i ] ?? '';
				$u = $urls[ $i ] ?? '';
				if ( ! empty( $p ) && ! empty( $u ) ) {
					$streaming_links_arr[ $p ] = $u;
				}
			}
			update_post_meta( $post_id, 'streaming_links', wp_slash( wp_json_encode( $streaming_links_arr ) ) );

			$format_taxonomy = get_taxonomy( 'release_type' );
			if ( $format_taxonomy && current_user_can( $format_taxonomy->cap->assign_terms ) && isset( $_POST['release_type'] ) && is_scalar( $_POST['release_type'] ) ) {
				$result = wp_set_post_terms( $post_id, array( absint( wp_unslash( $_POST['release_type'] ) ) ), 'release_type' );
				if ( is_wp_error( $result ) ) {
					wp_die( esc_html( $result->get_error_message() ) );
				}
				delete_post_meta( $post_id, 'release_format' );
			}

			// Save Copyright Legal Notices (`_mds_md_copyright_meta`) natively with the Release post.
			if ( ! empty( $_POST['mds_copyright_present'] ) ) {
				$existing_copy = get_post_meta( $post_id, '_mds_md_copyright_meta', true );
				if ( is_string( $existing_copy ) ) {
					$dec           = json_decode( $existing_copy, true );
					$existing_copy = is_array( $dec ) ? $dec : array();
				}
				$existing_copy = is_array( $existing_copy ) ? $existing_copy : array();
				$next_copy     = array(
					'p_line'            => isset( $_POST['mds_copyright_p_line'] ) && is_string( $_POST['mds_copyright_p_line'] ) ? sanitize_text_field( wp_unslash( $_POST['mds_copyright_p_line'] ) ) : (string) ( $existing_copy['p_line'] ?? '' ),
					'c_line'            => isset( $_POST['mds_copyright_c_line'] ) && is_string( $_POST['mds_copyright_c_line'] ) ? sanitize_text_field( wp_unslash( $_POST['mds_copyright_c_line'] ) ) : (string) ( $existing_copy['c_line'] ?? '' ),
					'first_pub_country' => isset( $_POST['mds_copyright_first_pub_country'] ) && is_string( $_POST['mds_copyright_first_pub_country'] ) ? strtoupper( sanitize_text_field( wp_unslash( $_POST['mds_copyright_first_pub_country'] ) ) ) : (string) ( $existing_copy['first_pub_country'] ?? '' ),
					'language'          => isset( $_POST['mds_copyright_language'] ) && is_string( $_POST['mds_copyright_language'] ) ? strtolower( sanitize_text_field( wp_unslash( $_POST['mds_copyright_language'] ) ) ) : (string) ( $existing_copy['language'] ?? 'eng' ),
					'script'            => (string) ( $existing_copy['script'] ?? 'Latn' ),
					'localized_title'   => (string) ( $existing_copy['localized_title'] ?? '' ),
					'registrations'     => is_array( $existing_copy['registrations'] ?? null ) ? $existing_copy['registrations'] : array(),
				);
				update_post_meta( $post_id, '_mds_md_copyright_meta', wp_slash( (string) wp_json_encode( $next_copy, JSON_INVALID_UTF8_SUBSTITUTE ) ) );
			}

			// Save Release Tracked Service IDs (`_mds_md_external_ids`) natively with the Release post.
			// Accepts both built-in and custom service keys; omitted keys are removed.
			if ( ! empty( $_POST['mds_ext_ids_present'] ) ) {
				$raw_posted = isset( $_POST['mds_ext_id'] ) && is_array( $_POST['mds_ext_id'] ) ? wp_unslash( $_POST['mds_ext_id'] ) : array(); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
				$clean_ext  = array();
				foreach ( $raw_posted as $raw_key => $raw_val ) {
					$key = sanitize_key( (string) $raw_key );
					if ( '' === $key || ! is_scalar( $raw_val ) ) {
						continue;
					}
					$val = sanitize_text_field( trim( (string) $raw_val ) );
					if ( '' !== $val ) {
						$clean_ext[ $key ] = $val;
					}
				}
				if ( empty( $clean_ext ) ) {
					delete_post_meta( $post_id, '_mds_md_external_ids' );
				} else {
					update_post_meta( $post_id, '_mds_md_external_ids', wp_slash( (string) wp_json_encode( $clean_ext, JSON_INVALID_UTF8_SUBSTITUTE ) ) );
				}
			}
		} finally {
			\MDS\ReleaseStudio\Core\ReleaseModel::release_upc_lock( $locked_upc );
		}

		$release_post = get_post( $post_id );
		if ( $release_post instanceof WP_Post ) {
			/**
			 * Fires after core Release meta is saved and the UPC lock is released,
			 * before spoke synchronization runs.
			 *
			 * Extensions must verify their own nonce and sanitize their own POST fields.
			 *
			 * @since 2.0.0
			 * @param int     $post_id      Release post ID.
			 * @param WP_Post $release_post Release post object.
			 */
			do_action( 'mds_rs_save_release_meta', $post_id, $release_post );
		}

		$sync_result = \MDS\ReleaseStudio\Core\Sync::broadcast_to_spokes( $post_id, 'release' );

		\MDS\ReleaseStudio\Core\Cache::purge_post( $post_id, 'release' );
		if ( is_wp_error( $sync_result ) ) {
			wp_die(
				esc_html(
					sprintf(
						/* translators: %s: synchronization error message */
						__( 'The release was saved, but synchronization failed: %s', 'mds-release-studio' ),
						$sync_result->get_error_message()
					)
				),
				'',
				array(
					'response'  => 500,
					'back_link' => true,
				)
			);
		}
	}

	/**
	 * Registers the release settings page.
	 *
	 * @since 0.9.0
	 * @return void
	 */
	public static function register_settings_page(): void {
		add_submenu_page(
			Dashboard::MENU_SLUG,
			__( 'Release Studio Settings', 'mds-release-studio' ),
			__( 'Settings', 'mds-release-studio' ),
			'manage_options',
			'mds-release-settings',
			array( self::class, 'settings_page' )
		);
		self::require_navigation_registry();
		if ( class_exists( \MDS\AdminUi\NavigationRegistry::class ) ) {
			\MDS\AdminUi\NavigationRegistry::register_item(
				'release-studio',
				array(
					'id'         => 'settings',
					'label'      => __( 'Settings', 'mds-release-studio' ),
					'slug'       => 'mds-release-settings',
					'capability' => 'manage_options',
					'priority'   => 90,
				)
			);
		}
	}

	/**
	 * Registers the companion-extensible Tools page.
	 *
	 * @return void
	 */
	public static function register_tools_page(): void {
		self::require_navigation_registry();
	}

	/**
	 * Register Tools launcher only when providers are active.
	 *
	 * @return void
	 */
	public static function register_group_launchers(): void {
		self::require_navigation_registry();
		if ( ! class_exists( \MDS\AdminUi\NavigationRegistry::class ) ) {
			return;
		}

		$groups = array(
			'tools' => array(
				'title'      => __( 'Release Studio Tools', 'mds-release-studio' ),
				'label'      => __( 'Tools', 'mds-release-studio' ),
				'capability' => 'edit_posts',
				'slug'       => 'mds-release-tools',
				'callback'   => array( self::class, 'tools_page' ),
			),
		);
		foreach ( $groups as $group_id => $group ) {
			if ( empty( \MDS\AdminUi\NavigationRegistry::group_items( 'release-studio', $group_id ) ) ) {
				continue;
			}
			add_submenu_page(
				Dashboard::MENU_SLUG,
				$group['title'],
				$group['label'],
				$group['capability'],
				$group['slug'],
				$group['callback']
			);
		}
	}

	/**
	 * Render a grouped navigation launcher page.
	 *
	 * @return void
	 */
	public static function render_grouped_navigation_page(): void {
		echo '<div class="wrap mds-rs-navigation-wrap"><div id="mds-rs-navigation-root" data-group="manage"></div></div>';
	}

	/**
	 * Enqueue the shared grouped-navigation launcher UI.
	 *
	 * @param string $hook Current admin hook suffix.
	 * @return void
	 */
	public static function enqueue_grouped_navigation_page( string $hook ): void {
		if ( ! str_ends_with( $hook, '_page_mds-release-manage' ) ) {
			return;
		}

		$loader = MDS_RS_PATH . 'sdk/ui/AdminUiLoader.php';
		if ( ! class_exists( \MDS\AdminUi\AdminUiLoader::class ) && is_readable( $loader ) ) {
			require_once $loader;
		}
		if ( class_exists( \MDS\AdminUi\AdminUiLoader::class ) ) {
			\MDS\AdminUi\AdminUiLoader::register(
				\MDS\AdminUi\AdminUiLoader::VERSION,
				MDS_RS_URL . 'sdk/ui/',
				MDS_RS_PATH . 'sdk/ui/'
			);
			\MDS\AdminUi\AdminUiLoader::enqueue();
		}

		$script = MDS_RS_PATH . 'js/rs-navigation-app.js';
		if ( ! is_readable( $script ) ) {
			return;
		}
		wp_enqueue_script(
			'mds-rs-navigation',
			MDS_RS_URL . 'js/rs-navigation-app.js',
			array( 'wp-element', 'wp-i18n', \MDS\AdminUi\AdminUiLoader::SCRIPT_HANDLE ),
			(string) filemtime( $script ),
			true
		);
		wp_localize_script(
			'mds-rs-navigation',
			'mdsRsNavigationConfig',
			array(
				'version' => defined( 'MDS_RS_VERSION' ) ? MDS_RS_VERSION : '',
				'env'     => SettingsApi::detect_env(),
				'iconSvg' => \MDS\ReleaseStudio\Core\BrandIcon::svg(),
			)
		);
	}

	/**
	 * Load the shared grouped navigation registry.
	 *
	 * @return void
	 */
	private static function require_navigation_registry(): void {
		$navigation_file = MDS_RS_PATH . 'sdk/ui/NavigationRegistry.php';
		if ( is_readable( $navigation_file ) ) {
			require_once $navigation_file;
		}
	}

	/**
	 * Enforces a consistent Release Studio submenu order: Dashboard first,
	 * All Releases & All Artists next, taxonomies/extensions in the middle,
	 * with Settings last. Also migrates any third-party
	 * items still registered under the legacy `edit.php?post_type=release` parent.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function organize_releases_submenu(): void {
		$parent = Dashboard::MENU_SLUG;
		$legacy = 'edit.php?post_type=release';

		global $submenu;
		if ( isset( $submenu[ $legacy ] ) && is_array( $submenu[ $legacy ] ) ) {
			if ( ! isset( $submenu[ $parent ] ) || ! is_array( $submenu[ $parent ] ) ) {
				// phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Migrating legacy submenu items to Release Studio parent.
				$submenu[ $parent ] = array();
			}
			foreach ( $submenu[ $legacy ] as $legacy_item ) {
				$legacy_slug = isset( $legacy_item[2] ) ? (string) $legacy_item[2] : '';
				if ( '' !== $legacy_slug && 'post-new.php?post_type=release' !== $legacy_slug && 'edit.php?post_type=release' !== $legacy_slug ) {
					// phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Migrating legacy submenu items to Release Studio parent.
					$submenu[ $parent ][] = $legacy_item;
				}
			}
			// phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Clearing legacy parent after migration.
			unset( $submenu[ $legacy ] );
		}

		if ( ! isset( $submenu[ $parent ] ) || ! is_array( $submenu[ $parent ] ) ) {
			return;
		}

		$top_slugs    = array(
			Dashboard::MENU_SLUG,
			'edit.php?post_type=track',
			'edit.php?post_type=lyric',
			'edit.php?post_type=release',
			'edit.php?post_type=artist',
			'edit.php?post_type=label',
		);
		$bottom_slugs = array(
			'mds-release-tools',
			'mds-release-csv',
			'mds-release-settings',
		);

		$top_items    = array();
		$middle_items = array();
		$bottom_items = array();

		foreach ( $submenu[ $parent ] as $item ) {
			$slug = isset( $item[2] ) ? (string) $item[2] : '';
			if ( in_array( $slug, $top_slugs, true ) ) {
				$top_items[ $slug ] = $item;
			} elseif ( in_array( $slug, $bottom_slugs, true ) ) {
				$bottom_items[ $slug ] = $item;
			} else {
				$middle_items[] = $item;
			}
		}

		$ordered = array();
		foreach ( $top_slugs as $slug ) {
			if ( isset( $top_items[ $slug ] ) ) {
				$ordered[] = $top_items[ $slug ];
			}
		}
		foreach ( $middle_items as $item ) {
			$ordered[] = $item;
		}
		foreach ( $bottom_slugs as $slug ) {
			if ( isset( $bottom_items[ $slug ] ) ) {
				$ordered[] = $bottom_items[ $slug ];
			}
		}

		// phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Intentional submenu ordering for the plugin's own Releases top-level menu.
		$submenu[ $parent ] = $ordered;
	}

	/**
	 * Adds a scoped admin body class on Release Studio CPT list, taxonomy, and editor screens.
	 *
	 * @since 2.4.0
	 * @param string $classes Existing space-separated admin body classes.
	 * @return string
	 */
	public static function add_catalog_body_class( string $classes ): string {
		$screen = get_current_screen();
		if ( ! $screen ) {
			return $classes;
		}
		if ( in_array( $screen->post_type, array( 'artist', 'label', 'track', 'lyric' ), true )
			&& in_array( $screen->base, array( 'edit', 'post' ), true ) ) {
			$classes .= ' mds-ui-post-type-frame-host mds-ui-post-type-frame-host';
		}
		if ( self::is_framed_catalog_screen( $screen ) ) {
			$classes .= ' mds-rs-catalog-screen';
		}
		if ( 'post' === $screen->base && in_array( $screen->post_type, array( 'release', 'artist', 'label', 'track', 'lyric' ), true ) ) {
			$classes .= ' mds-rs-editor-screen';
		}
		return $classes;
	}

	/**
	 * Renders a compact, white-label-aware MDS header & quick-nav bar above
	 * core CPT list tables, Classic post editors (Releases, Artists), and
	 * Taxonomy screens (Types, Formats, Tags).
	 *
	 * Skips the Block Editor if a third-party filter explicitly re-enables Gutenberg.
	 *
	 * @since 2.4.0
	 * @return void
	 */
	public static function render_core_screen_header(): void {
		$screen = get_current_screen();
		if ( ! $screen || ! self::is_framed_catalog_screen( $screen ) ) {
			return;
		}
		if ( method_exists( $screen, 'is_block_editor' ) && $screen->is_block_editor() ) {
			return;
		}

		$active_key = '';
		$title      = __( 'Release Studio', 'mds-release-studio' );
		if ( 'edit' === $screen->base && 'release' === $screen->post_type ) {
			$active_key = 'releases';
			$title      = __( 'All Releases', 'mds-release-studio' );
		} elseif ( 'post' === $screen->base && 'release' === $screen->post_type ) {
			$active_key = 'releases';
			$title      = ( 'add' === $screen->action )
				? __( 'Add New Release', 'mds-release-studio' )
				: __( 'Edit Release', 'mds-release-studio' );
		} elseif ( 'edit' === $screen->base && 'artist' === $screen->post_type ) {
			$active_key = 'artists';
			$title      = __( 'All Artists', 'mds-release-studio' );
		} elseif ( 'post' === $screen->base && 'artist' === $screen->post_type ) {
			$active_key = 'artists';
			$title      = ( 'add' === $screen->action )
				? __( 'Add New Artist', 'mds-release-studio' )
				: __( 'Edit Artist', 'mds-release-studio' );
		} elseif ( 'edit' === $screen->base && 'label' === $screen->post_type ) {
			$active_key = 'labels';
			$title      = __( 'All Labels', 'mds-release-studio' );
		} elseif ( 'post' === $screen->base && 'label' === $screen->post_type ) {
			$active_key = 'labels';
			$title      = ( 'add' === $screen->action )
				? __( 'Add New Label', 'mds-release-studio' )
				: __( 'Edit Label', 'mds-release-studio' );
		} elseif ( 'edit' === $screen->base && 'track' === $screen->post_type ) {
			$active_key = 'tracks';
			$title      = __( 'All Tracks', 'mds-release-studio' );
		} elseif ( 'post' === $screen->base && 'track' === $screen->post_type ) {
			$active_key = 'tracks';
			$title      = ( 'add' === $screen->action )
				? __( 'Add New Track', 'mds-release-studio' )
				: __( 'Edit Track', 'mds-release-studio' );
		} elseif ( 'edit' === $screen->base && 'lyric' === $screen->post_type ) {
			$active_key = 'lyrics';
			$title      = __( 'All Lyrics', 'mds-release-studio' );
		} elseif ( 'post' === $screen->base && 'lyric' === $screen->post_type ) {
			$active_key = 'lyrics';
			$title      = ( 'add' === $screen->action )
				? __( 'Add New Lyric Sheet', 'mds-release-studio' )
				: __( 'Edit Lyric Sheet', 'mds-release-studio' );
		} elseif ( 'edit' === $screen->base && 'mds_campaign' === $screen->post_type ) {
			$active_key = 'campaigns';
			$title      = __( 'All Campaigns', 'mds-release-studio' );
		} elseif ( 'post' === $screen->base && 'mds_campaign' === $screen->post_type ) {
			$active_key = 'campaigns';
			$title      = ( 'add' === $screen->action )
				? __( 'Add New Campaign', 'mds-release-studio' )
				: __( 'Edit Campaign', 'mds-release-studio' );
		} elseif ( 'release_type' === $screen->taxonomy ) {
			$active_key = 'release_type';
			$title      = __( 'Release Types', 'mds-release-studio' );
		} elseif ( 'release_media_format' === $screen->taxonomy ) {
			$active_key = 'release_media_format';
			$title      = __( 'Media Formats', 'mds-release-studio' );
		} elseif ( 'release_tag' === $screen->taxonomy ) {
			$active_key = 'release_tag';
			$title      = __( 'Release Tags', 'mds-release-studio' );
		}

		$post_type_header = MDS_RS_PATH . 'sdk/ui/PostTypeHeader.php';
		if ( is_readable( $post_type_header ) ) {
			require_once $post_type_header;
		}
		if ( class_exists( \MDS\AdminUi\PostTypeHeader::class ) ) {
			$active_slug = match ( $active_key ) {
				'tracks'               => 'edit.php?post_type=track',
				'lyrics'               => 'edit.php?post_type=lyric',
				'releases'             => 'edit.php?post_type=release',
				'artists'              => 'edit.php?post_type=artist',
				'labels'               => 'edit.php?post_type=label',
				'release_type'         => 'edit-tags.php?taxonomy=release_type&post_type=release',
				'release_media_format' => 'edit-tags.php?taxonomy=release_media_format&post_type=release',
				'release_tag'          => 'edit-tags.php?taxonomy=release_tag&post_type=release',
				'campaigns'            => 'edit.php?post_type=mds_campaign',
				default                => Dashboard::MENU_SLUG,
			};
			\MDS\AdminUi\PostTypeHeader::render(
				Dashboard::MENU_SLUG,
				array(
					'title'             => $title,
					'version'           => defined( 'MDS_RS_VERSION' ) ? 'v' . MDS_RS_VERSION : '',
					'active_key'        => $active_slug,
					'aria_label'        => __( 'Release Studio Navigation', 'mds-release-studio' ),
					'nav_label'         => __( 'Catalog Sections', 'mds-release-studio' ),
					'class_name'        => 'mds-rs-classic-screen-header',
					'context'           => 'backstage',
					'navigation_scope'  => 'release-studio',
					'fallback_icon_svg' => \MDS\ReleaseStudio\Core\BrandIcon::svg(
						array(
							'class'  => 'mds-ui-post-type-header__logo-svg',
							'width'  => '24',
							'height' => '24',
						)
					),
				)
			);
		}
	}

	/**
	 * Checks whether the current WP_Screen is one of Release Studio's framed CPT list or taxonomy screens.
	 *
	 * @since 2.4.0
	 * @param \WP_Screen $screen Current admin screen.
	 * @return bool
	 */
	private static function is_framed_catalog_screen( \WP_Screen $screen ): bool {
		if ( in_array( $screen->base, array( 'edit', 'post' ), true ) && in_array( $screen->post_type, array( 'release', 'artist', 'label', 'track', 'lyric', 'mds_campaign' ), true ) ) {
			return true;
		}
		if ( in_array( $screen->base, array( 'edit-tags', 'term' ), true )
			&& in_array( $screen->taxonomy, array( 'release_type', 'release_media_format', 'release_tag', 'release_distributor', 'royalty_society', 'streaming_provider', 'split_role', 'mds_fs_platform' ), true ) ) {
			return true;
		}
		return false;
	}

	/**
	 * Renders the release settings page.
	 *
	 * @since 0.9.0
	 * @return void
	 */
	public static function settings_page(): void {
		echo '<div class="wrap mds-rs-settings-wrap">';
		echo '<div id="mds-rs-settings-root"></div>';
		do_action( 'mds_rs_settings_after_root' );
		echo '</div>';
	}

	/**
	 * Renders the Tools page mount.
	 *
	 * @return void
	 */
	public static function tools_page(): void {
		echo '<div class="wrap"><div id="mds-rs-tools-root"></div></div>';
	}

	/**
	 * Returns valid extension tabs for an administration settings screen.
	 *
	 * Each tab is keyed by a unique slug and has a label and a callable render
	 * function. The callback owns its forms, permissions, and save handlers.
	 *
	 * @param string   $hook     Filter providing the tabs.
	 * @param string[] $reserved Core tab slugs.
	 * @return array Valid tab definitions.
	 */
	public static function extension_tabs( string $hook, array $reserved ): array {
		if ( 'mds_rs_site_settings_tabs' === $hook ) {
			$tabs = apply_filters( 'mds_rs_site_settings_tabs', array() );
		} elseif ( 'mds_rs_network_settings_tabs' === $hook ) {
			$tabs = apply_filters( 'mds_rs_network_settings_tabs', array() );
		} else {
			\MDS\ReleaseStudio\Core\Logger::report_failure( 'Unsupported settings tab hook: ' . $hook );
			return array();
		}
		if ( ! is_array( $tabs ) ) {
			\MDS\ReleaseStudio\Core\Logger::report_failure( 'Invalid Release Studio settings tabs supplied to ' . $hook );
			return array();
		}
		$valid = array();
		foreach ( $tabs as $slug => $tab ) {
			if ( ! is_string( $slug ) || sanitize_key( $slug ) !== $slug || '' === $slug || in_array( $slug, $reserved, true )
				|| ! is_array( $tab ) || ! isset( $tab['label'], $tab['render'] )
				|| ! is_string( $tab['label'] ) || '' === trim( $tab['label'] ) || ! is_callable( $tab['render'] ) ) {
				\MDS\ReleaseStudio\Core\Logger::report_failure( 'Invalid Release Studio settings tab supplied to ' . $hook );
				continue;
			}
			$valid[ $slug ] = $tab;
		}
		return $valid;
	}
}
