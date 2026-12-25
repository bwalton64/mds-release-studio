<?php
/**
 * Standalone dashboard identity, counts and cached capability checks.
 */
declare(strict_types=1);

namespace MDS\ReleaseStudio\Core {
	final class ReleaseModel {
		public static function normalize_upc( $value ): string {
			return (string) $value;
		}
	}
}

namespace MDS\ReleaseStudio\Frontend {
	final class TemplateDefaults {
		public static function get( $key ): array {
			return array();
		}
		public static function get_archive_page_id(): int {
			return 0;
		}
	}
}

namespace MDS\ReleaseStudio\Api {
	final class ExtensionApi {
		public static function is_hub(): bool {
			return false;
		}
		public static function hub_id(): int {
			return 0;
		}
	}
}

namespace {
	define( 'ABSPATH', __DIR__ );
	define( 'MDS_RS_VERSION', 'test' );

	class WP_Post {
		public int $ID;
		public string $post_title;
		public string $post_status = 'draft';
		public string $post_date = '2025-01-01 00:00:00';
		public function __construct( int $id ) {
			$this->ID         = $id;
			$this->post_title = 'Release ' . $id;
		}
	}

	$GLOBALS['dashboard_meta'] = array(
		101 => array( '_mds_artist_uuid' => 'artist-uuid-a' ),
		102 => array( '_mds_artist_uuid' => 'artist-uuid-b' ),
		103 => array( '_mds_artist_uuid' => 'artist-uuid-b' ),
		1   => array( 'artist_id' => 'artist-uuid-a' ),
		2   => array( 'artist_id' => 'artist-uuid-a', 'upc_ean' => '123' ),
		3   => array( 'artist_id' => '102', 'upc_ean' => '456' ),
		4   => array( 'artist_id' => 'artist-uuid-b' ),
	);
	$GLOBALS['dashboard_can_edit'] = true;
	$GLOBALS['dashboard_cache'] = false;

	function __( $text, $domain = '' ) { return $text; }
	function absint( $value ) { return abs( (int) $value ); }
	function wp_count_posts( $type ) { return (object) array( 'publish' => 0, 'draft' => 'release' === $type ? 4 : 0 ); }
	function get_post_stati() { return array( 'publish' => 'publish', 'draft' => 'draft', 'trash' => 'trash' ); }
	function get_posts( $args ) { return 'artist' === $args['post_type'] ? array( 101, 102, 103 ) : array( new WP_Post( 1 ), new WP_Post( 2 ), new WP_Post( 3 ), new WP_Post( 4 ) ); }
	function update_meta_cache( $type, $ids ) { return array(); }
	function get_post_meta( $id, $key, $single ) { return $GLOBALS['dashboard_meta'][ $id ][ $key ] ?? ''; }
	function has_post_thumbnail( $id ) { return 2 === $id || 3 === $id; }
	function get_the_post_thumbnail_url( $id, $size ) { return ''; }
	function get_edit_post_link( $id, $context ) { return $GLOBALS['dashboard_can_edit'] ? 'edit-' . $id : ''; }
	function get_the_date( $format, $id ) { return '2025'; }
	function get_permalink( $id ) { return 'view-' . $id; }
	function get_the_title( $id ) { return 'Artist ' . $id; }
	function get_post_type_archive_link( $type ) { return 'archive'; }
	function is_multisite() { return false; }
	function current_user_can( $cap, ...$args ) {
		return $GLOBALS['dashboard_can_edit'] && ( 'edit_post' !== $cap || (int) ( $args[0] ?? 0 ) !== ( $GLOBALS['dashboard_denied_release'] ?? 0 ) );
	}
	function get_post_type_object( $type ) { return (object) array( 'cap' => (object) array( 'create_posts' => 'edit_posts' ) ); }
	function admin_url( $path ) { return '/wp-admin/' . $path; }
	function get_transient( $key ) { return $GLOBALS['dashboard_cache']; }
	function set_transient( $key, $value, $ttl ) { $GLOBALS['dashboard_cache'] = $value; }

	require __DIR__ . '/../src/Admin/Dashboard.php';

	$data = \MDS\ReleaseStudio\Admin\Dashboard::get_cached_data();
	$recent = array_column( $data['recentReleases'], null, 'id' );
	if ( 101 !== $recent[1]['artist_id'] || 102 !== $recent[3]['artist_id'] || 0 !== $recent[4]['artist_id'] ) {
		throw new \RuntimeException( 'UUID, legacy numeric and ambiguous Artist references must be resolved safely.' );
	}
	if ( 101 !== $data['portal']['attention'][0]['artist_id'] || 101 !== $data['portal']['healthy'][0]['artist_id'] ) {
		throw new \RuntimeException( 'Readiness items must use resolved Artist post IDs.' );
	}
	if ( 1 !== $data['artistCounts'][101]['releaseCatalog'] || 1 !== $data['artistCounts'][101]['releasesPreparing'] || 4 !== $data['counts']['releasesScanned'] ) {
		throw new \RuntimeException( 'Dashboard counts must describe the scanned Artist catalog, including drafts.' );
	}
	$GLOBALS['dashboard_denied_release'] = 2;
	$limited = \MDS\ReleaseStudio\Admin\Dashboard::get_cached_data();
	if ( 0 !== $limited['artistCounts'][101]['releaseCatalog'] || isset( $limited['artistRows'] ) ) {
		throw new \RuntimeException( 'Scoped counts must exclude inaccessible Releases without exposing cached count rows.' );
	}
	$GLOBALS['dashboard_denied_release'] = 0;
	$GLOBALS['dashboard_can_edit'] = false;
	$cached = \MDS\ReleaseStudio\Admin\Dashboard::get_cached_data();
	if ( '' !== $cached['artists'][0]['editUrl'] || $cached['canManage'] || $cached['canCreate']['label'] || '' !== $cached['recentReleases'][0]['editUrl'] || null !== $cached['portal']['attention'][0]['primary_action'] ) {
		throw new \RuntimeException( 'Cached edit links and management capability must be refreshed for the current user.' );
	}
	$GLOBALS['dashboard_can_edit'] = true;
	$cached = \MDS\ReleaseStudio\Admin\Dashboard::get_cached_data();
	if ( 'edit-1' !== $cached['portal']['attention'][0]['primary_action']['url'] ) {
		throw new \RuntimeException( 'Authorized users must retain direct Release actions when the cache is reused.' );
	}
	echo "Dashboard data checks passed.\n";
}
