<?php
/**
 * Registers the plugin's post types and taxonomies.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers the plugin's post types and taxonomies.
 *
 * @since 0.9.0
 */
final class PostTypes {

	/**
	 * Registers post-type initialization.
	 *
	 * @since 0.9.0
	 */
	public static function register_hooks(): void {
		add_action( 'init', array( self::class, 'register_cpts' ) );
		add_action( 'update_option_' . \MDS\ReleaseStudio\Frontend\TemplateDefaults::OPTION_NAME, array( self::class, 'maybe_flush_on_archive_page_change' ), 10, 2 );
		add_action( 'post_updated', array( self::class, 'maybe_flush_on_archive_page_slug_change' ), 10, 3 );
		add_filter( 'display_post_states', array( self::class, 'filter_archive_page_post_state' ), 10, 2 );
	}

	/**
	 * Flushes rewrite rules when the Designated Release Archive Page setting changes.
	 *
	 * @since 2.2.0
	 *
	 * @param mixed $old_value Previous option value.
	 * @param mixed $new_value Updated option value.
	 */
	public static function maybe_flush_on_archive_page_change( mixed $old_value, mixed $new_value ): void {
		$old_id = is_array( $old_value ) ? absint( $old_value['archive']['page_id'] ?? 0 ) : 0;
		$new_id = is_array( $new_value ) ? absint( $new_value['archive']['page_id'] ?? 0 ) : 0;
		if ( $old_id !== $new_id ) {
			self::register_cpts();
			flush_rewrite_rules( false );
		}
	}

	/**
	 * Flushes rewrite rules when the Designated Release Archive Page's slug or status changes.
	 *
	 * @since 2.2.0
	 *
	 * @param int      $post_id     Updated post ID.
	 * @param \WP_Post $post_after  Post object after update.
	 * @param \WP_Post $post_before Post object before update.
	 */
	public static function maybe_flush_on_archive_page_slug_change( int $post_id, \WP_Post $post_after, \WP_Post $post_before ): void {
		$archive_page_id = \MDS\ReleaseStudio\Frontend\TemplateDefaults::get_archive_page_id();
		if ( $archive_page_id <= 0 || $post_id !== $archive_page_id ) {
			return;
		}
		if ( $post_after->post_name !== $post_before->post_name || $post_after->post_status !== $post_before->post_status ) {
			self::register_cpts();
			flush_rewrite_rules( false );
		}
	}

	/**
	 * Appends a "Release Archive Page" badge in Pages -> All Pages for the designated page.
	 *
	 * @since 2.2.0
	 *
	 * @param array<string, string> $post_states Existing post state labels.
	 * @param \WP_Post              $post        Current post object.
	 * @return array<string, string> Updated post state labels.
	 */
	public static function filter_archive_page_post_state( array $post_states, \WP_Post $post ): array {
		if ( 'page' !== $post->post_type ) {
			return $post_states;
		}
		$archive_page_id = \MDS\ReleaseStudio\Frontend\TemplateDefaults::get_archive_page_id();
		if ( $archive_page_id > 0 && (int) $post->ID === $archive_page_id ) {
			$post_states['mds_rs_release_archive'] = __( 'Release Archive Page', 'mds-release-studio' );
		}
		return $post_states;
	}

	/**
	 * Registers the content types before refreshing rewrite rules on activation.
	 *
	 * @param bool $network_wide Whether the plugin is being network-activated.
	 */
	public static function activate( $network_wide = false ): void {
		self::register_cpts();
		self::flush_rewrite_rules( $network_wide );
	}

	/**
	 * Removes the content types before refreshing rewrite rules on deactivation.
	 *
	 * @param bool $network_wide Whether the plugin is being network-deactivated.
	 */
	public static function deactivate( $network_wide = false ): void {
		foreach ( array( 'release_tag', 'release_type', 'release_media_format' ) as $taxonomy ) {
			if ( taxonomy_exists( $taxonomy ) ) {
				unregister_taxonomy( $taxonomy );
			}
		}

		foreach ( array( 'release', 'artist', 'label' ) as $post_type ) {
			if ( post_type_exists( $post_type ) ) {
				unregister_post_type( $post_type );
			}
		}

		self::flush_rewrite_rules( $network_wide );
	}

	/**
	 * Refreshes rewrite rules for the current site or every site on network changes.
	 *
	 * @param mixed $network_wide Whether the operation applies to the whole network.
	 */
	private static function flush_rewrite_rules( mixed $network_wide ): void {
		if ( ! is_multisite() || ! $network_wide ) {
			flush_rewrite_rules();
			return;
		}

		$site_ids = get_sites(
			array(
				'fields' => 'ids',
				'number' => 0,
			)
		);

		foreach ( $site_ids as $site_id ) {
			switch_to_blog( (int) $site_id );
			try {
				flush_rewrite_rules( false );
			} finally {
				restore_current_blog();
			}
		}

		flush_rewrite_rules();
	}

	/**
	 * Registers release and artist content types and taxonomies.
	 *
	 * @since 0.9.0
	 */
	public static function register_cpts(): void {
		// On spoke sites catalog items are read-only shadows managed by the hub.
		$spoke_caps = Sync::is_hub()
			? array()
			: array(
				'capabilities' => array( 'create_posts' => 'do_not_allow' ),
				'map_meta_cap' => true,
			);

		$archive_slug    = true;
		$archive_page_id = \MDS\ReleaseStudio\Frontend\TemplateDefaults::get_archive_page_id();
		if ( $archive_page_id > 0 && 'publish' === get_post_status( $archive_page_id ) ) {
			$page_uri = trim( (string) get_page_uri( $archive_page_id ), '/' );
			if ( '' !== $page_uri ) {
				$archive_slug = $page_uri;
			}
		}

		register_post_type(
			'release',
			array(
				'labels'            => array(
					'name'                  => __( 'Releases', 'mds-release-studio' ),
					'singular_name'         => __( 'Release', 'mds-release-studio' ),
					'add_new'               => __( 'Add Release', 'mds-release-studio' ),
					'add_new_item'          => __( 'Add New Release', 'mds-release-studio' ),
					'edit_item'             => __( 'Edit Release', 'mds-release-studio' ),
					'new_item'              => __( 'New Release', 'mds-release-studio' ),
					'view_item'             => __( 'View Release', 'mds-release-studio' ),
					'search_items'          => __( 'Search Releases', 'mds-release-studio' ),
					'not_found'             => __( 'No releases found.', 'mds-release-studio' ),
					'not_found_in_trash'    => __( 'No releases found in Trash.', 'mds-release-studio' ),
					'all_items'             => __( 'All Releases', 'mds-release-studio' ),
					'menu_name'             => __( 'Releases', 'mds-release-studio' ),
					'featured_image'        => __( 'Cover Art', 'mds-release-studio' ),
					'set_featured_image'    => __( 'Set cover art', 'mds-release-studio' ),
					'remove_featured_image' => __( 'Remove cover art', 'mds-release-studio' ),
					'use_featured_image'    => __( 'Use as cover art', 'mds-release-studio' ),
				),
				'public'            => true,
				'randomable'        => false,
				'has_archive'       => $archive_slug,
				'show_in_menu'      => false,
				'show_in_nav_menus' => true,
				'show_in_rest'      => true,
				'supports'          => array( 'title', 'editor', 'thumbnail', 'excerpt' ),
				'menu_icon'         => BrandIcon::data_uri(),
				'rewrite'           => array( 'slug' => 'release' ),
			) + $spoke_caps
		);

		register_post_type(
			'artist',
			array(
				'labels'       => array(
					'name'                  => __( 'Artists', 'mds-release-studio' ),
					'singular_name'         => __( 'Artist', 'mds-release-studio' ),
					'add_new'               => __( 'Add Artist', 'mds-release-studio' ),
					'add_new_item'          => __( 'Add New Artist', 'mds-release-studio' ),
					'edit_item'             => __( 'Edit Artist', 'mds-release-studio' ),
					'new_item'              => __( 'New Artist', 'mds-release-studio' ),
					'view_item'             => __( 'View Artist', 'mds-release-studio' ),
					'search_items'          => __( 'Search Artists', 'mds-release-studio' ),
					'not_found'             => __( 'No artists found.', 'mds-release-studio' ),
					'not_found_in_trash'    => __( 'No artists found in Trash.', 'mds-release-studio' ),
					'all_items'             => __( 'All Artists', 'mds-release-studio' ),
					'menu_name'             => __( 'Artists', 'mds-release-studio' ),
					'featured_image'        => __( 'Artist Photo', 'mds-release-studio' ),
					'set_featured_image'    => __( 'Set artist photo', 'mds-release-studio' ),
					'remove_featured_image' => __( 'Remove artist photo', 'mds-release-studio' ),
					'use_featured_image'    => __( 'Use as artist photo', 'mds-release-studio' ),
				),
				'public'       => true,
				'randomable'   => false,
				'has_archive'  => true,
				'show_in_rest' => true,
				'show_in_menu' => false,
				'supports'     => array( 'title', 'editor', 'thumbnail', 'excerpt' ),
				'menu_icon'    => 'dashicons-groups',
				'rewrite'      => array( 'slug' => 'artist' ),
			) + $spoke_caps
		);

		register_post_type(
			'label',
			array(
				'labels'       => array(
					'name'                  => __( 'Labels', 'mds-release-studio' ),
					'singular_name'         => __( 'Label', 'mds-release-studio' ),
					'add_new'               => __( 'Add Label', 'mds-release-studio' ),
					'add_new_item'          => __( 'Add New Label', 'mds-release-studio' ),
					'edit_item'             => __( 'Edit Label', 'mds-release-studio' ),
					'new_item'              => __( 'New Label', 'mds-release-studio' ),
					'view_item'             => __( 'View Label', 'mds-release-studio' ),
					'search_items'          => __( 'Search Labels', 'mds-release-studio' ),
					'not_found'             => __( 'No labels found.', 'mds-release-studio' ),
					'not_found_in_trash'    => __( 'No labels found in Trash.', 'mds-release-studio' ),
					'all_items'             => __( 'All Labels', 'mds-release-studio' ),
					'menu_name'             => __( 'Labels', 'mds-release-studio' ),
					'featured_image'        => __( 'Label Logo', 'mds-release-studio' ),
					'set_featured_image'    => __( 'Set label logo', 'mds-release-studio' ),
					'remove_featured_image' => __( 'Remove label logo', 'mds-release-studio' ),
					'use_featured_image'    => __( 'Use as label logo', 'mds-release-studio' ),
				),
				'public'       => true,
				'randomable'   => false,
				'has_archive'  => true,
				'show_in_rest' => true,
				'show_in_menu' => false,
				'supports'     => array( 'title', 'editor', 'thumbnail', 'excerpt', 'revisions' ),
				'menu_icon'    => 'dashicons-networking',
				'rewrite'      => array( 'slug' => 'label' ),
			) + $spoke_caps
		);

		register_post_type(
			'track',
			array(
				'labels'              => array(
					'name'          => __( 'Tracks', 'mds-release-studio' ),
					'singular_name' => __( 'Track', 'mds-release-studio' ),
					'menu_name'     => __( 'Tracks', 'mds-release-studio' ),
					'add_new_item'  => __( 'Add New Track', 'mds-release-studio' ),
					'edit_item'     => __( 'Edit Track', 'mds-release-studio' ),
				),
				'public'              => false,
				'publicly_queryable'  => false,
				'exclude_from_search' => true,
				'show_ui'             => true,
				'show_in_menu'        => false,
				'show_in_rest'        => false,
				'has_archive'         => false,
				'rewrite'             => false,
				'supports'            => array( 'title' ),
			)
		);

		register_post_type(
			'lyric',
			array(
				'labels'              => array(
					'name'          => __( 'Lyrics', 'mds-release-studio' ),
					'singular_name' => __( 'Lyric Sheet', 'mds-release-studio' ),
					'menu_name'     => __( 'Lyrics', 'mds-release-studio' ),
					'add_new_item'  => __( 'Add New Lyric Sheet', 'mds-release-studio' ),
					'edit_item'     => __( 'Edit Lyric Sheet', 'mds-release-studio' ),
				),
				'public'              => false,
				'publicly_queryable'  => false,
				'exclude_from_search' => true,
				'show_ui'             => true,
				'show_in_menu'        => false,
				'show_in_rest'        => false,
				'has_archive'         => false,
				'rewrite'             => false,
				'supports'            => array( 'title' ),
			)
		);

		register_taxonomy(
			'release_tag',
			'release',
			array(
				'label'             => 'Release Tags',
				'hierarchical'      => false,
				'show_admin_column' => true,
				'show_in_rest'      => true,
				'meta_box_cb'       => false,
				'rewrite'           => array( 'slug' => 'release-tag' ),
			)
		);

		register_taxonomy(
			'release_type',
			'release',
			array(
				'labels'             => array(
					'name'          => __( 'Release Types', 'mds-release-studio' ),
					'singular_name' => __( 'Release Type', 'mds-release-studio' ),
					'menu_name'     => __( 'Release Types', 'mds-release-studio' ),
				),
				'hierarchical'       => true,
				'show_admin_column'  => true,
				'show_ui'            => true,
				'show_in_rest'       => true,
				'meta_box_cb'        => false,
				'show_in_quick_edit' => false,
				'rewrite'            => array( 'slug' => 'release-type' ),
			)
		);

		register_taxonomy(
			'release_media_format',
			'release',
			array(
				'labels'             => array(
					'name'          => __( 'Media Formats', 'mds-release-studio' ),
					'singular_name' => __( 'Media Format', 'mds-release-studio' ),
					'menu_name'     => __( 'Media Formats', 'mds-release-studio' ),
					'add_new_item'  => __( 'Add New Media Format', 'mds-release-studio' ),
					'edit_item'     => __( 'Edit Media Format', 'mds-release-studio' ),
				),
				'hierarchical'       => false,
				'show_admin_column'  => true,
				'show_ui'            => true,
				'show_in_rest'       => true,
				'meta_box_cb'        => false,
				'show_in_quick_edit' => false,
				'rewrite'            => array( 'slug' => 'media-format' ),
			)
		);

		register_taxonomy(
			'release_distributor',
			'release',
			array(
				'labels'             => array(
					'name'          => __( 'Distributors', 'mds-release-studio' ),
					'singular_name' => __( 'Distributor', 'mds-release-studio' ),
					'menu_name'     => __( 'Distributors', 'mds-release-studio' ),
					'add_new_item'  => __( 'Add New Distributor', 'mds-release-studio' ),
					'edit_item'     => __( 'Edit Distributor', 'mds-release-studio' ),
				),
				'public'             => false,
				'publicly_queryable' => false,
				'hierarchical'       => false,
				'show_admin_column'  => false,
				'show_ui'            => true,
				'show_in_menu'       => false,
				'show_in_rest'       => true,
				'meta_box_cb'        => false,
				'show_in_quick_edit' => false,
				'rewrite'            => false,
			)
		);

		register_taxonomy(
			'royalty_society',
			array( 'artist', 'label' ),
			array(
				'labels'             => array(
					'name'          => __( 'Royalty Societies', 'mds-release-studio' ),
					'singular_name' => __( 'Royalty Society', 'mds-release-studio' ),
					'menu_name'     => __( 'Royalty Societies', 'mds-release-studio' ),
					'add_new_item'  => __( 'Add New Royalty Society', 'mds-release-studio' ),
					'edit_item'     => __( 'Edit Royalty Society', 'mds-release-studio' ),
				),
				'public'             => false,
				'publicly_queryable' => false,
				'hierarchical'       => false,
				'show_admin_column'  => false,
				'show_ui'            => true,
				'show_in_menu'       => false,
				'show_in_rest'       => true,
				'meta_box_cb'        => false,
				'show_in_quick_edit' => false,
				'rewrite'            => false,
			)
		);
	}
}
