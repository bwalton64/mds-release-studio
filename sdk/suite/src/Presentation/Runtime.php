<?php
/**
 * Canonical Release presentation registrar.
 *
 * @package MDS\SuiteSdk
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Presentation;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers one canonical set of Release blocks, shortcodes, and adapters.
 */
final class Runtime {

	/**
	 * Registered presentation context resolvers.
	 *
	 * @var array<int, callable(array<string,mixed>,\WP_Block|null,int):mixed>
	 */
	private static array $context_resolvers = array();

	/**
	 * Registered presentation policy resolvers.
	 *
	 * @var array<int, callable(array<string,mixed>,array<string,mixed>):array<string,mixed>>
	 */
	private static array $policy_resolvers = array();

	/**
	 * Whether WordPress presentation surfaces are registered.
	 *
	 * @var bool
	 */
	private static bool $registered = false;

	/**
	 * Configure and register the canonical runtime.
	 *
	 * @param callable(array<string,mixed>,\WP_Block|null,int):mixed                     $context_resolver Context resolver.
	 * @param callable(array<string,mixed>,array<string,mixed>):array<string,mixed>|null $policy_resolver Optional policy resolver.
	 * @return void
	 */
	public static function register( callable $context_resolver, ?callable $policy_resolver = null ): void {
		self::$context_resolvers[] = $context_resolver;
		if ( null !== $policy_resolver ) {
			self::$policy_resolvers[] = $policy_resolver;
		}
		if ( self::$registered ) {
			return;
		}
		self::$registered = true;
		add_action( 'init', array( self::class, 'register_wordpress_surfaces' ), 20 );
	}

	/**
	 * Register blocks and shortcodes once.
	 *
	 * @return void
	 */
	public static function register_wordpress_surfaces(): void {
		foreach ( array( 'release-meta', 'release-links', 'release-player' ) as $slug ) {
			$name = 'mds-rs/' . $slug;
			if ( \WP_Block_Type_Registry::get_instance()->is_registered( $name ) ) {
				continue;
			}
			$callback = array( Renderers::class, str_replace( '-', '_', $slug ) );
			$args     = array(
				'api_version'     => 3,
				'category'        => 'widgets',
				'attributes'      => self::attributes( $slug ),
				'render_callback' => $callback,
				'supports'        => array(
					'html'  => false,
					'align' => true,
				),
			);
			$args     = apply_filters( 'mds_suite_sdk_presentation_block_args', $args, $slug, array() );
			register_block_type( $name, is_array( $args ) ? $args : array() );
		}

		foreach ( array( 'release-meta', 'release-links', 'release-player' ) as $slug ) {
			add_shortcode(
				$slug,
				static fn( $attributes = array() ): string => self::render_shortcode( $slug, is_array( $attributes ) ? $attributes : array() )
			);
		}
	}

	/**
	 * Resolve canonical presentation context.
	 *
	 * @param array<string, mixed> $attributes Attributes.
	 * @param \WP_Block|null       $block Block.
	 * @param int                  $context_post_id Fallback post ID.
	 * @return array<string, mixed>|null
	 */
	public static function resolve( array $attributes, ?\WP_Block $block = null, int $context_post_id = 0 ): ?array {
		$post_id  = $context_post_id > 0
			? $context_post_id
			: absint( $block && isset( $block->context['postId'] ) ? $block->context['postId'] : get_the_ID() );
		$resolved = array();
		foreach ( array_reverse( self::$context_resolvers ) as $resolver ) {
			$value   = call_user_func( $resolver, $attributes, $block, $post_id );
			$context = ReleaseContext::normalize( $value );
			if ( null !== $context ) {
				if ( ! empty( $resolved['audio']['available'] ) && empty( $context['audio']['available'] ) ) {
					unset( $context['audio'] );
				}
				foreach ( array( 'streaming_links', 'buy_links' ) as $link_key ) {
					if ( ! is_array( $resolved[ $link_key ] ?? null ) || ! is_array( $context[ $link_key ] ?? null ) ) {
						continue;
					}
					foreach ( $context[ $link_key ] as $index => $link ) {
						if ( ! is_array( $link ) || ! is_array( $resolved[ $link_key ][ $index ] ?? null ) ) {
							continue;
						}
						foreach ( array( 'icon', 'color' ) as $presentation_key ) {
							if ( empty( $link[ $presentation_key ] ) && ! empty( $resolved[ $link_key ][ $index ][ $presentation_key ] ) ) {
								$context[ $link_key ][ $index ][ $presentation_key ] = $resolved[ $link_key ][ $index ][ $presentation_key ];
							}
						}
					}
				}
				$resolved = array_replace_recursive( $resolved, $context );
			}
		}
		return array() === $resolved ? null : $resolved;
	}

	/**
	 * Resolve canonical component policy.
	 *
	 * @param string               $slug Component slug.
	 * @param array<string, mixed> $attributes Instance attributes.
	 * @return array<string, mixed>
	 */
	public static function policy( string $slug, array $attributes ): array {
		$defaults = self::attributes( $slug );
		$out      = array();
		foreach ( $defaults as $key => $schema ) {
			$out[ $key ] = $schema['default'] ?? null;
		}
		foreach ( self::$policy_resolvers as $resolver ) {
			$policy = call_user_func( $resolver, array( 'component' => $slug ), $attributes );
			if ( is_array( $policy ) ) {
				$out = array_merge( $out, $policy );
			}
		}
		return array_merge( $out, $attributes );
	}

	/**
	 * Render a shortcode.
	 *
	 * @param string               $slug Component slug.
	 * @param array<string, mixed> $attributes Attributes.
	 * @return string
	 */
	private static function render_shortcode( string $slug, array $attributes ): string {
		$normalized = array();
		foreach ( $attributes as $key => $value ) {
			$normalized[ ( 'id' === $key ? 'releaseId' : ( 'release_id' === $key ? 'releaseId' : $key ) ) ] = $value;
		}
		$method = str_replace( '-', '_', $slug );
		return call_user_func( array( Renderers::class, $method ), $normalized, '', null );
	}

	/**
	 * Return block attribute defaults.
	 *
	 * @param string $slug Component slug.
	 * @return array<string, array<string, mixed>>
	 */
	private static function attributes( string $slug ): array {
		$common   = array(
			'releaseId'   => array(
				'type'    => 'number',
				'default' => 0,
			),
			'upc'         => array(
				'type'    => 'string',
				'default' => '',
			),
			'upcOverride' => array(
				'type'    => 'string',
				'default' => '',
			),
			'product_id'  => array(
				'type'    => 'number',
				'default' => 0,
			),
		);
		$specific = 'release-player' === $slug
			? array(
				'showArtwork'   => array(
					'type'    => 'boolean',
					'default' => true,
				),
				'showMeta'      => array(
					'type'    => 'boolean',
					'default' => true,
				),
				'showTracklist' => array(
					'type'    => 'boolean',
					'default' => true,
				),
				'provider'      => array(
					'type'    => 'string',
					'default' => '',
				),
				'flavor'        => array(
					'type'    => 'string',
					'default' => 'wide',
				),
			)
			: ( 'release-links' === $slug
				? array(
					'newTab'     => array(
						'type'    => 'boolean',
						'default' => false,
					),
					'showBuyNow' => array(
						'type'    => 'boolean',
						'default' => true,
					),
					'items'      => array(
						'type'    => 'array',
						'default' => array(),
					),
				)
				: array(
					'items' => array(
						'type'    => 'array',
						'default' => array(),
					),
				) );
		return array_merge( $common, $specific );
	}
}
