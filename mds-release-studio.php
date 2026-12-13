<?php
/**
 * Plugin Name: MDS Release Studio
 * Plugin URI: https://mustydungeon.com
 * Description: Standalone WordPress.org-pristine Artist and Release baseline with catalog editing, native presentation, and extension contracts.
 * Version: 3.2.3
 * Requires at least: 7.0
 * Requires PHP: 8.0
 * Author: Musty Dungeon Studios
 * Author URI: https://mustydungeon.com
 * License: GPL-3.0-or-later
 * License URI: https://www.gnu.org/licenses/gpl-3.0.html
 * Text Domain: mds-release-studio
 * Domain Path: /languages
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 */

declare(strict_types=1);

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! defined( 'MDS_RS_VERSION' ) ) {
	define( 'MDS_RS_VERSION', '3.2.3' );
}
if ( ! defined( 'MDS_RS_API_VERSION' ) ) {
	define( 'MDS_RS_API_VERSION', '3.0.0' );
}
if ( ! defined( 'MDS_RS_FILE' ) ) {
	define( 'MDS_RS_FILE', __FILE__ );
}
if ( ! defined( 'MDS_RS_PATH' ) ) {
	define( 'MDS_RS_PATH', plugin_dir_path( __FILE__ ) );
}
if ( ! defined( 'MDS_RS_URL' ) ) {
	define( 'MDS_RS_URL', plugin_dir_url( __FILE__ ) );
}
if ( ! defined( 'MDS_RS_BASENAME' ) ) {
	define( 'MDS_RS_BASENAME', plugin_basename( __FILE__ ) );
}

if ( ! defined( 'MDS_RS_MAIN_FILE' ) ) {
	define( 'MDS_RS_MAIN_FILE', MDS_RS_FILE );
}

$mds_rs_autoload = MDS_RS_PATH . 'vendor/autoload.php';
if ( is_readable( $mds_rs_autoload ) ) {
	require_once $mds_rs_autoload;
}

$mds_rs_suite_sdk    = MDS_RS_PATH . 'sdk/suite';
$mds_rs_suite_loader = $mds_rs_suite_sdk . '/SuiteSdkLoader.php';
if ( is_readable( $mds_rs_suite_loader ) ) {
	require_once $mds_rs_suite_loader;
	if ( class_exists( '\MDS\SuiteSdk\SuiteSdkLoader' ) ) {
		$mds_rs_sdk_version_file = $mds_rs_suite_sdk . '/version.php';
		$mds_rs_sdk_version      = is_readable( $mds_rs_sdk_version_file ) ? (string) require $mds_rs_sdk_version_file : '1.0.0';
		$mds_rs_suite_url        = MDS_RS_URL . 'sdk/suite/';
		\MDS\SuiteSdk\SuiteSdkLoader::register( $mds_rs_sdk_version, $mds_rs_suite_sdk, $mds_rs_suite_url );
		\MDS\SuiteSdk\SuiteSdkLoader::register_asset_url( $mds_rs_suite_url );
	}
}

if ( class_exists( \MDS\ReleaseStudio\Plugin::class ) ) {
	\MDS\ReleaseStudio\Plugin::register_hooks();
}
