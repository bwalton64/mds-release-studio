<?php
/**
 * Release Studio bootstrap.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers the plugin's lifecycle and runtime callbacks.
 */
final class Plugin {

	/** Registers the plugin lifecycle and bootstrap hooks. */
	public static function register_hooks(): void {
		// During activation, WordPress includes the plugin after plugins_loaded.
		register_activation_hook( MDS_RS_FILE, array( \MDS\ReleaseStudio\Core\PostTypes::class, 'activate' ) );
		register_deactivation_hook( MDS_RS_FILE, array( \MDS\ReleaseStudio\Core\PostTypes::class, 'deactivate' ) );
		add_action( 'plugins_loaded', array( self::class, 'init' ), 0 );
		add_action( 'init', array( self::class, 'load_textdomain' ) );
	}

	/**
	 * Loads the plugin text domain on `init` per WordPress 6.7+ / 7.x guidelines.
	 *
	 * @since 1.1.0
	 */
	public static function load_textdomain(): void {
		load_plugin_textdomain( 'mds-release-studio', false, dirname( MDS_RS_BASENAME ) . '/languages' );
	}

	/** Registers the hooks for each plugin component (v3.0 WP.org Pristine Catalog Data Engine). */
	public static function init(): void {
		\MDS\ReleaseStudio\Presentation\RuntimeAdapter::register();
		\MDS\ReleaseStudio\Core\Cache::register_hooks();
		\MDS\ReleaseStudio\Frontend\ThemeScheme::register_hooks();
		\MDS\ReleaseStudio\Frontend\Assets::register_hooks();
		\MDS\ReleaseStudio\Core\PostTypes::register_hooks();
		\MDS\ReleaseStudio\Core\DistributorTaxonomy::register_hooks();
		\MDS\ReleaseStudio\Core\RoyaltySocietyTaxonomy::register_hooks();
		\MDS\ReleaseStudio\Core\StreamingProviderTaxonomy::register_hooks();
		\MDS\ReleaseStudio\Core\SplitRoleTaxonomy::register_hooks();
		\MDS\ReleaseStudio\Core\TrackModel::register_hooks();
		\MDS\ReleaseStudio\Core\LyricModel::register_hooks();
		\MDS\ReleaseStudio\Core\LabelModel::register_hooks();
		\MDS\ReleaseStudio\Core\LabelMigration::register_hooks();
		\MDS\ReleaseStudio\Core\ReleaseModel::register_hooks();
		\MDS\ReleaseStudio\Core\ArtworkGallery::register_hooks();
		\MDS\ReleaseStudio\Core\TdmCompliance::register_hooks();
		\MDS\ReleaseStudio\Core\CatalogQuery::register_hooks();
		\MDS\ReleaseStudio\Frontend\SchemaPublisher::register_hooks();
		\MDS\ReleaseStudio\Admin\Dashboard::register_hooks();
		\MDS\ReleaseStudio\Admin\ReleasePipelineApi::register_hooks();
		\MDS\ReleaseStudio\Admin\ArtistOnboarding::register_hooks();
		\MDS\ReleaseStudio\Admin\AdminInterface::register_hooks();
		\MDS\ReleaseStudio\Admin\SettingsApi::register_hooks();
		\MDS\ReleaseStudio\Admin\Editor::register_hooks();
		\MDS\ReleaseStudio\Admin\StudioHost::register_hooks();
		\MDS\ReleaseStudio\Frontend\FrontendTemplates::register_hooks();
		\MDS\ReleaseStudio\Frontend\BlockTemplates::register_hooks();
		\MDS\ReleaseStudio\Blocks\BlockDefaults::register_hooks();
		\MDS\ReleaseStudio\Blocks\GutenbergBlocks::register_hooks();
		\MDS\ReleaseStudio\Frontend\ArtistRouting::register_hooks();
		\MDS\ReleaseStudio\Api\RestApi::register_hooks();
		\MDS\ReleaseStudio\Api\Abilities::register_hooks();

		/**
		 * Fires once Release Studio core components are bootstrapped.
		 *
		 * Companion plugins should hook `mds_rs_loaded` (or check `MDS_RS_API_VERSION`)
		 * to register their integration hooks safely after Core is initialized.
		 *
		 * @since 2.0.0
		 *
		 * @param string $api_version Core Extension API semantic version.
		 */
		do_action( 'mds_rs_loaded', defined( 'MDS_RS_API_VERSION' ) ? MDS_RS_API_VERSION : \MDS\ReleaseStudio\Api\ExtensionApi::API_VERSION );
	}
}
