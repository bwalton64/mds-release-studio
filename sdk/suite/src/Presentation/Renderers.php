<?php
/**
 * Canonical Release component renderers.
 *
 * @package MDS\SuiteSdk
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Presentation;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Renders the Release presentation components from a canonical DTO.
 */
final class Renderers {

	/**
	 * Render Release metadata.
	 *
	 * @param array<string,mixed> $attributes Attributes.
	 * @param string              $content Saved content.
	 * @param \WP_Block|null      $block Block.
	 * @return string
	 */
	public static function release_meta( array $attributes = array(), string $content = '', ?\WP_Block $block = null ): string {
		unset( $content );
		$context = Runtime::resolve( $attributes, $block );
		if ( null === $context ) {
			return '';
		}
		$attributes = Runtime::policy( 'release-meta', $attributes );
		$items      = is_array( $attributes['items'] ?? null ) && ! empty( $attributes['items'] )
			? $attributes['items']
			: array(
				array(
					'field' => 'release_year',
					'title' => 'Release Year',
				),
				array(
					'field' => 'record_label',
					'title' => 'Record Label',
				),
				array(
					'field' => 'upc_ean',
					'title' => 'UPC/EAN',
				),
				array(
					'field' => 'artist',
					'title' => 'Artist',
				),
			);
		$output     = '';
		foreach ( $items as $item ) {
			$key   = sanitize_key( (string) ( $item['field'] ?? '' ) );
			$value = $context[ $key ] ?? '';
			if ( is_array( $value ) ) {
				$value = implode( ', ', $value );
			}
			$value = trim( (string) $value );
			if ( '' === $value || false === ( $item['enabled'] ?? true ) ) {
				continue;
			}
			$label   = sanitize_text_field( (string) ( $item['title'] ?? ucwords( str_replace( '_', ' ', $key ) ) ) );
			$output .= '<span class="mds-release-meta__item mds-release-meta__item--' . esc_attr( $key ) . '"><span class="screen-reader-text">' . esc_html( $label ) . ': </span><span>' . esc_html( $value ) . '</span></span>';
		}
		$style = apply_filters( 'mds_suite_sdk_presentation_style', '', 'release-meta', $attributes );
		$style = is_string( $style ) && '' !== $style ? ' style="' . esc_attr( $style ) . '"' : '';
		return '' === $output ? '' : '<div class="wp-block-mds-rs-release-meta"><div class="mds-release-meta"' . $style . '>' . $output . '</div></div>';
	}

	/**
	 * Render Release streaming and purchase links.
	 *
	 * @param array<string,mixed> $attributes Attributes.
	 * @param string              $content Saved content.
	 * @param \WP_Block|null      $block Block.
	 * @return string
	 */
	public static function release_links( array $attributes = array(), string $content = '', ?\WP_Block $block = null ): string {
		unset( $content );
		$context = Runtime::resolve( $attributes, $block );
		if ( null === $context ) {
			return '';
		}
		$attributes = Runtime::policy( 'release-links', $attributes );
		$links      = array_merge( (array) $context['streaming_links'], (array) $context['buy_links'] );
		$links      = array_values(
			array_map(
				static fn( $link ) => is_array( $link )
					? apply_filters( 'mds_suite_sdk_presentation_link', $link, 'release-links', $attributes )
					: $link,
				$links
			)
		);
		$ordered    = array();
		$remaining  = array_values( $links );
		foreach ( (array) ( $attributes['items'] ?? array() ) as $item ) {
			if ( ! is_array( $item ) || ! isset( $item['name'] ) ) {
				continue;
			}
			$name = (string) $item['name'];
			foreach ( $remaining as $index => $link ) {
				if ( ! is_array( $link ) ) {
					continue;
				}
				$link_name = (string) ( $link['key'] ?? $link['name'] ?? '' );
				$link_name = strcasecmp( $link_name, $name ) === 0 ? $link_name : (string) ( $link['name'] ?? '' );
				if ( 0 !== strcasecmp( $link_name, $name ) ) {
					continue;
				}
				if ( false !== ( $item['enabled'] ?? true ) ) {
					$ordered[] = array_merge( $link, array_filter( $item, static fn( $key ): bool => in_array( $key, array( 'icon', 'title' ), true ), ARRAY_FILTER_USE_KEY ) );
				}
				unset( $remaining[ $index ] );
				break;
			}
		}
		$links  = array_merge( $ordered, array_values( $remaining ) );
		$output = '';
		foreach ( $links as $link ) {
			if ( ! is_array( $link ) ) {
				continue;
			}
			$url  = esc_url( (string) ( $link['url'] ?? '' ) );
			$name = sanitize_text_field( (string) ( $link['name'] ?? '' ) );
			if ( '' === $url || '' === $name ) {
				continue;
			}
			$key = sanitize_key( (string) ( $link['key'] ?? $name ) );
			if ( '__buy_now' === $key && empty( $attributes['showBuyNow'] ) ) {
				continue;
			}
			$label   = sanitize_text_field( (string) ( $link['title'] ?? $name ) );
			$target  = ! empty( $attributes['newTab'] ) ? ' target="_blank" rel="noopener noreferrer"' : '';
			$icon    = trim( (string) ( $link['icon'] ?? '' ) );
			$icon    = preg_match( '/^(?:dashicons dashicons-[a-z0-9-]+|(?:fa[srbl]|fa-(?:solid|regular|brands|light)) fa-[a-z0-9-]+)$/D', $icon )
				? $icon
				: '';
			$color   = sanitize_hex_color( (string) ( $link['color'] ?? '' ) );
			$style   = $color ? ' style="--mds-links-provider-background:' . esc_attr( $color ) . '"' : '';
			$output .= '<a class="mds-release-links__link" href="' . $url . '"' . $target . ' aria-label="' . esc_attr( $label ) . '" title="' . esc_attr( $label ) . '"' . $style . '>' .
				( '' !== $icon ? '<i class="' . esc_attr( $icon ) . '" aria-hidden="true"></i>' : '' ) .
				'<span class="mds-release-links__label">' . esc_html( $label ) . '</span></a>';
		}
		$style      = apply_filters( 'mds_suite_sdk_presentation_style', '', 'release-links', $attributes );
		$background = $attributes['linkStyles']['background'] ?? '';
		if ( is_string( $background ) && preg_match( '/\A#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})\z/iD', $background ) ) {
			$style = 'background-color:' . $background . ';' . ( is_string( $style ) ? $style : '' );
		}
		$style = is_string( $style ) && '' !== $style ? ' style="' . esc_attr( $style ) . '"' : '';
		return '' === $output
			? ''
			: '<section class="mds-release-links wp-block-mds-rs-release-links" aria-label="Listen and buy this release"' . $style . '><div class="mds-release-links__buttons">' . $output . '</div></section>';
	}

	/**
	 * Render the canonical Release player.
	 *
	 * @param array<string,mixed> $attributes Attributes.
	 * @param string              $content Saved content.
	 * @param \WP_Block|null      $block Block.
	 * @return string
	 */
	public static function release_player( array $attributes = array(), string $content = '', ?\WP_Block $block = null ): string {
		unset( $content );
		$context = Runtime::resolve( $attributes, $block );
		if ( null === $context || empty( $context['audio']['available'] ) ) {
			return '';
		}
		$attributes     = Runtime::policy( 'release-player', $attributes );
		$player_allowed = (bool) apply_filters(
			'mds_suite_sdk_presentation_player_enabled',
			true,
			$context,
			$attributes
		);
		if ( ! $player_allowed ) {
			return '';
		}
		$preview   = esc_url( (string) ( $context['audio']['preview_url'] ?? '' ) );
		$proxy     = esc_url( (string) ( $context['audio']['proxy_url'] ?? '' ) );
		$artwork   = ! empty( $attributes['showArtwork'] ) ? esc_url( (string) $context['artwork_url'] ) : '';
		$title     = esc_html( (string) $context['title'] );
		$artist    = esc_html( (string) $context['artist'] );
		$tracklist = '';
		if ( ! empty( $attributes['showTracklist'] ) ) {
			foreach ( (array) $context['tracks'] as $track ) {
				$tracklist .= '<li>' . esc_html( (string) ( $track['title'] ?? '' ) ) . '</li>';
			}
		}
		$media = '' !== $preview
			? '<audio class="mds-frontstage-player__audio" controls preload="metadata" src="' . $preview . '"></audio>'
			: '<button type="button" class="mds-frontstage-player__load">Play preview</button>';

		self::enqueue_player_assets();
		return '<div class="mds-frontstage-player mds-frontstage-player--' . esc_attr( (string) ( $attributes['flavor'] ?? 'wide' ) ) . '" data-rest-url="' . $proxy . '">'
			. ( '' !== $artwork ? '<img class="mds-frontstage-player__artwork" src="' . $artwork . '" alt="' . esc_attr( (string) $context['artwork_alt'] ) . '" loading="lazy">' : '' )
			. '<div class="mds-frontstage-player__body">'
			. ( ! empty( $attributes['showMeta'] ) ? '<div class="mds-frontstage-player__meta"><strong>' . $title . '</strong>' . ( '' !== $artist ? '<span>' . $artist . '</span>' : '' ) . '</div>' : '' )
			. $media
			. ( '' !== $tracklist ? '<ol class="mds-frontstage-player__tracklist">' . $tracklist . '</ol>' : '' )
			. '</div></div>';
	}

	/**
	 * Enqueue SDK-hosted player assets.
	 *
	 * @return void
	 */
	private static function enqueue_player_assets(): void {
		$js  = \MDS\SuiteSdk\SuiteSdkLoader::asset_url( 'assets/presentation/release-player.js' );
		$css = \MDS\SuiteSdk\SuiteSdkLoader::asset_url( 'assets/presentation/release-components.css' );
		if ( '' !== $css ) {
			wp_enqueue_style( 'mds-suite-release-components', $css, array(), \MDS\SuiteSdk\SuiteSdkLoader::active_version() );
		}
		if ( '' !== $js ) {
			wp_enqueue_script( 'mds-suite-release-player', $js, array(), \MDS\SuiteSdk\SuiteSdkLoader::active_version(), true );
		}
	}
}
