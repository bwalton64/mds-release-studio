<?php
/**
 * Verify readiness checks and editor layout configuration.
 */
declare(strict_types=1);

define( 'ABSPATH', __DIR__ );

class WP_Post {
	public int $ID = 1;
	public string $post_type = '';
	public string $post_content = '';
}

$GLOBALS['readiness_meta'] = array();
$GLOBALS['readiness_thumbnail'] = false;

function __( $text, $domain = '' ) { return $text; }
function esc_html__( $text, $domain = '' ) { return $text; }
function esc_attr__( $text, $domain = '' ) { return $text; }
function esc_attr( $text ) { return $text; }
function esc_html( $text ) { return $text; }
function has_post_thumbnail( $id ) { return $GLOBALS['readiness_thumbnail']; }
function wp_strip_all_tags( $text ) { return strip_tags( $text ); }
function get_post_meta( $id, $key, $single ) { return $GLOBALS['readiness_meta'][ $key ] ?? ''; }
function apply_filters( $name, $value, ...$args ) { return $value; }

require __DIR__ . '/../src/Core/LabelModel.php';
require __DIR__ . '/../src/Admin/Editor.php';

set_error_handler(
	static function ( $severity, $message, $file, $line ) {
		throw new ErrorException( $message, 0, $severity, $file, $line );
	}
);

function readiness_checks( WP_Post $post ): array {
	ob_start();
	\MDS\ReleaseStudio\Admin\Editor::render_editor_guidance_banner( $post );
	$html = ob_get_clean();
	preg_match_all( '/class="mds-editor-readiness-pill (is-done|is-todo)"><span[^>]*>[^<]*<\/span> ([^<]+)<\/span>/', $html, $matches, PREG_SET_ORDER );
	$checks = array();
	foreach ( $matches as $match ) {
		$checks[ $match[2] ] = $match[1];
	}
	return $checks;
}

$post = new WP_Post();
$post->post_type = 'label';
$post->post_content = '<p>Biography</p>';
$GLOBALS['readiness_thumbnail'] = true;
$GLOBALS['readiness_meta'] = array( 'label_homepage_url' => 'https://label.example' );
if ( readiness_checks( $post ) !== array( 'Logo' => 'is-done', 'Bio' => 'is-done', 'Website' => 'is-done' ) ) {
	throw new RuntimeException( 'Label readiness must use Logo, Bio, and the Label website.' );
}

$GLOBALS['readiness_meta'] = array( 'artist_homepage_url' => 'https://artist.example' );
$GLOBALS['readiness_thumbnail'] = false;
$post->post_content = '<p> </p>';
if ( readiness_checks( $post ) !== array( 'Logo' => 'is-todo', 'Bio' => 'is-todo', 'Website' => 'is-todo' ) ) {
	throw new RuntimeException( 'Artist website data must not satisfy Label readiness.' );
}

$post->post_type = 'artist';
if ( readiness_checks( $post ) !== array( 'Photo' => 'is-todo', 'Bio' => 'is-todo', 'Website' => 'is-done' ) ) {
	throw new RuntimeException( 'Artist readiness must retain its own website and labels.' );
}

$post->post_type = 'release';
$GLOBALS['readiness_meta'] = array( 'upc_ean' => '123', 'artist_id' => '42', 'streaming_links' => '{"spotify":"https://example.test"}' );
if ( readiness_checks( $post ) !== array( 'Cover Art' => 'is-todo', 'UPC' => 'is-done', 'Artist' => 'is-done', 'Links' => 'is-done' ) ) {
	throw new RuntimeException( 'Release readiness must remain unchanged.' );
}

foreach ( array( 'release', 'artist', 'label' ) as $post_type ) {
	if ( ! is_array( \MDS\ReleaseStudio\Admin\Editor::get_layout_config( $post_type ) ) ) {
		throw new RuntimeException( 'Editor layout must return a configuration for ' . $post_type . '.' );
	}
}

restore_error_handler();
echo "Editor readiness and layout checks passed.\n";
