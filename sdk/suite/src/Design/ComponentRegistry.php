<?php
/**
 * Shared Design Studio component discovery registry.
 *
 * @package MDS\SuiteSdk\Design
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Design;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers managed components and discovers active MDS Gutenberg blocks.
 */
final class ComponentRegistry {

	/**
	 * Components registered by active plugins.
	 *
	 * @var array<string, array<string, mixed>>
	 */
	private static array $components = array();

	/**
	 * Register a Design Studio component.
	 *
	 * @param string               $id         Stable component identifier.
	 * @param array<string, mixed> $definition Component metadata and callbacks.
	 * @return void
	 */
	public static function register( string $id, array $definition ): void {
		$id = sanitize_key( $id );
		if ( '' === $id ) {
			return;
		}
		$definition['id']        = $id;
		$definition['managed']   = ! empty( $definition['managed'] );
		self::$components[ $id ] = array_merge( self::$components[ $id ] ?? array(), $definition );
	}

	/**
	 * Return a registered component definition, including callbacks.
	 *
	 * @param string $id Component identifier.
	 * @return array<string, mixed>
	 */
	public static function get( string $id ): array {
		$components = self::all();
		return isset( $components[ $id ] ) && is_array( $components[ $id ] ) ? $components[ $id ] : array();
	}

	/**
	 * Return managed registrations and active Gutenberg block discoveries.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	public static function all(): array {
		$components     = apply_filters( 'mds_design_studio_components', self::$components );
		$components     = is_array( $components ) ? $components : array();
		$managed_blocks = array();
		foreach ( $components as $component ) {
			$block_name = (string) ( $component['block_name'] ?? '' );
			if ( ! empty( $component['managed'] ) && '' !== $block_name ) {
				$managed_blocks[ $block_name ] = true;
			}
		}

		$registry = class_exists( '\WP_Block_Type_Registry' )
			? \WP_Block_Type_Registry::get_instance()
			: null;
		if ( $registry && method_exists( $registry, 'get_all_registered' ) ) {
			foreach ( $registry->get_all_registered() as $name => $block_type ) {
				$name = (string) $name;
				if ( ( ! preg_match( '/^mds(?:-|\/)/', $name ) ) || ! is_object( $block_type ) ) {
					continue;
				}
				$slug = substr( (string) strrchr( $name, '/' ), 1 );
				if ( isset( $managed_blocks[ $name ] ) || ( $slug && self::has_managed_block_slug( $components, $slug ) ) ) {
					continue;
				}
				$id = sanitize_key( str_replace( '/', '-', $name ) );
				if ( isset( $components[ $id ] ) ) {
					continue;
				}
				$namespace         = explode( '/', $name, 2 )[0];
				$title             = isset( $block_type->title ) ? (string) $block_type->title : self::humanize( $name );
				$excluded          = in_array( $namespace, array( 'mds-backstage', 'mds-catalog', 'mds-docs', 'mds-rights' ), true );
				$components[ $id ] = array(
					'id'           => $id,
					'block_name'   => $name,
					'label'        => $title,
					'plugin'       => 'mds-rs' === $namespace ? 'Release Studio' : self::humanize( $namespace ),
					'group'        => 'Companion Blocks',
					'type'         => 'block',
					'managed'      => false,
					'discovered'   => true,
					'excluded'     => $excluded,
					'availability' => $excluded ? 'excluded' : 'pending',
					'description'  => $excluded
						? 'This block belongs to a business workflow and is intentionally excluded from Design Studio.'
						: 'Discovered from an active MDS companion block.',
					'fields'       => array(),
				);
			}
		}

		$components = self::deduplicate( $components );
		ksort( $components );
		return $components;
	}

	/**
	 * Collapse duplicate registrations for the same Gutenberg block.
	 *
	 * Managed registrations take precedence over active-block discovery.
	 * Template and service components remain keyed by their stable ID.
	 *
	 * @param array<string, array<string, mixed>> $components Registered and discovered components.
	 * @return array<string, array<string, mixed>>
	 */
	private static function deduplicate( array $components ): array {
		$unique = array();
		$blocks = array();
		foreach ( $components as $id => $component ) {
			$block_name = (string) ( $component['block_name'] ?? '' );
			$key        = '' !== $block_name ? 'block:' . $block_name : 'id:' . (string) $id;
			$managed    = ! empty( $component['managed'] );
			$existing   = $unique[ $key ] ?? null;

			if ( ! is_array( $existing ) || ( $managed && empty( $existing['managed'] ) ) ) {
				$unique[ $key ] = $component;
			}
		}

		foreach ( $unique as $component ) {
			$id = sanitize_key( (string) ( $component['id'] ?? '' ) );
			if ( '' !== $id ) {
				$blocks[ $id ] = $component;
			}
		}

		return $blocks;
	}

	/**
	 * Return REST-safe component metadata.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function public_list(): array {
		$result = array();
		foreach ( self::all() as $definition ) {
			$public                 = $definition;
			$public['availability'] = ! empty( $definition['managed'] )
				? 'managed'
				: (string) ( $definition['availability'] ?? 'pending' );
			foreach ( array( 'get_callback', 'save_callback', 'preview_callback', 'sanitize_callback' ) as $callback ) {
				unset( $public[ $callback ] );
			}
			$result[] = $public;
		}
		return array_values( $result );
	}

	/**
	 * Render a component fixture preview.
	 *
	 * @param string               $id       Component identifier.
	 * @param array<string, mixed> $settings Draft settings.
	 * @return string
	 */
	public static function preview( string $id, array $settings ): string {
		$component = self::get( $id );
		$callback  = $component['preview_callback'] ?? null;
		if ( is_callable( $callback ) ) {
			$result = call_user_func( $callback, $settings );
			return is_string( $result ) ? $result : '';
		}
		return self::discovery_preview( $component );
	}

	/**
	 * Build an explicit placeholder for a discovered but unmanaged block.
	 *
	 * @param array<string, mixed> $component Component metadata.
	 * @return string
	 */
	private static function discovery_preview( array $component ): string {
		$label = (string) ( $component['label'] ?? 'MDS component' );
		return '<section class="mds-ds-discovery-preview"><span class="mds-ds-preview-kicker">Discovered component</span><h2>'
			. esc_html( $label ) . '</h2><p>'
			. 'This active companion block is available to the workbench. Add a Design Studio registration in that plugin to provide global controls and a deterministic fixture renderer.'
			. '</p></section>';
	}

	/**
	 * Convert a technical identifier into a readable label.
	 *
	 * @param string $value Identifier.
	 * @return string
	 */
	private static function humanize( string $value ): string {
		$value = preg_replace( '/^mds[-_]/', '', $value, 1 );
		return ucwords( trim( (string) preg_replace( '/[-_\\/]+/', ' ', $value ) ) );
	}

	/**
	 * Determine whether a managed component already owns a legacy block slug.
	 *
	 * @param array<string, array<string, mixed>> $components Registered components.
	 * @param string                              $slug       Block slug.
	 * @return bool
	 */
	private static function has_managed_block_slug( array $components, string $slug ): bool {
		foreach ( $components as $component ) {
			$block_name = (string) ( $component['block_name'] ?? '' );
			if ( ! empty( $component['managed'] ) && $block_name && substr( (string) strrchr( $block_name, '/' ), 1 ) === $slug ) {
				return true;
			}
		}
		return false;
	}
}
