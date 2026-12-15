<?php
/**
 * Remote & Co-Located Contextual Help Tray Client (`MDS\SuiteSdk\Help\HelpTrayClient`).
 *
 * Renders the native WordPress `WP_Screen` Contextual Help Tray and WCAG 2.2 AA
 * Help Detail Modal on customer sites without requiring `mds-docs` locally.
 * The host plugin owns the authenticated query/ask transport contract.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.0.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Help;

use WP_Screen;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Fallback Help Tray client when mds-docs is not locally active.
 */
final class HelpTrayClient {

	/**
	 * Active screen context.
	 *
	 * @var array<string, mixed>|null
	 */
	private static ?array $active_context = null;

	/**
	 * Host-provided Help transport and asset configuration.
	 *
	 * @var array{asset_base:string,asset_version:string,query_endpoint:string,ask_endpoint:string}
	 */
	private static array $config = array(
		'asset_base'     => '',
		'asset_version'  => '',
		'query_endpoint' => '/mds-system-manager/v1/help/query',
		'ask_endpoint'   => '/mds-system-manager/v1/help/ask',
	);

	/**
	 * Register the Help Tray fallback when MDS Docs is not locally active.
	 *
	 * @param array<string, mixed> $config Host-provided endpoints and asset location.
	 * @return void
	 */
	public static function register_hooks( array $config = array() ): void {
		if ( class_exists( '\MDS\Docs\Plugin' ) ) {
			return;
		}

		self::$config = array_merge(
			self::$config,
			array(
				'asset_base'     => trailingslashit( (string) ( $config['asset_base'] ?? '' ) ),
				'asset_version'  => (string) ( $config['asset_version'] ?? '' ),
				'query_endpoint' => (string) ( $config['query_endpoint'] ?? self::$config['query_endpoint'] ),
				'ask_endpoint'   => (string) ( $config['ask_endpoint'] ?? self::$config['ask_endpoint'] ),
			)
		);

		if ( is_admin() ) {
			add_action( 'current_screen', array( self::class, 'attach_help_tabs' ), 25 );
			add_action( 'admin_enqueue_scripts', array( self::class, 'enqueue_assets' ), 25 );
		}
	}

	/**
	 * Attaches native WP_Screen help tabs on MDS admin screens.
	 *
	 * @param WP_Screen $screen Active screen.
	 * @return void
	 */
	public static function attach_help_tabs( WP_Screen $screen ): void {
		if ( ! current_user_can( 'edit_posts' ) || class_exists( '\MDS\Docs\Plugin' ) ) {
			return;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only screen slug detection.
		$page_slug = isset( $_GET['page'] ) ? sanitize_key( (string) wp_unslash( $_GET['page'] ) ) : '';
		$post_type = (string) $screen->post_type;

		$plugin   = '';
		$label    = '';
		$prefixes = array(
			'mds-system-manager' => array( 'mds-system-manager', 'MDS System Manager' ),
			'mds-design-studio'  => array( 'mds-system-manager', 'Design Studio' ),
			'mds-cloud-gateway'  => array( 'mds-cloud-gateway', 'MDS Cloud Gateway' ),
			'mds-gw'             => array( 'mds-cloud-gateway', 'MDS Cloud Gateway' ),
			'mds-backstage'      => array( 'mds-backstage', 'Backstage' ),
			'mds-release'        => array( 'mds-release-studio', 'Release Studio' ),
			'mds-rs'             => array( 'mds-release-studio', 'Release Studio' ),
			'mds-frontstage'     => array( 'mds-frontstage', 'Frontstage' ),
			'mds-commerce'       => array( 'mds-commerce', 'Commerce' ),
			'mds-promote'        => array( 'mds-promote', 'Promote' ),
			'mds-catalog'        => array( 'mds-catalog', 'Catalog' ),
			'mds-rights'         => array( 'mds-rights', 'Rights' ),
			'mds-docs'           => array( 'mds-docs', 'MDS Docs' ),
		);
		foreach ( $prefixes as $prefix => $context ) {
			if ( str_starts_with( $page_slug, $prefix ) || str_contains( (string) $screen->id, '_page_' . $prefix ) ) {
				$plugin = $context[0];
				$label  = $context[1];
				break;
			}
		}
		if ( '' === $plugin && in_array( $post_type, array( 'release', 'artist' ), true ) ) {
			$plugin = 'mds-release-studio';
			$label  = 'Release Studio ' . ucfirst( $post_type );
		}

		if ( '' === $plugin ) {
			return;
		}

		self::$active_context = array(
			'plugin'       => $plugin,
			'screen_label' => $label,
		);

		if ( null === $screen->get_help_tab( 'mds-sdk-context-topics' ) ) {
			$screen->add_help_tab(
				array(
					'id'       => 'mds-sdk-context-topics',
					'title'    => __( 'This Screen', 'mds-system-manager' ),
					'callback' => array( self::class, 'render_topics_tab' ),
				)
			);
		}

		if ( null === $screen->get_help_tab( 'mds-sdk-ai-search' ) ) {
			$screen->add_help_tab(
				array(
					'id'       => 'mds-sdk-ai-search',
					'title'    => __( 'Ask Docs (AI)', 'mds-system-manager' ),
					'callback' => array( self::class, 'render_ai_tab' ),
				)
			);
		}
	}

	/**
	 * Renders the contextual topics tab.
	 *
	 * @return void
	 */
	public static function render_topics_tab(): void {
		$plugin       = (string) ( self::$active_context['plugin'] ?? '' );
		$label        = (string) ( self::$active_context['screen_label'] ?? '' );
		$topics       = array(
			'overview-getting-started' => __( 'Overview & Getting Started', 'mds-system-manager' ),
			'core-workflows'           => __( 'Core Workflows', 'mds-system-manager' ),
			'settings-customization'   => __( 'Settings & Customization', 'mds-system-manager' ),
			'troubleshooting-faq'      => __( 'Troubleshooting & FAQ', 'mds-system-manager' ),
		);
		$descriptions = array(
			'overview-getting-started' => __( 'Learn what this product manages, its prerequisites, and the first steps to get started.', 'mds-system-manager' ),
			'core-workflows'           => __( 'Follow the primary workflows and complete common tasks from start to finish.', 'mds-system-manager' ),
			'settings-customization'   => __( 'Review the available settings, defaults, and supported customization options.', 'mds-system-manager' ),
			'troubleshooting-faq'      => __( 'Find answers to common issues, diagnostics, and recovery questions.', 'mds-system-manager' ),
		);

		echo '<div class="mds-docs-tray"><p class="mds-docs-tray__intro">';
		printf(
			/* translators: %s: active admin screen label */
			esc_html__( 'Contextual documentation for %s. Select any guide below to open it in a popup without leaving this screen.', 'mds-system-manager' ),
			'<strong id="mds-docs-tray-screen-label">' . esc_html( $label ) . '</strong>'
		);
		echo '</p><ul class="mds-docs-tray__list">';
		foreach ( $topics as $sec_slug => $sec_label ) {
			printf(
				'<li class="mds-docs-tray__item"><button type="button" class="button-link mds-docs-help-open" data-plugin="%1$s" data-tab="manual" data-section="%2$s" data-heading="">%3$s</button><p class="mds-docs-tray__excerpt" data-mds-docs-excerpt="1" data-load-state="pending" data-plugin="%1$s" data-section="%2$s">%4$s</p></li>',
				esc_attr( $plugin ),
				esc_attr( $sec_slug ),
				esc_html( $sec_label ),
				esc_html( $descriptions[ $sec_slug ] )
			);
		}
		echo '</ul></div>';
	}

	/**
	 * Renders the AI Ask Docs tab.
	 *
	 * @return void
	 */
	public static function render_ai_tab(): void {
		?>
		<div class="mds-docs-tray mds-docs-tray--ai">
			<form id="mds-docs-tray-ai-form">
				<label for="mds-docs-tray-question"><?php esc_html_e( 'Ask a plain-English question:', 'mds-backstage' ); ?></label>
				<div class="mds-docs-tray__row">
					<input type="search" id="mds-docs-tray-question" class="regular-text" minlength="2" required />
					<button type="submit" class="button button-primary"><?php esc_html_e( 'Ask Docs', 'mds-backstage' ); ?></button>
				</div>
				<label class="mds-docs-tray__scope">
					<input type="checkbox" id="mds-docs-tray-scope-all" />
					<span><?php esc_html_e( 'Search across all MDS plugins', 'mds-backstage' ); ?></span>
				</label>
			</form>
			<div id="mds-docs-tray-results" role="status" aria-live="polite"></div>
		</div>
		<?php
	}

	/**
	 * Enqueues minimal inline modal/tray config on matched screens when mds-docs is remote.
	 *
	 * @return void
	 */
	public static function enqueue_assets(): void {
		if ( null === self::$active_context || class_exists( '\MDS\Docs\Plugin' ) ) {
			return;
		}

		wp_enqueue_script( 'wp-api-fetch' );
		wp_enqueue_script( 'wp-a11y' );

		$config = array(
			'queryEndpoint' => self::$config['query_endpoint'],
			'askEndpoint'   => self::$config['ask_endpoint'],
			'defaultPlugin' => (string) ( self::$active_context['plugin'] ?? '' ),
			'screenLabel'   => (string) ( self::$active_context['screen_label'] ?? '' ),
		);

		$asset_base = self::$config['asset_base'];
		$version    = self::$config['asset_version'];
		if ( '' !== $asset_base ) {
			wp_enqueue_style(
				'mds-sdk-help-tray',
				$asset_base . 'assets/help-tray.css',
				array(),
				$version
			);
			wp_enqueue_script(
				'mds-sdk-help-tray',
				$asset_base . 'assets/help-tray.js',
				array( 'wp-api-fetch', 'wp-a11y' ),
				$version,
				true
			);
		}

		wp_add_inline_script(
			'wp-api-fetch',
			'window.MdsDocsHelpConfig = ' . wp_json_encode( $config ) . ';',
			'after'
		);
	}
}
