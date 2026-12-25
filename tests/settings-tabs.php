<?php
/**
 * Standalone checks for extension tab registration.
 *
 * Run with: php tests/settings-tabs.php
 */

declare(strict_types=1);
define( 'ABSPATH', __DIR__ );

class MDS_RS_Logger {
	public static $failures = array();
	public static function report_failure( $message ) {
		self::$failures[] = $message;
	}
}
function apply_filters( $hook, $value ) {
	return $GLOBALS['tabs'][ $hook ] ?? $value;
}
function sanitize_key( $value ) {
	return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( $value ) );
}

require __DIR__ . '/../vendor/autoload.php';
use MDS\ReleaseStudio\Admin\AdminInterface;
class_alias( 'MDS_RS_Logger', 'MDS\\ReleaseStudio\\Core\\Logger' );

$render = static function () {};
$GLOBALS['tabs'] = array(
	'mds_rs_site_settings_tabs' => array(
		'example' => array( 'label' => 'Example', 'render' => $render ),
		'release-meta' => array( 'label' => 'Collision', 'render' => $render ),
		'bad slug' => array( 'label' => 'Invalid', 'render' => $render ),
		'missing' => array( 'label' => 'No callback' ),
	),
);
$site = AdminInterface::extension_tabs( 'mds_rs_site_settings_tabs', array( 'release-meta' ) );
if ( array( 'example' ) !== array_keys( $site ) || 3 !== count( MDS_RS_Logger::$failures ) ) {
	throw new RuntimeException( 'Invalid or reserved extension tabs were not rejected.' );
}
echo "Extension tab checks passed.\n";

$submenu = array(
	'mds-release-studio'          => array(
		array( 'Settings', 'manage_options', 'mds-release-settings' ),
		array( 'Tools', 'edit_posts', 'mds-release-tools' ),
		array( 'Dashboard', 'edit_posts', 'mds-release-studio' ),
		array( 'Import / Export', 'manage_options', 'mds-release-csv' ),
		array( 'Companion', 'edit_posts', 'companion-page' ),
	),
	'edit.php?post_type=release' => array(
		array( 'Legacy companion', 'edit_posts', 'legacy-companion' ),
	),
);
AdminInterface::organize_releases_submenu();
$slugs = array_column( $submenu['mds-release-studio'], 2 );
if ( array( 'mds-release-studio', 'companion-page', 'legacy-companion', 'mds-release-tools', 'mds-release-csv', 'mds-release-settings' ) !== $slugs ) {
	throw new RuntimeException( 'Settings must follow Tools, Import / Export, and companion menu items.' );
}
echo "Release Studio menu ordering checks passed.\n";
