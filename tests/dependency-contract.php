<?php
/**
 * Release Studio companion dependency contract tests.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

$plugin_root = dirname( __DIR__, 2 );
$companions  = array(
	'mds-backstage' => 'mds-backstage.php',
	'mds-commerce'  => 'mds-commerce.php',
	'mds-promote'   => 'mds-promote.php',
	'mds-frontstage' => 'mds-frontstage.php',
	'mds-catalog'   => 'mds-catalog.php',
	'mds-rights'    => 'mds-rights.php',
);

$passed = 0;
$failed = 0;

/**
 * Report one dependency contract assertion.
 */
function dependency_assert( bool $condition, string $label ): void {
	global $passed, $failed;

	if ( $condition ) {
		echo "[PASS] {$label}\n";
		++$passed;
		return;
	}

	echo "[FAIL] {$label}\n";
	++$failed;
}

foreach ( $companions as $slug => $entrypoint ) {
	$source = (string) file_get_contents( $plugin_root . '/' . $slug . '/' . $entrypoint );

	dependency_assert(
		1 === preg_match( '/^\s*\*\s+Requires Plugins:\s+mds-release-studio\s*$/m', $source ),
		"{$slug} declares Release Studio as its only package dependency"
	);
	dependency_assert(
		1 === preg_match( "/required_hosts\\s*=\\s*array\\(\\s*'mds-release-studio'\\s*\\);/", $source ),
		"{$slug} guards only the Release Studio host at runtime"
	);
}

$release_studio = (string) file_get_contents( dirname( __DIR__ ) . '/mds-release-studio.php' );
dependency_assert(
	false !== strpos( $release_studio, "define( 'MDS_RS_API_VERSION', '3.0.0' );" ),
	'Release Studio publishes the extension API constant before companion boot'
);

$dashboard_bootstrap = (string) file_get_contents( dirname( __DIR__ ) . '/js/rs-dashboard-app.js' );
dependency_assert(
	false !== strpos( $dashboard_bootstrap, 'cfg.initialData' ),
	'Release Studio hydrates dashboard data before the first REST response'
);

$catalog_bootstrap = (string) file_get_contents( $plugin_root . '/mds-catalog/mds-catalog.php' );
dependency_assert(
	false !== strpos( $catalog_bootstrap, "define( 'MDS_CAT_API_VERSION', '1.0.0' );" ),
	'Catalog Studio publishes its API contract constant before companion boot'
);

echo "\n{$passed} passed, {$failed} failed\n";
exit( $failed > 0 ? 1 : 0 );
