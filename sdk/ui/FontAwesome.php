<?php
/**
 * Shared Font Awesome provider detection and asset loading.
 *
 * @package MDS\AdminUi
 */

declare(strict_types=1);

namespace MDS\AdminUi;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\FontAwesome', false ) ) {

	/**
	 * Product-agnostic Font Awesome integration mechanism.
	 */
	final class FontAwesome {

		public const STYLE_HANDLE  = 'mds-font-awesome';
		public const CDN_VERSION   = '6.7.2';
		public const CDN_URL       = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css';
		public const CDN_INTEGRITY = 'sha512-Evv84Mr4kqVGRNSgIGL/F/aIDqQb7xQ2vcrdIwxfjThSH8CSR7PBEakCr51Ck+w+/U6swU2Im1vVX0SVk9ABhg==';

		/**
		 * Filter and normalize a configured source.
		 *
		 * @param mixed $value Raw source.
		 * @return string Normalized source.
		 */
		public static function sanitize_source( mixed $value ): string {
			$raw = is_scalar( $value ) ? strtolower( trim( (string) $value ) ) : '';
			if ( 'internal' === $raw ) {
				return 'cdn';
			}
			return in_array( $raw, array( 'auto', 'plugin', 'cdn', 'theme', 'none' ), true )
				? $raw
				: 'none';
		}

		/**
		 * Detect an installed provider or registered stylesheet.
		 *
		 * @return array{label:string,handle:string}|null Provider information.
		 */
		public static function detect_provider(): ?array {
			$provider = null;
			if (
				class_exists( 'FortAwesome\\FontAwesome' ) ||
				defined( 'FORTAWESOME_FONT_AWESOME_VERSION' ) ||
				function_exists( 'FortAwesome\\fa' )
			) {
				$provider = array(
					'label'  => 'Font Awesome (Official)',
					'handle' => 'font-awesome-official',
				);
			} elseif ( class_exists( 'Better_Font_Awesome_Library' ) || defined( 'BFA_VERSION' ) ) {
				$provider = array(
					'label'  => 'Better Font Awesome',
					'handle' => 'bfa-font-awesome',
				);
			} elseif ( class_exists( 'FontAwesome_Integration' ) || class_exists( 'FontAwesomeFour' ) ) {
				$provider = array(
					'label'  => 'Font Awesome Plugin',
					'handle' => 'font-awesome',
				);
			} elseif ( function_exists( 'wp_style_is' ) ) {
				foreach (
					array(
						'font-awesome-official',
						'font-awesome',
						'fontawesome',
						'bfa-font-awesome',
						'elementor-icons-fa-solid',
					) as $handle
				) {
					if ( wp_style_is( $handle, 'enqueued' ) || wp_style_is( $handle, 'registered' ) ) {
						$provider = array(
							'label'  => sprintf( 'Active stylesheet (%s)', $handle ),
							'handle' => $handle,
						);
						break;
					}
				}
			}

			$filtered = apply_filters( 'mds_admin_font_awesome_detected', $provider );
			return is_array( $filtered ) && is_string( $filtered['label'] ?? null )
				? array(
					'label'  => trim( (string) $filtered['label'] ),
					'handle' => sanitize_key( (string) ( $filtered['handle'] ?? '' ) ),
				)
				: null;
		}

		/**
		 * Resolve an explicit product policy.
		 *
		 * @param mixed $source Configured source.
		 * @return array{configured:string,source:string,provider:array|null}
		 */
		public static function resolve( mixed $source ): array {
			$configured = self::sanitize_source( $source );
			$provider   = self::detect_provider();
			$effective  = $configured;
			if ( 'auto' === $configured ) {
				$effective = null !== $provider ? 'plugin' : 'cdn';
			} elseif ( 'plugin' === $configured && null === $provider ) {
				$effective = 'none';
			}
			return array(
				'configured' => $configured,
				'source'     => $effective,
				'provider'   => $provider,
			);
		}

		/**
		 * Enqueue Font Awesome according to an explicit product policy.
		 *
		 * @param mixed               $source Product policy.
		 * @param array<string,mixed> $args   Optional CDN URL and integrity override.
		 * @return array{configured:string,source:string,provider:array|null,enqueued:bool}
		 */
		public static function enqueue( mixed $source, array $args = array() ): array {
			$status    = self::resolve( $source );
			$enqueued  = false;
			$cdn_url   = (string) apply_filters(
				'mds_admin_font_awesome_cdn_url',
				$args['cdn_url'] ?? self::CDN_URL
			);
			$integrity = (string) apply_filters(
				'mds_admin_font_awesome_cdn_integrity',
				$args['integrity'] ?? self::CDN_INTEGRITY
			);

			if ( 'cdn' === $status['source'] && '' !== trim( $cdn_url ) ) {
				wp_register_style( self::STYLE_HANDLE, $cdn_url, array(), self::CDN_VERSION );
				wp_enqueue_style( self::STYLE_HANDLE );
				add_filter(
					'style_loader_tag',
					static function ( string $html, string $handle, string $href ) use ( $cdn_url, $integrity ): string {
						if ( self::STYLE_HANDLE !== $handle || str_contains( $html, 'integrity=' ) ) {
							return $html;
						}
						if ( $cdn_url !== $href || '' === trim( $integrity ) ) {
							return $html;
						}
						return str_replace(
							' />',
							sprintf(
								' integrity="%s" crossorigin="anonymous" referrerpolicy="no-referrer" />',
								esc_attr( $integrity )
							),
							$html
						);
					},
					10,
					3
				);
				$enqueued = wp_style_is( self::STYLE_HANDLE, 'enqueued' );
			}

			$status['enqueued'] = $enqueued;
			return $status;
		}
	}
}
