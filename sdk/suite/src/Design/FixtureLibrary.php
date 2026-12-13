<?php
/**
 * Deterministic shared fixtures for Design Studio component previews.
 *
 * @package MDS\SuiteSdk\Design
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Design;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Provides neutral fixture records without reading live catalog content.
 */
final class FixtureLibrary {

	/**
	 * Return the complete fixture set.
	 *
	 * @param string $image_url Brand image used for deterministic artwork.
	 * @return array<string, mixed>
	 */
	public static function all( string $image_url = '' ): array {
		$image_url = esc_url( $image_url );
		$artist    = array(
			'name'      => 'The Sample Artist',
			'biography' => 'Dummy artist biography text demonstrates heading rhythm, paragraph width, and component spacing.',
			'email'     => 'booking@example.test',
			'website'   => 'https://sampleartist.example',
			'portrait'  => $image_url,
			'genres'    => array( 'Dream Pop', 'Electronic' ),
		);
		$release   = array(
			'title'       => 'Aurora Avenue',
			'artist'      => $artist['name'],
			'year'        => 2026,
			'label'       => 'Sample Records',
			'type'        => 'Single',
			'format'      => 'Digital',
			'upc'         => '123456789012',
			'description' => 'Dummy editorial copy demonstrates how release notes and metadata sit within the selected layout.',
			'artwork'     => $image_url,
		);

		return array(
			'brand_image' => $image_url,
			'artist'      => $artist,
			'release'     => $release,
			'tracks'      => array(
				array(
					'title'    => 'Aurora Avenue',
					'duration' => '3:24',
				),
				array(
					'title'    => 'Midnight Transit',
					'duration' => '4:02',
				),
				array(
					'title'    => 'Afterimage',
					'duration' => '3:41',
				),
			),
			'providers'   => array(
				array(
					'name' => 'Sample Stream',
					'icon' => 'fas fa-music',
					'url'  => 'https://example.test/stream',
				),
				array(
					'name' => 'Sample Video',
					'icon' => 'fas fa-play',
					'url'  => 'https://example.test/video',
				),
				array(
					'name' => 'Sample Store',
					'icon' => 'fas fa-shopping-cart',
					'url'  => 'https://example.test/store',
				),
			),
			'catalog'     => array(
				array_merge(
					$release,
					array(
						'title' => 'Aurora Avenue',
						'year'  => 2026,
					)
				),
				array_merge(
					$release,
					array(
						'title' => 'Midnight Transit',
						'year'  => 2025,
						'type'  => 'Album',
					)
				),
				array_merge(
					$release,
					array(
						'title' => 'Afterimage',
						'year'  => 2024,
						'type'  => 'EP',
					)
				),
			),
			'campaign'    => array(
				'title'    => 'New Music Coming Soon',
				'subtitle' => 'A neutral campaign fixture for pre-save, smart-link, and fan-gate previews.',
				'cta'      => 'Pre-save now',
				'tours'    => array(
					array(
						'date'  => '2026-04-18',
						'city'  => 'Sample City',
						'venue' => 'Sample Hall',
					),
					array(
						'date'  => '2026-04-25',
						'city'  => 'Example Town',
						'venue' => 'The Example',
					),
				),
			),
			'product'     => array(
				'title' => 'Aurora Avenue — Deluxe Edition',
				'price' => '$24.00',
				'image' => $image_url,
				'cta'   => 'Choose a store',
			),
		);
	}
}
