<?php
/**
 * Owns the classic edit-screen experience for Releases and Artists.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Admin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Configures the custom editor for the plugin's post types.
 *
 * The block editor is disabled so Releases and Artists use the native
 * classic edit screen, which hosts the plugin's reorganized meta boxes
 * alongside third-party and extension meta boxes.
 *
 * @since 1.0.0
 */
final class Editor {

	/**
	 * Post types managed by the custom editor.
	 *
	 * @var string[]
	 */
	private const POST_TYPES = array( 'release', 'artist', 'label' );

	/**
	 * Registers the editor hooks.
	 *
	 * @since 1.0.0
	 */
	public static function register_hooks(): void {
		add_filter( 'use_block_editor_for_post_type', array( self::class, 'disable_block_editor' ), 10, 2 );
		add_action( 'load-post.php', array( self::class, 'relocate_classic_content_editor' ) );
		add_action( 'load-post-new.php', array( self::class, 'relocate_classic_content_editor' ) );
		add_action( 'add_meta_boxes', array( self::class, 'remove_slug_box' ), 20 );
		add_action( 'add_meta_boxes', array( self::class, 'move_excerpt_to_sidebar' ), 25 );
		add_filter( 'map_meta_cap', array( self::class, 'deny_editing_on_spokes' ), 10, 4 );
		add_action( 'admin_notices', array( self::class, 'render_spoke_notice' ) );
		add_filter( 'bulk_actions-edit-release', array( self::class, 'remove_bulk_actions_on_spokes' ) );
		add_filter( 'bulk_actions-edit-artist', array( self::class, 'remove_bulk_actions_on_spokes' ) );
		add_filter( 'bulk_actions-edit-label', array( self::class, 'remove_bulk_actions_on_spokes' ) );
		add_filter( 'enter_title_here', array( self::class, 'title_placeholder' ), 10, 2 );
		add_filter( 'get_user_option_meta-box-order_release', array( self::class, 'default_release_box_order' ) );
		add_filter( 'get_user_option_meta-box-order_artist', array( self::class, 'default_artist_box_order' ) );
		add_filter( 'get_user_option_metaboxhidden_release', array( self::class, 'filter_release_hidden_boxes' ) );
		add_filter( 'get_user_option_metaboxhidden_artist', array( self::class, 'filter_artist_hidden_boxes' ) );
		add_filter( 'default_hidden_meta_boxes', array( self::class, 'default_hidden_editor_boxes' ), 10, 2 );
		add_action( 'edit_form_after_title', array( self::class, 'render_editor_guidance_banner' ) );
		add_filter( 'admin_post_thumbnail_html', array( self::class, 'enhance_featured_image_dropzone' ), 10, 3 );
	}

	/**
	 * Removes the standalone Classic Editor box above the metabox on Release/Artist edit screens
	 * so `the_content` renders cleanly inside the Release Studio / Artist Manager metabox tab.
	 *
	 * Keeps `'editor'` support intact for REST API, frontend, and WP-CLI.
	 *
	 * @since 3.2.2
	 * @return void
	 */
	public static function relocate_classic_content_editor(): void {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || ! in_array( $screen->post_type, self::POST_TYPES, true ) ) {
			return;
		}
		if ( method_exists( $screen, 'is_block_editor' ) && $screen->is_block_editor() ) {
			return;
		}
		remove_post_type_support( $screen->post_type, 'editor' );
	}

	/**
	 * Moves the Excerpt meta box from the main column to the right-hand sidebar.
	 *
	 * @since 3.2.2
	 * @param string $post_type Post type slug.
	 * @return void
	 */
	public static function move_excerpt_to_sidebar( string $post_type ): void {
		if ( ! in_array( $post_type, self::POST_TYPES, true ) ) {
			return;
		}
		remove_meta_box( 'postexcerpt', $post_type, 'normal' );
		add_meta_box(
			'postexcerpt',
			__( 'Short Summary (Excerpt)', 'mds-release-studio' ),
			'post_excerpt_meta_box',
			$post_type,
			'side',
			'low'
		);
	}

	/**
	 * Uses the classic edit screen for Releases and Artists.
	 *
	 * @since 1.0.0
	 * @param bool   $use_block_editor Whether the post type uses the block editor.
	 * @param string $post_type        The post type being checked.
	 * @return bool The filtered decision.
	 */
	public static function disable_block_editor( $use_block_editor, $post_type ) {
		if ( in_array( $post_type, self::POST_TYPES, true ) ) {
			return false;
		}

		return $use_block_editor;
	}

	/**
	 * Removes the redundant Slug box; the permalink editor under the title covers it.
	 *
	 * @since 1.0.0
	 * @param string $post_type The post type whose boxes are being registered.
	 */
	public static function remove_slug_box( $post_type ): void {
		if ( in_array( $post_type, self::POST_TYPES, true ) ) {
			remove_meta_box( 'slugdiv', $post_type, 'normal' );
		}
	}

	/**
	 * Taxonomies managed exclusively on the Hub (read-only on Spokes).
	 *
	 * @var string[]
	 */
	private const SPOKE_READONLY_TAXONOMIES = array( 'release_type', 'release_media_format', 'release_tag' );

	/**
	 * Denies editing and deleting catalog items and managed taxonomies on spoke sites.
	 *
	 * Catalog items and taxonomies on spokes are read-only shadows that the hub overwrites
	 * on every broadcast. Denying the meta capabilities removes the editing UI and blocks
	 * REST writes so spoke-local changes can no longer drift from the hub.
	 *
	 * @since 1.0.0
	 * @param string[] $caps    Primitive capabilities required.
	 * @param string   $cap     The meta capability being checked.
	 * @param int      $user_id The user ID.
	 * @param mixed[]  $args    Additional context, with the post/term ID first.
	 * @return string[] The filtered primitive capabilities.
	 */
	public static function deny_editing_on_spokes( $caps, $cap, $user_id, $args ) {
		if ( \MDS\ReleaseStudio\Core\Sync::is_hub() ) {
			return $caps;
		}

		if ( in_array( $cap, array( 'edit_post', 'delete_post', 'publish_post' ), true ) ) {
			$post = isset( $args[0] ) ? get_post( $args[0] ) : null;
			if ( $post && in_array( $post->post_type, self::POST_TYPES, true ) ) {
				return array( 'do_not_allow' );
			}
		}

		if ( in_array( $cap, array( 'edit_term', 'delete_term', 'assign_term' ), true ) && isset( $args[0] ) ) {
			$term = get_term( (int) $args[0] );
			if ( $term && ! is_wp_error( $term ) && in_array( $term->taxonomy, self::SPOKE_READONLY_TAXONOMIES, true ) ) {
				return array( 'do_not_allow' );
			}
		}

		return $caps;
	}

	/**
	 * Removes bulk actions for the read-only catalog on spoke sites.
	 *
	 * The capability checks already reject these actions per post; hiding
	 * them avoids offering actions that cannot succeed.
	 *
	 * @since 1.0.0
	 * @param array $actions The available bulk actions.
	 * @return array The filtered bulk actions.
	 */
	public static function remove_bulk_actions_on_spokes( $actions ) {
		return \MDS\ReleaseStudio\Core\Sync::is_hub() ? $actions : array();
	}

	/**
	 * Explains the read-only catalog on spoke site list screens.
	 *
	 * @since 1.0.0
	 */
	public static function render_spoke_notice(): void {
		if ( \MDS\ReleaseStudio\Core\Sync::is_hub() ) {
			return;
		}

		$screen = get_current_screen();
		if ( ! $screen || 'edit' !== $screen->base || ! in_array( $screen->post_type, self::POST_TYPES, true ) ) {
			return;
		}

		$hub_url = get_admin_url( \MDS\ReleaseStudio\Core\Sync::hub_id(), 'edit.php?post_type=' . $screen->post_type );
		printf(
			'<div class="notice notice-info"><p>%s <a href="%s">%s</a></p></div>',
			esc_html__( 'Labels, Artists, and Releases are managed on the hub site and are read-only here.', 'mds-release-studio' ),
			esc_url( $hub_url ),
			esc_html__( 'Edit them on the hub site.', 'mds-release-studio' )
		);
	}

	/**
	 * Provides post-type-specific title placeholders.
	 *
	 * @since 1.0.0
	 * @param string   $placeholder The default placeholder.
	 * @param \WP_Post $post        The post being edited.
	 * @return string The filtered placeholder.
	 */
	public static function title_placeholder( $placeholder, $post ) {
		if ( 'release' === $post->post_type ) {
			return __( 'Release title', 'mds-release-studio' );
		}

		if ( 'artist' === $post->post_type ) {
			return __( 'Artist name', 'mds-release-studio' );
		}

		if ( 'label' === $post->post_type ) {
			return __( 'Label name', 'mds-release-studio' );
		}

		return $placeholder;
	}

	/**
	 * Orders the release meta boxes until the user saves their own order.
	 *
	 * Boxes missing from this list (extension and third-party boxes) render
	 * after the listed ones, so SEO managers and feature plugins stay below
	 * the catalog fields by default.
	 *
	 * @since 1.0.0
	 * @param mixed $order The saved order, or false when the user has none.
	 * @return mixed The default order, or the user's saved order.
	 */
	/**
	 * Returns the canonical CPT editor layout configuration for Releases and Artists.
	 *
	 * Centralizes meta-box column placement, visibility defaults, and default workspace tab
	 * so every site and new install renders an identical layout while remaining filterable
	 * via `mds_rs_editor_layout_config` for future customization.
	 *
	 * @since 3.2.2
	 * @param string $post_type Post type slug (`release` or `artist`).
	 * @return array<string, mixed>
	 */
	public static function get_layout_config( string $post_type ): array {
		if ( 'artist' === $post_type ) {
			$config = array(
				'normal'               => array( 'mds_artist_settings' ),
				'side'                 => array( 'submitdiv', 'postimagediv', 'postexcerpt' ),
				'default_hidden_boxes' => array( 'pageparentdiv' ),
				'always_visible_boxes' => array( 'postexcerpt' ),
				'enforce_order'        => true,
				'default_tab'          => 'about',
			);
		} else {
			$config = array(
				'normal'               => array( 'mds_release_identity' ),
				'side'                 => array( 'submitdiv', 'postimagediv', 'postexcerpt' ),
				'default_hidden_boxes' => array( 'pageparentdiv' ),
				'always_visible_boxes' => array( 'postexcerpt' ),
				'enforce_order'        => true,
				'default_tab'          => 'about',
			);
		}

		/**
		 * Filters the canonical Release/Artist CPT editor layout configuration.
		 *
		 * @since 3.2.2
		 * @param array<string, mixed> $config    Layout configuration array.
		 * @param string               $post_type Post type slug (`release` or `artist`).
		 */
		$filtered = apply_filters( 'mds_rs_editor_layout_config', $config, $post_type );
		return is_array( $filtered ) ? array_merge( $config, $filtered ) : $config;
	}

	/**
	 * Applies the canonical meta-box column order for Release edit screens.
	 *
	 * @since 1.0.0
	 * @param mixed $order The saved order, or false when the user has none.
	 * @return array<string, string> The resolved meta-box order.
	 */
	public static function default_release_box_order( $order ) {
		return self::apply_layout_box_order( $order, 'release' );
	}

	/**
	 * Applies the canonical meta-box column order for Artist edit screens.
	 *
	 * @since 1.0.0
	 * @param mixed $order The saved order, or false when the user has none.
	 * @return array<string, string> The resolved meta-box order.
	 */
	public static function default_artist_box_order( $order ) {
		return self::apply_layout_box_order( $order, 'artist' );
	}

	/**
	 * Ensures required boxes remain visible on Release edit screens even with legacy user meta.
	 *
	 * @since 3.2.2
	 * @param mixed $hidden Saved hidden meta-box IDs, or false.
	 * @return mixed
	 */
	public static function filter_release_hidden_boxes( $hidden ) {
		return self::apply_hidden_boxes_policy( $hidden, 'release' );
	}

	/**
	 * Ensures required boxes remain visible on Artist edit screens even with legacy user meta.
	 *
	 * @since 3.2.2
	 * @param mixed $hidden Saved hidden meta-box IDs, or false.
	 * @return mixed
	 */
	public static function filter_artist_hidden_boxes( $hidden ) {
		return self::apply_hidden_boxes_policy( $hidden, 'artist' );
	}

	/**
	 * Enforces canonical column placement from `get_layout_config()` while preserving
	 * third-party and extension meta boxes after the pinned MDS boxes.
	 *
	 * @since 3.2.2
	 * @param mixed  $order     Saved meta-box order array or false.
	 * @param string $post_type Post type slug (`release` or `artist`).
	 * @return array<string, string>
	 */
	private static function apply_layout_box_order( $order, string $post_type ): array {
		$config        = self::get_layout_config( $post_type );
		$pinned_normal = array_values( array_filter( array_map( 'strval', (array) ( $config['normal'] ?? array() ) ) ) );
		$pinned_side   = array_values( array_filter( array_map( 'strval', (array) ( $config['side'] ?? array() ) ) ) );
		$enforce       = ! empty( $config['enforce_order'] );

		if ( ! is_array( $order ) || empty( $order ) ) {
			return array(
				'normal' => implode( ',', $pinned_normal ),
				'side'   => implode( ',', $pinned_side ),
			);
		}

		$all_pinned = array_unique( array_merge( $pinned_normal, $pinned_side ) );

		if ( $enforce ) {
			$extra_normal = array();
			if ( ! empty( $order['normal'] ) && is_string( $order['normal'] ) ) {
				$extra_normal = array_values(
					array_diff(
						array_filter( array_map( 'trim', explode( ',', $order['normal'] ) ) ),
						$all_pinned
					)
				);
			}

			$extra_side = array();
			if ( ! empty( $order['side'] ) && is_string( $order['side'] ) ) {
				$extra_side = array_values(
					array_diff(
						array_filter( array_map( 'trim', explode( ',', $order['side'] ) ) ),
						$all_pinned
					)
				);
			}

			if ( ! empty( $order['advanced'] ) && is_string( $order['advanced'] ) ) {
				$adv_items         = array_values(
					array_diff(
						array_filter( array_map( 'trim', explode( ',', $order['advanced'] ) ) ),
						$all_pinned
					)
				);
				$order['advanced'] = implode( ',', $adv_items );
			}

			$order['normal'] = implode( ',', array_merge( $pinned_normal, $extra_normal ) );
			$order['side']   = implode( ',', array_merge( $pinned_side, $extra_side ) );
			return $order;
		}

		// When `enforce_order` is disabled via filter, still keep `postexcerpt` in `side`.
		foreach ( array( 'normal', 'advanced' ) as $col ) {
			if ( empty( $order[ $col ] ) || ! is_string( $order[ $col ] ) ) {
				continue;
			}
			$items = array_filter( array_map( 'trim', explode( ',', $order[ $col ] ) ) );
			if ( in_array( 'postexcerpt', $items, true ) ) {
				$order[ $col ] = implode( ',', array_values( array_diff( $items, array( 'postexcerpt' ) ) ) );
			}
		}

		$side_items = ! empty( $order['side'] ) && is_string( $order['side'] )
			? array_filter( array_map( 'trim', explode( ',', $order['side'] ) ) )
			: $pinned_side;

		if ( ! in_array( 'postexcerpt', $side_items, true ) ) {
			$side_items[]  = 'postexcerpt';
			$order['side'] = implode( ',', $side_items );
		}

		return $order;
	}

	/**
	 * Strips `always_visible_boxes` from a user's saved `metaboxhidden_*` array when layout locking is active.
	 *
	 * @since 3.2.2
	 * @param mixed  $hidden    Saved hidden box IDs or false.
	 * @param string $post_type Post type slug.
	 * @return mixed
	 */
	private static function apply_hidden_boxes_policy( $hidden, string $post_type ) {
		if ( ! is_array( $hidden ) ) {
			return $hidden;
		}
		$config = self::get_layout_config( $post_type );
		if ( empty( $config['enforce_order'] ) ) {
			return $hidden;
		}
		$always_visible = array_values( array_filter( array_map( 'strval', (array) ( $config['always_visible_boxes'] ?? array() ) ) ) );
		if ( empty( $always_visible ) ) {
			return $hidden;
		}
		return array_values( array_diff( $hidden, $always_visible ) );
	}

	/**
	 * Hides developer-oriented WordPress meta boxes (`Post Attributes`) by default
	 * on Release and Artist edit screens (still available anytime via Screen Options).
	 *
	 * @since 3.2.2
	 * @param string[]   $hidden Meta box IDs hidden by default.
	 * @param \WP_Screen $screen The current screen.
	 * @return string[] The filtered hidden meta box IDs.
	 */
	public static function default_hidden_editor_boxes( $hidden, $screen ) {
		if ( $screen instanceof \WP_Screen && in_array( $screen->post_type, self::POST_TYPES, true ) ) {
			$config         = self::get_layout_config( $screen->post_type );
			$always_visible = array_values( array_filter( array_map( 'strval', (array) ( $config['always_visible_boxes'] ?? array() ) ) ) );
			$default_hidden = array_values( array_filter( array_map( 'strval', (array) ( $config['default_hidden_boxes'] ?? array() ) ) ) );

			$hidden = array_values( array_diff( (array) $hidden, $always_visible ) );
			$hidden = array_values( array_unique( array_merge( $hidden, $default_hidden ) ) );
		}

		return $hidden;
	}

	/**
	 * Renders a compact Readiness Checklist strip (relocated inline onto the Edit Release / Edit Artist header line).
	 *
	 * @since 3.2.2
	 * @param \WP_Post $post Current post object.
	 * @return void
	 */
	public static function render_editor_guidance_banner( \WP_Post $post ): void {
		if ( ! in_array( $post->post_type, self::POST_TYPES, true ) ) {
			return;
		}

		if ( 'release' === $post->post_type ) {
			$has_art    = has_post_thumbnail( $post->ID );
			$has_upc    = '' !== trim( (string) get_post_meta( $post->ID, 'upc_ean', true ) );
			$has_artist = '' !== trim( (string) get_post_meta( $post->ID, 'artist_id', true ) );
			$raw_links  = json_decode( (string) get_post_meta( $post->ID, 'streaming_links', true ), true );
			$has_links  = is_array( $raw_links ) && ! empty( $raw_links );

			$checks = array(
				array(
					'label' => __( 'Cover Art', 'mds-release-studio' ),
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
					'label' => __( 'Links', 'mds-release-studio' ),
					'done'  => $has_links,
				),
			);
		} elseif ( 'label' === $post->post_type ) {
			$has_logo    = has_post_thumbnail( $post->ID );
			$has_bio     = '' !== trim( wp_strip_all_tags( (string) $post->post_content ) );
			$has_website = '' !== trim( (string) get_post_meta( $post->ID, \MDS\ReleaseStudio\Core\LabelModel::META_HOMEPAGE, true ) );

			$checks = array(
				array(
					'label' => __( 'Logo', 'mds-release-studio' ),
					'done'  => $has_logo,
				),
				array(
					'label' => __( 'Bio', 'mds-release-studio' ),
					'done'  => $has_bio,
				),
				array(
					'label' => __( 'Website', 'mds-release-studio' ),
					'done'  => $has_website,
				),
			);
		} else {
			$has_photo   = has_post_thumbnail( $post->ID );
			$has_bio     = '' !== trim( wp_strip_all_tags( (string) $post->post_content ) );
			$has_website = '' !== trim( (string) get_post_meta( $post->ID, 'artist_homepage_url', true ) );

			$checks = array(
				array(
					'label' => __( 'Photo', 'mds-release-studio' ),
					'done'  => $has_photo,
				),
				array(
					'label' => __( 'Bio', 'mds-release-studio' ),
					'done'  => $has_bio,
				),
				array(
					'label' => __( 'Website', 'mds-release-studio' ),
					'done'  => $has_website,
				),
			);
		}

		echo '<span id="mds-editor-readiness-strip" class="mds-editor-readiness-inline" role="region" aria-label="' . esc_attr__( 'Readiness Checklist', 'mds-release-studio' ) . '">';
		foreach ( $checks as $c ) {
			$cls  = $c['done'] ? 'is-done' : 'is-todo';
			$icon = $c['done'] ? '&#10003;' : '&#9675;';
			printf(
				'<span class="mds-editor-readiness-pill %1$s"><span aria-hidden="true">%2$s</span> %3$s</span>',
				esc_attr( $cls ),
				$icon, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static HTML entity.
				esc_html( $c['label'] )
			);
		}
		echo '</span>';
	}

	/**
	 * Enhances the empty Cover Art / Artist Photo sidebar box with a clear 1:1 visual hint.
	 *
	 * @since 3.2.2
	 * @param string   $content      Featured image meta box HTML.
	 * @param int      $post_id      Post ID.
	 * @param int|null $thumbnail_id Current thumbnail ID if set.
	 * @return string
	 */
	public static function enhance_featured_image_dropzone( string $content, int $post_id, $thumbnail_id ): string {
		$post_type = get_post_type( $post_id );
		if ( ! in_array( $post_type, self::POST_TYPES, true ) || ! empty( $thumbnail_id ) ) {
			return $content;
		}

		$hint = 'release' === $post_type
			? __( 'Square cover art recommended (3000×3000 px JPG or PNG).', 'mds-release-studio' )
			: __( 'Square artist portrait recommended (JPG or PNG).', 'mds-release-studio' );

		return '<div class="mds-art-dropzone">'
			. '<span class="dashicons ' . ( 'release' === $post_type ? 'dashicons-format-audio' : 'dashicons-admin-users' ) . ' mds-art-dropzone__icon" aria-hidden="true"></span>'
			. $content
			. '<p class="mds-art-dropzone__hint">' . esc_html( $hint ) . '</p>'
			. '</div>';
	}
}
