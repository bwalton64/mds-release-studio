<?php
/**
 * Site-wide defaults for the Release Studio blocks.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Blocks;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Resolves site defaults without changing the saved block markup.
 */
final class BlockDefaults {
	/** Registers the block-render filter and Settings API schema. */
	public static function register_hooks(): void {
		add_filter( 'render_block_data', array( self::class, 'apply_to_block' ) );
		add_action( 'init', array( self::class, 'register_option' ) );
	}

	/**
	 * Registers the `mds_rs_block_defaults` option with the WordPress Settings API.
	 *
	 * @return void
	 */
	public static function register_option(): void {
		register_setting(
			'mds_rs_settings',
			'mds_rs_block_defaults',
			array(
				'type'              => 'object',
				'description'       => __( 'Site-wide presentation and behavior defaults for Release Studio blocks.', 'mds-release-studio' ),
				'sanitize_callback' => array( self::class, 'sanitize_option' ),
				'default'           => array(),
				'show_in_rest'      => false,
			)
		);
	}

	/**
	 * Sanitizes `mds_rs_block_defaults` when saved through the Settings API.
	 *
	 * @param mixed $value Submitted option value.
	 * @return array<string, mixed> Validated defaults or previously saved value.
	 */
	public static function sanitize_option( $value ): array {
		if ( true === self::validate( $value ) ) {
			return is_array( $value ) ? $value : array();
		}
		$existing = get_option( 'mds_rs_block_defaults', array() );
		return is_array( $existing ) ? $existing : array();
	}

	/**
	 * Gets the site defaults for one block.
	 *
	 * @param string $slug Block slug.
	 * @return array Defaults.
	 */
	public static function get( string $slug ): array {
		$legacy = get_option( 'mds_rs_block_defaults', array() );
		$stored = get_option( 'mds_fs_block_defaults', array() );
		$base   = is_array( $legacy[ $slug ] ?? null ) ? $legacy[ $slug ] : array();
		if ( is_array( $stored[ $slug ] ?? null ) ) {
			$base = array_replace_recursive( $base, $stored[ $slug ] );
		}
		if ( in_array( $slug, array( 'release-meta', 'release-links', 'release-player', 'artist-discography' ), true ) ) {
			$policy = get_option( 'mds_sm_presentation_policy', array() );
			return is_array( $policy['components'][ $slug ] ?? null )
				? array_replace_recursive( $base, $policy['components'][ $slug ] )
				: $base;
		}
		return $base;
	}

	/**
	 * Validates defaults submitted by the settings screen.
	 *
	 * @param mixed $all Submitted defaults.
	 * @return true|\WP_Error True when valid, otherwise an error.
	 */
	public static function validate( $all ) {
		if ( ! is_array( $all ) ) {
			return self::invalid();
		}
		$keys = array(
			'release-meta'       => array( 'metaStyles', 'items' ),
			'release-links'      => array( 'linkStyles', 'items', 'newTab', 'buyNowMode' ),
			'release-player'     => array( 'showArtwork', 'showMeta' ),
			'artist-discography' => array( 'tableStyles', 'style', 'view', 'perPage' ),
		);
		foreach ( $all as $slug => $settings ) {
			$extension_slug = ! isset( $keys[ $slug ] ) && function_exists( 'apply_filters' )
				&& true === apply_filters( 'mds_rs_block_defaults_validate_slug', false, $slug, $settings, $all );
			if ( ( ! isset( $keys[ $slug ] ) && ! $extension_slug ) || ! is_array( $settings ) ) {
				return self::invalid();
			}
			if ( $extension_slug ) {
				continue;
			}
			foreach ( $settings as $key => $value ) {
				if ( ! in_array( $key, $keys[ $slug ], true ) ) {
					$valid = function_exists( 'apply_filters' )
						? apply_filters( 'mds_rs_block_defaults_validate_item', false, $slug, $key, $value, $settings, $all )
						: false;
					if ( true === $valid ) {
						continue;
					}
					return self::invalid();
				}
				if ( 'release-player' === $slug ) {
					if ( ! is_bool( $value ) ) {
						return self::invalid();
					}
					continue;
				}
				if ( 'newTab' === $key ) {
					if ( ! is_bool( $value ) ) {
						return self::invalid();
					}
					continue;
				}
				if ( 'buyNowMode' === $key ) {
					if ( ! is_string( $value ) || ! in_array( $value, array( 'picker', 'direct' ), true ) ) {
						return self::invalid();
					}
					continue;
				}
				if ( 'view' === $key ) {
					if ( ! is_string( $value ) || ! in_array( $value, array( 'cards', 'list' ), true ) ) {
						return self::invalid();
					}
					continue;
				}
				if ( 'perPage' === $key ) {
					if ( ! is_int( $value ) || $value < 1 || $value > 50 ) {
						return self::invalid();
					}
					continue;
				}
				if ( ! is_array( $value ) ) {
					return self::invalid();
				}
				if ( 'style' === $key ) {
					$schema = array(
						'spacing'    => array(
							'margin'  => 'spacing',
							'padding' => 'spacing',
						),
						'color'      => array(
							'background' => 'color',
							'text'       => 'color',
						),
						'elements'   => array( 'link' => array( 'color' => array( 'text' => 'color' ) ) ),
						'typography' => array(
							'fontSize'      => 'font_size',
							'fontFamily'    => 'font',
							'fontWeight'    => 'weight',
							'fontStyle'     => 'font_style',
							'lineHeight'    => 'line_height',
							'letterSpacing' => 'length',
						),
						'border'     => array(
							'color'  => 'color',
							'width'  => 'length',
							'radius' => 'length',
							'style'  => 'border_style',
						),
					);
					if ( ! self::valid_wrapper( $value, $schema ) ) {
						return self::invalid();
					}
					continue;
				}
				if ( 'items' === $key ) {
					$id_key = 'release-meta' === $slug ? 'field' : 'name';
					$seen   = array();
					foreach ( $value as $item ) {
						if ( ! is_array( $item ) || ! isset( $item[ $id_key ] ) || ! is_string( $item[ $id_key ] )
							|| '' === trim( $item[ $id_key ] ) || strlen( $item[ $id_key ] ) > 200
							|| sanitize_text_field( $item[ $id_key ] ) !== $item[ $id_key ]
							|| isset( $seen[ strtolower( $item[ $id_key ] ) ] )
							|| ( 'field' === $id_key && ! isset( ReleaseMeta::fields()[ $item[ $id_key ] ] ) ) ) {
							return self::invalid();
						}
						$seen[ strtolower( $item[ $id_key ] ) ] = true;
						foreach ( $item as $property => $setting ) {
							if ( $id_key === $property ) {
								continue;
							}
							if ( 'enabled' === $property && is_bool( $setting ) ) {
								continue;
							}
							if ( in_array( $property, array( 'icon', 'title' ), true ) && is_string( $setting )
								&& strlen( $setting ) <= 200 && sanitize_text_field( $setting ) === $setting ) {
								continue;
							}
							return self::invalid();
						}
					}
					continue;
				}
				$fields = 'metaStyles' === $key ? ReleaseMeta::style_fields() : ReleaseLinks::style_fields();
				if ( 'metaStyles' === $key ) {
					$fields['font_size']['type']      = 'font_size';
					$fields['font_style']['type']     = 'font_style';
					$fields['text_align']['type']     = 'text_align';
					$fields['letter_spacing']['type'] = 'length';
				}
				foreach ( $value as $field => $setting ) {
					if ( 'tableStyles' === $key ) {
						if ( 'striped' === $field && is_bool( $setting ) ) {
							continue;
						}
						if ( is_string( $field ) && is_string( $setting ) && strlen( $setting ) <= 200
							&& false !== strpos(
								\MDS\ReleaseStudio\Frontend\Discography::table_style_variables(
									array(
										$field    => $setting,
										'striped' => true,
									)
								),
								'--mds-discography-' . $field . ':'
							) ) {
							continue;
						}
						return self::invalid();
					}
					if ( ! isset( $fields[ $field ] ) ) {
						return self::invalid();
					}
					$type = $fields[ $field ]['type'];
					if ( 'spacing' === $type && is_array( $setting ) ) {
						foreach ( $setting as $side => $length ) {
							if ( ! in_array( $side, array( 'top', 'right', 'bottom', 'left' ), true )
								|| ! is_string( $length ) || '' === ReleaseLinksBlock::style_value( $length, 'length' ) ) {
								return self::invalid();
							}
						}
						continue;
					}
					if ( ! is_string( $setting ) || strlen( $setting ) > 200 || '' === ReleaseLinksBlock::style_value( $setting, $type ) ) {
						return self::invalid();
					}
				}
			}
		}
		return true;
	}

	/**
	 * Returns a validation error suitable for the settings REST endpoint.
	 *
	 * @return \WP_Error Validation error.
	 */
	private static function invalid(): \WP_Error {
		return new \WP_Error( 'mds_rs_invalid_block_defaults', __( 'The block defaults contain an unsupported value. Review the settings and try again.', 'mds-release-studio' ), array( 'status' => 400 ) );
	}

	/**
	 * Validates the subset of native block-support styles used by the UI.
	 *
	 * @param array $values Submitted style values.
	 * @param array $schema Allowed keys and value types.
	 * @return bool Whether all values are valid.
	 */
	private static function valid_wrapper( array $values, array $schema ): bool {
		foreach ( $values as $key => $value ) {
			if ( ! isset( $schema[ $key ] ) ) {
				return false;
			}
			$type = $schema[ $key ];
			if ( is_array( $type ) ) {
				if ( ! is_array( $value ) || ! self::valid_wrapper( $value, $type ) ) {
					return false;
				}
			} elseif ( 'spacing' === $type && is_array( $value ) ) {
				foreach ( $value as $side => $length ) {
					if ( ! in_array( $side, array( 'top', 'right', 'bottom', 'left' ), true )
						|| ! is_string( $length ) || '' === ReleaseLinksBlock::style_value( $length, 'length' ) ) {
						return false;
					}
				}
			} elseif ( ! is_string( $value ) || strlen( $value ) > 200 || '' === ReleaseLinksBlock::style_value( $value, $type ) ) {
				return false;
			}
		}
		return true;
	}

	/**
	 * Resolves defaults only for the four dynamic blocks.
	 *
	 * @param array $block Parsed block.
	 * @return array Block with effective attributes.
	 */
	public static function apply_to_block( array $block ): array {
		$names    = array(
			'mds-rs/release-meta'       => 'release-meta',
			'mds-rs/release-links'      => 'release-links',
			'mds-rs/release-player'     => 'release-player',
			'mds-rs/artist-discography' => 'artist-discography',
		);
		$filtered = function_exists( 'apply_filters' ) ? apply_filters( 'mds_rs_block_defaults_block_names', $names ) : $names;
		$names    = is_array( $filtered ) ? $filtered : $names;
		$name     = $block['blockName'] ?? '';
		if ( ! isset( $names[ $name ] ) ) {
			return $block;
		}
		$block['attrs'] = self::resolve( $names[ $name ], is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array() );
		return $block;
	}

	/**
	 * Merges site defaults with explicitly saved block attributes.
	 *
	 * @param string $slug       Block slug.
	 * @param array  $attributes Saved attributes.
	 * @return array Effective attributes.
	 */
	public static function resolve( string $slug, array $attributes ): array {
		$defaults = self::get( $slug );
		$resolved = function_exists( 'apply_filters' )
			? apply_filters( 'mds_rs_block_defaults_resolve', null, $slug, $attributes, $defaults )
			: null;
		if ( is_array( $resolved ) ) {
			return $resolved;
		}
		if ( 'release-player' === $slug ) {
			return array_merge( $defaults, array_filter( $attributes, static fn( $value ) => null !== $value && '' !== $value ) );
		}
		$style_key = array(
			'release-meta'       => 'metaStyles',
			'release-links'      => 'linkStyles',
			'artist-discography' => 'tableStyles',
		)[ $slug ] ?? '';
		if ( '' === $style_key ) {
			return $attributes;
		}

		$visual_defaults = function_exists( 'apply_filters' )
			&& true === apply_filters( 'mds_rs_block_defaults_apply_visual_defaults', false, $slug, $attributes, $defaults );
		if ( ! $visual_defaults ) {
			$legacy_visual = array(
				'release-meta'       => array( 'metaStyles', 'styles' ),
				'release-links'      => array( 'linkStyles', 'styles', 'itemOverrides', 'itemOrder' ),
				'artist-discography' => array( 'tableStyles' ),
			)[ $slug ] ?? array();
			foreach ( $legacy_visual as $attribute ) {
				unset( $attributes[ $attribute ] );
			}
		}
		if ( 'artist-discography' === $slug && ! $visual_defaults ) {
			foreach ( array( 'view', 'perPage' ) as $behavior_key ) {
				if ( ! array_key_exists( $behavior_key, $attributes ) && array_key_exists( $behavior_key, $defaults ) ) {
					$attributes[ $behavior_key ] = $defaults[ $behavior_key ];
				}
			}
			return $attributes;
		}

		if ( 'release-links' === $slug ) {
			if ( ! array_key_exists( 'newTab', $attributes ) && isset( $defaults['newTab'] ) && is_bool( $defaults['newTab'] ) ) {
				$attributes['newTab'] = $defaults['newTab'];
			}
			if ( ! array_key_exists( 'buyNowMode', $attributes ) && isset( $defaults['buyNowMode'] ) && in_array( $defaults['buyNowMode'], array( 'picker', 'direct' ), true ) ) {
				$attributes['buyNowMode'] = $defaults['buyNowMode'];
			}
			if ( ! $visual_defaults ) {
				return $attributes;
			}
		}

		if ( $visual_defaults ) {
			$site_styles = is_array( $defaults[ $style_key ] ?? null ) ? $defaults[ $style_key ] : array();
			$own_styles  = is_array( $attributes[ $style_key ] ?? null ) ? $attributes[ $style_key ] : array();
			if ( is_array( $attributes['styles']['desktop'] ?? null ) ) {
				foreach ( $attributes['styles']['desktop'] as $key => $_value ) {
					if ( ! array_key_exists( $key, $own_styles ) ) {
						unset( $site_styles[ $key ] );
					}
				}
			}
			foreach ( $own_styles as $key => $value ) {
				if ( is_array( $value ) && isset( $site_styles[ $key ] ) && is_string( $site_styles[ $key ] ) ) {
					$site_styles[ $key ] = array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), $site_styles[ $key ] );
				}
			}
			$styles = array_replace_recursive( $site_styles, $own_styles );
			if ( $styles ) {
				$attributes[ $style_key ] = $styles;
			}
		}

		if ( 'artist-discography' === $slug && $visual_defaults ) {
			$site_wrapper = is_array( $defaults['style'] ?? null ) ? $defaults['style'] : array();
			$own_wrapper  = is_array( $attributes['style'] ?? null ) ? $attributes['style'] : array();
			foreach ( array(
				'textColor'       => 'text',
				'backgroundColor' => 'background',
			) as $attribute => $setting ) {
				if ( ! empty( $attributes[ $attribute ] ) ) {
					unset( $site_wrapper['color'][ $setting ] );
				}
			}
			foreach ( array(
				'fontSize'   => 'fontSize',
				'fontFamily' => 'fontFamily',
			) as $attribute => $setting ) {
				if ( ! empty( $attributes[ $attribute ] ) ) {
					unset( $site_wrapper['typography'][ $setting ] );
				}
			}
			foreach ( array( 'margin', 'padding' ) as $spacing ) {
				if ( is_array( $own_wrapper['spacing'][ $spacing ] ?? null ) && is_string( $site_wrapper['spacing'][ $spacing ] ?? null ) ) {
					$site_wrapper['spacing'][ $spacing ] = array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), $site_wrapper['spacing'][ $spacing ] );
				}
			}
			$wrapper = array_replace_recursive( $site_wrapper, $own_wrapper );
			if ( $wrapper ) {
				$attributes['style'] = $wrapper;
			}
			return $attributes;
		}

		// Old saved lists are complete overrides. New edits may override fields individually.
		if ( ! array_key_exists( 'items', $attributes ) ) {
			$items = is_array( $defaults['items'] ?? null ) ? $defaults['items'] : ( 'release-meta' === $slug ? ReleaseMeta::default_items() : array() );
			$key   = 'release-meta' === $slug ? 'field' : 'name';
			$patch = is_array( $attributes['itemOverrides'] ?? null ) ? $attributes['itemOverrides'] : array();
			foreach ( $items as &$item ) {
				$id = is_array( $item ) && isset( $item[ $key ] ) && is_string( $item[ $key ] ) ? $item[ $key ] : '';
				if ( '' !== $id && isset( $patch[ $id ] ) && is_array( $patch[ $id ] ) ) {
					$item = array_replace( $item, $patch[ $id ] );
				}
			}
			unset( $item );
			foreach ( $patch as $id => $changes ) {
				if ( ! is_string( $id ) || ! is_array( $changes ) || in_array( $id, array_column( $items, $key ), true ) ) {
					continue;
				}
				if ( 'release-links' === $slug ) {
					$items[] = array_merge( array( $key => $id ), $changes );
				}
			}
			if ( is_array( $attributes['itemOrder'] ?? null ) ) {
				$ordered = array();
				foreach ( $attributes['itemOrder'] as $id ) {
					$found = false;
					foreach ( $items as $index => $item ) {
						if ( is_string( $id ) && ( $item[ $key ] ?? null ) === $id ) {
							$ordered[] = $item;
							unset( $items[ $index ] );
							$found = true;
							break;
						}
					}
					if ( ! $found && 'release-links' === $slug && is_string( $id ) && '' !== $id ) {
						$ordered[] = array(
							'name'    => $id,
							'enabled' => true,
						);
					}
				}
				$items = array_merge( $ordered, array_values( $items ) );
			}
			$attributes['items'] = $items;
		}
		return $attributes;
	}
}
