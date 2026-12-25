<?php
/**
 * Isolated reviewed sync contract checks using fake transports only.
 *
 * Run with: php tests/reviewed-sync.php
 */

declare(strict_types=1);

$GLOBALS['reviewed_denied_posts'] = array();
$GLOBALS['reviewed_meta_policy']  = array();
$GLOBALS['reviewed_registered']   = array();
function current_user_can( $capability, ...$args ): bool {
	if ( 'edit_post' === $capability ) {
		return ! in_array( $args[0], $GLOBALS['reviewed_denied_posts'], true );
	}
	if ( in_array( $capability, array( 'edit_post_meta', 'edit_term_meta' ), true ) ) {
		$key = $args[1];
		return array_key_exists( $key, $GLOBALS['reviewed_meta_policy'] )
			? $GLOBALS['reviewed_meta_policy'][ $key ]
			: '_' !== substr( $key, 0, 1 );
	}
	return in_array( $capability, array( 'edit_posts', 'read_post' ), true );
}
function get_registered_meta_keys( $type, $subtype = '' ): array {
	return 'artist' === $subtype ? $GLOBALS['reviewed_registered'] : array();
}
function has_filter( $hook ): bool {
	return '_mds_artist_uuid' === substr( $hook, strlen( 'auth_post_meta_' ) ) &&
		array_key_exists( '_mds_artist_uuid', $GLOBALS['reviewed_meta_policy'] );
}
function wp_get_attachment_url( $id ): string {
	return 'https://example.test/image.jpg';
}
function wp_get_attachment_metadata( $id ): array {
	return array( 'width' => 100, 'height' => 100 );
}
function get_post_mime_type( $id ): string {
	return 'image/jpeg';
}
function absint( $value ): int {
	return abs( (int) $value );
}
function wp_get_post_terms( $post_id, $taxonomy, $args = array() ): array {
	return isset( $args['fields'] ) ? array( 'CD' ) : array( (object) array( 'term_id' => 88, 'name' => 'CD' ) );
}
function get_term_meta( $id, $key, $single ) {
	return $GLOBALS['reviewed_term_meta'][ $key ] ?? '';
}

require __DIR__ . '/sync.php';
require __DIR__ . '/../sdk/suite/src/Catalog/EntityResolver.php';

use MDS\ReleaseStudio\Api\ExtensionApi;
use MDS\ReleaseStudio\Core\Sync;
use MDS\ReleaseStudio\Core\Sync\SyncTransportInterface;

$GLOBALS['posts'][11] = new WP_Post( 11, 'artist' );
$GLOBALS['meta'][11]  = array( '_mds_artist_uuid' => array( 'uuid-artist-11' ) );
$items = array(
	array( 'id' => 10, 'post_type' => 'artist', 'target_blog_ids' => array( 2 ) ),
	array( 'id' => 11, 'post_type' => 'artist', 'target_blog_ids' => array( 2 ) ),
);
$pushed = array();
$preview = ExtensionApi::preview_reviewed_batch( $items );
assert_sync( is_array( $preview ) && 2 === count( $preview ), 'Preview must include every selected record.' );
assert_sync( array() === $pushed, 'Preview must not dispatch writes.' );
assert_sync( array( 4, 2 ) === array_column( $preview['artist:10']['resolved_targets'], 'blog_id' ), 'Preview must retain all resolved destinations.' );
assert_sync( array( 2 ) === array_column( $preview['artist:10']['payload']['targets'], 'blog_id' ), 'Payload must contain only selected targets.' );
$default_preview = ExtensionApi::preview_reviewed_batch( array( array( 'id' => 10, 'post_type' => 'artist' ) ) );
assert_sync( $default_preview['artist:10']['resolved_targets'] === $default_preview['artist:10']['payload']['targets'], 'Default targets must match all resolved targets exactly.' );

$changed = $preview;
$changed['artist:10']['payload']['post']['post_title'] = 'Unreviewed mutation';
$result = ExtensionApi::broadcast_reviewed_batch( $changed );
assert_sync( is_wp_error( $result ) && array() === $pushed, 'Tampered snapshots must fail before writes.' );

$GLOBALS['meta'][11]['test_value'] = array( 'changed' );
$result = ExtensionApi::broadcast_reviewed_batch( $preview );
assert_sync( is_wp_error( $result ) && array() === $pushed, 'Stale second record must reject the entire batch.' );
unset( $GLOBALS['meta'][11]['test_value'] );

$GLOBALS['reviewed_denied_posts'] = array( 11 );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Every record must be authorized.' );
assert_sync( is_wp_error( ExtensionApi::broadcast_reviewed_batch( $preview ) ) && array() === $pushed, 'Authorization must be rechecked before apply.' );
$GLOBALS['reviewed_denied_posts'] = array();
$GLOBALS['reviewed_registered'] = array( '_mds_artist_uuid' => array( 'auth_callback' => '__return_false' ) );
$GLOBALS['reviewed_meta_policy']['_mds_artist_uuid'] = false;
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'An explicitly denied registered UUID must not be exposed.' );
assert_sync( is_wp_error( ExtensionApi::broadcast_reviewed_batch( $preview ) ) && array() === $pushed, 'UUID metadata permission must be rechecked before apply.' );
$GLOBALS['reviewed_meta_policy']['_mds_artist_uuid'] = true;
assert_sync( is_array( ExtensionApi::preview_reviewed_batch( $items ) ), 'An explicitly authorized registered UUID must be accepted.' );
$GLOBALS['reviewed_registered']  = array();
$GLOBALS['reviewed_meta_policy'] = array();
$GLOBALS['meta'][10]['_private']  = array( 'secret' );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Unregistered unrelated protected metadata must fail closed.' );
unset( $GLOBALS['meta'][10]['_private'] );
$GLOBALS['meta'][10]['_mds_artist_uuid'][] = 'extra-value';
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'The UUID accessor exception must not expose extra raw values.' );
array_pop( $GLOBALS['meta'][10]['_mds_artist_uuid'] );

$GLOBALS['filters']['mds_rs_sync_excluded_meta_keys'] = static fn( array $excluded ): array => array_merge( $excluded, array( '_mds_artist_uuid', '_mds_previous_upcs' ) );
$GLOBALS['reviewed_meta_policy']['_mds_artist_uuid'] = false;
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'An explicitly denied derived UUID must fail even when excluded from metadata.' );
unset( $GLOBALS['reviewed_meta_policy']['_mds_artist_uuid'] );
$GLOBALS['meta'][10]['_mds_previous_upcs'] = array( '["previous"]' );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Excluded previous UPC metadata must not leak through derived values.' );
$GLOBALS['reviewed_meta_policy']['_mds_previous_upcs'] = true;
$derived_preview = ExtensionApi::preview_reviewed_batch( $items );
assert_sync( is_array( $derived_preview ), 'Authorized derived previous UPC values may be reviewed.' );
unset( $GLOBALS['reviewed_meta_policy']['_mds_previous_upcs'] );
assert_sync( is_wp_error( ExtensionApi::broadcast_reviewed_batch( $derived_preview ) ) && array() === $pushed, 'Derived metadata access must be rechecked before apply.' );
unset( $GLOBALS['meta'][10]['_mds_previous_upcs'], $GLOBALS['reviewed_meta_policy']['_mds_previous_upcs'], $GLOBALS['filters']['mds_rs_sync_excluded_meta_keys'] );

$GLOBALS['sync_thumbnails'][10] = 90;
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Excluded thumbnail metadata must be authorized.' );
$GLOBALS['reviewed_meta_policy']['_thumbnail_id'] = true;
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Derived attachment URL metadata must be authorized.' );
$GLOBALS['reviewed_meta_policy']['_wp_attached_file'] = true;
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Derived image dimensions must be authorized.' );
$GLOBALS['reviewed_meta_policy']['_wp_attachment_metadata'] = true;
assert_sync( is_array( ExtensionApi::preview_reviewed_batch( $items ) ), 'Authorized media values may be reviewed.' );
unset( $GLOBALS['sync_thumbnails'], $GLOBALS['reviewed_meta_policy']['_thumbnail_id'], $GLOBALS['reviewed_meta_policy']['_wp_attached_file'], $GLOBALS['reviewed_meta_policy']['_wp_attachment_metadata'] );

$GLOBALS['sync_taxonomies'] = array( 'release_media_format' );
assert_sync( is_array( ExtensionApi::preview_reviewed_batch( $items ) ), 'Public default icons must remain reviewable.' );
$GLOBALS['reviewed_term_meta']['_mds_media_format_icon'] = 'private icon';
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Derived term icon metadata must be authorized.' );
$GLOBALS['reviewed_meta_policy']['_mds_media_format_icon'] = true;
assert_sync( is_array( ExtensionApi::preview_reviewed_batch( $items ) ), 'Authorized term icons may be reviewed.' );
unset( $GLOBALS['sync_taxonomies'], $GLOBALS['reviewed_term_meta'], $GLOBALS['reviewed_meta_policy']['_mds_media_format_icon'] );

$GLOBALS['filters']['mds_rs_sync_targets'] = static fn( array $targets ): array => array_merge( $targets, array( array( 'type' => 'remote', 'endpoint' => 'private' ) ) );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Remote descriptors must never be disclosed or applied.' );
assert_sync( is_wp_error( ExtensionApi::broadcast_reviewed_batch( $preview ) ) && array() === $pushed, 'Changed destination topology must reject the whole batch.' );
unset( $GLOBALS['filters']['mds_rs_sync_targets'] );

$original_target_filter = $GLOBALS['filters']['mds_rs_sync_target_sites'];
$GLOBALS['filters']['mds_rs_sync_target_sites'] = static fn(): array => array( 2 );
assert_sync( is_wp_error( ExtensionApi::broadcast_reviewed_batch( $preview ) ) && array() === $pushed, 'An unselected destination change must also invalidate the batch.' );
$GLOBALS['filters']['mds_rs_sync_target_sites'] = $original_target_filter;

$GLOBALS['meta'][10]['unsupported'] = array( new stdClass() );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Non-JSON values must be rejected.' );
unset( $GLOBALS['meta'][10]['unsupported'] );
$GLOBALS['meta'][10]['bad_utf8'] = array( "\xFF" );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( $items ) ), 'Invalid UTF-8 must not be silently changed.' );
unset( $GLOBALS['meta'][10]['bad_utf8'] );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( array( array( 'id' => 10, 'post_type' => 'release' ) ) ) ), 'Record type must match actual post type.' );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( array( $items[0], $items[0] ) ) ), 'Duplicate records must be rejected.' );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( array_fill( 0, 12, $items[0] ) ) ), 'Oversized batches must be rejected.' );
assert_sync( is_wp_error( ExtensionApi::preview_reviewed_batch( array( array( 'id' => 10, 'post_type' => 'artist', 'target_blog_ids' => array( 3 ) ) ) ) ), 'Selected targets must be resolved targets.' );

$roundtrip = json_decode( json_encode( $preview ), true );
$result = ExtensionApi::broadcast_reviewed_batch( $roundtrip );
assert_sync( true === $result['artist:10'] && true === $result['artist:11'], 'Unchanged approved snapshots must apply.' );
assert_sync( array( 2 ) === array_keys( $pushed ), 'Only selected targets may receive a snapshot.' );
assert_sync( $roundtrip['artist:10']['payload'] === $pushed[2][0]['payload'], 'Transport must receive the supplied reviewed payload unchanged.' );

$GLOBALS['filters']['mds_rs_register_sync_transports'] = static fn(): array => array(
	new class() implements SyncTransportInterface {
		public function id(): string { return 'failed'; }
		public function supports( array $target ): bool { return true; }
		public function push_batch( array $target, array $entries ): array { return array(); }
		public function delete_batch( array $target, array $tombstones ): array { return array(); }
	},
);
$failed = Sync::broadcast_reviewed_batch( $preview );
assert_sync( is_wp_error( $failed['artist:10'] ) && is_wp_error( $failed['artist:11'] ), 'Missing transport results must be reported as failures.' );

echo "Reviewed sync checks passed.\n";
