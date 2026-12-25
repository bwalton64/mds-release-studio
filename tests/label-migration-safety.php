<?php
/**
 * Verify that normal admin requests do not start Label migration.
 */
declare(strict_types=1);

define( 'ABSPATH', __DIR__ );
$GLOBALS['label_migration_hooks'] = array();

function add_action( $hook, $callback, $priority = 10 ): void {
	$GLOBALS['label_migration_hooks'][] = array( $hook, $callback, $priority );
}

require __DIR__ . '/../src/Core/LabelMigration.php';
\MDS\ReleaseStudio\Core\LabelMigration::register_hooks();

if ( ! empty( $GLOBALS['label_migration_hooks'] ) ) {
	throw new RuntimeException( 'Label migration must not run on normal admin requests.' );
}
echo "Automatic Label migration is disabled.\n";
