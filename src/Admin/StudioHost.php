<?php
/**
 * Neutral, WordPress.org-Pristine CPT Studio Modal Host (`mds-release-studio`).
 *
 * Enqueues `sdk/ui` on `release` and `artist` post edit screens and fires `mds_rs_cpt_enqueue`
 * so any active companion plugin can register its own sidebar section in `window.MdsStudioRegistry`.
 * Zero licensing, zero paid plugin references, zero phone-home code.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     3.3.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Admin;

use MDS\AdminUi\AdminUiLoader;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Provides the neutral CPT modal enqueue bridge on `release` and `artist` edit screens.
 *
 * @since 3.3.0
 */
final class StudioHost {

	/**
	 * Register CPT edit screen hooks.
	 *
	 * @return void
	 */
	public static function register_hooks(): void {
		add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue_studio' ), 15 );
	}

	/**
	 * Enqueue `sdk/ui` and fire `mds_rs_cpt_enqueue` on `release`, `artist`, and `label` edit screens.
	 *
	 * @param string $hook Current WP Admin page hook.
	 * @return void
	 */
	public static function enqueue_studio( string $hook ): void {
		if ( ! in_array( $hook, array( 'post.php', 'post-new.php' ), true ) ) {
			return;
		}

		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || ! in_array( $screen->post_type, array( 'release', 'artist', 'label', 'track', 'lyric' ), true ) ) {
			return;
		}

		$ui_loader = MDS_RS_PATH . 'sdk/ui/AdminUiLoader.php';
		if ( ! class_exists( AdminUiLoader::class ) && is_readable( $ui_loader ) ) {
			require_once $ui_loader;
		}
		if ( class_exists( AdminUiLoader::class ) ) {
			AdminUiLoader::register( AdminUiLoader::VERSION, MDS_RS_URL . 'sdk/ui/', MDS_RS_PATH . 'sdk/ui/' );
			AdminUiLoader::enqueue();
		}

		$post_id = isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only post ID inspection.

		if ( 'label' === (string) $screen->post_type ) {
			$handle = 'mds-rs-label-editor';
			wp_enqueue_script(
				$handle,
				MDS_RS_URL . 'js/label-editor.js',
				array( 'wp-element', 'wp-components', 'wp-i18n', 'wp-api-fetch', AdminUiLoader::SCRIPT_HANDLE ),
				defined( 'MDS_RS_VERSION' ) ? MDS_RS_VERSION : '1.0.0',
				true
			);
			wp_add_inline_script(
				$handle,
				'window.mdsLabelEditorData = ' . wp_json_encode(
					array(
						'postId'  => $post_id,
						'restUrl' => esc_url_raw( rest_url( 'mds/v1/labels/' ) ),
						'nonce'   => wp_create_nonce( 'wp_rest' ),
					)
				) . ';',
				'before'
			);
		}

		if ( 'track' === (string) $screen->post_type ) {
			wp_enqueue_media();
			$handle = 'mds-rs-track-editor';
			wp_enqueue_script(
				$handle,
				MDS_RS_URL . 'js/track-editor.js',
				array( 'wp-element', 'wp-components', 'wp-i18n', 'wp-api-fetch', AdminUiLoader::SCRIPT_HANDLE ),
				defined( 'MDS_RS_VERSION' ) ? MDS_RS_VERSION : '1.0.0',
				true
			);
			wp_add_inline_script(
				$handle,
				'window.mdsTrackEditorData = ' . wp_json_encode(
					\MDS\ReleaseStudio\Core\TrackModel::get_editor_boot_data( $post_id )
				) . ';',
				'before'
			);
		}

		if ( 'lyric' === (string) $screen->post_type ) {
			$handle = 'mds-rs-lyric-editor';
			wp_enqueue_script(
				$handle,
				MDS_RS_URL . 'js/lyric-editor.js',
				array( 'wp-element', 'wp-components', 'wp-i18n', 'wp-api-fetch', AdminUiLoader::SCRIPT_HANDLE ),
				defined( 'MDS_RS_VERSION' ) ? MDS_RS_VERSION : '1.0.0',
				true
			);
			wp_add_inline_script(
				$handle,
				'window.mdsLyricEditorData = ' . wp_json_encode(
					\MDS\ReleaseStudio\Core\LyricModel::get_editor_boot_data( $post_id )
				) . ';',
				'before'
			);
		}

		/**
		 * Fires on `release` and `artist` edit screens after the shared UI is enqueued so
		 * extensions can register neutral CPT editor surfaces.
		 *
		 * @since 3.3.0
		 * @param string $post_type     Active CPT slug (`release`, `artist`, or `label`).
		 * @param int    $post_id       Current post ID (0 on post-new.php).
		 * @param string $script_handle Shared UI script handle.
		 */
		do_action( 'mds_rs_cpt_enqueue', (string) $screen->post_type, $post_id, AdminUiLoader::SCRIPT_HANDLE );
	}
}
