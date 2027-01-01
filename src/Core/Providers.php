<?php
/**
 * Streaming provider defaults for the Release Studio plugin.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Supplies provider defaults and restores missing brand colors.
 */
final class Providers {

	/**
	 * Retrieves configured providers and fills in missing brand colors.
	 *
	 * @return array The configured provider data.
	 */
	public static function defaults(): array {
		if ( class_exists( StreamingProviderTaxonomy::class ) && taxonomy_exists( StreamingProviderTaxonomy::TAXONOMY ) ) {
			$taxonomy_providers = StreamingProviderTaxonomy::get_all();
			if ( ! empty( $taxonomy_providers ) ) {
				$providers = apply_filters( 'mds_rs_provider_defaults', $taxonomy_providers );
				return is_array( $providers ) ? $providers : array();
			}
		}

		$providers = get_option( 'mds_rs_providers', false );

		if ( empty( $providers ) || ! is_array( $providers ) ) {
			$providers = array(
				array(
					'name'  => 'Spotify',
					'icon'  => 'fab fa-spotify',
					'color' => '#1DB954',
				),
				array(
					'name'  => 'Apple Music',
					'icon'  => 'fab fa-apple',
					'color' => '#FA243C',
				),
				array(
					'name'  => 'Amazon Music',
					'icon'  => 'fab fa-amazon',
					'color' => '#00A8E1',
				),
				array(
					'name'  => 'YouTube Music',
					'icon'  => 'fab fa-youtube',
					'color' => '#FF0000',
				),
				array(
					'name'  => 'Soundcloud',
					'icon'  => 'fab fa-soundcloud',
					'color' => '#FF5500',
				),
			);
			// Save defaults so they populate the settings page.
			update_option( 'mds_rs_providers', $providers );
		} else {
			// Restore brand colors for older configurations with blank colors.
			$brand_colors = array(
				'Spotify'       => '#1DB954',
				'Apple Music'   => '#FA243C',
				'Amazon Music'  => '#00A8E1',
				'YouTube Music' => '#FF0000',
				'Soundcloud'    => '#FF5500',
			);
			$updated      = false;
			foreach ( $providers as &$p ) {
				if ( isset( $brand_colors[ $p['name'] ] ) && empty( $p['color'] ) ) {
					$p['color'] = $brand_colors[ $p['name'] ];
					$updated    = true;
				}
			}
			if ( $updated ) {
				update_option( 'mds_rs_providers', $providers );
			}
		}

		$providers = apply_filters( 'mds_rs_provider_defaults', $providers );
		return is_array( $providers ) ? $providers : array();
	}
}
