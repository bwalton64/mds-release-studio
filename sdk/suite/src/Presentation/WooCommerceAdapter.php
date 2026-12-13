<?php
/**
 * WooCommerce Single Product presentation adapter.
 *
 * @package MDS\SuiteSdk
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Presentation;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Hosts canonical Release components in WooCommerce Classic and Block themes.
 */
final class WooCommerceAdapter {

	/**
	 * Whether WooCommerce hooks are registered.
	 *
	 * @var bool
	 */
	private static bool $registered = false;

	/**
	 * Rendered item/request guard.
	 *
	 * @var array<string, bool>
	 */
	private static array $rendered = array();

	/**
	 * Register Single Product injection.
	 *
	 * @param array<int, array<string, mixed>> $items Canonical placement policy items.
	 * @return void
	 */
	public static function register( array $items ): void {
		if ( self::$registered || ! self::woocommerce_active() ) {
			return;
		}
		self::$registered = true;
		add_filter(
			'render_block',
			static function ( $content, $block ) use ( $items ) {
				if ( is_admin() || ! is_singular( 'product' ) ) {
					return $content;
				}
				return self::inject_block_item( (string) $content, is_array( $block ) ? $block : array(), $items );
			},
			15,
			2
		);
		add_action(
			'wp',
			static function () use ( $items ): void {
				if ( is_admin() || ! is_singular( 'product' ) ) {
					return;
				}
				self::register_classic_hooks( $items );
			}
		);
	}

	/**
	 * Register classic WooCommerce actions.
	 *
	 * @param array<int,array<string,mixed>> $items Items.
	 * @return void
	 */
	private static function register_classic_hooks( array $items ): void {
		foreach ( $items as $item ) {
			$placement = self::classic_placement( (string) ( $item['placement'] ?? '' ) );
			if ( null === $placement || empty( $item['enabled'] ) ) {
				continue;
			}
			add_action(
				$placement[0],
				static function () use ( $item ): void {
					$product_id = function_exists( 'get_the_ID' ) ? (int) get_the_ID() : 0;
					echo self::render_item( $item, $product_id ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Canonical renderers escape output.
				},
				$placement[1]
			);
		}
	}

	/**
	 * Inject a component around a WooCommerce block.
	 *
	 * @param string                         $content Block HTML.
	 * @param array<string,mixed>            $block Block.
	 * @param array<int,array<string,mixed>> $items Items.
	 * @return string
	 */
	private static function inject_block_item( string $content, array $block, array $items ): string {
		$name = (string) ( $block['blockName'] ?? '' );
		foreach ( $items as $item ) {
			$anchor = self::block_anchor( (string) ( $item['placement'] ?? '' ) );
			if ( empty( $item['enabled'] ) || ! in_array( $name, $anchor['blocks'], true ) ) {
				continue;
			}
			$html    = self::render_item( $item, (int) ( $block['context']['postId'] ?? get_the_ID() ) );
			$content = 'before' === $anchor['position'] ? $html . $content : $content . $html;
		}
		return $content;
	}

	/**
	 * Render one configured component item.
	 *
	 * @param array<string,mixed> $item Item.
	 * @param int                 $product_id Product ID.
	 * @return string
	 */
	private static function render_item( array $item, int $product_id ): string {
		$id = sanitize_key( (string) ( $item['id'] ?? '' ) );
		if ( '' === $id || ! empty( self::$rendered[ $id . ':' . $product_id ] ) ) {
			return '';
		}
		$slug    = self::component_slug( (string) ( $item['component'] ?? $item['block'] ?? '' ) );
		$context = array( 'product_id' => $product_id );
		$method  = str_replace( '-', '_', $slug );
		if ( '' === $method || ! is_callable( array( Renderers::class, $method ) ) ) {
			return '';
		}
		$html = (string) call_user_func( array( Renderers::class, $method ), $context, '', null );
		if ( '' !== trim( $html ) ) {
			self::$rendered[ $id . ':' . $product_id ] = true;
		}
		return '' !== trim( $html ) ? '<div class="mds-presentation-injected">' . $html . '</div>' : '';
	}

	/**
	 * Resolve a classic WooCommerce hook and priority.
	 *
	 * @param string $placement Placement.
	 * @return array{0:string,1:int}|null
	 */
	private static function classic_placement( string $placement ): ?array {
		$map = array(
			'above_title'        => array( 'woocommerce_single_product_summary', 5 ),
			'below_title'        => array( 'woocommerce_single_product_summary', 6 ),
			'below_price'        => array( 'woocommerce_single_product_summary', 15 ),
			'before_add_to_cart' => array( 'woocommerce_single_product_summary', 25 ),
			'after_add_to_cart'  => array( 'woocommerce_single_product_summary', 45 ),
			'below_summary'      => array( 'woocommerce_after_single_product_summary', 10 ),
			'after_summary'      => array( 'woocommerce_after_single_product_summary', 12 ),
		);
		return $map[ sanitize_key( $placement ) ] ?? null;
	}

	/**
	 * Resolve a WooCommerce Block Theme anchor.
	 *
	 * @param string $placement Placement.
	 * @return array{blocks:array<int,string>,position:string}
	 */
	private static function block_anchor( string $placement ): array {
		$map   = array(
			'above_title'        => array( array( 'core/post-title', 'woocommerce/product-query/product-title' ), 'before' ),
			'below_title'        => array( array( 'core/post-title', 'woocommerce/product-query/product-title' ), 'after' ),
			'below_price'        => array( array( 'woocommerce/product-price' ), 'after' ),
			'before_add_to_cart' => array( array( 'core/post-excerpt' ), 'after' ),
			'after_add_to_cart'  => array( array( 'woocommerce/add-to-cart-form', 'woocommerce/add-to-cart-with-options', 'woocommerce/single-product', 'core/post-content' ), 'after' ),
			'below_summary'      => array( array( 'woocommerce/product-meta' ), 'after' ),
			'after_summary'      => array( array( 'woocommerce/product-details' ), 'before' ),
		);
		$value = $map[ sanitize_key( $placement ) ] ?? array( array(), 'after' );
		return array(
			'blocks'   => $value[0],
			'position' => $value[1],
		);
	}

	/**
	 * Normalize a configured component/block identifier.
	 *
	 * @param string $value Component identifier.
	 * @return string
	 */
	private static function component_slug( string $value ): string {
		$value = sanitize_key( str_replace( array( '/', '_' ), '-', $value ) );
		return str_starts_with( $value, 'mds-rs-' ) ? substr( $value, 7 ) : $value;
	}

	/**
	 * Whether WooCommerce is active for the current site.
	 *
	 * @return bool
	 */
	private static function woocommerce_active(): bool {
		$active = (array) get_option( 'active_plugins', array() );
		return in_array( 'woocommerce/woocommerce.php', $active, true )
			|| ( is_multisite() && array_key_exists( 'woocommerce/woocommerce.php', (array) get_site_option( 'active_sitewide_plugins', array() ) ) );
	}
}
