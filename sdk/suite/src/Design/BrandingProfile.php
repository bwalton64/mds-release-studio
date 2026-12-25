<?php
/**
 * Shared backend appearance profile contract.
 *
 * @package MDS\SuiteSdk\Design
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Design;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Defines default branding values, field metadata, sanitization, and asset resolution.
 */
final class BrandingProfile {

	/**
	 * Supported appearance contexts.
	 *
	 * @var string[]
	 */
	public const CONTEXTS = array( 'backstage', 'gateway' );

	/**
	 * Return defaults for an appearance context.
	 *
	 * @param string $context Appearance context.
	 * @return array<string, mixed>
	 */
	public static function defaults( string $context = 'backstage' ): array {
		$context = self::normalize_context( $context );
		$product = 'gateway' === $context ? 'Cloud Gateway' : 'Backstage';
		$menu    = 'gateway' === $context ? 'Cloud Gateway' : 'Backstage';

		return array(
			'profile_version'    => 1,
			'context'            => $context,
			'brand_name'         => 'Musty Dungeon Studios',
			'product_name'       => $product,
			'menu_label'         => $menu,
			'header_logo_id'     => 0,
			'header_logo_url'    => '',
			'compact_icon_id'    => 0,
			'compact_icon_url'   => '',
			'inverse_logo_id'    => 0,
			'inverse_logo_url'   => '',
			'footer_text'        => '',
			'support_url'        => '',
			'vendor_attribution' => 'mds',
			'hide_mds_branding'  => false,
			'header_bg'          => '#1d2327',
			'header_text'        => '#ffffff',
			'accent_color'       => '#2271b1',
			'accent_hover'       => '#135e96',
			'surface_bg'         => '#ffffff',
			'border_color'       => '#dcdcde',
			'border_radius'      => '6px',
			'preset_id'          => 'mds-classic',
		);
	}

	/**
	 * Return editor field metadata.
	 *
	 * @param string $context Appearance context.
	 * @return array<int, array<string, mixed>>
	 */
	public static function fields( string $context = 'backstage' ): array {
		$context = self::normalize_context( $context );
		$product = 'gateway' === $context ? 'Cloud Gateway' : 'Backstage';

		return array(
			array(
				'key'     => 'brand_name',
				'label'   => 'Organization / brand name',
				'type'    => 'text',
				'example' => 'Musty Dungeon Studios',
				'help'    => 'Shown in branded page chrome and used as the organization identity.',
			),
			array(
				'key'     => 'product_name',
				'label'   => 'Product display name',
				'type'    => 'text',
				'example' => $product,
				'help'    => 'Shown where the product identity is presented next to the brand.',
			),
			array(
				'key'     => 'menu_label',
				'label'   => 'WordPress menu label',
				'type'    => 'text',
				'example' => $product,
				'help'    => 'Shown in the WordPress administrator menu for this profile.',
			),
			array(
				'key'     => 'header_logo',
				'label'   => 'Header logo',
				'type'    => 'asset',
				'id_key'  => 'header_logo_id',
				'url_key' => 'header_logo_url',
				'help'    => 'Primary logo displayed in PageShell headers. Upload SVG, PNG, or WebP.',
			),
			array(
				'key'     => 'compact_icon',
				'label'   => 'Compact product icon',
				'type'    => 'asset',
				'id_key'  => 'compact_icon_id',
				'url_key' => 'compact_icon_url',
				'help'    => 'Compact mark used in menus and small admin surfaces. A header-logo fallback is used when empty.',
			),
			array(
				'key'      => 'inverse_logo',
				'label'    => 'Inverse logo',
				'type'     => 'asset',
				'id_key'   => 'inverse_logo_id',
				'url_key'  => 'inverse_logo_url',
				'help'     => 'Optional logo for dark surfaces. The normal header logo is used when empty.',
				'optional' => true,
			),
			array(
				'key'     => 'footer_text',
				'label'   => 'Custom footer text',
				'type'    => 'text',
				'example' => '© 2026 My Label',
				'help'    => 'Optional footer replacement. Leave empty to generate the standard branded footer.',
			),
			array(
				'key'     => 'support_url',
				'label'   => 'Support URL',
				'type'    => 'url',
				'example' => 'https://example.com/support',
				'help'    => 'Optional destination used by branded help and support actions.',
			),
			array(
				'key'     => 'vendor_attribution',
				'label'   => 'Vendor attribution',
				'type'    => 'select',
				'options' => array(
					array(
						'value' => 'mds',
						'label' => 'MDS branded',
					),
					array(
						'value' => 'powered_by',
						'label' => 'Powered by MDS',
					),
					array(
						'value' => 'hidden',
						'label' => 'Hidden when entitled',
					),
				),
				'help'    => 'Controls attribution visibility where the host entitlement permits changes.',
			),
		);
	}

	/**
	 * Sanitize a profile payload.
	 *
	 * @param mixed  $input   Raw profile input.
	 * @param string $context Appearance context.
	 * @return array<string, mixed>
	 */
	public static function sanitize( $input, string $context = 'backstage' ): array {
		$defaults = self::defaults( $context );
		$input    = is_array( $input ) ? $input : array();
		$radius   = sanitize_text_field( (string) ( $input['border_radius'] ?? $defaults['border_radius'] ) );
		if ( ! in_array( $radius, array( '4px', '6px', '12px' ), true ) ) {
			$radius = '6px';
		}
		$attribution = sanitize_key( (string) ( $input['vendor_attribution'] ?? $defaults['vendor_attribution'] ) );
		if ( ! in_array( $attribution, array( 'mds', 'powered_by', 'hidden' ), true ) ) {
			$attribution = (string) $defaults['vendor_attribution'];
		}

		$clean = array(
			'profile_version'    => 1,
			'context'            => self::normalize_context( $context ),
			'brand_name'         => self::text( $input, 'brand_name', $defaults['brand_name'] ),
			'product_name'       => self::text( $input, 'product_name', $defaults['product_name'] ),
			'menu_label'         => self::text( $input, 'menu_label', $defaults['menu_label'] ),
			'header_logo_id'     => absint( $input['header_logo_id'] ?? 0 ),
			'header_logo_url'    => self::legacy_url( $input, 'header_logo_url' ),
			'compact_icon_id'    => absint( $input['compact_icon_id'] ?? 0 ),
			'compact_icon_url'   => self::legacy_url( $input, 'compact_icon_url' ),
			'inverse_logo_id'    => absint( $input['inverse_logo_id'] ?? 0 ),
			'inverse_logo_url'   => self::legacy_url( $input, 'inverse_logo_url' ),
			'footer_text'        => sanitize_text_field( (string) ( $input['footer_text'] ?? '' ) ),
			'support_url'        => esc_url_raw( (string) ( $input['support_url'] ?? '' ) ),
			'vendor_attribution' => $attribution,
			'hide_mds_branding'  => 'hidden' === $attribution || ! empty( $input['hide_mds_branding'] ),
			'header_bg'          => self::hex( $input, 'header_bg', $defaults['header_bg'] ),
			'header_text'        => self::hex( $input, 'header_text', $defaults['header_text'] ),
			'accent_color'       => self::hex( $input, 'accent_color', $defaults['accent_color'] ),
			'accent_hover'       => self::hex( $input, 'accent_hover', $defaults['accent_hover'] ),
			'surface_bg'         => self::hex( $input, 'surface_bg', $defaults['surface_bg'] ),
			'border_color'       => self::hex( $input, 'border_color', $defaults['border_color'] ),
			'border_radius'      => $radius,
			'preset_id'          => sanitize_key( (string) ( $input['preset_id'] ?? $defaults['preset_id'] ) ),
		);

		if ( 0 === $clean['header_logo_id'] && empty( $clean['header_logo_url'] ) && ! empty( $input['logo_url'] ) ) {
			$clean['header_logo_url'] = self::legacy_url( $input, 'logo_url' );
		}

		return $clean;
	}

	/**
	 * Resolve a stored profile with attachment URLs and defaults.
	 *
	 * @param mixed  $stored  Stored profile.
	 * @param string $context Appearance context.
	 * @return array<string, mixed>
	 */
	public static function resolve( $stored, string $context = 'backstage' ): array {
		$profile = self::sanitize( $stored, $context );
		foreach (
			array(
				'header_logo'  => array( 'header_logo_id', 'header_logo_url' ),
				'compact_icon' => array( 'compact_icon_id', 'compact_icon_url' ),
				'inverse_logo' => array( 'inverse_logo_id', 'inverse_logo_url' ),
			) as $key => $source
		) {
			$attachment_url           = self::safe_attachment_url( (int) $profile[ $source[0] ] );
			$profile[ $key . '_url' ] = false !== $attachment_url && '' !== (string) $attachment_url
				? (string) $attachment_url
				: (string) $profile[ $source[1] ];
		}

		$profile['header_logo_url']  = (string) $profile['header_logo_url'];
		$profile['compact_icon_url'] = '' !== (string) $profile['compact_icon_url'] ? (string) $profile['compact_icon_url'] : (string) $profile['header_logo_url'];
		$profile['inverse_logo_url'] = '' !== (string) $profile['inverse_logo_url'] ? (string) $profile['inverse_logo_url'] : (string) $profile['header_logo_url'];
		$profile['logo_url']         = (string) $profile['header_logo_url'];
		$profile['name']             = (string) $profile['brand_name'];
		$profile['is_whitelabel']    = 'backstage' === self::normalize_context( $context );

		return $profile;
	}

	/**
	 * Normalize an appearance context.
	 *
	 * @param string $context Raw context.
	 * @return string
	 */
	public static function normalize_context( string $context ): string {
		$context = sanitize_key( $context );
		return in_array( $context, self::CONTEXTS, true ) ? $context : 'backstage';
	}

	/**
	 * Return an allowed local image attachment URL.
	 *
	 * @param int $attachment_id Attachment ID.
	 * @return string|false
	 */
	private static function safe_attachment_url( int $attachment_id ) {
		if ( $attachment_id < 1 || ! function_exists( 'wp_get_attachment_url' ) ) {
			return false;
		}
		if ( function_exists( 'get_post' ) && function_exists( 'get_post_mime_type' ) ) {
			$attachment = get_post( $attachment_id );
			$mime       = (string) get_post_mime_type( $attachment_id );
			if ( ! $attachment || 'attachment' !== (string) $attachment->post_type || ! in_array( $mime, array( 'image/svg+xml', 'image/png', 'image/webp', 'image/jpeg' ), true ) ) {
				return false;
			}
			if ( 'image/svg+xml' === $mime && function_exists( 'get_attached_file' ) ) {
				$file = (string) get_attached_file( $attachment_id );
				if ( '' === $file || ! file_exists( $file ) || ! self::safe_svg_file( $file ) ) {
					return false;
				}
			}
		}
		$url = wp_get_attachment_url( $attachment_id );
		return false !== $url && '' !== (string) $url ? (string) $url : false;
	}

	/**
	 * Reject active or externally loading SVG content.
	 *
	 * @param string $file Absolute file path.
	 * @return bool
	 */
	private static function safe_svg_file( string $file ): bool {
		// phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- Trusted local attachment validated by ID and MIME type.
		$svg = (string) file_get_contents( $file );
		if ( '' === trim( $svg ) ) {
			return false;
		}
		$lower = strtolower( $svg );
		foreach ( array( '<!doctype', '<!entity', '<script', '<foreignobject', '<iframe', '<object', '<embed' ) as $forbidden ) {
			if ( false !== strpos( $lower, $forbidden ) ) {
				return false;
			}
		}
		return ! (bool) preg_match( '/\son[a-z]+\s*=|(?:href|src)\s*=\s*["\'](?!#)[^"\']+/i', $svg );
	}

	/**
	 * Sanitize a text value with a non-empty default.
	 *
	 * @param array<string, mixed> $input Input.
	 * @param string               $key Key.
	 * @param string               $fallback Fallback.
	 * @return string
	 */
	private static function text( array $input, string $key, string $fallback ): string {
		$value = sanitize_text_field( trim( (string) ( $input[ $key ] ?? '' ) ) );
		return '' !== $value ? $value : $fallback;
	}

	/**
	 * Sanitize a legacy URL.
	 *
	 * @param array<string, mixed> $input Input.
	 * @param string               $key Key.
	 * @return string
	 */
	private static function legacy_url( array $input, string $key ): string {
		$value = esc_url_raw( trim( (string) ( $input[ $key ] ?? '' ) ) );
		if ( ! is_string( $value ) || '' === $value ) {
			return '';
		}
		$value_host = (string) wp_parse_url( $value, PHP_URL_HOST );
		$site_host  = (string) wp_parse_url( home_url(), PHP_URL_HOST );
		return '' !== $value_host && strtolower( $value_host ) === strtolower( $site_host )
			? $value
			: '';
	}

	/**
	 * Sanitize a 3- or 6-digit hex color.
	 *
	 * @param array<string, mixed> $input Input.
	 * @param string               $key Key.
	 * @param string               $fallback Fallback.
	 * @return string
	 */
	private static function hex( array $input, string $key, string $fallback ): string {
		$value = sanitize_hex_color( (string) ( $input[ $key ] ?? '' ) );
		return is_string( $value ) && '' !== $value ? $value : $fallback;
	}
}
