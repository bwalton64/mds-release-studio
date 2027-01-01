<?php
/**
 * REST API Endpoints
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Api;

use WP_Error;
use WP_Post;
use WP_Query;
use WP_REST_Request;
use WP_REST_Response;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers the plugin's REST API endpoints.
 *
 * @since 0.9.0
 */
final class RestApi {

	/**
	 * Public REST handler: returns filtered, sorted, paginated release catalog cards.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Incoming REST request.
	 * @return WP_REST_Response
	 */
	public static function get_catalog_api( WP_REST_Request $request ): WP_REST_Response {
		$params = array(
			'search'   => $request->get_param( 'q' ) ?? $request->get_param( 'search' ) ?? '',
			'artist'   => $request->get_param( 'artist' ) ?? '',
			'type'     => $request->get_param( 'type' ) ?? '',
			'year'     => $request->get_param( 'year' ) ?? 0,
			'tag'      => $request->get_param( 'tag' ) ?? '',
			'label'    => $request->get_param( 'label' ) ?? '',
			'format'   => $request->get_param( 'format' ) ?? '',
			'sort'     => $request->get_param( 'sort' ) ?? 'date_desc',
			'page'     => $request->get_param( 'page' ) ?? 1,
			'per_page' => $request->get_param( 'per_page' ) ?? 12,
		);

		$result   = \MDS\ReleaseStudio\Core\CatalogQuery::query( $params );
		$response = new WP_REST_Response( $result, 200 );
		return $response;
	}

	/**
	 * Registers REST API initialization and 3-tier Cache-Control header guardrails.
	 *
	 * @since 0.9.0
	 */
	public static function register_hooks(): void {
		add_action( 'rest_api_init', array( self::class, 'register_rest_routes' ) );
		add_filter( 'rest_post_dispatch', array( self::class, 'apply_cache_headers' ), 10, 3 );
	}

	/**
	 * Applies 3-tier Cache-Control & OpenLiteSpeed tag headers to all `/mds/v1/*` REST responses.
	 *
	 * - Tier 1 (Private/Admin/Sync/Export/Mutation): ALWAYS `no-store, private` + `X-LiteSpeed-Cache-Control: no-cache`.
	 * - Tier 2 (Public read-only `/mds/v1/releases`, `/artists`, `/catalog`): Policy-driven `public, max-age={ttl}` + `X-LiteSpeed-Tag: mds_catalog`.
	 *
	 * @since 2.3.0
	 * @param \WP_HTTP_Response $result  REST response.
	 * @param \WP_REST_Server   $server  REST server instance.
	 * @param WP_REST_Request   $request Current REST request.
	 * @return \WP_HTTP_Response
	 */
	public static function apply_cache_headers( \WP_HTTP_Response $result, \WP_REST_Server $server, WP_REST_Request $request ): \WP_HTTP_Response {
		unset( $server );
		$route = (string) $request->get_route();
		if ( 0 !== strpos( $route, '/mds/v1/' ) ) {
			return $result;
		}

		$public_routes = array( '/mds/v1/releases', '/mds/v1/catalog' );
		$is_public_get = 'GET' === strtoupper( $request->get_method() )
			&& 200 === (int) $result->get_status()
			&& in_array( $route, $public_routes, true )
			&& ! ( function_exists( 'is_user_logged_in' ) && is_user_logged_in() );

		if ( $is_public_get && class_exists( \MDS\ReleaseStudio\Core\CachePolicy::class ) ) {
			$ttl = \MDS\ReleaseStudio\Core\CachePolicy::public_api_ttl();
			if ( $ttl > 0 ) {
				$swr = \MDS\ReleaseStudio\Core\CachePolicy::public_api_swr();
				$cc  = 'public, max-age=' . $ttl . ( $swr > 0 ? ', stale-while-revalidate=' . $swr : '' );
				$result->header( 'Cache-Control', $cc );
				if ( \MDS\ReleaseStudio\Core\CachePolicy::is_litespeed_tags_enabled() ) {
					$result->header( 'X-LiteSpeed-Tag', 'mds_catalog' );
				}
				return $result;
			}
		}

		$result->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, private' );
		$result->header( 'Pragma', 'no-cache' );
		$result->header( 'X-LiteSpeed-Cache-Control', 'no-cache' );
		return $result;
	}

	/**
	 * Registers the plugin's REST API routes.
	 *
	 * @since 0.9.0
	 */
	public static function register_rest_routes(): void {
		register_rest_route(
			'mds/v1',
			'/labels',
			array(
				'methods'             => 'GET',
				'callback'            => array( self::class, 'list_labels_api' ),
				'permission_callback' => static function (): bool {
					return current_user_can( 'edit_posts' );
				},
			)
		);
		register_rest_route(
			'mds/v1',
			'/labels/(?P<id>\d+)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( self::class, 'get_label_api' ),
					'permission_callback' => static function ( \WP_REST_Request $request ): bool {
						$post_id = absint( $request->get_param( 'id' ) );
						return $post_id > 0 && current_user_can( 'edit_post', $post_id );
					},
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( self::class, 'save_label_api' ),
					'permission_callback' => static function ( \WP_REST_Request $request ): bool {
						$post_id = absint( $request->get_param( 'id' ) );
						return $post_id > 0 && current_user_can( 'edit_post', $post_id );
					},
				),
			)
		);
		register_rest_route(
			'mds/v1',
			'/releases',
			array(
				'methods'             => 'GET',
				'callback'            => array( self::class, 'get_releases_api' ),
				'permission_callback' => '__return_true',
				'args'                => array(
					'page'     => array(
						'default'           => 1,
						'sanitize_callback' => static function ( $value ) {
							return is_scalar( $value ) ? absint( $value ) : 0;
						},
						'validate_callback' => static function ( $value ) {
							return is_numeric( $value ) && (int) $value >= 1;
						},
					),
					'per_page' => array(
						'default'           => 100,
						'sanitize_callback' => static function ( $value ) {
							return is_scalar( $value ) ? absint( $value ) : 0;
						},
						'validate_callback' => static function ( $value ) {
							return is_numeric( $value ) && (int) $value >= 1 && (int) $value <= 100;
						},
					),
				),
			)
		);

		register_rest_route(
			'mds/v1',
			'/catalog',
			array(
				'methods'             => 'GET',
				'callback'            => array( self::class, 'get_catalog_api' ),
				'permission_callback' => '__return_true',
			)
		);

		register_rest_route(
			'mds/v1',
			'/artists',
			array(
				'methods'             => 'GET',
				'callback'            => array( self::class, 'search_artists_api' ),
				'permission_callback' => static function () {
					return current_user_can( 'edit_posts' );
				},
				'args'                => array(
					'search' => array(
						'required'          => true,
						'sanitize_callback' => static function ( $value ) {
							return is_scalar( $value ) ? sanitize_text_field( (string) $value ) : '';
						},
						'validate_callback' => static function ( $value ) {
							return is_string( $value ) && '' !== trim( $value );
						},
					),
					'page'   => array(
						'default'           => 1,
						'sanitize_callback' => static function ( $value ) {
							return is_scalar( $value ) ? absint( $value ) : 0;
						},
						'validate_callback' => static function ( $value ) {
							return is_numeric( $value ) && (int) $value >= 1;
						},
					),
				),
			)
		);

		register_rest_route(
			'mds/v1',
			'/releases/(?P<id>\d+)/preview',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'preview_release_api' ),
				'permission_callback' => static function ( \WP_REST_Request $request ): bool {
					return current_user_can( 'edit_post', (int) $request->get_param( 'id' ) );
				},
			)
		);

		register_rest_route(
			'mds/v1',
			'/artists/(?P<id>\d+)/preview',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'preview_artist_api' ),
				'permission_callback' => static function ( \WP_REST_Request $request ): bool {
					return current_user_can( 'edit_post', (int) $request->get_param( 'id' ) );
				},
			)
		);

		register_rest_route(
			'mds/v1',
			'/labels/(?P<id>\d+)/preview',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'preview_label_api' ),
				'permission_callback' => static function ( \WP_REST_Request $request ): bool {
					return current_user_can( 'edit_post', (int) $request->get_param( 'id' ) );
				},
			)
		);

		register_rest_route(
			'mds/v1',
			'/purge-cache',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'purge_cache_api' ),
				'permission_callback' => static function () {
					return current_user_can( 'manage_options' );
				},
			)
		);

		register_rest_route(
			'mds/v1',
			'/network-settings',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'save_network_settings_api' ),
				'permission_callback' =>
					/**
					 * Checks whether the current user can manage network settings.
					 *
					 * @since 0.9.0
					 * @return bool Whether the current user can manage network settings.
					 */
					function () {
						return current_user_can( 'manage_network_options' );
					},
			)
		);

		register_rest_route(
			'mds/v1',
			'/sync-network',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'sync_network_api' ),
				'args'                => array(
					'job_id' => array(
						'sanitize_callback' => static function ( $value ) {
							if ( ! is_string( $value ) ) {
								return new WP_Error( 'mds_invalid_sync_job_id', __( 'The synchronization job ID must be text.', 'mds-release-studio' ), array( 'status' => 400 ) );
							}
							return sanitize_text_field( $value );
						},
						'validate_callback' => static function ( $value ) {
							return is_string( $value );
						},
					),
					'mode'   => array(
						'default'           => 'step',
						'sanitize_callback' => 'sanitize_key',
					),
				),
				'permission_callback' =>
					/**
					 * Checks whether the current user can manage network settings.
					 *
					 * @since 0.9.0
					 * @return bool Whether the current user can manage network settings.
					 */
					function () {
						return current_user_can( 'manage_network_options' );
					},
			)
		);

		register_rest_route(
			'mds/v1',
			'/sync-network/status',
			array(
				'methods'             => 'GET',
				'callback'            => array( self::class, 'sync_network_status_api' ),
				'permission_callback' => static function (): bool {
					return current_user_can( 'manage_network_options' );
				},
			)
		);

		register_rest_route(
			'mds/v1',
			'/artists/(?P<id>\d+)/release-routing',
			array(
				'methods'             => 'POST',
				'callback'            => array( self::class, 'save_artist_release_routing_api' ),
				'permission_callback' => static function ( WP_REST_Request $request ): bool {
					$artist_id = absint( $request->get_param( 'id' ) );
					return $artist_id > 0 && \MDS\ReleaseStudio\Core\Sync::is_hub() && current_user_can( 'edit_post', $artist_id );
				},
			)
		);
	}

	/**
	 * Gets releases through the REST API.
	 *
	 * @since 0.9.0
	 * @param WP_REST_Request $request The REST request.
	 * @return WP_REST_Response The response containing the releases.
	 */
	public static function get_releases_api( WP_REST_Request $request ): WP_REST_Response {
		$page     = $request->get_param( 'page' );
		$per_page = $request->get_param( 'per_page' );
		$query    = new WP_Query(
			array(
				'post_type'      => 'release',
				'post_status'    => 'publish',
				'has_password'   => false,
				'posts_per_page' => min( 100, max( 1, null === $per_page ? 100 : absint( $per_page ) ) ),
				'paged'          => max( 1, null === $page ? 1 : absint( $page ) ),
			)
		);
		$data     = array();

		foreach ( $query->posts as $rel ) {
			$data[] = array(
				'id'    => $rel->ID,
				'title' => $rel->post_title,
				'upc'   => get_post_meta( $rel->ID, 'upc_ean', true ),
			);
		}

		$response = rest_ensure_response( $data );
		$response->header( 'X-WP-Total', (string) $query->found_posts );
		$response->header( 'X-WP-TotalPages', (string) $query->max_num_pages );

		return $response;
	}

	/**
	 * Searches Artists for the Release editor picker.
	 *
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response Paginated Artist matches.
	 */
	public static function search_artists_api( WP_REST_Request $request ): WP_REST_Response {
		$query = new WP_Query(
			array(
				'post_type'      => 'artist',
				'post_status'    => 'any',
				'posts_per_page' => 20,
				'paged'          => max( 1, absint( $request->get_param( 'page' ) ) ),
				'orderby'        => 'title',
				'order'          => 'ASC',
				's'              => trim( sanitize_text_field( $request->get_param( 'search' ) ) ),
				'search_columns' => array( 'post_title' ),
				'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Restricts artist picker to synced artists with UUIDs.
					array(
						'key'     => '_mds_artist_uuid',
						'compare' => 'EXISTS',
					),
				),
			)
		);
		$items = array();

		foreach ( $query->posts as $artist ) {
			$uuid = get_post_meta( $artist->ID, '_mds_artist_uuid', true );
			if ( ! is_string( $uuid ) || '' === $uuid ) {
				continue;
			}
			$items[] = array(
				'uuid'  => $uuid,
				'title' => $artist->post_title,
			);
		}

		return rest_ensure_response(
			array(
				'items' => $items,
				'pages' => (int) $query->max_num_pages,
			)
		);
	}

	/**
	 * Saves plugin settings through the REST API.
	 *
	 * @since 0.9.0
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response|WP_Error The response indicating whether settings were saved.
	 */
	public static function save_settings_api( $request ): WP_REST_Response|WP_Error {
		$params = $request->get_body_params();

		$template_defaults = null;
		if ( isset( $params['mds_rs_template_defaults'] ) ) {
			$raw_tpl = $params['mds_rs_template_defaults'];
			if ( is_string( $raw_tpl ) ) {
				if ( strlen( $raw_tpl ) > 65536 ) {
					return new WP_Error( 'mds_rs_invalid_template_defaults', __( 'The default template settings are invalid.', 'mds-release-studio' ), array( 'status' => 400 ) );
				}
				$raw_tpl = json_decode( wp_unslash( $raw_tpl ), true );
			}
			$valid_tpl = \MDS\ReleaseStudio\Frontend\TemplateDefaults::validate( $raw_tpl );
			if ( is_wp_error( $valid_tpl ) ) {
				return $valid_tpl;
			}
			$template_defaults = $valid_tpl;
		}

		if ( array_key_exists( 'mds_rs_providers', $params ) && ! is_array( $params['mds_rs_providers'] ) ) {
			return new WP_Error( 'mds_rs_invalid_providers', __( 'The streaming providers are invalid.', 'mds-release-studio' ), array( 'status' => 400 ) );
		}

		$cache_settings = null;
		if ( isset( $params['mds_rs_cache_present'] ) || isset( $params['mds_rs_cache_plugins'] ) || isset( $params['mds_rs_cache_purge_on_post_save'] ) ) {
			$existing_cache  = class_exists( 'MDS\ReleaseStudio\Core\Cache' ) ? \MDS\ReleaseStudio\Core\Cache::get_settings() : array( 'plugins' => array() );
			$raw_plugins     = isset( $params['mds_rs_cache_plugins'] ) && is_array( $params['mds_rs_cache_plugins'] )
				? array_merge( $existing_cache['plugins'] ?? array(), wp_unslash( $params['mds_rs_cache_plugins'] ) )
				: ( $existing_cache['plugins'] ?? array() );
			$validated_cache = \MDS\ReleaseStudio\Core\Cache::validate_settings(
				array(
					'safe_mode'                => ! empty( $params['mds_rs_cache_safe_mode'] ),
					'purge_on_post_save'       => ! empty( $params['mds_rs_cache_purge_on_post_save'] ),
					'object_cache_enabled'     => ! empty( $params['mds_rs_cache_object_enabled'] ),
					'public_api_cache_enabled' => ! empty( $params['mds_rs_cache_public_api_enabled'] ),
					'public_api_ttl'           => isset( $params['mds_rs_cache_public_api_ttl'] ) ? (int) $params['mds_rs_cache_public_api_ttl'] : 300,
					'litespeed_tags_enabled'   => ! empty( $params['mds_rs_cache_litespeed_tags'] ),
					'plugins'                  => $raw_plugins,
				)
			);
			if ( is_wp_error( $validated_cache ) ) {
				return $validated_cache;
			}
			$cache_settings = $validated_cache;
		}

		if ( isset( $params['mds_rs_providers'] ) ) {
			$providers = array();
			$names     = isset( $params['mds_rs_providers']['name'] ) ? (array) $params['mds_rs_providers']['name'] : array();
			$icons     = isset( $params['mds_rs_providers']['icon'] ) ? (array) $params['mds_rs_providers']['icon'] : array();
			$colors    = isset( $params['mds_rs_providers']['color'] ) ? (array) $params['mds_rs_providers']['color'] : array();

			$count = count( $names );
			for ( $i = 0; $i < $count; $i++ ) {
				$name = sanitize_text_field( wp_unslash( $names[ $i ] ?? '' ) );
				if ( empty( $name ) ) {
					continue;
				}
				$providers[] = array(
					'name'  => $name,
					'icon'  => sanitize_text_field( wp_unslash( $icons[ $i ] ?? '' ) ),
					'color' => sanitize_text_field( wp_unslash( $colors[ $i ] ?? '' ) ),
				);
			}
			update_option( 'mds_rs_providers', $providers );
			if ( class_exists( \MDS\ReleaseStudio\Core\StreamingProviderTaxonomy::class ) ) {
				\MDS\ReleaseStudio\Core\StreamingProviderTaxonomy::sync_from_settings_providers( $providers );
			}
		}

		if ( isset( $params['mds_rs_fa_support'] ) ) {
			update_option( 'mds_rs_fa_support', \MDS\ReleaseStudio\Frontend\Assets::sanitize_font_awesome_source( wp_unslash( $params['mds_rs_fa_support'] ) ) );
		}

		if ( isset( $params['mds_rs_topology_present'] ) && is_multisite() && \MDS\ReleaseStudio\Core\Sync::is_hub() && current_user_can( 'manage_network_options' ) ) {
			if ( isset( $params['mds_rs_master_blog_id'] ) ) {
				$master_id = absint( $params['mds_rs_master_blog_id'] );
				if ( $master_id > 0 ) {
					update_site_option( 'mds_rs_master_blog_id', $master_id );
				}
			}
			$raw_excluded = isset( $params['mds_rs_excluded_spokes'] ) && is_array( $params['mds_rs_excluded_spokes'] )
				? array_values( array_unique( array_filter( array_map( 'absint', $params['mds_rs_excluded_spokes'] ) ) ) )
				: array();
			update_site_option( 'mds_rs_excluded_spokes', $raw_excluded );
			\MDS\ReleaseStudio\Core\Sync::flush_topology_cache();
		}

		if ( isset( $params['mds_rs_wipe_on_uninstall_present'] ) && \MDS\ReleaseStudio\Core\Sync::is_hub() && ( ! is_multisite() || current_user_can( 'manage_network_options' ) ) ) {
			update_site_option(
				'mds_rs_wipe_on_uninstall',
				! empty( $params['mds_rs_wipe_on_uninstall'] ) ? '1' : '0'
			);
		}

		if ( null !== $template_defaults ) {
			update_option( \MDS\ReleaseStudio\Frontend\TemplateDefaults::OPTION_NAME, $template_defaults, true );
		}

		if ( null !== $cache_settings ) {
			update_option( \MDS\ReleaseStudio\Core\Cache::OPTION_NAME, $cache_settings );
		}

		\MDS\ReleaseStudio\Core\Sync::purge_cache( 'settings' );

		return rest_ensure_response( array( 'success' => true ) );
	}

	/**
	 * Lists canonical Label records for editor pickers.
	 *
	 * @return \WP_REST_Response
	 */
	public static function list_labels_api(): \WP_REST_Response {
		$posts  = get_posts(
			array(
				'post_type'      => 'label',
				'post_status'    => 'publish',
				'posts_per_page' => 200,
				'orderby'        => 'title',
				'order'          => 'ASC',
				'no_found_rows'  => true,
			)
		);
		$labels = array();
		foreach ( $posts as $post ) {
			$labels[] = array(
				'id'   => (int) $post->ID,
				'uuid' => (string) get_post_meta( $post->ID, \MDS\ReleaseStudio\Core\LabelModel::META_UUID, true ),
				'name' => (string) $post->post_title,
				'logo' => (string) get_the_post_thumbnail_url( $post->ID, 'thumbnail' ),
			);
		}
		return new \WP_REST_Response( array( 'labels' => $labels ), 200 );
	}

	/**
	 * Returns canonical identity fields for a Label post.
	 *
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function get_label_api( \WP_REST_Request $request ): \WP_REST_Response|\WP_Error {
		$post_id = absint( $request->get_param( 'id' ) );
		$post    = get_post( $post_id );
		if ( ! $post instanceof \WP_Post || 'label' !== $post->post_type ) {
			return new \WP_Error( 'mds_rs_invalid_label', __( 'Label not found.', 'mds-release-studio' ), array( 'status' => 404 ) );
		}

		$label_ipi = trim( (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IPI, true ) );
		if ( '' === $label_ipi ) {
			$legacy_pub_ipi = preg_replace( '/[^0-9]/', '', (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_PUBLISHER_IPI, true ) ) ?? '';
			if ( '' !== $legacy_pub_ipi ) {
				$label_ipi = $legacy_pub_ipi;
				update_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IPI, $label_ipi );
			}
		}

		return new \WP_REST_Response(
			array(
				'id'                  => $post_id,
				'title'               => (string) $post->post_title,
				'uuid'                => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_UUID, true ),
				'is_agency'           => '1' === (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IS_AGENCY, true ),
				'is_label'            => '1' === (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IS_LABEL, true ),
				'parent_agency'       => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_PARENT_AGENCY, true ),
				'parent_label'        => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_PARENT_LABEL, true ),
				'sort_name'           => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_SORT_NAME, true ),
				'disambiguation'      => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_DISAMBIGUATION, true ),
				'type'                => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_TYPE, true ),
				'area'                => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_AREA, true ),
				'founded'             => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_FOUNDED, true ),
				'ended'               => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_ENDED, true ),
				'homepage'            => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_HOMEPAGE, true ),
				'label_code'          => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_LC, true ),
				'isni'                => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_ISNI, true ),
				'ipi'                 => $label_ipi,
				'mbid'                => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_MBID, true ),
				'dpid'                => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_DPID, true ),
				'catalog_prefix'      => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_CATALOG_PREFIX, true ),
				'isrc_country'        => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_ISRC_COUNTRY, true ),
				'isrc_registrant'     => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_ISRC_REGISTRANT, true ),
				'default_distributor' => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_DEFAULT_DISTRIBUTOR, true ),
				'default_pro'         => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_DEFAULT_PRO, true ),
				'publisher_name'      => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_PUBLISHER_NAME, true ),
				'publisher_ipi'       => $label_ipi,
				'contact_email'       => (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_CONTACT_EMAIL, true ),
				'permalink'           => (string) get_permalink( $post_id ),
				'artists'             => self::get_label_roster_artists( $post_id ),
				'releases'            => self::get_label_catalog_releases( $post_id, (string) $post->post_title ),
			),
			200
		);
	}

	/**
	 * Lists Artists linked to a Label post.
	 *
	 * @param int $label_id Label post ID.
	 * @return array<int, array<string, mixed>>
	 */
	private static function get_label_roster_artists( int $label_id ): array {
		$uuid = (string) get_post_meta( $label_id, \MDS\ReleaseStudio\Core\LabelModel::META_UUID, true );
		if ( '' === $uuid ) {
			return array();
		}
		$posts = get_posts(
			array(
				'post_type'      => 'artist',
				'post_status'    => array( 'publish', 'draft', 'pending', 'future', 'private' ),
				'posts_per_page' => 100,
				'orderby'        => 'title',
				'order'          => 'ASC',
				'meta_query'     => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Label roster query bounded to 200.
					array(
						'key'   => \MDS\ReleaseStudio\Core\LabelModel::META_ARTIST_LABEL,
						'value' => $uuid,
					),
				),
			)
		);
		$rows  = array();
		foreach ( $posts as $artist ) {
			if ( ! $artist instanceof \WP_Post ) {
				continue;
			}
			$rows[] = array(
				'id'       => $artist->ID,
				'title'    => (string) $artist->post_title,
				'status'   => (string) $artist->post_status,
				'edit_url' => (string) get_edit_post_link( $artist->ID, 'raw' ),
			);
		}
		return $rows;
	}

	/**
	 * Lists Releases owned by a Label post.
	 *
	 * @param int    $label_id    Label post ID.
	 * @param string $label_title Label post title for legacy record_label fallback.
	 * @return array<int, array<string, mixed>>
	 */
	private static function get_label_catalog_releases( int $label_id, string $label_title ): array {
		$uuid       = (string) get_post_meta( $label_id, \MDS\ReleaseStudio\Core\LabelModel::META_UUID, true );
		$meta_query = array( 'relation' => 'OR' );
		if ( '' !== $uuid ) {
			$meta_query[] = array(
				'key'   => \MDS\ReleaseStudio\Core\LabelModel::META_RELEASE_LABEL,
				'value' => $uuid,
			);
		}
		if ( '' !== $label_title ) {
			$meta_query[] = array(
				'key'   => \MDS\ReleaseStudio\Core\LabelModel::LEGACY_RECORD_LABEL,
				'value' => $label_title,
			);
		}
		if ( count( $meta_query ) <= 1 ) {
			return array();
		}
		$posts = get_posts(
			array(
				'post_type'      => 'release',
				'post_status'    => array( 'publish', 'draft', 'pending', 'future', 'private' ),
				'posts_per_page' => 100,
				'orderby'        => 'date',
				'order'          => 'DESC',
				'meta_query'     => $meta_query, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query -- Label catalog query bounded to 200.
			)
		);
		$rows  = array();
		foreach ( $posts as $rel ) {
			if ( ! $rel instanceof \WP_Post ) {
				continue;
			}
			$rows[] = array(
				'id'           => $rel->ID,
				'title'        => (string) $rel->post_title,
				'status'       => (string) $rel->post_status,
				'upc'          => (string) get_post_meta( $rel->ID, 'upc_ean', true ),
				'release_date' => substr( (string) $rel->post_date, 0, 10 ),
				'edit_url'     => (string) get_edit_post_link( $rel->ID, 'raw' ),
			);
		}
		return $rows;
	}

	/**
	 * Saves canonical identity fields for a Label post.
	 *
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public static function save_label_api( \WP_REST_Request $request ): \WP_REST_Response|\WP_Error {
		$post_id = absint( $request->get_param( 'id' ) );
		$post    = get_post( $post_id );
		if ( ! $post instanceof \WP_Post || 'label' !== $post->post_type ) {
			return new \WP_Error( 'mds_rs_invalid_label', __( 'Label not found.', 'mds-release-studio' ), array( 'status' => 404 ) );
		}
		if ( ! \MDS\ReleaseStudio\Core\Sync::is_hub() ) {
			return new \WP_Error( 'mds_rs_readonly_spoke', __( 'Labels are managed on the hub site.', 'mds-release-studio' ), array( 'status' => 403 ) );
		}

		$data = $request->get_json_params();
		if ( ! is_array( $data ) ) {
			$data = $request->get_body_params();
		}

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
			if ( array_key_exists( $field, $data ) ) {
				$val = 'ipi' === $field
					? ( preg_replace( '/[^0-9]/', '', sanitize_text_field( (string) $data[ $field ] ) ) ?? '' )
					: sanitize_text_field( (string) $data[ $field ] );
				update_post_meta( $post_id, $meta_key, $val );
			}
		}
		if ( ! array_key_exists( 'ipi', $data ) && array_key_exists( 'publisher_ipi', $data ) ) {
			$val = preg_replace( '/[^0-9]/', '', sanitize_text_field( (string) $data['publisher_ipi'] ) ) ?? '';
			update_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IPI, $val );
		}
		delete_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_PUBLISHER_IPI );

		update_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IS_AGENCY, ! empty( $data['is_agency'] ) ? '1' : '0' );
		update_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_IS_LABEL, ! empty( $data['is_label'] ) ? '1' : ( ! empty( $data['is_agency'] ) ? '0' : '1' ) );
		update_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_PARENT_AGENCY, sanitize_text_field( (string) ( $data['parent_agency'] ?? '' ) ) );
		update_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_PARENT_LABEL, sanitize_text_field( (string) ( $data['parent_label'] ?? '' ) ) );

		\MDS\ReleaseStudio\Core\LabelModel::ensure_label_identity( $post_id, $post );
		\MDS\ReleaseStudio\Core\Sync::broadcast_to_spokes( $post_id, 'label' );

		return self::get_label_api( $request );
	}

	/**
	 * Renders a non-destructive live preview of a Release using unsaved editor values.
	 *
	 * @since 1.1.0
	 * @param \WP_REST_Request $request The REST request carrying unsaved draft fields.
	 * @return \WP_REST_Response|\WP_Error Rendered preview HTML, stylesheet URLs, and routing notice.
	 */
	public static function preview_release_api( \WP_REST_Request $request ): \WP_REST_Response|\WP_Error {
		$post_id = absint( $request->get_param( 'id' ) );
		$post    = get_post( $post_id );
		if ( ! $post instanceof \WP_Post || 'release' !== $post->post_type ) {
			return new \WP_Error( 'mds_rs_invalid_release', __( 'Release not found.', 'mds-release-studio' ), array( 'status' => 404 ) );
		}

		$data = $request->get_json_params();
		if ( ! is_array( $data ) ) {
			$data = $request->get_body_params();
		}

		$title        = isset( $data['title'] ) && is_string( $data['title'] ) ? sanitize_text_field( $data['title'] ) : $post->post_title;
		$raw_content  = isset( $data['content'] ) && is_string( $data['content'] ) ? wp_kses_post( $data['content'] ) : $post->post_content;
		$thumbnail_id = isset( $data['thumbnail_id'] ) ? absint( $data['thumbnail_id'] ) : (int) get_post_thumbnail_id( $post_id );

		// Build in-memory meta overrides without modifying the database.
		$meta_overrides = array();
		if ( array_key_exists( 'upc_ean', $data ) ) {
			$meta_overrides['upc_ean'] = sanitize_text_field( (string) $data['upc_ean'] );
		}
		if ( array_key_exists( 'artist_id', $data ) ) {
			$meta_overrides['artist_id'] = sanitize_text_field( (string) $data['artist_id'] );
		}
		if ( array_key_exists( 'record_label', $data ) ) {
			$meta_overrides['record_label'] = sanitize_text_field( (string) $data['record_label'] );
		}
		if ( array_key_exists( 'distributor', $data ) ) {
			$meta_overrides['distributor'] = sanitize_text_field( (string) $data['distributor'] );
		}
		if ( array_key_exists( 'audio_preview_url', $data ) ) {
			$meta_overrides['audio_preview_url'] = esc_url_raw( (string) $data['audio_preview_url'] );
		}
		if ( array_key_exists( 'buy_now_mode', $data ) ) {
			$mode                           = sanitize_key( (string) $data['buy_now_mode'] );
			$meta_overrides['buy_now_mode'] = in_array( $mode, array( 'direct', 'picker' ), true ) ? $mode : '';
		}
		if ( array_key_exists( 'release_routing_mode', $data ) ) {
			$meta_overrides['release_routing_mode'] = \MDS\ReleaseStudio\Frontend\ArtistRouting::sanitize_release_mode( $data['release_routing_mode'] );
		}
		if ( array_key_exists( 'release_routing_url', $data ) ) {
			$meta_overrides['release_routing_url'] = esc_url_raw( (string) $data['release_routing_url'] );
		}
		if ( isset( $data['streaming_links'] ) && is_array( $data['streaming_links'] ) ) {
			$clean_streaming = array();
			foreach ( $data['streaming_links'] as $row ) {
				if ( ! is_array( $row ) ) {
					continue;
				}
				$prov = sanitize_text_field( (string) ( $row['provider'] ?? '' ) );
				$url  = esc_url_raw( (string) ( $row['url'] ?? '' ) );
				if ( '' !== $prov && '' !== $url ) {
					$clean_streaming[ $prov ] = $url;
				}
			}
			$meta_overrides['streaming_links'] = wp_json_encode( $clean_streaming );
		}
		if ( isset( $data['buy_now_links'] ) && is_array( $data['buy_now_links'] ) ) {
			$clean_buy = array();
			$primary   = '';
			foreach ( $data['buy_now_links'] as $row ) {
				if ( ! is_array( $row ) ) {
					continue;
				}
				$url = esc_url_raw( (string) ( $row['url'] ?? '' ) );
				if ( '' === $url ) {
					continue;
				}
				$is_primary  = ! empty( $row['primary'] );
				$clean_buy[] = array(
					'format'  => sanitize_key( (string) ( $row['format'] ?? '' ) ),
					'store'   => sanitize_text_field( (string) ( $row['store'] ?? '' ) ),
					'url'     => $url,
					'primary' => $is_primary,
				);
				if ( $is_primary && '' === $primary ) {
					$primary = $url;
				}
			}
			if ( '' === $primary && ! empty( $clean_buy[0]['url'] ) ) {
				$primary                 = $clean_buy[0]['url'];
				$clean_buy[0]['primary'] = true;
			}
			$meta_overrides['buy_now_links'] = wp_json_encode( $clean_buy );
			$meta_overrides['buy_now_link']  = $primary;
		}

		$draft_type_id = isset( $data['release_type'] ) ? absint( $data['release_type'] ) : 0;

		$meta_filter = static function ( $value, $object_id, $meta_key, $single ) use ( $post_id, $meta_overrides ) {
			if ( (int) $object_id !== $post_id || ! is_string( $meta_key ) || ! array_key_exists( $meta_key, $meta_overrides ) ) {
				return $value;
			}
			return $single ? $meta_overrides[ $meta_key ] : array( $meta_overrides[ $meta_key ] );
		};

		$terms_filter = static function ( $terms, $object_id, $taxonomy ) use ( $post_id, $draft_type_id ) {
			if ( (int) $object_id === $post_id && 'release_type' === $taxonomy && $draft_type_id > 0 ) {
				$term = get_term( $draft_type_id, 'release_type' );
				if ( $term instanceof \WP_Term ) {
					return array( $term );
				}
			}
			return $terms;
		};

		add_filter( 'get_post_metadata', $meta_filter, 99, 4 );
		add_filter( 'get_the_terms', $terms_filter, 99, 3 );

		try {
			$tpl          = \MDS\ReleaseStudio\Frontend\TemplateDefaults::get( 'release' );
			$redirect_url = \MDS\ReleaseStudio\Frontend\ArtistRouting::resolve_release_redirect( $post_id );
			$image_html   = '';
			if ( ! empty( $tpl['show_image'] ) && $thumbnail_id > 0 ) {
				$image_html = (string) wp_get_attachment_image(
					$thumbnail_id,
					'large',
					false,
					array( 'class' => 'mds-release-fallback__image' )
				);
			}

			$meta_html = ! empty( $tpl['show_meta'] ) ? render_block(
				array(
					'blockName'    => 'mds-rs/release-meta',
					'attrs'        => array( 'releaseId' => $post_id ),
					'innerBlocks'  => array(),
					'innerHTML'    => '',
					'innerContent' => array(),
				)
			) : '';

			$player_html = ! empty( $tpl['show_player'] ) ? render_block(
				array(
					'blockName'    => 'mds-rs/release-player',
					'attrs'        => array( 'releaseId' => $post_id ),
					'innerBlocks'  => array(),
					'innerHTML'    => '',
					'innerContent' => array(),
				)
			) : '';
			if ( '' === trim( $player_html ) && ! empty( $tpl['show_player'] ) ) {
				$audio_url = esc_url( (string) get_post_meta( $post_id, 'audio_preview_url', true ) );
				if ( '' !== $audio_url ) {
					$player_html = sprintf( '<audio class="mds-release-audio" controls preload="metadata" src="%s"></audio>', $audio_url );
				}
			}

			$links_html = ! empty( $tpl['show_links'] ) ? render_block(
				array(
					'blockName'    => 'mds-rs/release-links',
					'attrs'        => array( 'releaseId' => $post_id ),
					'innerBlocks'  => array(),
					'innerHTML'    => '',
					'innerContent' => array(),
				)
			) : '';

			$rendered = \MDS\ReleaseStudio\Core\TemplateLoader::render(
				'templates/release-fallback.php',
				array(
					'content'         => wpautop( $raw_content ),
					'image'           => $image_html,
					'layout'          => (string) ( $tpl['layout'] ?? 'split' ),
					'image_position'  => (string) ( $tpl['image_position'] ?? 'left' ),
					'sticky_image'    => ! empty( $tpl['sticky_image'] ),
					'mobile_order'    => (string) ( $tpl['mobile_order'] ?? 'image_first' ),
					'component_order' => \MDS\ReleaseStudio\Frontend\TemplateDefaults::normalize_release_component_order( $tpl['component_order'] ?? null ),
					'style'           => \MDS\ReleaseStudio\Frontend\TemplateDefaults::get_release_style_attribute(),
					'meta_html'       => $meta_html,
					'player_html'     => $player_html,
					'links_html'      => $links_html,
				)
			);
		} finally {
			remove_filter( 'get_post_metadata', $meta_filter, 99 );
			remove_filter( 'get_the_terms', $terms_filter, 99 );
		}

		$asset_ver = static function ( string $rel ): string {
			$path = MDS_RS_PATH . $rel;
			return file_exists( $path ) ? (string) filemtime( $path ) : MDS_RS_VERSION;
		};
		$css_urls  = array(
			includes_url( 'css/dashicons.min.css' ),
			MDS_RS_URL . 'css/release-fallback.css?ver=' . $asset_ver( 'css/release-fallback.css' ),
			MDS_RS_URL . 'css/release-meta.css?ver=' . $asset_ver( 'css/release-meta.css' ),
			MDS_RS_URL . 'css/release-links.css?ver=' . $asset_ver( 'css/release-links.css' ),
		);
		if ( file_exists( MDS_RS_PATH . 'css/release-player.css' ) ) {
			$css_urls[] = MDS_RS_URL . 'css/release-player.css?ver=' . $asset_ver( 'css/release-player.css' );
		}
		if ( class_exists( '\MDS\SuiteSdk\SuiteSdkLoader' ) ) {
			$sdk_presentation_css = \MDS\SuiteSdk\SuiteSdkLoader::asset_url( 'assets/presentation/release-components.css' );
			if ( '' !== $sdk_presentation_css ) {
				$css_urls[] = $sdk_presentation_css . '?ver=' . rawurlencode( (string) \MDS\SuiteSdk\SuiteSdkLoader::active_version() );
			}
		}
		if ( 'none' !== \MDS\ReleaseStudio\Frontend\Assets::resolve_font_awesome_source() ) {
			$css_urls[] = (string) apply_filters( 'mds_rs_font_awesome_cdn_url', \MDS\ReleaseStudio\Frontend\Assets::FA_CDN_URL );
		}

		$routing_notice = '';
		if ( '' !== $redirect_url ) {
			$routing_notice = sprintf(
				/* translators: %s: Active redirect URL. */
				__( 'Page Routing active: visitors will be redirected (302) to %s instead of seeing this default layout.', 'mds-release-studio' ),
				$redirect_url
			);
		}

		return rest_ensure_response(
			array(
				'title'            => $title,
				'html'             => $rendered,
				'css_urls'         => $css_urls,
				'buy_now_modal_js' => MDS_RS_URL . 'js/buy-now-modal.js?ver=' . $asset_ver( 'js/buy-now-modal.js' ),
				'routing_notice'   => $routing_notice,
			)
		);
	}

	/**
	 * Renders a non-destructive live preview of an Artist using unsaved editor values.
	 *
	 * @since 1.1.0
	 * @param \WP_REST_Request $request The REST request carrying unsaved draft fields.
	 * @return \WP_REST_Response|\WP_Error Rendered preview HTML, stylesheet URLs, and routing notice.
	 */
	public static function preview_artist_api( \WP_REST_Request $request ): \WP_REST_Response|\WP_Error {
		$post_id = absint( $request->get_param( 'id' ) );
		$post    = get_post( $post_id );
		if ( ! $post instanceof \WP_Post || 'artist' !== $post->post_type ) {
			return new \WP_Error( 'mds_rs_invalid_artist', __( 'Artist not found.', 'mds-release-studio' ), array( 'status' => 404 ) );
		}

		$data = $request->get_json_params();
		if ( ! is_array( $data ) ) {
			$data = $request->get_body_params();
		}

		$title            = isset( $data['title'] ) && is_string( $data['title'] ) ? sanitize_text_field( $data['title'] ) : $post->post_title;
		$raw_content      = isset( $data['content'] ) && is_string( $data['content'] ) ? wp_kses_post( $data['content'] ) : $post->post_content;
		$thumbnail_id     = isset( $data['thumbnail_id'] ) ? absint( $data['thumbnail_id'] ) : (int) get_post_thumbnail_id( $post_id );
		$contact_html     = isset( $data['artist_contact'] ) && is_string( $data['artist_contact'] )
			? wp_kses_post( $data['artist_contact'] )
			: (string) get_post_meta( $post_id, 'artist_contact', true );
		$homepage_url     = isset( $data['artist_homepage_url'] ) && is_string( $data['artist_homepage_url'] )
			? esc_url_raw( $data['artist_homepage_url'] )
			: (string) get_post_meta( $post_id, 'artist_homepage_url', true );
		$homepage_routing = array_key_exists( 'artist_homepage_routing', $data )
			? ! empty( $data['artist_homepage_routing'] )
			: '1' === (string) get_post_meta( $post_id, 'artist_homepage_routing', true );

		$tpl          = \MDS\ReleaseStudio\Frontend\TemplateDefaults::get( 'artist' );
		$show_image   = ! empty( $tpl['show_portrait'] );
		$show_discog  = ! empty( $tpl['show_discography'] );
		$show_contact = ! empty( $tpl['show_contact'] );

		$image_html = ( $show_image && $thumbnail_id > 0 )
			? (string) wp_get_attachment_image( $thumbnail_id, 'large', false, array( 'class' => 'mds-artist-fallback__image' ) )
			: '';

		$discography_html = $show_discog ? render_block(
			array(
				'blockName'    => 'mds-rs/artist-discography',
				'attrs'        => array( 'artistId' => $post_id ),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		) : '';

		$rendered = \MDS\ReleaseStudio\Core\TemplateLoader::render(
			'templates/artist-fallback.php',
			array(
				'content'             => wpautop( $raw_content ),
				'image'               => $image_html,
				'discography'         => $discography_html,
				'discography_heading' => (string) ( $tpl['discography_heading'] ?? '' ),
				'contact'             => $show_contact ? $contact_html : '',
				'contact_heading'     => (string) ( $tpl['contact_heading'] ?? __( 'Contact Information', 'mds-release-studio' ) ),
				'layout'              => (string) ( $tpl['layout'] ?? 'stacked' ),
				'section_order'       => (string) ( $tpl['section_order'] ?? 'discography_first' ),
				'style'               => \MDS\ReleaseStudio\Frontend\TemplateDefaults::get_artist_style_attribute(),
			)
		);

		$css_urls = array(
			includes_url( 'css/dashicons.min.css' ),
			MDS_RS_URL . 'css/artist-fallback.css?ver=' . filemtime( MDS_RS_PATH . 'css/artist-fallback.css' ),
			MDS_RS_URL . 'blocks/artist-discography/style.css?ver=' . filemtime( MDS_RS_PATH . 'blocks/artist-discography/style.css' ),
		);

		$routing_notice = '';
		if ( $homepage_routing && \MDS\ReleaseStudio\Frontend\ArtistRouting::valid_url( $homepage_url, $post_id ) ) {
			$routing_notice = sprintf(
				/* translators: %s: Active artist homepage redirect URL. */
				__( 'Homepage Redirect active: visitors will be redirected (302) to %s instead of seeing this default profile.', 'mds-release-studio' ),
				$homepage_url
			);
		}

		return rest_ensure_response(
			array(
				'title'          => $title,
				'html'           => $rendered,
				'css_urls'       => $css_urls,
				'routing_notice' => $routing_notice,
			)
		);
	}

	/**
	 * Renders a live frontend preview for a Label CPT using unsaved editor values.
	 *
	 * @param \WP_REST_Request $request REST request containing Label ID and optional draft fields.
	 * @return \WP_REST_Response|\WP_Error Rendered preview HTML and stylesheet URLs.
	 */
	public static function preview_label_api( \WP_REST_Request $request ): \WP_REST_Response|\WP_Error {
		$post_id = absint( $request->get_param( 'id' ) );
		$post    = get_post( $post_id );
		if ( ! $post instanceof \WP_Post || 'label' !== $post->post_type ) {
			return new \WP_Error( 'mds_rs_invalid_label', __( 'Label not found.', 'mds-release-studio' ), array( 'status' => 404 ) );
		}

		$data = $request->get_json_params();
		if ( ! is_array( $data ) ) {
			$data = $request->get_body_params();
		}

		$title        = isset( $data['title'] ) && is_string( $data['title'] ) ? sanitize_text_field( $data['title'] ) : $post->post_title;
		$raw_content  = isset( $data['content'] ) && is_string( $data['content'] ) ? wp_kses_post( $data['content'] ) : $post->post_content;
		$thumbnail_id = isset( $data['thumbnail_id'] ) ? absint( $data['thumbnail_id'] ) : (int) get_post_thumbnail_id( $post_id );
		$identity     = is_array( $data['identity'] ?? null ) ? $data['identity'] : array();
		$area         = isset( $identity['area'] ) ? sanitize_text_field( (string) $identity['area'] ) : '';
		$homepage     = isset( $identity['homepage'] ) ? esc_url_raw( (string) $identity['homepage'] ) : '';
		$type         = isset( $identity['type'] ) ? sanitize_text_field( (string) $identity['type'] ) : '';

		$image_html = $thumbnail_id > 0
			? (string) wp_get_attachment_image( $thumbnail_id, 'large', false, array( 'class' => 'mds-artist-fallback__image' ) )
			: '';

		$meta_bits = array();
		if ( '' !== $type ) {
			$meta_bits[] = esc_html( ucwords( str_replace( '_', ' ', $type ) ) );
		}
		if ( '' !== $area ) {
			$meta_bits[] = esc_html( $area );
		}
		if ( '' !== $homepage ) {
			$meta_bits[] = '<a href="' . esc_url( $homepage ) . '" target="_blank" rel="noopener noreferrer">' . esc_html( $homepage ) . '</a>';
		}

		$rendered = '<div class="mds-artist-fallback mds-label-preview">'
			. ( '' !== $image_html ? '<div class="mds-artist-fallback__media">' . $image_html . '</div>' : '' )
			. ( ! empty( $meta_bits ) ? '<p class="mds-label-preview__meta">' . implode( ' · ', $meta_bits ) . '</p>' : '' )
			. '<div class="mds-artist-fallback__bio">' . wpautop( $raw_content ) . '</div>'
			. '</div>';

		$css_urls = array(
			includes_url( 'css/dashicons.min.css' ),
			MDS_RS_URL . 'css/artist-fallback.css?ver=' . filemtime( MDS_RS_PATH . 'css/artist-fallback.css' ),
		);

		return rest_ensure_response(
			array(
				'title'          => $title,
				'html'           => $rendered,
				'css_urls'       => $css_urls,
				'routing_notice' => '',
			)
		);
	}

	/**
	 * Immediately executes the configured cache purge strategy for testing/manual clearing.
	 *
	 * @since 1.1.0
	 *
	 * @param WP_REST_Request|null $request Optional REST request.
	 * @return WP_REST_Response
	 */
	public static function purge_cache_api( ?WP_REST_Request $request = null ): WP_REST_Response {
		$mode = $request ? sanitize_key( (string) $request->get_param( 'mode' ) ) : 'all';

		if ( 'object' === $mode ) {
			\MDS\ReleaseStudio\Core\Cache::flush_object_cache();
			return rest_ensure_response(
				array(
					'success' => true,
					'purged'  => array( 'MDS Object Cache' ),
					'skipped' => array(),
					'message' => __( 'MDS Object Cache salt rotated — all MDS object-cache entries invalidated.', 'mds-release-studio' ),
				)
			);
		}

		if ( 'reset' === $mode ) {
			\MDS\ReleaseStudio\Core\Cache::reset_settings();
			return rest_ensure_response(
				array(
					'success' => true,
					'purged'  => array(),
					'skipped' => array(),
					'message' => __( 'MDS cache settings reset to defaults. Reloading…', 'mds-release-studio' ),
				)
			);
		}

		$result = \MDS\ReleaseStudio\Core\Cache::purge(
			'manual',
			array(
				'immediate' => true,
				'force'     => true,
				'scope'     => 'all',
			)
		);

		if ( ! empty( $result['purged'] ) ) {
			$message = sprintf(
				/* translators: %s: Comma-separated list of purged cache plugins. */
				__( 'Cache purged: %s.', 'mds-release-studio' ),
				implode( ', ', $result['purged'] )
			);
		} else {
			$message = __( 'No active cache plugin was purged (none detected or all set to Disabled).', 'mds-release-studio' );
		}

		return rest_ensure_response(
			array(
				'success' => true,
				'purged'  => $result['purged'],
				'skipped' => $result['skipped'],
				'message' => $message,
			)
		);
	}

	/**
	 * Saves network settings through the REST API.
	 *
	 * @since 0.9.0
	 * @param WP_REST_Request $request The request.
	 * @return WP_REST_Response The response indicating whether network settings were saved.
	 */
	public static function save_network_settings_api( $request ): WP_REST_Response {
		$params        = $request->get_body_params();
		$master_hub_id = isset( $params['mds_rs_master_blog_id'] )
			? absint( $params['mds_rs_master_blog_id'] )
			: (int) get_site_option( 'mds_rs_master_blog_id', get_main_site_id() );

		if ( isset( $params['mds_rs_master_blog_id'] ) ) {
			update_site_option( 'mds_rs_master_blog_id', $master_hub_id );
		}

		$raw_spokes = $params['mds_rs_spoke_sites'] ?? ( $params['spoke_sites'] ?? null );
		if ( is_array( $raw_spokes ) ) {
			$spoke_ids = array_values(
				array_diff(
					array_unique( array_filter( array_map( 'absint', $raw_spokes ) ) ),
					array( $master_hub_id )
				)
			);
			update_site_option( 'mds_rs_spoke_sites', $spoke_ids );
			delete_site_option( 'spoke_sites' );
		}

		if ( isset( $params['mds_rs_wipe_on_uninstall'] ) ) {
			update_site_option( 'mds_rs_wipe_on_uninstall', '1' );
		} else {
			update_site_option( 'mds_rs_wipe_on_uninstall', '0' );
		}

		return rest_ensure_response( array( 'success' => true ) );
	}

	/**
	 * Synchronizes release and artist data across the network (interactive step or background queue).
	 *
	 * @since 0.9.0
	 * @param WP_REST_Request $request The REST request.
	 * @return WP_REST_Response|WP_Error The response or error from the network sync.
	 */
	public static function sync_network_api( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$job_id = $request->get_param( 'job_id' );
		$clean  = is_string( $job_id ) ? sanitize_text_field( $job_id ) : '';
		$mode   = sanitize_key( (string) ( $request->get_param( 'mode' ) ?? 'step' ) );

		if ( 'async' === $mode ) {
			$queued = \MDS\ReleaseStudio\Core\Sync\SyncQueue::enqueue( $clean );
			return rest_ensure_response(
				array_merge(
					\MDS\ReleaseStudio\Core\Sync::get_network_sync_status(),
					$queued
				)
			);
		}

		$result = \MDS\ReleaseStudio\Core\Sync::run_network_sync_batch( $clean );
		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return rest_ensure_response( $result );
	}

	/**
	 * Returns current network synchronization progress for background UI polling.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response Current sync status.
	 */
	public static function sync_network_status_api(): WP_REST_Response {
		return rest_ensure_response( \MDS\ReleaseStudio\Core\Sync::get_network_sync_status() );
	}

	/**
	 * Saves the Artist-level default release routing policy and per-release routing overrides,
	 * then batch-broadcasts changed records to configured spoke sites.
	 *
	 * @since 1.1.0
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response|WP_Error Updated destination previews or an error.
	 */
	public static function save_artist_release_routing_api( WP_REST_Request $request ): WP_REST_Response|WP_Error {
		$artist_id = absint( $request->get_param( 'id' ) );
		$artist    = get_post( $artist_id );
		if ( ! $artist instanceof WP_Post || 'artist' !== $artist->post_type ) {
			return new WP_Error( 'mds_artist_not_found', __( 'Artist not found.', 'mds-release-studio' ), array( 'status' => 404 ) );
		}

		$artist_uuid = (string) get_post_meta( $artist_id, '_mds_artist_uuid', true );
		$json_body   = $request->get_json_params();
		$payload     = is_array( $json_body ) && ! empty( $json_body ) ? $json_body : $request->get_body_params();

		$sync_items = array();

		if ( isset( $payload['artist_releases_routing_mode'] ) ) {
			$artist_mode = \MDS\ReleaseStudio\Frontend\ArtistRouting::sanitize_artist_release_mode( $payload['artist_releases_routing_mode'] );
			update_post_meta( $artist_id, 'artist_releases_routing_mode', $artist_mode );
			$sync_items[] = array(
				'id'        => $artist_id,
				'post_type' => 'artist',
			);
		}

		if ( isset( $payload['artist_homepage_url'] ) && is_string( $payload['artist_homepage_url'] ) ) {
			update_post_meta( $artist_id, 'artist_homepage_url', esc_url_raw( trim( $payload['artist_homepage_url'] ) ) );
		}

		$submitted_releases = isset( $payload['releases'] ) && is_array( $payload['releases'] ) ? $payload['releases'] : array();
		$updated_releases   = 0;
		$previews           = array();

		foreach ( $submitted_releases as $row ) {
			if ( ! is_array( $row ) || empty( $row['id'] ) ) {
				continue;
			}
			$release_id = absint( $row['id'] );
			$release    = get_post( $release_id );
			if ( ! $release instanceof WP_Post || 'release' !== $release->post_type || ! current_user_can( 'edit_post', $release_id ) ) {
				continue;
			}
			// Verify the release belongs to this Artist.
			if ( '' !== $artist_uuid && (string) get_post_meta( $release_id, 'artist_id', true ) !== $artist_uuid ) {
				continue;
			}

			$mode       = \MDS\ReleaseStudio\Frontend\ArtistRouting::sanitize_release_mode( $row['mode'] ?? 'inherit' );
			$custom_url = isset( $row['custom_url'] ) && is_string( $row['custom_url'] ) ? esc_url_raw( trim( $row['custom_url'] ) ) : '';

			if ( 'inherit' === $mode ) {
				delete_post_meta( $release_id, 'release_routing_mode' );
				delete_post_meta( $release_id, 'release_routing_url' );
			} else {
				update_post_meta( $release_id, 'release_routing_mode', $mode );
				if ( 'custom_url' === $mode && '' !== $custom_url ) {
					update_post_meta( $release_id, 'release_routing_url', $custom_url );
				} else {
					delete_post_meta( $release_id, 'release_routing_url' );
				}
			}

			$sync_items[] = array(
				'id'        => $release_id,
				'post_type' => 'release',
			);
			++$updated_releases;
			$previews[ (string) $release_id ] = \MDS\ReleaseStudio\Frontend\ArtistRouting::describe_release_destination( $release_id, $artist_id );
		}

		$sync_errors = array();
		if ( $sync_items ) {
			$sync_results = \MDS\ReleaseStudio\Core\Sync::broadcast_batch_to_spokes( $sync_items );
			foreach ( $sync_results as $item_key => $item_result ) {
				if ( is_wp_error( $item_result ) ) {
					$sync_errors[] = $item_key . ': ' . $item_result->get_error_message();
				}
			}
		}

		\MDS\ReleaseStudio\Core\Sync::purge_cache();

		return rest_ensure_response(
			array(
				'success'          => empty( $sync_errors ),
				'updated_releases' => $updated_releases,
				'previews'         => $previews,
				'errors'           => $sync_errors,
				'message'          => empty( $sync_errors )
					? sprintf(
						/* translators: %d: Number of updated releases. */
						__( 'Routing saved and synchronized (%d releases).', 'mds-release-studio' ),
						$updated_releases
					)
					: __( 'Routing saved, but some spoke synchronizations reported errors.', 'mds-release-studio' ),
			)
		);
	}
}
