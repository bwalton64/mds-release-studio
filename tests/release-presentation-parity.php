<?php
/**
 * Phase 4 presentation ownership and load-order parity checks.
 *
 * Run with: php tests/release-presentation-parity.php
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Presentation {
	final class Runtime {
		public static function register( callable $context, callable $policy ): void {
			unset( $context, $policy );
		}
	}
}

namespace {
	define( 'ABSPATH', __DIR__ . '/' );

	$GLOBALS['actions']  = array();
	$GLOBALS['filters']  = array();
	$GLOBALS['options']  = array();
	$GLOBALS['failures'] = 0;

	class WP_Post {}
	class WP_Block {}

	function add_action( $hook, $callback, $priority = 10, $accepted_args = 1 ): void {
		$GLOBALS['actions'][ $hook ][ $priority ][] = $callback;
	}

	function add_filter( $hook, $callback, $priority = 10, $accepted_args = 1 ): void {
		$GLOBALS['filters'][ $hook ][ $priority ][] = $callback;
	}

	function apply_filters( $hook, $value, ...$args ) {
		$callbacks_by_priority = $GLOBALS['filters'][ $hook ] ?? array();
		ksort( $callbacks_by_priority );
		foreach ( $callbacks_by_priority as $callbacks ) {
			foreach ( $callbacks as $callback ) {
				$value = $callback( $value, ...$args );
			}
		}
		return $value;
	}

	function get_option( $name, $default = false ) {
		return $GLOBALS['options'][ $name ] ?? $default;
	}

	function __( $text, $domain = '' ): string {
		unset( $domain );
		return (string) $text;
	}

	function check( bool $condition, string $message ): void {
		echo '[' . ( $condition ? 'PASS' : 'FAIL' ) . '] ' . $message . PHP_EOL;
		$GLOBALS['failures'] += $condition ? 0 : 1;
	}

	$root      = dirname( __DIR__ );
	$frontstage = dirname( $root ) . '/mds-frontstage';
	require_once $root . '/src/Frontend/Customizer.php';
	require_once $root . '/src/Frontend/TemplateDefaults.php';
	require_once $root . '/src/Frontend/ThemeScheme.php';
	require_once $root . '/src/Blocks/BlockDefaults.php';
	require_once $root . '/src/Blocks/GutenbergBlocks.php';
	require_once $frontstage . '/src/ReleasePresentation/Frontend/Customizer.php';
	require_once $frontstage . '/src/ReleasePresentation/Frontend/TemplateDefaults.php';
	require_once $frontstage . '/src/ReleasePresentation/Frontend/ThemeScheme.php';
	require_once $frontstage . '/src/ReleasePresentation/Blocks/BlockDefaults.php';
	require_once $frontstage . '/src/ReleasePresentation/Blocks/GutenbergBlocks.php';
	require_once $frontstage . '/src/ReleasePresentation/PresentationAdapter.php';

	$baseline = \MDS\ReleaseStudio\Frontend\TemplateDefaults::defaults();
	check(
		array( 'meta', 'links', 'body', 'player' ) === $baseline['release']['component_order'] && true === $baseline['archive']['enabled'],
		'Release Studio alone retains its pristine template defaults'
	);
	check(
		! method_exists( \MDS\Frontstage\ReleasePresentation\Frontend\Customizer::class, 'register_panel' ),
		'Frontstage Customizer adapter exposes only the Release Studio baseline contract'
	);

	$reset = static function (): void {
		$GLOBALS['actions'] = array();
		$GLOBALS['filters'] = array();
		$GLOBALS['options'] = array();
	};

	foreach ( array( 'release-studio-first', 'frontstage-first' ) as $order ) {
		$reset();
		$release = static function (): void {
			\MDS\ReleaseStudio\Frontend\ThemeScheme::register_hooks();
			\MDS\ReleaseStudio\Blocks\BlockDefaults::register_hooks();
			\MDS\ReleaseStudio\Blocks\GutenbergBlocks::register_hooks();
		};
		$front = static function (): void {
			\MDS\Frontstage\ReleasePresentation\PresentationAdapter::register();
			\MDS\Frontstage\ReleasePresentation\Blocks\BlockDefaults::register_hooks();
			\MDS\Frontstage\ReleasePresentation\Blocks\GutenbergBlocks::register_hooks();
		};
		if ( 'release-studio-first' === $order ) {
			$release();
			$front();
		} else {
			$front();
			$release();
		}

		$enhanced = \MDS\ReleaseStudio\Frontend\TemplateDefaults::defaults();
		$presets  = \MDS\ReleaseStudio\Frontend\ThemeScheme::presets();
		$names    = apply_filters( 'mds_rs_block_defaults_block_names', array( 'mds-rs/artist-discography' => 'artist-discography' ) );
		$GLOBALS['options']['mds_fs_block_defaults'] = array(
			'release-meta' => array(
				'metaStyles' => array( 'color' => '#123456' ),
			),
		);
		$block_defaults = \MDS\ReleaseStudio\Blocks\BlockDefaults::resolve(
			'release-meta',
			array(
				'metaStyles' => array( 'gap' => '8px' ),
				'items'      => array(),
			)
		);

		check(
			array( 'meta', 'player', 'body', 'links' ) === $enhanced['release']['component_order'] && false === $enhanced['archive']['enabled'],
			"{$order}: Frontstage template enhancements flow through Release Studio filters"
		);
		check(
			array_key_exists( 'accentColor', $presets[0]['blocks']['release-player'] ?? array() )
				&& 'catalog-explorer' === ( $names['mds-rs/catalog-explorer'] ?? '' )
				&& '#123456' === ( $block_defaults['metaStyles']['color'] ?? '' )
				&& '8px' === ( $block_defaults['metaStyles']['gap'] ?? '' ),
			"{$order}: Frontstage-only player and catalog contracts remain available"
		);
		$count = static function ( string $hook, bool $filter = false ): int {
			$callbacks = ( $filter ? $GLOBALS['filters'] : $GLOBALS['actions'] )[ $hook ] ?? array();
			return array_sum( array_map( 'count', $callbacks ) );
		};
		check( 1 === $count( 'rest_api_init' ), "{$order}: Release Studio alone owns release-link route registration" );
		check( 1 === $count( 'switch_theme' ) && 1 === $count( 'admin_notices' ), "{$order}: ThemeScheme lifecycle is registered exactly once" );
		check( 1 === $count( 'render_block_data', true ), "{$order}: BlockDefaults render adaptation is registered exactly once" );
		check(
			1 === $count( 'render_block', true ) && 5 === $count( 'init' ),
			"{$order}: baseline block rendering is single-owner while Frontstage adds its own registrations"
		);
	}

	echo PHP_EOL . ( 0 === $GLOBALS['failures'] ? 'Parity checks passed.' : $GLOBALS['failures'] . ' parity check(s) failed.' ) . PHP_EOL;
	exit( $GLOBALS['failures'] > 0 ? 1 : 0 );
}
