<?php
/**
 * Release Studio top-level admin menu and Dashboard landing page.
 *
 * Registers "Release Studio" as the top-level menu with Dashboard as the
 * default landing page at the top of the submenu, attaches Releases, Artists,
 * and Release taxonomies underneath, preserves active menu highlighting via
 * `parent_file` / `submenu_file`, and redirects legacy submenu URLs cleanly.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     2.2.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Admin;

use MDS\ReleaseStudio\Core\BrandIcon;
use MDS\ReleaseStudio\Frontend\TemplateDefaults;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Top-level Release Studio admin menu & Dashboard screen controller.
 *
 * @since 2.2.0
 */
final class Dashboard {
	private const MAX_RELEASE_SCAN = 5000;
	private const MAX_ARTIST_SCAN  = 2000;

	/**
	 * Catalog post types tracked by the Dashboard report.
	 *
	 * @var string[]
	 */
	private const CATALOG_POST_TYPES = array( 'release', 'artist', 'label' );

	/**
	 * Top-level admin menu & Dashboard page slug.
	 *
	 * @var string
	 */
	public const MENU_SLUG = 'mds-release-studio';

	/**
	 * Cached initial dashboard payload.
	 *
	 * @var string
	 */
	private const DATA_TRANSIENT = 'mds_rs_dashboard_data_v5';

	/**
	 * Initial dashboard cache lifetime.
	 *
	 * @var int
	 */
	private const DATA_CACHE_TTL = 300;

	/**
	 * Registers admin menu, highlighting, and legacy redirect hooks.
	 *
	 * @since 2.2.0
	 */
	public static function register_hooks(): void {
		add_action( 'admin_menu', array( self::class, 'register_menu' ), 5 );
		add_action( 'admin_init', array( self::class, 'redirect_legacy_submenu_urls' ) );
		add_filter( 'parent_file', array( self::class, 'filter_parent_file' ) );
		add_filter( 'submenu_file', array( self::class, 'filter_submenu_file' ), 10, 2 );
		add_action( 'save_post_release', array( self::class, 'invalidate_data_cache' ) );
		add_action( 'save_post_artist', array( self::class, 'invalidate_data_cache' ) );
		add_action( 'save_post_label', array( self::class, 'invalidate_data_cache' ) );
		add_action( 'added_post_meta', array( self::class, 'invalidate_data_cache_for_meta' ), 10, 2 );
		add_action( 'updated_post_meta', array( self::class, 'invalidate_data_cache_for_meta' ), 10, 2 );
		add_action( 'deleted_post_meta', array( self::class, 'invalidate_data_cache_for_meta' ), 10, 2 );
		add_action( 'set_object_terms', array( self::class, 'invalidate_data_cache_for_terms' ), 10, 1 );
		add_action( 'deleted_post', array( self::class, 'invalidate_data_cache' ) );
		add_action( 'trashed_post', array( self::class, 'invalidate_data_cache' ) );
		add_action( 'untrashed_post', array( self::class, 'invalidate_data_cache' ) );
	}

	/**
	 * Return a short-lived payload for immediate SPA hydration.
	 *
	 * @return array<string, mixed> Dashboard payload.
	 */
	public static function get_cached_data(): array {
		$cached = get_transient( self::DATA_TRANSIENT );
		if ( ! is_array( $cached ) ) {
			$cached = self::collect_data();
			set_transient( self::DATA_TRANSIENT, $cached, self::DATA_CACHE_TTL );
		}
		return self::prepare_dashboard_data( $cached );
	}

	/**
	 * Recheck user-specific capabilities and counts after reading the shared cache.
	 *
	 * @param array<string, mixed> $cached Cached catalog data.
	 * @return array<string, mixed>
	 */
	private static function prepare_dashboard_data( array $cached ): array {
		$cached['canManage']   = current_user_can( 'manage_options' );
		$cached['canCreate']   = self::create_capabilities();
		$cached['hasArtists']  = ! empty( $cached['hasArtists'] ) || ! empty( $cached['artists'] ) || ! empty( $cached['counts']['artistsPublished'] );
		$cached['hasReleases'] = ! empty( $cached['hasReleases'] ) || ! empty( $cached['recentReleases'] ) || ! empty( $cached['counts']['releasesScanned'] );
		$cached['isEmptyCatalog'] = ! $cached['hasArtists'] || ! $cached['hasReleases'];
		$artist_counts       = array();
		foreach ( $cached['artistRows'] ?? array() as $row ) {
			$artist_id = (int) $row['artist_id'];
			if ( ! current_user_can( 'edit_post', (int) $row['release_id'] ) ) {
				continue;
			}
			if ( ! isset( $artist_counts[ $artist_id ] ) ) {
				$artist_counts[ $artist_id ] = array(
					'releaseCatalog'    => 0,
					'releasesPreparing' => 0,
					'releasesUpcoming'  => 0,
				);
			}
			if ( in_array( $row['state'], array( 'released', 'upcoming' ), true ) ) {
				++$artist_counts[ $artist_id ]['releaseCatalog'];
			} else {
				++$artist_counts[ $artist_id ]['releasesPreparing'];
			}
			if ( 'upcoming' === $row['state'] ) {
				++$artist_counts[ $artist_id ]['releasesUpcoming'];
			}
		}
		$cached['artistCounts'] = $artist_counts;
		unset( $cached['artistRows'] );
		$links     = array();
		$edit_link = static function ( int $id ) use ( &$links ): string {
			if ( $id < 1 ) {
				return '';
			}
			if ( ! array_key_exists( $id, $links ) ) {
				$links[ $id ] = (string) get_edit_post_link( $id, 'raw' );
			}
			return $links[ $id ];
		};
		foreach ( $cached['artists'] ?? array() as $index => $artist ) {
			$cached['artists'][ $index ]['editUrl'] = $edit_link( (int) ( $artist['id'] ?? 0 ) );
		}
		foreach ( $cached['recentReleases'] ?? array() as $index => $release ) {
			$cached['recentReleases'][ $index ]['editUrl'] = $edit_link( (int) ( $release['id'] ?? 0 ) );
		}
		foreach ( $cached['needsAttention'] ?? array() as $index => $item ) {
			$cached['needsAttention'][ $index ]['editUrl'] = $edit_link( (int) ( $item['id'] ?? 0 ) );
		}
		foreach ( $cached['upcomingReleases'] ?? array() as $index => $item ) {
			$cached['upcomingReleases'][ $index ]['editUrl'] = $edit_link( (int) ( $item['id'] ?? 0 ) );
		}
		foreach ( $cached['jumpIndex'] ?? array() as $index => $item ) {
			$cached['jumpIndex'][ $index ]['editUrl'] = $edit_link( (int) ( $item['id'] ?? 0 ) );
		}
		$cached['portal'] = self::refresh_portal_edit_links( $cached['portal'] ?? array(), $edit_link );
		return $cached;
	}

	/**
	 * Resolve current-user creation capabilities, including spoke restrictions.
	 *
	 * @return array<string, bool>
	 */
	private static function create_capabilities(): array {
		$result = array();
		foreach ( array( 'release', 'artist', 'label' ) as $post_type ) {
			$type                 = get_post_type_object( $post_type );
			$result[ $post_type ] = null !== $type
				&& ! empty( $type->cap->create_posts )
				&& current_user_can( $type->cap->create_posts );
		}
		return $result;
	}

	/**
	 * Recheck cached object edit actions for the current user.
	 *
	 * @param array<string, mixed> $portal Portal data.
	 * @param callable             $edit_link Current-user edit link lookup.
	 * @return array<string, mixed>
	 */
	private static function refresh_portal_edit_links( array $portal, callable $edit_link ): array {
		foreach ( $portal['recent'] ?? array() as $index => $release ) {
			$portal['recent'][ $index ]['editUrl'] = $edit_link( (int) ( $release['id'] ?? 0 ) );
		}
		if ( isset( $portal['activeRecord']['id'] ) ) {
			$portal['activeRecord']['editUrl'] = $edit_link( (int) $portal['activeRecord']['id'] );
		}
		foreach ( $portal['attention'] ?? array() as $index => $item ) {
			$url = $edit_link( (int) ( $item['entity_id'] ?? 0 ) );
			$portal['attention'][ $index ]['primary_action'] = '' !== $url
				? array(
					'label'     => __( 'Open Release', 'mds-release-studio' ),
					'url'       => $url,
					'placement' => 'page',
				)
				: null;
		}
		$portal['nextAction'] = $portal['attention'][0] ?? null;
		foreach ( $portal['upcoming'] ?? array() as $index => $item ) {
			$release_id = preg_match( '/^release-(\d+)$/', (string) ( $item['id'] ?? '' ), $matches ) ? (int) $matches[1] : 0;
			$url        = $edit_link( $release_id );
			$portal['upcoming'][ $index ]['primary_action'] = '' !== $url
				? array(
					'label' => __( 'Open Release', 'mds-release-studio' ),
					'url'   => $url,
				)
				: null;
		}
		return $portal;
	}

	/**
	 * Invalidate hydrated dashboard data after catalog mutations.
	 *
	 * @return void
	 */
	public static function invalidate_data_cache(): void {
		delete_transient( self::DATA_TRANSIENT );
	}

	/**
	 * Invalidate hydrated dashboard data when post meta changes on a catalog entity
	 * (e.g., Cover Art/Artist Photo via media modal, REST/modal edits to links, tracks, or rights).
	 *
	 * @since 3.4.1
	 * @param int|string[] $meta_id   Meta ID(s) affected.
	 * @param int          $object_id Post ID whose metadata changed.
	 * @return void
	 */
	public static function invalidate_data_cache_for_meta( $meta_id, int $object_id ): void { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.FoundBeforeLastUsed -- Preserve WordPress post_meta hook signature.
		if ( $object_id > 0 && in_array( (string) get_post_type( $object_id ), self::CATALOG_POST_TYPES, true ) ) {
			self::invalidate_data_cache();
		}
	}

	/**
	 * Invalidate hydrated dashboard data when taxonomy terms change on a catalog entity.
	 *
	 * @since 3.4.1
	 * @param int $object_id Post ID whose terms changed.
	 * @return void
	 */
	public static function invalidate_data_cache_for_terms( int $object_id ): void {
		if ( $object_id > 0 && in_array( (string) get_post_type( $object_id ), self::CATALOG_POST_TYPES, true ) ) {
			self::invalidate_data_cache();
		}
	}

	/**
	 * Registers the top-level Release Studio menu with Dashboard as the default first submenu.
	 *
	 * @since 2.2.0
	 */
	public static function register_menu(): void {
		$navigation_file = MDS_RS_PATH . 'sdk/ui/NavigationRegistry.php';
		if ( is_readable( $navigation_file ) ) {
			require_once $navigation_file;
		}
		if ( class_exists( \MDS\AdminUi\NavigationRegistry::class ) ) {
			$navigation_groups = array(
				array(
					'id'            => 'manage',
					'label'         => __( 'Attributes', 'mds-release-studio' ),
					'launcher_slug' => 'mds-release-manage',
					'capability'    => 'manage_categories',
					'priority'      => 50,
				),
				array(
					'id'            => 'tools',
					'label'         => __( 'Tools', 'mds-release-studio' ),
					'launcher_slug' => 'mds-release-tools',
					'capability'    => 'edit_posts',
					'priority'      => 60,
				),
			);
			foreach ( $navigation_groups as $navigation_group ) {
				\MDS\AdminUi\NavigationRegistry::register_group( 'release-studio', $navigation_group );
			}

			$navigation_items = array(
				array(
					'id'         => 'dashboard',
					'label'      => __( 'Dashboard', 'mds-release-studio' ),
					'slug'       => self::MENU_SLUG,
					'capability' => 'edit_posts',
					'priority'   => 10,
				),
				array(
					'id'         => 'tracks',
					'label'      => __( 'Tracks', 'mds-release-studio' ),
					'slug'       => 'edit.php?post_type=track',
					'capability' => 'edit_posts',
					'priority'   => 15,
				),
				array(
					'id'         => 'lyrics',
					'label'      => __( 'Lyrics', 'mds-release-studio' ),
					'slug'       => 'edit.php?post_type=lyric',
					'capability' => 'edit_posts',
					'priority'   => 18,
				),
				array(
					'id'         => 'releases',
					'label'      => __( 'Releases', 'mds-release-studio' ),
					'slug'       => 'edit.php?post_type=release',
					'capability' => 'edit_posts',
					'priority'   => 20,
				),
				array(
					'id'         => 'artists',
					'label'      => __( 'Artists', 'mds-release-studio' ),
					'slug'       => 'edit.php?post_type=artist',
					'capability' => 'edit_posts',
					'priority'   => 30,
				),
				array(
					'id'         => 'labels',
					'label'      => __( 'Labels', 'mds-release-studio' ),
					'slug'       => 'edit.php?post_type=label',
					'capability' => 'edit_posts',
					'priority'   => 40,
				),
				array(
					'id'         => 'types',
					'label'      => __( 'Types', 'mds-release-studio' ),
					'slug'       => 'edit-tags.php?taxonomy=release_type&post_type=release',
					'group'      => 'manage',
					'capability' => 'manage_categories',
					'priority'   => 10,
				),
				array(
					'id'         => 'formats',
					'label'      => __( 'Formats', 'mds-release-studio' ),
					'slug'       => 'edit-tags.php?taxonomy=release_media_format&post_type=release',
					'group'      => 'manage',
					'capability' => 'manage_categories',
					'priority'   => 20,
				),
				array(
					'id'         => 'tags',
					'label'      => __( 'Tags', 'mds-release-studio' ),
					'slug'       => 'edit-tags.php?taxonomy=release_tag&post_type=release',
					'group'      => 'manage',
					'capability' => 'manage_categories',
					'priority'   => 30,
				),
				array(
					'id'         => 'distributors',
					'label'      => __( 'Distributors', 'mds-release-studio' ),
					'slug'       => 'edit-tags.php?taxonomy=release_distributor&post_type=release',
					'group'      => 'manage',
					'capability' => 'manage_categories',
					'priority'   => 40,
				),
				array(
					'id'         => 'royalty-societies',
					'label'      => __( 'Royalty Societies', 'mds-release-studio' ),
					'slug'       => 'edit-tags.php?taxonomy=royalty_society&post_type=artist',
					'group'      => 'manage',
					'capability' => 'manage_categories',
					'priority'   => 50,
				),
				array(
					'id'         => 'streaming-providers',
					'label'      => __( 'Streaming Providers', 'mds-release-studio' ),
					'slug'       => 'edit-tags.php?taxonomy=streaming_provider&post_type=release',
					'group'      => 'manage',
					'capability' => 'manage_categories',
					'priority'   => 60,
				),
				array(
					'id'         => 'split-roles',
					'label'      => __( 'Split Roles', 'mds-release-studio' ),
					'slug'       => 'edit-tags.php?taxonomy=split_role&post_type=track',
					'group'      => 'manage',
					'capability' => 'manage_categories',
					'priority'   => 65,
				),
			);
			foreach ( $navigation_items as $navigation_item ) {
				\MDS\AdminUi\NavigationRegistry::register_item( 'release-studio', $navigation_item );
			}
		}

		add_menu_page(
			__( 'Release Studio', 'mds-release-studio' ),
			__( 'Release Studio', 'mds-release-studio' ),
			'edit_posts',
			self::MENU_SLUG,
			array( self::class, 'render_page' ),
			BrandIcon::data_uri(),
			25
		);

		add_submenu_page(
			self::MENU_SLUG,
			__( 'Release Studio Dashboard', 'mds-release-studio' ),
			__( 'Dashboard', 'mds-release-studio' ),
			'edit_posts',
			self::MENU_SLUG,
			array( self::class, 'render_page' )
		);

		add_submenu_page(
			self::MENU_SLUG,
			__( 'Tracks', 'mds-release-studio' ),
			__( 'Tracks', 'mds-release-studio' ),
			'edit_posts',
			'edit.php?post_type=track'
		);

		add_submenu_page(
			self::MENU_SLUG,
			__( 'Lyrics', 'mds-release-studio' ),
			__( 'Lyrics', 'mds-release-studio' ),
			'edit_posts',
			'edit.php?post_type=lyric'
		);

		add_submenu_page(
			self::MENU_SLUG,
			__( 'Releases', 'mds-release-studio' ),
			__( 'Releases', 'mds-release-studio' ),
			'edit_posts',
			'edit.php?post_type=release'
		);

		add_submenu_page(
			self::MENU_SLUG,
			__( 'Artists', 'mds-release-studio' ),
			__( 'Artists', 'mds-release-studio' ),
			'edit_posts',
			'edit.php?post_type=artist'
		);

		add_submenu_page(
			self::MENU_SLUG,
			__( 'Labels', 'mds-release-studio' ),
			__( 'Labels', 'mds-release-studio' ),
			'edit_posts',
			'edit.php?post_type=label'
		);

		add_submenu_page(
			self::MENU_SLUG,
			__( 'Release Studio Attributes', 'mds-release-studio' ),
			__( 'Attributes', 'mds-release-studio' ),
			'manage_categories',
			'mds-release-manage',
			array( AdminInterface::class, 'render_grouped_navigation_page' )
		);
	}

	/**
	 * Redirects legacy `edit.php?post_type=release&page=mds-release-*` URLs to `admin.php?page=...`.
	 *
	 * @since 2.2.0
	 */
	public static function redirect_legacy_submenu_urls(): void {
		global $pagenow;
		if ( 'edit.php' !== $pagenow ) {
			return;
		}
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only admin navigation redirect.
		$post_type = isset( $_GET['post_type'] ) ? sanitize_key( (string) wp_unslash( $_GET['post_type'] ) ) : '';
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only admin navigation redirect.
		$page = isset( $_GET['page'] ) ? sanitize_key( (string) wp_unslash( $_GET['page'] ) ) : '';

		if ( 'release' === $post_type && 'mds-release-settings' === $page ) {
			wp_safe_redirect( admin_url( 'admin.php?page=' . $page ) );
			exit;
		}
	}

	/**
	 * Keeps the "Release Studio" top-level menu expanded on Release, Artist, and taxonomy screens.
	 *
	 * @since 2.2.0
	 *
	 * @param string $parent_file Current parent menu file.
	 * @return string Filtered parent menu file.
	 */
	public static function filter_parent_file( string $parent_file ): string {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen ) {
			return $parent_file;
		}

		$post_types = apply_filters( 'mds_rs_parent_menu_post_types', array( 'release', 'track', 'lyric', 'artist', 'label' ) );
		if ( is_array( $post_types ) && in_array( $screen->post_type, $post_types, true ) ) {
			return self::MENU_SLUG;
		}
		if ( in_array( $screen->taxonomy, array( 'release_type', 'release_media_format', 'release_tag', 'release_distributor', 'royalty_society', 'streaming_provider', 'split_role' ), true ) ) {
			return self::MENU_SLUG;
		}

		return $parent_file;
	}

	/**
	 * Highlights the exact active submenu item under "Release Studio".
	 *
	 * @since 2.2.0
	 *
	 * @param string|null $submenu_file Current submenu file.
	 * @param string      $parent_file  Current parent menu file.
	 * @return string|null Filtered submenu file.
	 */
	public static function filter_submenu_file( ?string $submenu_file, string $parent_file ): ?string {
		if ( self::MENU_SLUG !== $parent_file ) {
			return $submenu_file;
		}

		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen ) {
			return $submenu_file;
		}

		if ( in_array( $screen->taxonomy, array( 'release_type', 'release_media_format', 'release_tag', 'release_distributor', 'royalty_society', 'streaming_provider', 'split_role' ), true ) ) {
			return 'edit-tags.php?taxonomy=' . $screen->taxonomy . '&post_type=release';
		}
		if ( 'artist' === $screen->post_type ) {
			return 'edit.php?post_type=artist';
		}
		if ( 'label' === $screen->post_type ) {
			return 'edit.php?post_type=label';
		}
		if ( 'release' === $screen->post_type ) {
			return 'edit.php?post_type=release';
		}
		if ( 'track' === $screen->post_type ) {
			return 'edit.php?post_type=track';
		}
		if ( 'lyric' === $screen->post_type ) {
			return 'edit.php?post_type=lyric';
		}

		return $submenu_file;
	}

	/**
	 * Collects fast KPI metrics, catalog completeness counts, recent releases, and site status.
	 *
	 * @since 2.2.0
	 *
	 * @return array<string, mixed> Serializable dashboard payload.
	 */
	public static function get_data(): array {
		return self::prepare_dashboard_data( self::collect_data() );
	}

	/**
	 * Collect shared catalog data before applying current-user capabilities.
	 *
	 * @return array<string, mixed>
	 */
	private static function collect_data(): array {
		$release_counts = wp_count_posts( 'release' );
		$artist_counts  = wp_count_posts( 'artist' );

		$published_releases = (int) ( $release_counts->publish ?? 0 );
		$draft_releases     = (int) ( $release_counts->draft ?? 0 );
		$published_artists  = (int) ( $artist_counts->publish ?? 0 );
		$post_statuses      = array_diff( array_keys( get_post_stati() ), array( 'auto-draft', 'inherit', 'trash' ) );
		$all_releases       = get_posts(
			array(
				'post_type'              => 'release',
				'post_status'            => $post_statuses,
				'posts_per_page'         => self::MAX_RELEASE_SCAN,
				'orderby'                => 'modified',
				'order'                  => 'DESC',
				'no_found_rows'          => true,
				'update_post_meta_cache' => true,
				'update_post_term_cache' => false,
			)
		);

		$artist_posts = get_posts(
			array(
				'post_type'      => 'artist',
				'post_status'    => $post_statuses,
				'posts_per_page' => self::MAX_ARTIST_SCAN,
				'orderby'        => 'title',
				'fields'         => 'ids',
				'order'          => 'ASC',
				'no_found_rows'  => true,
			)
		);
		$artist_posts = array_map( 'absint', $artist_posts );
		if ( $artist_posts ) {
			update_meta_cache( 'post', $artist_posts );
		}
		$artist_uuid_map = array();
		$artist_name_map = array();
		foreach ( $artist_posts as $artist_id ) {
			$artist_name_map[ $artist_id ] = (string) get_the_title( $artist_id );
			$uuid                          = trim( (string) get_post_meta( $artist_id, '_mds_artist_uuid', true ) );
			if ( '' !== $uuid ) {
				$artist_uuid_map[ $uuid ] = isset( $artist_uuid_map[ $uuid ] ) ? 0 : $artist_id;
			}
		}

		$label_posts = get_posts(
			array(
				'post_type'      => 'label',
				'post_status'    => $post_statuses,
				'posts_per_page' => 500,
				'orderby'        => 'title',
				'fields'         => 'ids',
				'order'          => 'ASC',
				'no_found_rows'  => true,
			)
		);
		$label_posts = array_map( 'absint', $label_posts );
		if ( $label_posts ) {
			update_meta_cache( 'post', $label_posts );
		}

		$released_count    = 0;
		$upcoming_count    = 0;
		$preparation_count = 0;
		$missing_cover     = 0;
		$missing_upc       = 0;
		$missing_artist    = 0;
		$recent            = array();
		$attention         = array();
		$healthy           = array();
		$upcoming          = array();
		$upcoming_releases = array();
		$needs_attention   = array();
		$jump_index        = array();
		$artist_count_rows = array();
		$today_ts          = strtotime( wp_date( 'Y-m-d' ) );

		foreach ( $all_releases as $post ) {
			$upc           = \MDS\ReleaseStudio\Core\ReleaseModel::normalize_upc( get_post_meta( $post->ID, 'upc_ean', true ) );
			$release_date  = (string) get_post_meta( $post->ID, 'release_date', true );
			$release_date  = '' !== $release_date ? $release_date : substr( (string) $post->post_date, 0, 10 );
			$release_state = class_exists( '\MDS\SuiteSdk\Catalog\ReleaseState' )
				? \MDS\SuiteSdk\Catalog\ReleaseState::resolve( $upc, $release_date )
				: ( '' !== $upc ? 'released' : 'preparation' );
			$has_cover     = has_post_thumbnail( $post->ID );
			$artist_ref    = trim( (string) get_post_meta( $post->ID, 'artist_id', true ) );
			$has_artist    = '' !== $artist_ref;
			$artist_id     = $artist_uuid_map[ $artist_ref ] ?? ( ctype_digit( $artist_ref ) ? (int) $artist_ref : 0 );
			$artist_name   = $artist_id > 0 ? ( $artist_name_map[ $artist_id ] ?? '' ) : '';
			$thumb_url     = get_the_post_thumbnail_url( $post->ID, 'thumbnail' );
			$thumb_str     = is_string( $thumb_url ) ? $thumb_url : '';
			$eval          = \MDS\ReleaseStudio\Core\ReadinessEvaluator::evaluate( (int) $post->ID );
			$req_pct       = $eval['required_total'] > 0 ? (int) round( ( $eval['required_done'] / $eval['required_total'] ) * 100 ) : 100;
			$grow_pct      = $eval['growth_total'] > 0 ? (int) round( ( $eval['growth_done'] / $eval['growth_total'] ) * 100 ) : 100;

			$jump_index[] = array(
				'id'          => (int) $post->ID,
				'entityType'  => 'release',
				'entityLabel' => __( 'Release', 'mds-release-studio' ),
				'title'       => (string) $post->post_title,
				'subtitle'    => $artist_name,
				'editUrl'     => (string) get_edit_post_link( $post->ID, 'raw' ),
			);

			if ( $req_pct < 100 || $grow_pct < 100 ) {
				$needs_attention[] = array(
					'id'              => (int) $post->ID,
					'entityType'      => 'release',
					'entityLabel'     => __( 'Release', 'mds-release-studio' ),
					'title'           => (string) $post->post_title,
					'subtitle'        => $artist_name,
					'status'          => (string) $post->post_status,
					'releaseDate'     => $release_date,
					'thumbUrl'        => $thumb_str,
					'requiredDone'    => $eval['required_done'],
					'requiredTotal'   => $eval['required_total'],
					'requiredPct'     => $req_pct,
					'growthDone'      => $eval['growth_done'],
					'growthTotal'     => $eval['growth_total'],
					'growthPct'       => $grow_pct,
					'missingRequired' => $eval['missing_required'],
					'missingGrowth'   => $eval['missing_growth'] ?? array(),
					'editUrl'         => (string) get_edit_post_link( $post->ID, 'raw' ),
				);
			}

			$rel_ts = '' !== $release_date ? strtotime( $release_date ) : false;
			if ( false !== $rel_ts && false !== $today_ts && $rel_ts > $today_ts ) {
				$upcoming_releases[] = array(
					'id'          => (int) $post->ID,
					'title'       => (string) $post->post_title,
					'artistName'  => $artist_name,
					'releaseDate' => $release_date,
					'daysUntil'   => (int) ceil( ( $rel_ts - $today_ts ) / DAY_IN_SECONDS ),
					'thumbUrl'    => $thumb_str,
					'requiredPct' => $req_pct,
					'growthPct'   => $grow_pct,
					'editUrl'     => (string) get_edit_post_link( $post->ID, 'raw' ),
				);
			}

			if ( $artist_id > 0 ) {
				$artist_count_rows[] = array(
					'artist_id'  => $artist_id,
					'release_id' => (int) $post->ID,
					'state'      => $release_state,
				);
			}

			if ( 'released' === $release_state || 'upcoming' === $release_state ) {
				++$released_count;
			} else {
				++$preparation_count;
				++$missing_upc;
			}
			if ( 'upcoming' === $release_state ) {
				++$upcoming_count;
				$edit_url   = (string) get_edit_post_link( $post->ID, 'raw' );
				$upcoming[] = array(
					'id'             => 'release-' . $post->ID,
					'artist_id'      => $artist_id,
					'title'          => (string) $post->post_title,
					'dueLabel'       => $release_date,
					'primary_action' => '' !== $edit_url ? array(
						'label' => __( 'Open Release', 'mds-release-studio' ),
						'url'   => $edit_url,
					) : null,
				);
			}
			if ( ! $has_cover ) {
				++$missing_cover;
				$attention[] = self::build_attention_item( $post, 'cover', __( 'Add release artwork', 'mds-release-studio' ), __( 'Artwork is needed for presentation and downstream catalog services.', 'mds-release-studio' ), 'attention', $artist_id );
			}
			if ( ! $has_artist ) {
				++$missing_artist;
				$attention[] = self::build_attention_item( $post, 'artist', __( 'Connect an artist', 'mds-release-studio' ), __( 'Link this release to the correct artist profile.', 'mds-release-studio' ), 'attention', $artist_id );
			}
			if ( '' === $upc ) {
				$attention[] = self::build_attention_item( $post, 'upc', __( 'Add the UPC / EAN', 'mds-release-studio' ), __( 'A UPC changes this catalog record from in preparation to released.', 'mds-release-studio' ), 'warning', $artist_id );
			}
			if ( '' !== $upc && $has_cover && $has_artist ) {
				$healthy[] = array(
					'id'         => 'release-ready-' . $post->ID,
					'title'      => sprintf( '%s %s', (string) $post->post_title, __( 'is ready', 'mds-release-studio' ) ),
					'artist_id'  => $artist_id,
					'is_healthy' => true,
				);
			}

			$recent[] = array(
				'id'           => (int) $post->ID,
				'artist_id'    => $artist_id,
				'title'        => (string) $post->post_title,
				'status'       => (string) $post->post_status,
				'releaseState' => $release_state,
				'releaseDate'  => $release_date,
				'year'         => (string) get_the_date( 'Y', $post->ID ),
				'upc'          => $upc,
				'thumbUrl'     => $thumb_str,
				'editUrl'      => (string) get_edit_post_link( $post->ID, 'raw' ),
				'viewUrl'      => (string) get_permalink( $post->ID ),
			);
		}

		// Evaluate Artists for Needs Attention & Jump Index.
		foreach ( $artist_posts as $artist_id ) {
			$title     = $artist_name_map[ $artist_id ] ?? (string) get_the_title( $artist_id );
			$thumb_url = get_the_post_thumbnail_url( $artist_id, 'thumbnail' );
			$eval      = \MDS\ReleaseStudio\Core\ReadinessEvaluator::evaluate( $artist_id );
			$req_pct   = $eval['required_total'] > 0 ? (int) round( ( $eval['required_done'] / $eval['required_total'] ) * 100 ) : 100;
			$grow_pct  = $eval['growth_total'] > 0 ? (int) round( ( $eval['growth_done'] / $eval['growth_total'] ) * 100 ) : 100;

			$jump_index[] = array(
				'id'          => $artist_id,
				'entityType'  => 'artist',
				'entityLabel' => __( 'Artist', 'mds-release-studio' ),
				'title'       => $title,
				'subtitle'    => '',
				'editUrl'     => (string) get_edit_post_link( $artist_id, 'raw' ),
			);

			if ( $req_pct < 100 || $grow_pct < 100 ) {
				$needs_attention[] = array(
					'id'              => $artist_id,
					'entityType'      => 'artist',
					'entityLabel'     => __( 'Artist', 'mds-release-studio' ),
					'title'           => $title,
					'subtitle'        => '',
					'status'          => (string) get_post_status( $artist_id ),
					'releaseDate'     => '',
					'thumbUrl'        => is_string( $thumb_url ) ? $thumb_url : '',
					'requiredDone'    => $eval['required_done'],
					'requiredTotal'   => $eval['required_total'],
					'requiredPct'     => $req_pct,
					'growthDone'      => $eval['growth_done'],
					'growthTotal'     => $eval['growth_total'],
					'growthPct'       => $grow_pct,
					'missingRequired' => $eval['missing_required'],
					'missingGrowth'   => $eval['missing_growth'] ?? array(),
					'editUrl'         => (string) get_edit_post_link( $artist_id, 'raw' ),
				);
			}
		}

		// Evaluate Labels for Needs Attention & Jump Index.
		foreach ( $label_posts as $label_id ) {
			$title     = (string) get_the_title( $label_id );
			$thumb_url = get_the_post_thumbnail_url( $label_id, 'thumbnail' );
			$eval      = \MDS\ReleaseStudio\Core\ReadinessEvaluator::evaluate( $label_id );
			$req_pct   = $eval['required_total'] > 0 ? (int) round( ( $eval['required_done'] / $eval['required_total'] ) * 100 ) : 100;
			$grow_pct  = $eval['growth_total'] > 0 ? (int) round( ( $eval['growth_done'] / $eval['growth_total'] ) * 100 ) : 100;

			$jump_index[] = array(
				'id'          => $label_id,
				'entityType'  => 'label',
				'entityLabel' => __( 'Label', 'mds-release-studio' ),
				'title'       => $title,
				'subtitle'    => '',
				'editUrl'     => (string) get_edit_post_link( $label_id, 'raw' ),
			);

			if ( $req_pct < 100 || $grow_pct < 100 ) {
				$needs_attention[] = array(
					'id'              => $label_id,
					'entityType'      => 'label',
					'entityLabel'     => __( 'Label', 'mds-release-studio' ),
					'title'           => $title,
					'subtitle'        => '',
					'status'          => (string) get_post_status( $label_id ),
					'releaseDate'     => '',
					'thumbUrl'        => is_string( $thumb_url ) ? $thumb_url : '',
					'requiredDone'    => $eval['required_done'],
					'requiredTotal'   => $eval['required_total'],
					'requiredPct'     => $req_pct,
					'growthDone'      => $eval['growth_done'],
					'growthTotal'     => $eval['growth_total'],
					'growthPct'       => $grow_pct,
					'missingRequired' => $eval['missing_required'],
					'missingGrowth'   => $eval['missing_growth'] ?? array(),
					'editUrl'         => (string) get_edit_post_link( $label_id, 'raw' ),
				);
			}
		}

		usort(
			$needs_attention,
			static function ( array $a, array $b ): int {
				$a_req_incomplete = $a['requiredPct'] < 100 ? 0 : 1;
				$b_req_incomplete = $b['requiredPct'] < 100 ? 0 : 1;
				if ( $a_req_incomplete !== $b_req_incomplete ) {
					return $a_req_incomplete <=> $b_req_incomplete;
				}
				if ( $a['requiredPct'] !== $b['requiredPct'] ) {
					return $a['requiredPct'] <=> $b['requiredPct'];
				}
				return $a['growthPct'] <=> $b['growthPct'];
			}
		);

		usort(
			$upcoming_releases,
			static fn( array $a, array $b ): int => $a['daysUntil'] <=> $b['daysUntil']
		);

		$total_checks = max( 0, count( $all_releases ) * 3 );
		$passed       = max( 0, $total_checks - ( $missing_cover + $missing_upc + $missing_artist ) );
		$health_score = $total_checks > 0 ? (int) round( ( $passed / $total_checks ) * 100 ) : 100;
		$recent       = array_slice( $recent, 0, 5 );
		$upcoming     = array_slice( $upcoming, 0, 5 );
		$attention    = array_values( array_slice( $attention, 0, 12 ) );
		$artists      = array_map(
			static function ( int $artist_id ): array {
				return array(
					'id'      => $artist_id,
					'name'    => (string) get_the_title( $artist_id ),
					'editUrl' => (string) get_edit_post_link( $artist_id, 'raw' ),
				);
			},
			array_map( 'absint', $artist_posts )
		);

		$archive         = TemplateDefaults::get( 'archive' );
		$archive_page_id = TemplateDefaults::get_archive_page_id();
		$archive_title   = ( $archive_page_id > 0 && 'publish' === get_post_status( $archive_page_id ) )
			? (string) get_the_title( $archive_page_id )
			: __( 'Default (/release/)', 'mds-release-studio' );

		$is_multisite = is_multisite();
		$is_hub       = \MDS\ReleaseStudio\Api\ExtensionApi::is_hub();
		$hub_id       = \MDS\ReleaseStudio\Api\ExtensionApi::hub_id();

		return array(
			'version'        => MDS_RS_VERSION,
			'canManage'      => current_user_can( 'manage_options' ),
			'canCreate'      => self::create_capabilities(),
			'counts'         => array(
				'releasesPublished' => $published_releases,
				'releasesDraft'     => $draft_releases,
				'releaseCatalog'    => $released_count,
				'releasesPreparing' => $preparation_count,
				'releasesUpcoming'  => $upcoming_count,
				'artistsPublished'  => $published_artists,
				'releasesScanned'   => count( $all_releases ),
			),
			'artistRows'     => $artist_count_rows,
			'completeness'   => array(
				'score'         => $health_score,
				'missingCover'  => $missing_cover,
				'missingUpc'    => $missing_upc,
				'missingArtist' => $missing_artist,
				'scanTruncated' => count( $all_releases ) >= self::MAX_RELEASE_SCAN || count( $artist_posts ) >= self::MAX_ARTIST_SCAN,
			),
			'recentReleases'   => $recent,
			'artists'          => $artists,
			'needsAttention'   => $needs_attention,
			'upcomingReleases' => array_slice( $upcoming_releases, 0, 10 ),
			'jumpIndex'        => $jump_index,
			'isEmptyCatalog'   => empty( $all_releases ) || empty( $artist_posts ),
			'hasArtists'       => ! empty( $artist_posts ),
			'hasLabels'        => ! empty( $label_posts ),
			'hasReleases'      => ! empty( $all_releases ),
			'portal'         => array(
				'nextAction'   => $attention[0] ?? null,
				'activeRecord' => $recent[0] ?? null,
				'upcoming'     => $upcoming,
				'attention'    => $attention,
				'healthy'      => $healthy,
				'recent'       => $recent,
			),
			'archive'        => array(
				'enabled'     => ! empty( $archive['enabled'] ),
				'pageId'      => $archive_page_id,
				'pageTitle'   => $archive_title,
				'url'         => (string) get_post_type_archive_link( 'release' ),
				'editPageUrl' => $archive_page_id > 0 ? (string) get_edit_post_link( $archive_page_id, 'raw' ) : '',
			),
			'multisite'      => array(
				'isMultisite' => $is_multisite,
				'isHub'       => $is_hub,
				'hubId'       => $hub_id,
			),
			'urls'           => array(
				'addRelease'  => admin_url( 'post-new.php?post_type=release' ),
				'addArtist'   => admin_url( 'post-new.php?post_type=artist' ),
				'addLabel'    => admin_url( 'post-new.php?post_type=label' ),
				'allReleases' => admin_url( 'edit.php?post_type=release' ),
				'allArtists'  => admin_url( 'edit.php?post_type=artist' ),
				'allLabels'   => admin_url( 'edit.php?post_type=label' ),
				'settings'    => admin_url( 'admin.php?page=mds-release-settings' ),
			),
		);
	}

	/**
	 * Build a plain-language attention contribution for Studio Home.
	 *
	 * @param \WP_Post $post        Release post.
	 * @param string   $condition   Stable condition identifier.
	 * @param string   $title       User-facing title.
	 * @param string   $description User-facing explanation.
	 * @param string   $severity    Contribution severity.
	 * @param int      $artist_id   Resolved Artist post ID, or zero.
	 * @return array<string, mixed> Normalized attention contribution.
	 */
	private static function build_attention_item( \WP_Post $post, string $condition, string $title, string $description, string $severity, int $artist_id ): array {
		$edit_url = (string) get_edit_post_link( $post->ID, 'raw' );
		$item     = array(
			'id'             => 'release-' . $post->ID . '-' . $condition,
			'audience'       => 'artist',
			'scope'          => 'release',
			'severity'       => $severity,
			'title'          => sprintf( '%s: %s', (string) $post->post_title, $title ),
			'description'    => $description,
			'entity_type'    => 'release',
			'entity_id'      => (int) $post->ID,
			'artist_id'      => $artist_id,
			'is_healthy'     => false,
			'primary_action' => '' !== $edit_url ? array(
				'label'     => __( 'Open Release', 'mds-release-studio' ),
				'url'       => $edit_url,
				'placement' => 'page',
			) : null,
		);

		return class_exists( '\MDS\SuiteSdk\Portal\Contribution' )
			? (array) \MDS\SuiteSdk\Portal\Contribution::normalize( $item )
			: $item;
	}

	/**
	 * Renders the Dashboard root container.
	 *
	 * @since 2.2.0
	 */
	public static function render_page(): void {
		echo '<div class="wrap mds-dashboard-wrap">';
		echo '<div id="mds-rs-dashboard-root"></div>';

		/**
		 * Neutral extension hook rendered below the Release Studio Dashboard root.
		 *
		 * Companion plugins may mount additional status cards here without Core
		 * referencing or coupling to any paid extension.
		 *
		 * @since 2.2.0
		 */
		do_action( 'mds_rs_dashboard_after_root' );

		echo '</div>';
	}
}
