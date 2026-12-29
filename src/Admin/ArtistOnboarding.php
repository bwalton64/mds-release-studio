<?php
/**
 * Artist Release Studio onboarding contract.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Admin;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Persists neutral, per-user Release Studio wizard progress and creates canonical draft content.
 */
final class ArtistOnboarding {

	/**
	 * User-meta key containing only neutral wizard progress.
	 *
	 * @var string
	 */
	public const META_KEY = 'mds_rs_release_studio_onboarding';

	/**
	 * Registers the private onboarding route.
	 */
	public static function register_hooks(): void {
		add_action( 'rest_api_init', array( self::class, 'register_rest_routes' ) );
	}

	/**
	 * Registers GET/POST progress endpoints.
	 */
	public static function register_rest_routes(): void {
		register_rest_route(
			'mds/v1',
			'/release-studio/onboarding',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( self::class, 'get_progress' ),
					'permission_callback' => static fn(): bool => current_user_can( 'edit_posts' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( self::class, 'update_progress' ),
					'permission_callback' => static fn(): bool => current_user_can( 'edit_posts' ),
					'args'                => array(
						'action' => array(
							'required'          => true,
							'sanitize_callback' => 'sanitize_key',
							'validate_callback' => static fn( $value ): bool => is_string( $value ) && '' !== $value,
						),
					),
				),
			)
		);
	}

	/**
	 * Returns the current user's progress.
	 */
	public static function get_progress(): WP_REST_Response {
		return new WP_REST_Response( self::payload( self::load_state( get_current_user_id() ) ), 200 );
	}

	/**
	 * Applies one explicit wizard transition.
	 *
	 * @param WP_REST_Request $request Incoming request.
	 * @return WP_REST_Response|WP_Error
	 */
	public static function update_progress( WP_REST_Request $request ) {
		$user_id = get_current_user_id();
		$state   = self::load_state( $user_id );
		$action  = sanitize_key( (string) $request->get_param( 'action' ) );

		if ( 'dismiss' === $action ) {
			if ( ! $state['completed'] ) {
				$state['dismissed'] = true;
			}
		} elseif ( 'resume' === $action ) {
			$state['dismissed'] = false;
		} elseif ( $state['dismissed'] && in_array( $action, array( 'create_artist', 'choose_release', 'create_release', 'reset_release_choice' ), true ) ) {
			return new WP_Error( 'mds_rs_onboarding_paused', __( 'Resume Release Studio setup before continuing.', 'mds-release-studio' ), array( 'status' => 409 ) );
		} elseif ( 'create_artist' === $action ) {
			$result = self::create_artist( $request, $state );
			if ( is_wp_error( $result ) ) {
				return $result;
			}
			$state = $result;
		} elseif ( 'choose_release' === $action ) {
			if ( $state['completed'] ) {
				return new WP_Error( 'mds_rs_onboarding_completed', __( 'Release Studio setup is already complete.', 'mds-release-studio' ), array( 'status' => 409 ) );
			}
			$method = sanitize_key( (string) $request->get_param( 'release_method' ) );
			if ( 0 === $state['artist_id'] || ! in_array( $method, array( 'manual', 'upc', 'import' ), true ) ) {
				return new WP_Error( 'mds_rs_onboarding_release_choice', __( 'Choose a Release method after creating an Artist.', 'mds-release-studio' ), array( 'status' => 400 ) );
			}
			if ( 'import' === $method && ( ! current_user_can( 'manage_options' ) || ! \MDS\ReleaseStudio\Core\Sync::is_hub() ) ) {
				return new WP_Error( 'mds_rs_onboarding_import_forbidden', __( 'Import is available to Release Studio administrators on the Hub site.', 'mds-release-studio' ), array( 'status' => 403 ) );
			}
			$state['release_method'] = $method;
			$state['step']           = 'import' === $method ? 'import' : 'release';
		} elseif ( 'reset_release_choice' === $action ) {
			if ( 0 === $state['artist_id'] || $state['completed'] ) {
				return new WP_Error( 'mds_rs_onboarding_choice_state', __( 'There is no pending Release choice to reset.', 'mds-release-studio' ), array( 'status' => 409 ) );
			}
			$state['release_method'] = '';
			$state['step']           = 'release';
		} elseif ( 'create_release' === $action ) {
			$result = self::create_release( $request, $state );
			if ( is_wp_error( $result ) ) {
				return $result;
			}
			$state = $result;
		} else {
			return new WP_Error( 'mds_rs_onboarding_action', __( 'That Release Studio action is not available.', 'mds-release-studio' ), array( 'status' => 400 ) );
		}

		$state     = self::normalize_state( $state );
		$saved     = update_user_meta( $user_id, self::META_KEY, $state );
		$persisted = self::normalize_state( get_user_meta( $user_id, self::META_KEY, true ) );
		if ( false === $saved && $state !== $persisted ) {
			return new WP_Error( 'mds_rs_onboarding_save', __( 'Could not save Release Studio progress.', 'mds-release-studio' ), array( 'status' => 500 ) );
		}

		return new WP_REST_Response( self::payload( $state ), 200 );
	}

	/**
	 * Normalizes the persisted, neutral progress whitelist.
	 *
	 * @param mixed $value Stored value.
	 * @return array<string, int|string|bool>
	 */
	public static function normalize_state( mixed $value ): array {
		$raw  = is_array( $value ) ? $value : array();
		$step = sanitize_key( (string) ( $raw['step'] ?? 'artist' ) );
		if ( ! in_array( $step, array( 'artist', 'release', 'import', 'complete' ), true ) ) {
			$step = 'artist';
		}
		$method = sanitize_key( (string) ( $raw['release_method'] ?? '' ) );
		if ( ! in_array( $method, array( 'manual', 'upc', 'import' ), true ) ) {
			$method = '';
		}

		$normalized = array(
			'step'           => $step,
			'artist_id'      => absint( $raw['artist_id'] ?? 0 ),
			'release_id'     => absint( $raw['release_id'] ?? 0 ),
			'release_method' => $method,
			'completed'      => ! empty( $raw['completed'] ),
			'dismissed'      => ! empty( $raw['dismissed'] ),
		);

		if ( 0 === $normalized['artist_id'] ) {
			$normalized['step']           = 'artist';
			$normalized['release_id']     = 0;
			$normalized['release_method'] = '';
			$normalized['completed']      = false;
		} elseif ( $normalized['completed'] || $normalized['release_id'] > 0 ) {
			$normalized['step']      = 'complete';
			$normalized['completed'] = true;
		} elseif ( '' === $method ) {
			$normalized['step'] = 'release';
		} elseif ( 'import' === $method ) {
			$normalized['step'] = 'import';
		}

		return $normalized;
	}

	/**
	 * Loads progress and reconciles references that no longer exist.
	 *
	 * @param int $user_id User ID.
	 * @return array<string, int|string|bool>
	 */
	private static function load_state( int $user_id ): array {
		$state = self::normalize_state( get_user_meta( $user_id, self::META_KEY, true ) );
		if ( $state['artist_id'] > 0 && 'artist' !== get_post_type( $state['artist_id'] ) ) {
			$state['artist_id'] = 0;
		}
		if ( 0 === $state['artist_id'] ) {
			$existing_artists = get_posts(
				array(
					'post_type'      => 'artist',
					'post_status'    => array( 'publish', 'draft', 'private', 'pending', 'future' ),
					'posts_per_page' => 1,
					'fields'         => 'ids',
					'no_found_rows'  => true,
				)
			);
			if ( ! empty( $existing_artists ) ) {
				$state['artist_id'] = (int) $existing_artists[0];
			}
		}
		if ( $state['release_id'] > 0 && 'release' !== get_post_type( $state['release_id'] ) ) {
			$state['release_id'] = 0;
			$state['completed']  = false;
			$state['step']       = 'release';
		}
		if ( 0 === $state['release_id'] && $state['artist_id'] > 0 ) {
			$existing_releases = get_posts(
				array(
					'post_type'      => 'release',
					'post_status'    => array( 'publish', 'draft', 'private', 'pending', 'future' ),
					'posts_per_page' => 1,
					'fields'         => 'ids',
					'no_found_rows'  => true,
				)
			);
			if ( ! empty( $existing_releases ) ) {
				$state['release_id'] = (int) $existing_releases[0];
				$state['completed']  = true;
			}
		}
		$state              = self::normalize_state( $state );
		$state['dismissed'] = $state['completed'] ? false : $state['dismissed'];
		return $state;
	}

	/**
	 * Creates the first draft Artist.
	 *
	 * @param WP_REST_Request                $request Request.
	 * @param array<string, int|string|bool> $state   Current state.
	 * @return array<string, int|string|bool>|WP_Error
	 */
	private static function create_artist( WP_REST_Request $request, array $state ) {
		if ( $state['artist_id'] > 0 || $state['completed'] ) {
			return new WP_Error( 'mds_rs_onboarding_artist_exists', __( 'An Artist setup is already in progress.', 'mds-release-studio' ), array( 'status' => 409 ) );
		}
		if ( ! self::can_create( 'artist' ) ) {
			return new WP_Error( 'mds_rs_onboarding_artist_forbidden', __( 'You are not allowed to create Artists on this site.', 'mds-release-studio' ), array( 'status' => 403 ) );
		}

		$name = trim( sanitize_text_field( (string) $request->get_param( 'artist_name' ) ) );
		if ( '' === $name ) {
			return new WP_Error( 'mds_rs_onboarding_artist_name', __( 'Enter an Artist name.', 'mds-release-studio' ), array( 'status' => 400 ) );
		}

		$artist_id = wp_insert_post(
			array(
				'post_type'    => 'artist',
				'post_status'  => 'draft',
				'post_title'   => $name,
				'post_content' => sanitize_textarea_field( (string) $request->get_param( 'artist_bio' ) ),
			),
			true
		);
		if ( is_wp_error( $artist_id ) || 0 === (int) $artist_id ) {
			return is_wp_error( $artist_id ) ? $artist_id : new WP_Error( 'mds_rs_onboarding_artist_create', __( 'Could not create the Artist draft.', 'mds-release-studio' ), array( 'status' => 500 ) );
		}

		$uuid = wp_generate_uuid4();
		update_post_meta( (int) $artist_id, '_mds_artist_uuid', $uuid );
		$state['artist_id'] = (int) $artist_id;
		$state['step']      = 'release';
		$state['dismissed'] = false;
		return $state;
	}

	/**
	 * Creates a draft manual or UPC Release.
	 *
	 * @param WP_REST_Request                $request Request.
	 * @param array<string, int|string|bool> $state   Current state.
	 * @return array<string, int|string|bool>|WP_Error
	 */
	private static function create_release( WP_REST_Request $request, array $state ) {
		if ( $state['artist_id'] <= 0 || $state['completed'] ) {
			return new WP_Error( 'mds_rs_onboarding_release_state', __( 'Create an Artist before starting a Release.', 'mds-release-studio' ), array( 'status' => 409 ) );
		}
		if ( ! in_array( $state['release_method'], array( 'manual', 'upc' ), true ) ) {
			return new WP_Error( 'mds_rs_onboarding_release_method', __( 'Choose Manual setup or UPC/EAN setup first.', 'mds-release-studio' ), array( 'status' => 400 ) );
		}
		if ( ! self::can_create( 'release' ) ) {
			return new WP_Error( 'mds_rs_onboarding_release_forbidden', __( 'You are not allowed to create Releases on this site.', 'mds-release-studio' ), array( 'status' => 403 ) );
		}

		$title = trim( sanitize_text_field( (string) $request->get_param( 'release_title' ) ) );
		$upc   = 'upc' === $state['release_method']
			? \MDS\ReleaseStudio\Core\ReleaseModel::normalize_upc( $request->get_param( 'upc_ean' ) )
			: '';
		if ( '' === $title ) {
			return new WP_Error( 'mds_rs_onboarding_release_title', __( 'Enter a Release title.', 'mds-release-studio' ), array( 'status' => 400 ) );
		}
		if ( 'upc' === $state['release_method'] && '' === $upc ) {
			return new WP_Error( 'mds_rs_onboarding_upc', __( 'Enter a UPC/EAN containing digits.', 'mds-release-studio' ), array( 'status' => 400 ) );
		}
		if ( '' !== $upc ) {
			$existing = get_posts(
				array(
					'post_type'      => 'release',
					'post_status'    => array_diff( array_keys( get_post_stati() ), array( 'trash', 'auto-draft', 'inherit' ) ),
					'posts_per_page' => 1,
					'fields'         => 'ids',
					'no_found_rows'  => true,
					'meta_key'       => '_mds_normalized_upc', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Targeted canonical UPC uniqueness check.
					'meta_value'     => $upc, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
				)
			);
			if ( ! empty( $existing ) ) {
				return new WP_Error( 'mds_rs_onboarding_upc_exists', __( 'That UPC/EAN already belongs to another Release.', 'mds-release-studio' ), array( 'status' => 409 ) );
			}
		}

		$release_id = wp_insert_post(
			array(
				'post_type'   => 'release',
				'post_status' => 'draft',
				'post_title'  => $title,
			),
			true
		);
		if ( is_wp_error( $release_id ) || 0 === (int) $release_id ) {
			return is_wp_error( $release_id ) ? $release_id : new WP_Error( 'mds_rs_onboarding_release_create', __( 'Could not create the Release draft.', 'mds-release-studio' ), array( 'status' => 500 ) );
		}

		$artist_uuid = (string) get_post_meta( $state['artist_id'], '_mds_artist_uuid', true );
		if ( '' !== $artist_uuid ) {
			update_post_meta( (int) $release_id, 'artist_id', $artist_uuid );
		}
		if ( '' !== $upc ) {
			update_post_meta( (int) $release_id, 'upc_ean', $upc );
		}

		$state['release_id'] = (int) $release_id;
		$state['step']       = 'complete';
		$state['completed']  = true;
		$state['dismissed']  = false;
		return $state;
	}

	/**
	 * Checks the post type's canonical create capability.
	 *
	 * @param string $post_type Post type slug.
	 * @return bool Whether the current user may create it.
	 */
	private static function can_create( string $post_type ): bool {
		$object = get_post_type_object( $post_type );
		$cap    = $object && isset( $object->cap->create_posts ) ? (string) $object->cap->create_posts : 'do_not_allow';
		return current_user_can( $cap );
	}

	/**
	 * Builds the public response without returning stored user content.
	 *
	 * @param array<string, int|string|bool> $state Neutral state.
	 * @return array<string, mixed>
	 */
	private static function payload( array $state ): array {
		$artist_id  = (int) $state['artist_id'];
		$release_id = (int) $state['release_id'];
		return array(
			'step'           => $state['step'],
			'artistId'       => $artist_id,
			'releaseId'      => $release_id,
			'releaseMethod'  => $state['release_method'],
			'completed'      => (bool) $state['completed'],
			'dismissed'      => (bool) $state['dismissed'],
			'canImport'      => current_user_can( 'manage_options' ) && \MDS\ReleaseStudio\Core\Sync::is_hub(),
			'artistEditUrl'  => $artist_id > 0 ? (string) get_edit_post_link( $artist_id, 'raw' ) : '',
			'releaseEditUrl' => $release_id > 0 ? (string) get_edit_post_link( $release_id, 'raw' ) : '',
			'importUrl'      => ImportExportHandler::transfer_admin_url(),
		);
	}
}
