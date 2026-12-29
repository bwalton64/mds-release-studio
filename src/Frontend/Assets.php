<?php
/**
 * Registers and serves the plugin's frontend and admin assets.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Frontend;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers and serves the plugin's frontend and admin assets.
 *
 * @since 0.9.0
 */
final class Assets {

	/**
	 * Public CDN Font Awesome Free version.
	 *
	 * @var string
	 */
	public const FA_CDN_VERSION = '6.7.2';

	/**
	 * Public CDN stylesheet URL (cdnjs / Cloudflare).
	 *
	 * @var string
	 */
	public const FA_CDN_URL = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css';

	/**
	 * Official SHA-512 Subresource Integrity hash for FA_CDN_URL.
	 *
	 * @var string
	 */
	public const FA_CDN_INTEGRITY = 'sha512-Evv84Mr4kqVGRNSgIGL/F/aIDqQb7xQ2vcrdIwxfjThSH8CSR7PBEakCr51Ck+w+/U6swU2Im1vVX0SVk9ABhg==';

	/**
	 * Registers asset and redirect hooks.
	 *
	 * @since 0.9.0
	 */
	public static function register_hooks(): void {
		add_action( 'wp_enqueue_scripts', array( self::class, 'enqueue_frontend_assets' ) );
		add_action( 'enqueue_block_assets', array( self::class, 'enqueue_font_awesome' ) );
		add_action( 'enqueue_block_assets', array( \MDS\ReleaseStudio\Blocks\ReleaseMeta::class, 'enqueue_assets' ) );
		add_action( 'enqueue_block_assets', array( \MDS\ReleaseStudio\Blocks\ReleaseLinks::class, 'enqueue_assets' ) );
		add_action( 'admin_enqueue_scripts', array( self::class, 'admin_assets' ) );
		add_filter( 'style_loader_tag', array( self::class, 'filter_font_awesome_tag' ), 10, 4 );
	}

	/**
	 * Enqueues the frontend styles.
	 *
	 * @since 0.9.0
	 */
	public static function enqueue_frontend_assets(): void {
		self::enqueue_font_awesome();
		\MDS\ReleaseStudio\Blocks\ReleaseMeta::enqueue_assets();

		\MDS\ReleaseStudio\Core\TemplateLoader::enqueue_editable_style( 'mds-release-links-css', 'css/frontend.css' );
		wp_add_inline_style( 'mds-release-links-css', ThemeScheme::css_variables() );
		if ( is_singular( 'release' ) ) {
			$primary_color = sanitize_hex_color( (string) get_theme_mod( 'mds_rs_primary_color', '#2271b1' ) );
			if ( ! $primary_color ) {
				$primary_color = '#2271b1';
			}
			wp_add_inline_style(
				'mds-release-links-css',
				'.mds-title { color: ' . $primary_color . '; }'
			);
		}
	}

	/**
	 * Detects whether an active Font Awesome plugin or registered stylesheet is present.
	 *
	 * @since 1.1.0
	 * @return string|null Human-readable provider label when detected, or null.
	 */
	public static function detect_font_awesome_plugin(): ?string {
		$provider = self::sdk_font_awesome_status();
		$detected = is_array( $provider['provider'] ?? null )
			? (string) $provider['provider']['label']
			: null;

		/**
		 * Filters the detected Font Awesome provider label.
		 *
		 * @since 1.1.0
		 * @param string|null $detected Human-readable provider label, or null if none detected.
		 */
		$filtered = apply_filters( 'mds_rs_detected_font_awesome_plugin', $detected );
		return is_string( $filtered ) && '' !== trim( $filtered ) ? $filtered : null;
	}

	/**
	 * Normalizes a stored or submitted Font Awesome source setting.
	 *
	 * @since 1.1.0
	 * @param mixed $value Raw option value.
	 * @return string One of 'auto', 'cdn', 'plugin', 'theme', 'none'.
	 */
	public static function sanitize_font_awesome_source( mixed $value ): string {
		$raw = is_scalar( $value ) ? strtolower( trim( (string) $value ) ) : '';
		if ( 'internal' === $raw ) {
			return 'cdn';
		}
		if ( in_array( $raw, array( 'auto', 'cdn', 'plugin', 'theme', 'none' ), true ) ) {
			return $raw;
		}
		return 'auto';
	}

	/**
	 * Resolves the effective Font Awesome source ('cdn', 'plugin', 'theme', or 'none').
	 *
	 * @since 1.1.0
	 * @param string|null $configured Optional explicit setting; defaults to stored option.
	 * @return string Effective source.
	 */
	public static function resolve_font_awesome_source( ?string $configured = null ): string {
		$mode = self::sanitize_font_awesome_source(
			null !== $configured ? $configured : get_option( 'mds_rs_fa_support', 'auto' )
		);

		if ( 'auto' === $mode ) {
			return null !== self::detect_font_awesome_plugin() ? 'plugin' : 'cdn';
		}

		return $mode;
	}

	/**
	 * Enqueues Font Awesome from the public CDN when the resolved source is 'cdn'.
	 */
	public static function enqueue_font_awesome(): void {
		$source = self::resolve_font_awesome_source();
		$file   = self::sdk_font_awesome_file();
		if ( is_readable( $file ) ) {
			require_once $file;
		}
		if ( ! class_exists( '\MDS\AdminUi\FontAwesome' ) || 'cdn' !== $source ) {
			return;
		}

		/**
		 * Filters the public CDN URL used when Release Studio loads Font Awesome.
		 *
		 * @since 1.1.0
		 * @param string $url Default cdnjs URL for Font Awesome Free 6.7.2.
		 */
		$cdn_url = (string) apply_filters( 'mds_rs_font_awesome_cdn_url', self::FA_CDN_URL );
		if ( '' === trim( $cdn_url ) ) {
			return;
		}

		\MDS\AdminUi\FontAwesome::enqueue(
			'cdn',
			array(
				'cdn_url'   => $cdn_url,
				'integrity' => self::FA_CDN_INTEGRITY,
			)
		);
	}

	/**
	 * Read shared SDK provider and source status.
	 *
	 * @return array{configured:string,source:string,provider:array|null}
	 */
	private static function sdk_font_awesome_status(): array {
		$file = self::sdk_font_awesome_file();
		if ( is_readable( $file ) ) {
			require_once $file;
		}
		if ( ! class_exists( '\MDS\AdminUi\FontAwesome' ) ) {
			return array(
				'configured' => 'none',
				'source'     => 'none',
				'provider'   => null,
			);
		}
		return \MDS\AdminUi\FontAwesome::resolve(
			get_option( 'mds_rs_fa_support', 'auto' )
		);
	}

	/**
	 * Locate the generated SDK helper in production and standalone tests.
	 *
	 * @return string
	 */
	private static function sdk_font_awesome_file(): string {
		$root = defined( 'MDS_RS_PATH' )
			? MDS_RS_PATH
			: rtrim( dirname( __DIR__, 2 ), '/\\' ) . DIRECTORY_SEPARATOR;
		return $root . 'sdk/ui/FontAwesome.php';
	}

	/**
	 * Adds Subresource Integrity (SRI), crossorigin, and referrerpolicy attributes
	 * to the default cdnjs Font Awesome stylesheet tag.
	 *
	 * @since 1.1.0
	 * @param string $html   The `<link>` tag HTML.
	 * @param string $handle The registered style handle.
	 * @param string $href   The stylesheet URL.
	 * @param string $media  The stylesheet media attribute.
	 * @return string Filtered `<link>` tag HTML.
	 */
	public static function filter_font_awesome_tag( string $html, string $handle, string $href, string $media ): string { // phpcs:ignore Generic.CodeAnalysis.UnusedFunctionParameter.FoundAfterLastUsed -- Required by WordPress style_loader_tag filter signature.
		if ( 'mds-font-awesome' !== $handle || str_contains( $html, 'integrity=' ) ) {
			return $html;
		}
		if ( self::FA_CDN_URL !== $href ) {
			return $html;
		}

		$sri_attrs = sprintf(
			' integrity="%s" crossorigin="anonymous" referrerpolicy="no-referrer"',
			esc_attr( self::FA_CDN_INTEGRITY )
		);

		return str_replace( ' />', $sri_attrs . ' />', $html );
	}

	/**
	 * Redirects release pages to their configured purchase URL.
	 *
	 * @since 0.9.0
	 */
	public static function handle_global_redirect(): void {
		if ( is_admin() || ! is_singular( 'release' ) ) {
			return;
		}
		if ( get_option( 'mds_rs_global_redirect', '0' ) !== '1' ) {
			return;
		}

		$post_id = get_queried_object_id();
		if ( ! $post_id ) {
			return;
		}

		$primary_buy_now = \MDS\ReleaseStudio\Core\ReleaseModel::get_primary_buy_now_url( $post_id );
		if ( '' === $primary_buy_now ) {
			return;
		}

		$target_url  = esc_url_raw( $primary_buy_now );
		$current_url = home_url( add_query_arg( array(), $GLOBALS['wp']->request ?? '' ) );
		if ( empty( $target_url ) || untrailingslashit( $target_url ) === untrailingslashit( $current_url ) ) {
			return;
		}

		$target_host = wp_parse_url( $target_url, PHP_URL_HOST );
		if ( $target_host ) {
			add_filter(
				'allowed_redirect_hosts',
				static function ( $hosts ) use ( $target_host ) {
					$hosts[] = $target_host;
					return $hosts;
				}
			);
		}

		wp_safe_redirect( $target_url, 302 );
		exit;
	}

	/**
	 * Enqueues assets required by plugin admin screens.
	 *
	 * @since 0.9.0
	 */
	public static function admin_assets(): void {
		$screen              = get_current_screen();
		$is_content_screen   = $screen
			&& in_array( $screen->base, array( 'post', 'edit' ), true )
			&& in_array( $screen->post_type, array( 'release', 'artist' ), true );
		$is_label_screen     = $screen
			&& in_array( $screen->base, array( 'post', 'edit' ), true )
			&& 'label' === $screen->post_type;
		$is_taxonomy_screen  = $screen
			&& in_array( $screen->base, array( 'edit-tags', 'term' ), true )
			&& in_array( $screen->taxonomy, array( 'release_type', 'release_media_format', 'release_tag' ), true );
		$is_dashboard_screen = $screen && 'toplevel_page_' . \MDS\ReleaseStudio\Admin\Dashboard::MENU_SLUG === $screen->id;
		$is_settings_screen  = $screen && str_ends_with( (string) $screen->id, '_page_mds-release-settings' );
		$is_csv_screen       = $screen && str_ends_with( (string) $screen->id, '_page_mds-release-csv' );

		if ( $is_dashboard_screen || $is_settings_screen || $is_csv_screen || $is_content_screen || $is_label_screen || $is_taxonomy_screen ) {
			$sdk_ui = MDS_RS_PATH . 'sdk/ui/AdminUiLoader.php';
			if ( file_exists( $sdk_ui ) ) {
				require_once $sdk_ui;
				if ( class_exists( '\MDS\AdminUi\AdminUiLoader' ) ) {
					\MDS\AdminUi\AdminUiLoader::register( \MDS\AdminUi\AdminUiLoader::VERSION, MDS_RS_URL . 'sdk/ui/', MDS_RS_PATH . 'sdk/ui/' );
					\MDS\AdminUi\AdminUiLoader::enqueue();
				}
			}
		}

		if ( $is_dashboard_screen ) {
			return;
		}

		$icon_picker_script = 'js/icon-picker.js';
		if ( ! wp_script_is( 'mds-rs-icon-picker', 'registered' ) ) {
			wp_register_script(
				'mds-rs-icon-picker',
				MDS_RS_URL . $icon_picker_script,
				array( 'wp-element', 'wp-components', 'wp-i18n', 'wp-a11y', \MDS\AdminUi\AdminUiLoader::SCRIPT_HANDLE ),
				filemtime( MDS_RS_PATH . $icon_picker_script ),
				true
			);
			wp_set_script_translations( 'mds-rs-icon-picker', 'mds-release-studio', MDS_RS_PATH . 'languages' );
		}

		if ( $is_taxonomy_screen ) {
			wp_enqueue_style( 'wp-components' );
			$stylesheet = 'css/admin-styles.css';
			wp_enqueue_style( 'mds-admin-view-styles', MDS_RS_URL . $stylesheet, array(), filemtime( MDS_RS_PATH . $stylesheet ) );
			if ( in_array( $screen->taxonomy, array( 'release_type', 'release_media_format' ), true ) ) {
				wp_enqueue_script( 'mds-rs-icon-picker' );
				self::enqueue_font_awesome();
			}
		}

		if ( $is_content_screen || $is_label_screen || $is_settings_screen || $is_csv_screen ) {
			$stylesheet = 'css/admin-styles.css';
			wp_enqueue_style( 'mds-admin-view-styles', MDS_RS_URL . $stylesheet, array(), filemtime( MDS_RS_PATH . $stylesheet ) );
			\MDS\ReleaseStudio\Core\TemplateLoader::enqueue_editable_style( 'mds-admin-styles', $stylesheet, array( 'mds-admin-view-styles' ), 'css/admin-defaults.css' );
		}

		if ( $is_content_screen ) {
			wp_enqueue_media();

			\MDS\ReleaseStudio\Core\TemplateLoader::enqueue_editable_script(
				'mds-meta-boxes-js',
				'js/meta-boxes.js',
				array( 'jquery', 'wp-a11y' ),
				true
			);

			if ( 'post' === $screen->base && 'release' === $screen->post_type ) {
				wp_enqueue_style( 'wp-components' );
				$editor_script = 'js/release-editor.js';
				wp_enqueue_script(
					'mds-rs-release-editor',
					MDS_RS_URL . $editor_script,
					array( 'wp-element', 'wp-components', 'wp-i18n', 'wp-a11y', \MDS\AdminUi\AdminUiLoader::SCRIPT_HANDLE ),
					filemtime( MDS_RS_PATH . $editor_script ),
					true
				);
				$post_id     = isset( $_GET['post'] ) ? absint( wp_unslash( $_GET['post'] ) ) : (int) get_the_ID(); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only post ID on edit screen.
				$editor_post = $post_id ? get_post( $post_id ) : null;
				if ( ! $editor_post instanceof \WP_Post ) {
					$editor_post = get_default_post_to_edit( 'release', false );
				}
				wp_add_inline_script(
					'mds-rs-release-editor',
					'var mdsReleaseEditorData = ' . wp_json_encode(
						array_merge(
							\MDS\ReleaseStudio\Admin\AdminInterface::get_release_editor_client_data( $editor_post ),
							array( 'themeScheme' => ThemeScheme::detect() )
						)
					) . ';',
					'before'
				);
				wp_set_script_translations( 'mds-rs-release-editor', 'mds-release-studio', MDS_RS_PATH . 'languages' );
			}

			if ( 'post' === $screen->base && 'artist' === $screen->post_type ) {
				wp_enqueue_style( 'wp-components' );
				$artist_script = 'js/artist-editor.js';
				wp_enqueue_script(
					'mds-rs-artist-editor',
					MDS_RS_URL . $artist_script,
					array( 'wp-element', 'wp-components', 'wp-i18n', 'wp-a11y', \MDS\AdminUi\AdminUiLoader::SCRIPT_HANDLE ),
					filemtime( MDS_RS_PATH . $artist_script ),
					true
				);
				$post_id     = isset( $_GET['post'] ) ? absint( wp_unslash( $_GET['post'] ) ) : (int) get_the_ID(); // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only post ID on edit screen.
				$editor_post = $post_id ? get_post( $post_id ) : null;
				if ( ! $editor_post instanceof \WP_Post ) {
					$editor_post = get_default_post_to_edit( 'artist', false );
				}
				wp_add_inline_script(
					'mds-rs-artist-editor',
					'var mdsArtistEditorData = ' . wp_json_encode(
						array_merge(
							\MDS\ReleaseStudio\Admin\AdminInterface::get_artist_editor_client_data( $editor_post ),
							array( 'themeScheme' => ThemeScheme::detect() )
						)
					) . ';',
					'before'
				);
				wp_set_script_translations( 'mds-rs-artist-editor', 'mds-release-studio', MDS_RS_PATH . 'languages' );
			}
		}

		if ( $screen && 'post' === $screen->base && in_array( $screen->post_type, array( 'release', 'artist', 'label' ), true ) ) {
			$ajax_save_script = 'js/cpt-ajax-save.js';
			if ( file_exists( MDS_RS_PATH . $ajax_save_script ) ) {
				wp_enqueue_script(
					'mds-rs-cpt-ajax-save',
					MDS_RS_URL . $ajax_save_script,
					array( 'wp-a11y' ),
					(string) filemtime( MDS_RS_PATH . $ajax_save_script ),
					true
				);
			}
		}

		if ( $is_csv_screen ) {
			wp_enqueue_style( 'wp-components' );
			$wizard_script = 'js/csv-wizard.js';
			wp_enqueue_script(
				'mds-rs-csv-wizard',
				MDS_RS_URL . $wizard_script,
				array( 'wp-element', 'wp-components', 'wp-i18n', 'wp-a11y', 'wp-api-fetch', \MDS\AdminUi\AdminUiLoader::SCRIPT_HANDLE ),
				file_exists( MDS_RS_PATH . $wizard_script ) ? (string) filemtime( MDS_RS_PATH . $wizard_script ) : MDS_RS_VERSION,
				true
			);
			$release_types = array( 'Single', 'EP', 'Album', 'Digital' );
			$terms         = get_terms(
				array(
					'taxonomy'   => 'release_type',
					'hide_empty' => false,
				)
			);
			if ( is_array( $terms ) && ! empty( $terms ) ) {
				$release_types = array_values(
					array_unique(
						array_merge(
							$release_types,
							array_map(
								static fn( $term ): string => (string) $term->name,
								$terms
							)
						)
					)
				);
			}
			wp_add_inline_script(
				'mds-rs-csv-wizard',
				'var mdsCsvWizardData = ' . wp_json_encode(
					array(
						'restBase'     => esc_url_raw( rest_url( 'mds/v1/csv' ) ),
						'nonce'        => wp_create_nonce( 'wp_rest' ),
						'isHub'        => \MDS\ReleaseStudio\Core\Sync::is_hub(),
						'isMultisite'  => is_multisite(),
						'targetFields' => \MDS\ReleaseStudio\Admin\ImportFieldMapper::target_fields(),
						'aiStatus'     => \MDS\ReleaseStudio\Admin\ImportFieldMapper::ai_status(),
						'counts'       => \MDS\ReleaseStudio\Admin\ImportExportHandler::catalog_counts(),
						'releaseTypes' => $release_types,
						'version'      => MDS_RS_VERSION,
						'iconSvg'      => \MDS\ReleaseStudio\Core\BrandIcon::svg(),
					)
				) . ';',
				'before'
			);
			wp_set_script_translations( 'mds-rs-csv-wizard', 'mds-release-studio', MDS_RS_PATH . 'languages' );
		}
	}
}
