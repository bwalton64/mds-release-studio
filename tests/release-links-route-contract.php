<?php
/**
 * Standalone route ownership checks for Release picker endpoints.
 *
 * Run with: php tests/release-links-route-contract.php
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core {
	final class ReleaseSearch {
		public static function search_paginated( array $args ): array {
			return array(
				'items' => array(
					array(
						'id'     => 42,
						'title'  => $args['search'] ?: 'Baseline Release',
						'artist' => 'Baseline Artist',
						'upc'    => '',
					),
				),
				'pages' => 1,
			);
		}

		public static function describe( array $posts ): array {
			return array();
		}
	}
}

namespace MDS\ReleaseStudio\Blocks {
	final class ReleaseMeta {
		public static function resolve_post( $upc = '', $context_post_id = 0 ): ?\WP_Post {
			unset( $upc, $context_post_id );
			return null;
		}
	}
}

namespace MDS\SuiteSdk\Presentation {
	final class Runtime {
		public static function register( callable $context_resolver, callable $policy_resolver ): void {
			unset( $context_resolver, $policy_resolver );
		}
	}
}

namespace {
	define( 'ABSPATH', __DIR__ );

	class WP_Post {}

	final class WP_REST_Server {
		public const READABLE = 'GET';
	}

	final class WP_REST_Request implements \ArrayAccess {
		/** @var array<string, mixed> */
		private array $params;

		public function __construct( array $params = array() ) {
			$this->params = $params;
		}

		public function offsetExists( mixed $offset ): bool {
			return isset( $this->params[ $offset ] );
		}

		public function offsetGet( mixed $offset ): mixed {
			return $this->params[ $offset ] ?? '';
		}

		public function offsetSet( mixed $offset, mixed $value ): void {
			$this->params[ $offset ] = $value;
		}

		public function offsetUnset( mixed $offset ): void {
			unset( $this->params[ $offset ] );
		}
	}

	$GLOBALS['actions'] = array();
	$GLOBALS['filters'] = array();
	$GLOBALS['routes']  = array();
	$GLOBALS['checks']  = 0;
	$GLOBALS['failed']  = 0;

	function add_action( string $hook, callable $callback, int $priority = 10, int $accepted_args = 1 ): void {
		$GLOBALS['actions'][ $hook ][ $priority ][] = $callback;
	}

	function add_filter( string $hook, callable $callback, int $priority = 10, int $accepted_args = 1 ): void {
		$GLOBALS['filters'][ $hook ][ $priority ][] = $callback;
	}

	function apply_filters( string $hook, $value, ...$args ) {
		foreach ( $GLOBALS['filters'][ $hook ] ?? array() as $callbacks ) {
			foreach ( $callbacks as $callback ) {
				$value = $callback( $value, ...$args );
			}
		}
		return $value;
	}

	function register_rest_route( string $namespace, string $route, array $args ): void {
		$GLOBALS['routes'][] = array(
			'namespace' => $namespace,
			'route'     => $route,
			'args'      => $args,
		);
	}

	function current_user_can( string $capability, ...$args ): bool {
		unset( $args );
		return 'edit_posts' === $capability || 'edit_pages' === $capability;
	}

	function get_post( int $id ) {
		unset( $id );
		return null;
	}

	function route_check( bool $condition, string $message ): void {
		echo '[' . ( $condition ? 'PASS' : 'FAIL' ) . '] ' . $message . PHP_EOL;
		++$GLOBALS['checks'];
		$GLOBALS['failed'] += $condition ? 0 : 1;
	}

	function fire_hook( string $hook ): void {
		foreach ( $GLOBALS['actions'][ $hook ] ?? array() as $callbacks ) {
			foreach ( $callbacks as $callback ) {
				$callback();
			}
		}
	}

	require dirname( __DIR__ ) . '/src/Blocks/ReleaseLinksBlock.php';
	require dirname( __DIR__ ) . '/src/Blocks/GutenbergBlocks.php';

	$frontstage = dirname( __DIR__, 2 ) . '/mds-frontstage';
	require $frontstage . '/src/ReleasePresentation/Blocks/ReleaseLinksBlock.php';
	require $frontstage . '/src/ReleasePresentation/Blocks/GutenbergBlocks.php';
	require $frontstage . '/src/ReleasePresentation/PresentationAdapter.php';

	foreach ( array( 'release-studio-first', 'frontstage-first' ) as $order ) {
		$GLOBALS['actions'] = array();
		$GLOBALS['routes']  = array();

		if ( 'release-studio-first' === $order ) {
			\MDS\ReleaseStudio\Blocks\GutenbergBlocks::register_hooks();
			\MDS\Frontstage\ReleasePresentation\Blocks\GutenbergBlocks::register_hooks();
		} else {
			\MDS\Frontstage\ReleasePresentation\Blocks\GutenbergBlocks::register_hooks();
			\MDS\ReleaseStudio\Blocks\GutenbergBlocks::register_hooks();
		}

		fire_hook( 'rest_api_init' );
		$route_keys = array_map(
			static fn( array $route ): string => $route['namespace'] . $route['route'],
			$GLOBALS['routes']
		);
		route_check(
			1 === count( array_filter( $route_keys, static fn( string $route ): bool => 'mds/v1/release-links-choices' === $route ) ),
			"{$order}: exactly one choices route is registered"
		);
		route_check(
			1 === count( array_filter( $route_keys, static fn( string $route ): bool => 'mds/v1/release-links-source' === $route ) ),
			"{$order}: exactly one source route is registered"
		);
		route_check(
			2 === count( $GLOBALS['routes'] ),
			"{$order}: Frontstage contributes no duplicate Release picker route"
		);
	}

	$GLOBALS['filters'] = array();
	$choices = \MDS\ReleaseStudio\Blocks\ReleaseLinksBlock::choices( new WP_REST_Request() );
	$source  = \MDS\ReleaseStudio\Blocks\ReleaseLinksBlock::source(
		new WP_REST_Request(
			array(
				'release_id' => 0,
				'context_id' => 0,
				'upc'        => '',
			)
		)
	);
	route_check(
		array( 'items', 'pages' ) === array_keys( $choices ) && 1 === $choices['pages'],
		'Release Studio alone preserves the choices response baseline'
	);
	route_check(
		array( 'missing', 'item' ) === array_keys( $source ) && false === $source['missing'] && null === $source['item'],
		'Release Studio alone preserves the source response baseline'
	);

	\MDS\Frontstage\ReleasePresentation\PresentationAdapter::register();
	add_filter(
		'mds_fs_release_links_choices_response',
		static function ( array $response ): array {
			$response['enhancement'] = 'frontstage';
			return $response;
		}
	);
	add_filter(
		'mds_fs_release_links_source_response',
		static function ( array $response ): array {
			$response['enhancement'] = 'frontstage';
			return $response;
		}
	);
	$enhanced = \MDS\ReleaseStudio\Blocks\ReleaseLinksBlock::choices( new WP_REST_Request() );
	route_check(
		isset( $enhanced['items'], $enhanced['pages'] ) && 'frontstage' === $enhanced['enhancement'],
		'Frontstage can enhance choices through the adapter contract'
	);
	$enhanced_source = \MDS\ReleaseStudio\Blocks\ReleaseLinksBlock::source(
		new WP_REST_Request(
			array(
				'release_id' => 0,
				'context_id' => 0,
				'upc'        => '',
			)
		)
	);
	route_check(
		array_key_exists( 'missing', $enhanced_source )
			&& array_key_exists( 'item', $enhanced_source )
			&& 'frontstage' === $enhanced_source['enhancement'],
		'Frontstage can enhance source data through the adapter contract'
	);

	echo PHP_EOL . $GLOBALS['checks'] . ' checks, ' . $GLOBALS['failed'] . ' failed' . PHP_EOL;
	exit( $GLOBALS['failed'] > 0 ? 1 : 0 );
}
