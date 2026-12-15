<?php
/**
 * Private Release Studio pipeline API.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Admin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Serves the Label-mode Release pipeline and per-user saved views.
 */
final class ReleasePipelineApi {
	private const MAX_SCAN_RECORDS = 10000;

	/**
	 * User-meta key for private Label pipeline views.
	 */
	public const VIEW_META_KEY = 'mds_rs_release_pipeline_views';

	/**
	 * Registers pipeline hooks.
	 */
	public static function register_hooks(): void {
		add_action( 'rest_api_init', array( self::class, 'register_rest_routes' ) );
	}

	/**
	 * Registers capability-gated REST routes.
	 */
	public static function register_rest_routes(): void {
		register_rest_route(
			'mds/v1',
			'/release-studio/pipeline',
			array(
				'methods'             => 'GET',
				'callback'            => array( self::class, 'get_pipeline' ),
				'permission_callback' => array( self::class, 'can_manage' ),
				'args'                => self::pipeline_args(),
			)
		);

		register_rest_route(
			'mds/v1',
			'/release-studio/pipeline/views',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( self::class, 'get_views' ),
					'permission_callback' => array( self::class, 'can_manage' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( self::class, 'save_views' ),
					'permission_callback' => array( self::class, 'can_manage' ),
					'args'                => array(
						'name'     => array(
							'default'           => '',
							'sanitize_callback' => 'sanitize_text_field',
						),
						'selected' => array(
							'default'           => '',
							'sanitize_callback' => 'sanitize_text_field',
						),
						'view'     => array(
							'default' => array(),
							'type'    => 'object',
						),
					),
				),
			)
		);
	}

	/**
	 * Checks the Label dashboard capability.
	 */
	public static function can_manage(): bool {
		return current_user_can( 'manage_options' );
	}

	/**
	 * Returns the filtered, sorted, and paginated release pipeline.
	 *
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response Private response.
	 */
	public static function get_pipeline( \WP_REST_Request $request ): \WP_REST_Response {
		$args = self::normalize_query(
			array(
				'search'   => $request->get_param( 'search' ),
				'status'   => $request->get_param( 'status' ),
				'stage'    => $request->get_param( 'stage' ),
				'artist'   => $request->get_param( 'artist' ),
				'page'     => $request->get_param( 'page' ),
				'per_page' => $request->get_param( 'per_page' ),
				'orderby'  => $request->get_param( 'orderby' ),
				'order'    => $request->get_param( 'order' ),
			)
		);

		$artist_index = self::artist_index();
		$posts        = get_posts(
			array(
				'post_type'              => 'release',
				'post_status'            => self::release_statuses(),
				'posts_per_page'         => self::MAX_SCAN_RECORDS,
				'orderby'                => 'modified',
				'order'                  => 'DESC',
				'no_found_rows'          => true,
				'update_post_term_cache' => false,
			)
		);
		$items        = array();

		foreach ( $posts as $post ) {
			$item = self::describe_release( $post, $artist_index );
			if ( ! self::item_matches( $item, $args ) ) {
				continue;
			}
			$items[] = $item;
		}

		$direction = 'desc' === $args['order'] ? -1 : 1;
		usort(
			$items,
			static function ( array $left, array $right ) use ( $args, $direction ): int {
				$field  = $args['orderby'];
				$a      = $left[ $field ] ?? '';
				$b      = $right[ $field ] ?? '';
				$result = is_numeric( $a ) && is_numeric( $b )
					? ( (float) $a <=> (float) $b )
					: strnatcasecmp( (string) $a, (string) $b );
				return $result * $direction;
			}
		);

		$total       = count( $items );
		$total_pages = max( 1, (int) ceil( $total / $args['per_page'] ) );
		$page        = min( $args['page'], $total_pages );
		$offset      = ( $page - 1 ) * $args['per_page'];
		$page_items  = array_slice( $items, $offset, $args['per_page'] );

		return self::private_response(
			array(
				'items'         => array_values( $page_items ),
				'total'         => $total,
				'totalPages'    => $total_pages,
				'page'          => $page,
				'perPage'       => $args['per_page'],
				'args'          => $args,
				'facets'        => array(
					'statuses' => self::status_options(),
					'stages'   => array(
						array(
							'value' => 'preparation',
							'label' => __( 'In preparation', 'mds-release-studio' ),
						),
						array(
							'value' => 'upcoming',
							'label' => __( 'Upcoming', 'mds-release-studio' ),
						),
						array(
							'value' => 'released',
							'label' => __( 'Released', 'mds-release-studio' ),
						),
					),
					'artists'  => array_values( $artist_index ),
				),
				'scanTruncated' => count( $posts ) >= self::MAX_SCAN_RECORDS,
			)
		);
	}

	/**
	 * Gets the current user's saved pipeline views.
	 *
	 * @return \WP_REST_Response Private response.
	 */
	public static function get_views(): \WP_REST_Response {
		return self::private_response( self::read_view_state() );
	}

	/**
	 * Saves or selects a private pipeline view.
	 *
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error Private response or validation error.
	 */
	public static function save_views( \WP_REST_Request $request ) {
		$state    = self::read_view_state();
		$name     = trim( sanitize_text_field( (string) $request->get_param( 'name' ) ) );
		$name     = substr( $name, 0, 80 );
		$selected = trim( sanitize_text_field( (string) $request->get_param( 'selected' ) ) );
		$raw_view = $request->get_param( 'view' );

		if ( '' !== $name ) {
			$view     = self::normalize_query( is_array( $raw_view ) ? $raw_view : array() );
			$view_id  = sanitize_title( $name );
			$view_id  = '' !== $view_id ? $view_id : 'view-' . substr( md5( $name ), 0, 8 );
			$state    = self::upsert_view( $state, $view_id, $name, $view );
			$selected = $view_id;
		}

		$valid_ids         = array_map(
			static fn( array $view ): string => $view['id'],
			$state['views']
		);
		$state['selected'] = '' === $selected || in_array( $selected, $valid_ids, true ) ? $selected : '';

		if ( ! update_user_meta( get_current_user_id(), self::VIEW_META_KEY, $state ) ) {
			$stored = get_user_meta( get_current_user_id(), self::VIEW_META_KEY, true );
			if ( $stored !== $state ) {
				return new \WP_Error(
					'mds_rs_pipeline_views_save_failed',
					__( 'Could not save the private pipeline view.', 'mds-release-studio' ),
					array( 'status' => 500 )
				);
			}
		}

		return self::private_response( $state );
	}

	/**
	 * Normalizes public pipeline query input.
	 *
	 * @param array<string, mixed> $raw Raw query values.
	 * @return array<string, mixed> Normalized query.
	 */
	public static function normalize_query( array $raw ): array {
		$status_options  = array_map( 'strval', array_column( self::status_options(), 'value' ) );
		$orderby_options = array( 'title', 'artist', 'status', 'stage', 'releaseDate', 'readinessScore', 'modified' );
		$status          = isset( $raw['status'] ) && is_scalar( $raw['status'] ) ? sanitize_key( (string) $raw['status'] ) : '';
		$stage           = isset( $raw['stage'] ) && is_scalar( $raw['stage'] ) ? sanitize_key( (string) $raw['stage'] ) : '';
		$orderby         = isset( $raw['orderby'] ) && is_scalar( $raw['orderby'] ) ? sanitize_text_field( (string) $raw['orderby'] ) : 'modified';
		$order           = strtolower( isset( $raw['order'] ) && is_scalar( $raw['order'] ) ? (string) $raw['order'] : '' );

		return array(
			'search'   => isset( $raw['search'] ) && is_scalar( $raw['search'] ) ? sanitize_text_field( (string) $raw['search'] ) : '',
			'status'   => in_array( $status, $status_options, true ) ? $status : '',
			'stage'    => in_array( $stage, array( 'preparation', 'upcoming', 'released' ), true ) ? $stage : '',
			'artist'   => isset( $raw['artist'] ) && is_scalar( $raw['artist'] ) ? sanitize_text_field( (string) $raw['artist'] ) : '',
			'page'     => max( 1, (int) ( $raw['page'] ?? 1 ) ),
			'per_page' => min( 100, max( 1, (int) ( $raw['per_page'] ?? 20 ) ) ),
			'orderby'  => in_array( $orderby, $orderby_options, true ) ? $orderby : 'modified',
			'order'    => 'asc' === $order ? 'asc' : 'desc',
		);
	}

	/**
	 * Normalizes a saved-view state value read from user meta.
	 *
	 * @param mixed $raw Stored value.
	 * @return array{views:array<int,array<string,mixed>>,selected:string} Normalized state.
	 */
	public static function normalize_view_state( $raw ): array {
		$raw      = is_array( $raw ) ? $raw : array();
		$views    = array();
		$seen_ids = array();
		foreach ( (array) ( $raw['views'] ?? array() ) as $entry ) {
			if ( ! is_array( $entry ) ) {
				continue;
			}
			$id   = sanitize_key( (string) ( $entry['id'] ?? '' ) );
			$name = trim( sanitize_text_field( (string) ( $entry['name'] ?? '' ) ) );
			if ( '' === $id || '' === $name || isset( $seen_ids[ $id ] ) ) {
				continue;
			}
			$seen_ids[ $id ] = true;
			$views[]         = array(
				'id'   => $id,
				'name' => $name,
				'view' => self::normalize_query( is_array( $entry['view'] ?? null ) ? $entry['view'] : array() ),
			);
			if ( count( $views ) >= 20 ) {
				break;
			}
		}

		$selected = sanitize_key( (string) ( $raw['selected'] ?? '' ) );
		if ( '' !== $selected && ! isset( $seen_ids[ $selected ] ) ) {
			$selected = '';
		}

		return array(
			'views'    => $views,
			'selected' => $selected,
		);
	}

	/**
	 * REST argument schema for pipeline reads.
	 *
	 * @return array<string, array<string, mixed>> REST args.
	 */
	private static function pipeline_args(): array {
		return array(
			'search'   => array(
				'type'              => 'string',
				'default'           => '',
				'sanitize_callback' => 'sanitize_text_field',
			),
			'status'   => array(
				'type'              => 'string',
				'default'           => '',
				'sanitize_callback' => 'sanitize_key',
			),
			'stage'    => array(
				'type'              => 'string',
				'default'           => '',
				'sanitize_callback' => 'sanitize_key',
			),
			'artist'   => array(
				'type'              => 'string',
				'default'           => '',
				'sanitize_callback' => 'sanitize_text_field',
			),
			'page'     => array(
				'type'              => 'integer',
				'default'           => 1,
				'minimum'           => 1,
				'sanitize_callback' => 'absint',
			),
			'per_page' => array(
				'type'              => 'integer',
				'default'           => 20,
				'minimum'           => 1,
				'maximum'           => 100,
				'sanitize_callback' => 'absint',
			),
			'orderby'  => array(
				'type'              => 'string',
				'default'           => 'modified',
				'sanitize_callback' => 'sanitize_text_field',
			),
			'order'    => array(
				'type'              => 'string',
				'default'           => 'desc',
				'enum'              => array( 'asc', 'desc' ),
				'sanitize_callback' => 'sanitize_key',
			),
		);
	}

	/**
	 * Builds a canonical release row.
	 *
	 * @param \WP_Post                           $post Release post.
	 * @param array<string, array<string,mixed>> $artist_index Artist UUID index.
	 * @return array<string, mixed> Pipeline item.
	 */
	private static function describe_release( \WP_Post $post, array $artist_index ): array {
		$upc          = \MDS\ReleaseStudio\Core\ReleaseModel::normalize_upc( get_post_meta( $post->ID, 'upc_ean', true ) );
		$artist_uuid  = trim( (string) get_post_meta( $post->ID, 'artist_id', true ) );
		$artist       = $artist_index[ $artist_uuid ] ?? array();
		$release_date = trim( (string) get_post_meta( $post->ID, 'release_date', true ) );
		$release_date = '' !== $release_date ? $release_date : substr( (string) $post->post_date, 0, 10 );
		$stage        = class_exists( '\MDS\SuiteSdk\Catalog\ReleaseState' )
			? \MDS\SuiteSdk\Catalog\ReleaseState::resolve( $upc, $release_date )
			: ( '' !== $upc ? 'released' : 'preparation' );
		$raw_links    = json_decode( (string) get_post_meta( $post->ID, 'streaming_links', true ), true );
		$has_links    = is_array( $raw_links ) && ! empty( $raw_links );
		$has_artwork  = has_post_thumbnail( $post->ID );
		$has_upc      = '' !== $upc;
		$has_artist   = '' !== $artist_uuid;
		$score        = (int) round( count( array_filter( array( $has_artwork, $has_upc, $has_artist, $has_links ) ) ) / 4 * 100 );
		$status_obj   = get_post_status_object( $post->post_status );

		return array(
			'id'             => (int) $post->ID,
			'title'          => (string) $post->post_title,
			'artist'         => (string) ( $artist['name'] ?? '' ),
			'artistId'       => (int) ( $artist['id'] ?? 0 ),
			'artistUuid'     => $artist_uuid,
			'status'         => (string) $post->post_status,
			'statusLabel'    => $status_obj ? (string) $status_obj->label : (string) $post->post_status,
			'stage'          => $stage,
			'releaseDate'    => $release_date,
			'modified'       => (string) $post->post_modified,
			'upc'            => $upc,
			'hasArtwork'     => $has_artwork,
			'hasUpc'         => $has_upc,
			'hasArtist'      => $has_artist,
			'hasLinks'       => $has_links,
			'readinessScore' => $score,
			'readiness'      => array(
				'artwork'  => $has_artwork,
				'upc'      => $has_upc,
				'artist'   => $has_artist,
				'links'    => $has_links,
				'score'    => $score,
				'complete' => 100 === $score,
			),
			'editUrl'        => (string) get_edit_post_link( $post->ID, 'raw' ),
		);
	}

	/**
	 * Determines whether a normalized row satisfies a query.
	 *
	 * @param array<string, mixed> $item Row.
	 * @param array<string, mixed> $args Query.
	 * @return bool Whether the row matches.
	 */
	private static function item_matches( array $item, array $args ): bool {
		if ( '' !== $args['status'] && $args['status'] !== $item['status'] ) {
			return false;
		}
		if ( '' !== $args['stage'] && $args['stage'] !== $item['stage'] ) {
			return false;
		}
		if ( '' !== $args['artist'] ) {
			$artist_match = $args['artist'] === (string) $item['artistId']
				|| $args['artist'] === (string) $item['artistUuid'];
			if ( ! $artist_match ) {
				return false;
			}
		}

		$search = trim( (string) $args['search'] );
		if ( '' === $search ) {
			return true;
		}
		$haystack = implode( ' ', array( $item['title'], $item['artist'], $item['upc'] ) );
		return function_exists( 'mb_stripos' )
			? false !== mb_stripos( $haystack, $search )
			: false !== stripos( $haystack, $search );
	}

	/**
	 * Loads Artists into an index keyed by canonical UUID.
	 *
	 * @return array<string, array{id:int,name:string}> Artist index plus UUID entries.
	 */
	private static function artist_index(): array {
		$artists = get_posts(
			array(
				'post_type'              => 'artist',
				'post_status'            => self::release_statuses(),
				'posts_per_page'         => 5000, // phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Bounded Artist index scan; no unbounded query.
				'orderby'                => 'title',
				'order'                  => 'ASC',
				'fields'                 => 'all',
				'no_found_rows'          => true,
				'update_post_meta_cache' => true,
				'update_post_term_cache' => false,
			)
		);
		$index   = array();
		foreach ( $artists as $artist ) {
			$uuid = trim( (string) get_post_meta( $artist->ID, '_mds_artist_uuid', true ) );
			if ( '' !== $uuid ) {
				$index[ $uuid ] = array(
					'id'   => (int) $artist->ID,
					'name' => (string) $artist->post_title,
				);
			}
		}
		ksort( $index );
		return $index;
	}

	/**
	 * Returns supported Release post statuses, including trash.
	 *
	 * @return string[] Status names.
	 */
	private static function release_statuses(): array {
		return array_values(
			array_filter(
				array( 'publish', 'future', 'draft', 'pending', 'private', 'trash' ),
				static fn( string $status ): bool => (bool) get_post_status_object( $status )
			)
		);
	}

	/**
	 * Builds sorted status facet options.
	 *
	 * @return array<int, array{value:string,label:string}> Status options.
	 */
	private static function status_options(): array {
		$options = array();
		foreach ( self::release_statuses() as $status ) {
			$object    = get_post_status_object( $status );
			$options[] = array(
				'value' => $status,
				'label' => $object ? (string) $object->label : $status,
			);
		}
		return $options;
	}

	/**
	 * Reads and normalizes the current user's view state.
	 *
	 * @return array{views:array<int,array<string,mixed>>,selected:string} View state.
	 */
	private static function read_view_state(): array {
		return self::normalize_view_state( get_user_meta( get_current_user_id(), self::VIEW_META_KEY, true ) );
	}

	/**
	 * Saves a view by stable ID and keeps the newest view bounded.
	 *
	 * @param array{views:array<int,array<string,mixed>>,selected:string} $state State.
	 * @param string                                                      $id View ID.
	 * @param string                                                      $name View name.
	 * @param array<string, mixed>                                        $view Normalized view.
	 * @return array{views:array<int,array<string,mixed>>,selected:string} Updated state.
	 */
	private static function upsert_view( array $state, string $id, string $name, array $view ): array {
		$entry = array(
			'id'   => $id,
			'name' => $name,
			'view' => $view,
		);
		$views = array_values(
			array_filter(
				$state['views'],
				static fn( array $existing ): bool => $id !== $existing['id']
			)
		);
		array_unshift( $views, $entry );
		$state['views'] = array_slice( $views, 0, 20 );
		return $state;
	}

	/**
	 * Creates a private, uncached REST response.
	 *
	 * @param array<string, mixed> $data Response data.
	 * @return \WP_REST_Response Private response.
	 */
	private static function private_response( array $data ): \WP_REST_Response {
		$response = rest_ensure_response( $data );
		$response->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, private' );
		$response->header( 'Pragma', 'no-cache' );
		return $response;
	}
}
