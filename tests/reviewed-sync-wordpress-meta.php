<?php
/**
 * Exercise the UUID policy against actual WordPress metadata registration/capability mapping.
 *
 * This uses synthetic in-memory records and does not bootstrap the site or touch its database.
 * Run with: php tests/reviewed-sync-wordpress-meta.php
 */

declare(strict_types=1);

$wp_root = dirname( __DIR__, 4 );
$wp_includes = $wp_root . DIRECTORY_SEPARATOR . 'wp-includes';
if ( ! is_file( $wp_includes . DIRECTORY_SEPARATOR . 'capabilities.php' ) ) {
	echo "WordPress core unavailable; metadata permission checks skipped.\n";
	exit( 0 );
}
define( 'ABSPATH', $wp_root . DIRECTORY_SEPARATOR );
define( 'WPINC', 'wp-includes' );

class WP_Post {
	public $ID = 10;
	public $post_type = 'artist';
}
class WP_User {
	public function has_cap( $cap, ...$args ): bool {
		foreach ( map_meta_cap( $cap, 1, ...$args ) as $mapped ) {
			if ( 'edit_posts' !== $mapped || empty( $GLOBALS['can_edit'] ) ) {
				return false;
			}
		}
		return true;
	}
}
function wp_get_current_user() { return new WP_User(); }
function get_post( $id ) { return 10 === $id ? new WP_Post() : null; }
function get_post_type( $id ) { return 10 === $id ? 'artist' : false; }
function get_post_type_object( $type ) { return (object) array( 'map_meta_cap' => false, 'cap' => (object) array( 'edit_post' => 'edit_posts' ) ); }
function get_post_meta( $id, $key = '', $single = false ) {
	$values = $GLOBALS['uuid_values'];
	return $single ? ( $values[0] ?? '' ) : $values;
}
function wp_parse_args( $args, $defaults = array() ) { return array_merge( $defaults, (array) $args ); }
function __return_false() { return false; }
function __return_true() { return true; }

require $wp_includes . DIRECTORY_SEPARATOR . 'plugin.php';
require $wp_includes . DIRECTORY_SEPARATOR . 'meta.php';
require $wp_includes . DIRECTORY_SEPARATOR . 'capabilities.php';
require __DIR__ . '/../vendor/autoload.php';
require __DIR__ . '/../sdk/suite/src/Catalog/EntityResolver.php';

function assert_reviewed_meta( bool $value, string $message ): void {
	if ( ! $value ) {
		throw new RuntimeException( $message );
	}
}

$GLOBALS['can_edit'] = true;
$GLOBALS['uuid_values'] = array( 'artist-uuid' );
$payload = array( 'uuid' => 'artist-uuid', 'meta' => array( '_mds_artist_uuid' => array( 'artist-uuid' ) ) );
$method = new ReflectionMethod( MDS\ReleaseStudio\Core\Sync::class, 'reviewed_artist_uuid_allowed' );
$method->setAccessible( true );

assert_reviewed_meta( ! current_user_can( 'edit_post_meta', 10, '_mds_artist_uuid' ), 'WordPress must deny unregistered protected metadata by default.' );
assert_reviewed_meta( $method->invoke( null, 10, $payload ), 'The authorized Artist picker accessor must allow its exact unregistered UUID.' );

add_filter( 'auth_post_meta__mds_artist_uuid_for_artist', '__return_false' );
assert_reviewed_meta( ! $method->invoke( null, 10, $payload ), 'An explicit denial filter must take precedence even when metadata is unregistered.' );
remove_filter( 'auth_post_meta__mds_artist_uuid_for_artist', '__return_false' );
register_meta( 'post', '_mds_artist_uuid', array( 'object_subtype' => 'artist', 'auth_callback' => '__return_false' ) );
assert_reviewed_meta( ! $method->invoke( null, 10, $payload ), 'Registered explicit denial must take precedence over the picker accessor.' );
unregister_meta_key( 'post', '_mds_artist_uuid', 'artist' );
register_meta( 'post', '_mds_artist_uuid', array( 'object_subtype' => 'artist', 'auth_callback' => '__return_true' ) );
assert_reviewed_meta( current_user_can( 'edit_post_meta', 10, '_mds_artist_uuid' ), 'Registered authorization must permit the metadata capability.' );
assert_reviewed_meta( $method->invoke( null, 10, $payload ), 'An explicitly authorized registered UUID must pass.' );
$GLOBALS['can_edit'] = false;
assert_reviewed_meta( ! $method->invoke( null, 10, $payload ), 'A user without the existing editor permission must be denied.' );

echo "WordPress protected metadata permission checks passed.\n";
