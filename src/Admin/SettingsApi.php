<?php
/**
 * 100% AJAX/REST Settings API for Release Studio Core (v3.0).
 *
 * Manages ONLY Release Studio Core settings:
 * - General (`global_redirect`, `default_sort`, `fa_source`, `wipe_on_uninstall`, `archive_page_id`, `artist_routing`, `tdm_reservation`, `ai_crawler_policy`, `tdm_policy_url`)
 *
 * External platform and domain settings remain owned by their providers. Extensions
 * inject neutral Settings tabs through `window.MdsExtensionRegistry`.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     3.0.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Admin;

use MDS\AdminUi\AdminUiLoader;
use MDS\ReleaseStudio\Core\BrandIcon;
use MDS\ReleaseStudio\Frontend\Assets;
use MDS\ReleaseStudio\Frontend\TemplateDefaults;
use MDS\SuiteSdk\Admin\AdminBootState;
use WP_REST_Request;
use WP_REST_Response;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * REST API and SPA asset loader for Release Studio Core Settings.
 *
 * @since 3.0.0
 */
final class SettingsApi {

	private const REST_NAMESPACE = 'mds/v1';

	/**
	 * Register REST routes and admin asset hooks.
	 *
	 * @return void
	 */
	public static function register_hooks(): void {
		add_action( 'rest_api_init', array( self::class, 'register_rest_routes' ) );
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue_assets' ), 20 );
	}

	/**
	 * Register `mds/v1/settings` and `mds/v1/dashboard` REST routes.
	 *
	 * @return void
	 */
	public static function register_rest_routes(): void {
		register_rest_route(
			self::REST_NAMESPACE,
			'/settings',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => static fn(): WP_REST_Response => new WP_REST_Response( self::get_settings_payload(), 200 ),
					'permission_callback' => static fn(): bool => current_user_can( 'manage_options' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( self::class, 'save_settings' ),
					'permission_callback' => static fn(): bool => current_user_can( 'manage_options' ),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/dashboard',
			array(
				'methods'             => 'GET',
				'callback'            => static fn(): WP_REST_Response => new WP_REST_Response( Dashboard::get_data(), 200 ),
				'permission_callback' => static fn(): bool => current_user_can( 'edit_posts' ),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/settings-layout',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( self::class, 'get_settings_layout' ),
					'permission_callback' => static fn(): bool => current_user_can( 'edit_posts' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( self::class, 'save_settings_layout' ),
					'permission_callback' => static fn(): bool => current_user_can( 'edit_posts' ),
				),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/style-defaults',
			array(
				'methods'             => 'GET',
				'callback'            => static fn(): WP_REST_Response => new WP_REST_Response(
					array(
						'ok'       => true,
						'baseline' => \MDS\ReleaseStudio\Frontend\ThemeScheme::detect(),
						'defaults' => TemplateDefaults::get_all(),
					),
					200
				),
				'permission_callback' => static fn(): bool => current_user_can( 'manage_options' ),
			)
		);

		register_rest_route(
			self::REST_NAMESPACE,
			'/style-defaults/reset-colors',
			array(
				'methods'             => 'POST',
				'callback'            => static function (): WP_REST_Response {
					delete_option( 'mds_rs_active_scheme_fingerprint' );
					/**
					 * Fires when the admin resets Release Studio color overrides to the active theme baseline.
					 *
					 * Companion extensions may hook this action to clear their own color token overrides.
					 *
					 * @since 3.1.2
					 */
					do_action( 'mds_rs_reset_style_colors' );
					return new WP_REST_Response(
						array(
							'ok'       => true,
							'baseline' => \MDS\ReleaseStudio\Frontend\ThemeScheme::detect(),
							'message'  => __( 'Color overrides reset to active WordPress theme baseline.', 'mds-release-studio' ),
						),
						200
					);
				},
				'permission_callback' => static fn(): bool => current_user_can( 'manage_options' ),
			)
		);
	}

	/**
	 * Return a user's persisted settings-section layout.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function get_settings_layout( WP_REST_Request $request ): WP_REST_Response {
		$screen = sanitize_key( (string) $request->get_param( 'screen' ) );
		$layout = self::read_settings_layout( $screen );
		return new WP_REST_Response(
			array(
				'screen'      => $screen,
				'preferences' => $layout,
			),
			200
		);
	}

	/**
	 * Persist a user's settings-section layout.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function save_settings_layout( WP_REST_Request $request ): WP_REST_Response {
		$params = (array) $request->get_json_params();
		$screen = sanitize_key( (string) ( $params['screen'] ?? $request->get_param( 'screen' ) ) );
		$input  = isset( $params['preferences'] ) && is_array( $params['preferences'] ) ? $params['preferences'] : array();
		$layout = array(
			'columns'     => 1 === absint( $input['columns'] ?? 2 ) ? 1 : 2,
			'order'       => self::sanitize_layout_ids( $input['order'] ?? array() ),
			'columnOrder' => self::sanitize_layout_columns( $input['columnOrder'] ?? array() ),
			'fullOrder'   => self::sanitize_layout_ids( $input['fullOrder'] ?? array() ),
			'groupOrder'  => self::sanitize_layout_ids( $input['groupOrder'] ?? array() ),
			'collapsed'   => self::sanitize_layout_ids( $input['collapsed'] ?? array() ),
			'hidden'      => self::sanitize_layout_ids( $input['hidden'] ?? array() ),
			'myLayout'    => self::sanitize_saved_layout( $input['myLayout'] ?? array() ),
		);

		if ( '' === $screen || ( empty( $layout['order'] ) && empty( $layout['groupOrder'] ) ) ) {
			return new WP_REST_Response(
				array( 'message' => __( 'A valid screen and layout are required.', 'mds-release-studio' ) ),
				400
			);
		}

		update_user_meta( get_current_user_id(), 'mds_rs_settings_layout_' . $screen, $layout );
		return new WP_REST_Response(
			array(
				'ok'          => true,
				'screen'      => $screen,
				'preferences' => $layout,
			),
			200
		);
	}

	/**
	 * Read a normalized user layout.
	 *
	 * @param string $screen Screen key.
	 * @return array<string, mixed>
	 */
	private static function read_settings_layout( string $screen ): array {
		$stored = '' !== $screen ? get_user_meta( get_current_user_id(), 'mds_rs_settings_layout_' . $screen, true ) : array();
		if ( ! is_array( $stored ) ) {
			return array();
		}
		return array(
			'columns'     => 1 === absint( $stored['columns'] ?? 2 ) ? 1 : 2,
			'order'       => self::sanitize_layout_ids( $stored['order'] ?? array() ),
			'columnOrder' => self::sanitize_layout_columns( $stored['columnOrder'] ?? array() ),
			'fullOrder'   => self::sanitize_layout_ids( $stored['fullOrder'] ?? array() ),
			'groupOrder'  => self::sanitize_layout_ids( $stored['groupOrder'] ?? array() ),
			'collapsed'   => self::sanitize_layout_ids( $stored['collapsed'] ?? array() ),
			'hidden'      => self::sanitize_layout_ids( $stored['hidden'] ?? array() ),
			'myLayout'    => self::sanitize_saved_layout( $stored['myLayout'] ?? array() ),
		);
	}

	/**
	 * Sanitize a personally saved deck layout.
	 *
	 * @param mixed $layout Candidate saved layout.
	 * @return array<string, mixed>
	 */
	private static function sanitize_saved_layout( $layout ): array {
		if ( ! is_array( $layout ) ) {
			return array();
		}
		return array(
			'columns'     => 1 === absint( $layout['columns'] ?? 2 ) ? 1 : 2,
			'order'       => self::sanitize_layout_ids( $layout['order'] ?? array() ),
			'columnOrder' => self::sanitize_layout_columns( $layout['columnOrder'] ?? array() ),
			'fullOrder'   => self::sanitize_layout_ids( $layout['fullOrder'] ?? array() ),
			'collapsed'   => self::sanitize_layout_ids( $layout['collapsed'] ?? array() ),
			'hidden'      => self::sanitize_layout_ids( $layout['hidden'] ?? array() ),
		);
	}

	/**
	 * Sanitize column-specific section order.
	 *
	 * @param mixed $columns Candidate column arrays.
	 * @return array<int, array<int, string>>
	 */
	private static function sanitize_layout_columns( $columns ): array {
		if ( ! is_array( $columns ) ) {
			return array();
		}
		return array_values(
			array_map(
				array( self::class, 'sanitize_layout_ids' ),
				array_slice( $columns, 0, 4 )
			)
		);
	}

	/**
	 * Sanitize a list of section identifiers.
	 *
	 * @param mixed $ids Candidate identifiers.
	 * @return array<int, string>
	 */
	private static function sanitize_layout_ids( $ids ): array {
		if ( ! is_array( $ids ) ) {
			return array();
		}
		return array_values(
			array_unique(
				array_filter(
					array_map( 'sanitize_key', array_map( 'strval', $ids ) )
				)
			)
		);
	}

	/**
	 * Build normalized Release Studio Core settings payload with selectable options.
	 *
	 * @return array<string, mixed>
	 */
	public static function get_settings_payload(): array {
		$tdm = \MDS\ReleaseStudio\Core\TdmCompliance::get_settings();

		$page_ids = get_posts(
			array(
				'post_type'              => 'page',
				'post_status'            => 'publish',
				// phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_posts_per_page -- Page selector is intentionally bounded to avoid an unbounded admin query.
				'posts_per_page'         => 200,
				'orderby'                => 'title',
				'order'                  => 'ASC',
				'fields'                 => 'ids',
				'no_found_rows'          => true,
				'update_post_meta_cache' => false,
				'update_post_term_cache' => false,
			)
		);
		$pages    = array(
			array(
				'value' => 0,
				'label' => __( 'Default Release Archive (/release/)', 'mds-release-studio' ),
			),
		);
		foreach ( $page_ids as $page_id ) {
			$pages[] = array(
				'value' => (int) $page_id,
				'label' => html_entity_decode( (string) get_the_title( (int) $page_id ), ENT_QUOTES, 'UTF-8' ),
			);
		}

		$payload = array(
			'general'   => array(
				'global_redirect'   => '1' === (string) get_option( 'mds_rs_global_redirect', '0' ),
				'default_sort'      => (string) get_option( 'mds_rs_default_sort', 'date_desc' ),
				'fa_source'         => Assets::sanitize_font_awesome_source( get_option( 'mds_rs_fa_support', 'auto' ) ),
				'detected_fa'       => Assets::detect_font_awesome_plugin(),
				'wipe_on_uninstall' => '1' === (string) get_site_option( 'mds_rs_wipe_on_uninstall', '0' ),
			),
			'templates' => array(
				'archive_page_id' => TemplateDefaults::get_archive_page_id(),
				'artist_routing'  => '1' === (string) get_option( 'mds_rs_artist_routing_enabled', '1' ),
				'pages'           => $pages,
			),
			'tdm'       => array(
				'tdm_reservation'   => 1 === (int) $tdm['reservation'],
				'ai_crawler_policy' => (string) $tdm['ai_crawler_policy'],
				'tdm_policy_url'    => (string) $tdm['policy_url'],
			),
		);

		/**
		 * Filters the Release Studio Core settings payload.
		 *
		 * @since 3.1.2
		 * @param array<string, mixed> $payload Settings payload.
		 */
		$filtered = apply_filters( 'mds_rs_settings_payload', $payload );
		return is_array( $filtered ) ? $filtered : $payload;
	}

	/**
	 * Detect active environment (`dev`, `sqa`, `prod`) from `home_url()` without hardcoded domains.
	 *
	 * @return string
	 */
	public static function detect_env(): string {
		$host = strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
		if ( str_ends_with( $host, '.local' ) || str_ends_with( $host, '.test' ) || 'localhost' === $host || '127.0.0.1' === $host ) {
			return 'dev';
		}
		if ( str_starts_with( $host, 'sqa.' ) || str_starts_with( $host, 'staging.' ) ) {
			return 'sqa';
		}
		return 'prod';
	}

	/**
	 * Persist Release Studio Core settings via AJAX POST.
	 *
	 * @param WP_REST_Request $req REST request.
	 * @return WP_REST_Response
	 */
	public static function save_settings( WP_REST_Request $req ): WP_REST_Response {
		$general   = $req->get_param( 'general' );
		$templates = $req->get_param( 'templates' );
		$tdm       = $req->get_param( 'tdm' );

		if ( is_array( $general ) ) {
			update_option( 'mds_rs_global_redirect', ! empty( $general['global_redirect'] ) ? '1' : '0', false );
			$sort = sanitize_key( (string) ( $general['default_sort'] ?? 'date_desc' ) );
			if ( in_array( $sort, array( 'date_desc', 'date_asc', 'title_asc', 'title_desc' ), true ) ) {
				update_option( 'mds_rs_default_sort', $sort, false );
			}

			update_option( 'mds_rs_fa_support', Assets::sanitize_font_awesome_source( $general['fa_source'] ?? 'auto' ), false );
			if ( ! is_multisite() || current_user_can( 'manage_network_options' ) ) {
				update_site_option( 'mds_rs_wipe_on_uninstall', ! empty( $general['wipe_on_uninstall'] ) ? '1' : '0' );
			}
		}

		if ( is_array( $templates ) ) {
			$all = TemplateDefaults::get_all();
			if ( isset( $all['release'] ) && is_array( $all['release'] ) ) {
				$all['release']['enabled'] = true;
			} elseif ( isset( $all['single'] ) && is_array( $all['single'] ) ) {
				$all['single']['enabled'] = true;
			}
			if ( isset( $all['archive'] ) && is_array( $all['archive'] ) ) {
				$all['archive']['enabled'] = true;
			}
			update_option( 'mds_rs_template_defaults', $all, false );
			update_option( 'mds_rs_archive_page_id', absint( $templates['archive_page_id'] ?? 0 ), false );
			update_option( 'mds_rs_artist_routing_enabled', ! empty( $templates['artist_routing'] ) ? '1' : '0', false );
		}

		if ( is_array( $tdm ) ) {
			$policy = sanitize_key( (string) ( $tdm['ai_crawler_policy'] ?? 'opt_out' ) );
			if ( ! in_array( $policy, array( 'allow', 'opt_out', 'restricted' ), true ) ) {
				$policy = 'opt_out';
			}
			$reservation = ! empty( $tdm['tdm_reservation'] ) ? 1 : 0;
			$policy_url  = esc_url_raw( trim( (string) ( $tdm['tdm_policy_url'] ?? '' ) ) );
			update_option(
				\MDS\ReleaseStudio\Core\TdmCompliance::OPTION_TDM,
				array(
					'enabled'           => 1 === $reservation || '' !== $policy_url,
					'reservation'       => $reservation,
					'ai_crawler_policy' => $policy,
					'policy_url'        => $policy_url,
				),
				false
			);
		}

		return new WP_REST_Response(
			array(
				'ok'       => true,
				'settings' => self::get_settings_payload(),
			),
			200
		);
	}

	/**
	 * Enqueue shared UI, Dashboard, Settings, and CPT host scripts with neutral extension hooks.
	 *
	 * @param string $hook Current WP Admin screen hook.
	 * @return void
	 */
	public static function enqueue_assets( string $hook ): void {
		$is_dashboard = ( 'toplevel_page_mds-release-studio' === $hook );
		$is_settings  = ( str_contains( $hook, 'mds-release-settings' ) );
		$is_tools     = ( str_ends_with( $hook, '_page_mds-release-tools' ) );
		$screen       = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		$is_cpt_edit  = in_array( $hook, array( 'post.php', 'post-new.php' ), true )
			&& $screen
			&& in_array( $screen->post_type, array( 'release', 'artist', 'label' ), true );

		if ( ! $is_dashboard && ! $is_settings && ! $is_tools && ! $is_cpt_edit ) {
			return;
		}
		if ( $screen ) {
			$screen->add_option(
				'layout_columns',
				array(
					'max'     => $is_dashboard ? 4 : 2,
					'default' => 2,
				)
			);
		}

		$ui_loader = MDS_RS_PATH . 'sdk/ui/AdminUiLoader.php';
		if ( ! class_exists( AdminUiLoader::class ) && is_readable( $ui_loader ) ) {
			require_once $ui_loader;
		}
		if ( class_exists( AdminUiLoader::class ) ) {
			AdminUiLoader::register( AdminUiLoader::VERSION, MDS_RS_URL . 'sdk/ui/', MDS_RS_PATH . 'sdk/ui/' );
			AdminUiLoader::enqueue();
		}

		$shared_config = array(
			'version'               => MDS_RS_VERSION,
			'env'                   => self::detect_env(),
			'restRoot'              => esc_url_raw( rest_url( 'mds/v1/' ) ),
			'nonce'                 => wp_create_nonce( 'wp_rest' ),
			'iconSvg'               => BrandIcon::svg(),
			'audiencePortalEnabled' => (bool) apply_filters( 'mds_rs_audience_portal_enabled', true ),
			'adminUrls'             => array(
				'dashboard'  => admin_url( 'admin.php?page=mds-release-studio' ),
				'releases'   => admin_url( 'edit.php?post_type=release' ),
				'artists'    => admin_url( 'edit.php?post_type=artist' ),
				'labels'     => admin_url( 'edit.php?post_type=label' ),
				'addRelease' => admin_url( 'post-new.php?post_type=release' ),
				'addArtist'  => admin_url( 'post-new.php?post_type=artist' ),
				'addLabel'   => admin_url( 'post-new.php?post_type=label' ),
				'settings'   => admin_url( 'admin.php?page=mds-release-settings' ),
			),
		);

		if ( $is_dashboard ) {
			$shared_config['initialData']       = Dashboard::get_cached_data();
			$shared_config['initialOnboarding'] = ArtistOnboarding::get_progress()->get_data();
			$shared_config['bootState']         = AdminBootState::build(
				'release-studio.dashboard',
				array(
					'dashboard'  => AdminBootState::resource(
						$shared_config['initialData'],
						array( 'release-studio-dashboard' ),
						'mds-release-studio',
						'local'
					),
					'onboarding' => AdminBootState::resource(
						$shared_config['initialOnboarding'],
						array( 'release-studio-onboarding' ),
						'mds-release-studio',
						'local'
					),
				)
			);

			$css = MDS_RS_PATH . 'css/rs-dashboard.css';
			if ( file_exists( $css ) ) {
				wp_enqueue_style(
					'mds-rs-dashboard',
					MDS_RS_URL . 'css/rs-dashboard.css',
					array( AdminUiLoader::STYLE_HANDLE ),
					(string) filemtime( $css )
				);
			}
			$js = MDS_RS_PATH . 'js/rs-dashboard-app.js';
			if ( file_exists( $js ) ) {
				$dashboard_dependencies = array( 'wp-element', 'wp-api-fetch', 'wp-i18n', 'wp-a11y', 'wp-components', AdminUiLoader::SCRIPT_HANDLE );
				if ( wp_script_is( 'wp-dataviews', 'registered' ) ) {
					$dashboard_dependencies[] = 'wp-dataviews';
					if ( wp_style_is( 'wp-dataviews', 'registered' ) ) {
						wp_enqueue_style( 'wp-dataviews' );
					}
				}
				wp_enqueue_script(
					'mds-rs-dashboard-app',
					MDS_RS_URL . 'js/rs-dashboard-app.js',
					$dashboard_dependencies,
					(string) filemtime( $js ),
					true
				);
				AdminBootState::inline( 'mds-rs-dashboard-app', 'mdsRsDashboardConfig', $shared_config );
				do_action( 'mds_rs_dashboard_enqueue', 'mds-rs-dashboard-app' );
			}
		}

		if ( $is_settings ) {
			$settings_payload                 = self::get_settings_payload();
			$shared_config['initialSettings'] = $settings_payload;
			$shared_config['bootState']       = AdminBootState::build(
				'release-studio.settings',
				array(
					'settings' => AdminBootState::resource(
						$settings_payload,
						array( 'release-studio-settings' ),
						'mds-release-studio',
						'local'
					),
				)
			);
			$js                               = MDS_RS_PATH . 'js/rs-settings-app.js';
			if ( file_exists( $js ) ) {
				wp_enqueue_script(
					'mds-rs-settings-app',
					MDS_RS_URL . 'js/rs-settings-app.js',
					array( 'wp-element', 'wp-api-fetch', 'wp-i18n', 'wp-a11y', AdminUiLoader::SCRIPT_HANDLE ),
					(string) filemtime( $js ),
					true
				);
				AdminBootState::inline( 'mds-rs-settings-app', 'mdsRsSettingsConfig', $shared_config );
				do_action( 'mds_rs_settings_enqueue', 'mds-rs-settings-app' );
			}
		}

		if ( $is_tools ) {
			$js = MDS_RS_PATH . 'js/rs-tools-app.js';
			if ( file_exists( $js ) ) {
				wp_enqueue_script(
					'mds-rs-tools-app',
					MDS_RS_URL . 'js/rs-tools-app.js',
					array( 'wp-element', 'wp-i18n', AdminUiLoader::SCRIPT_HANDLE ),
					(string) filemtime( $js ),
					true
				);
				AdminBootState::inline( 'mds-rs-tools-app', 'mdsRsToolsConfig', $shared_config );
				do_action( 'mds_rs_tools_enqueue', 'mds-rs-tools-app' );
			}
		}

		if ( $is_cpt_edit && $screen ) {
			$js = MDS_RS_PATH . 'js/rs-cpt-host.js';
			if ( file_exists( $js ) ) {
				$post_id    = isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
				$post_title = $post_id > 0 ? html_entity_decode( (string) get_the_title( $post_id ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) : '';
				$upc        = $post_id > 0 && 'release' === $screen->post_type ? trim( (string) get_post_meta( $post_id, 'upc_ean', true ) ) : '';
				$readiness  = array();
				if ( $post_id > 0 && 'release' === $screen->post_type ) {
					$links     = json_decode( (string) get_post_meta( $post_id, 'streaming_links', true ), true );
					$readiness = array(
						array(
							'id'    => 'artwork',
							'label' => __( 'Cover art', 'mds-release-studio' ),
							'done'  => has_post_thumbnail( $post_id ),
						),
						array(
							'id'    => 'upc',
							'label' => __( 'UPC / EAN', 'mds-release-studio' ),
							'done'  => '' !== $upc,
						),
						array(
							'id'    => 'artist',
							'label' => __( 'Primary artist', 'mds-release-studio' ),
							'done'  => '' !== trim( (string) get_post_meta( $post_id, 'artist_id', true ) ),
						),
						array(
							'id'    => 'links',
							'label' => __( 'Streaming or store links', 'mds-release-studio' ),
							'done'  => is_array( $links ) && ! empty( $links ),
						),
					);
				} elseif ( $post_id > 0 && 'label' === $screen->post_type ) {
					$post      = get_post( $post_id );
					$readiness = array(
						array(
							'id'    => 'logo',
							'label' => __( 'Label logo', 'mds-release-studio' ),
							'done'  => has_post_thumbnail( $post_id ),
						),
						array(
							'id'    => 'bio',
							'label' => __( 'Biography', 'mds-release-studio' ),
							'done'  => $post && '' !== trim( wp_strip_all_tags( (string) $post->post_content ) ),
						),
						array(
							'id'    => 'website',
							'label' => __( 'Official website', 'mds-release-studio' ),
							'done'  => '' !== trim( (string) get_post_meta( $post_id, \MDS\ReleaseStudio\Core\LabelModel::META_HOMEPAGE, true ) ),
						),
					);
				} elseif ( $post_id > 0 ) {
					$post      = get_post( $post_id );
					$readiness = array(
						array(
							'id'    => 'photo',
							'label' => __( 'Artist photo', 'mds-release-studio' ),
							'done'  => has_post_thumbnail( $post_id ),
						),
						array(
							'id'    => 'bio',
							'label' => __( 'Biography', 'mds-release-studio' ),
							'done'  => $post && '' !== trim( wp_strip_all_tags( (string) $post->post_content ) ),
						),
						array(
							'id'    => 'website',
							'label' => __( 'Official website', 'mds-release-studio' ),
							'done'  => '' !== trim( (string) get_post_meta( $post_id, 'artist_homepage_url', true ) ),
						),
					);
				}

				wp_enqueue_script(
					'mds-rs-cpt-host',
					MDS_RS_URL . 'js/rs-cpt-host.js',
					array( 'wp-element', 'wp-api-fetch', 'wp-i18n', 'wp-a11y', AdminUiLoader::SCRIPT_HANDLE ),
					(string) filemtime( $js ),
					true
				);
				wp_localize_script(
					'mds-rs-cpt-host',
					'mdsRsCptHost',
					array(
						'postId'         => $post_id,
						'postType'       => (string) $screen->post_type,
						'postTitle'      => $post_title,
						'upc'            => $upc,
						'version'        => MDS_RS_VERSION,
						'env'            => self::detect_env(),
						'iconSvg'        => BrandIcon::svg(),
						'overview'       => array( 'readiness' => $readiness ),
						'preferencePath' => '/mds/v1/settings-layout',
					)
				);
				do_action( 'mds_rs_cpt_enqueue', (string) $screen->post_type, $post_id, 'mds-rs-cpt-host' );
			}
		}
	}
}
