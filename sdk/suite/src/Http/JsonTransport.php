<?php
/**
 * Safe WordPress HTTP transport for JSON APIs.
 *
 * @package MDS\SuiteSdk\Http
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Http;

use WP_Error;

defined( 'ABSPATH' ) || exit;

/**
 * Wraps the WordPress HTTP API without owning provider authentication or policy.
 */
final class JsonTransport {

	public const TRUST_ARBITRARY_SAFE = 'arbitrary_safe';
	public const TRUST_SAME_ORIGIN    = 'same_origin';
	public const TRUST_ALLOWED_ORIGIN = 'allowed_origin';

	/**
	 * Send a request and normalize a JSON response.
	 *
	 * @param string               $method HTTP method.
	 * @param string               $url URL.
	 * @param array<string, mixed> $args Request policy and body.
	 * @return array{status:int,body:array<string,mixed>|array<int,mixed>,headers:array<string,mixed>,raw:string}|WP_Error
	 */
	public static function request( string $method, string $url, array $args = array() ) {
		$method = strtoupper( trim( $method ) );
		if ( ! in_array( $method, array( 'GET', 'POST', 'PUT', 'PATCH', 'DELETE' ), true ) ) {
			return new WP_Error(
				'mds_suite_http_method',
				'The requested HTTP method is not supported.'
			);
		}

		$url   = self::validated_url( $url, $args );
		$error = self::url_error( $url, $method, $args );
		if ( $error instanceof WP_Error ) {
			return $error;
		}

		$headers = is_array( $args['headers'] ?? null ) ? $args['headers'] : array();
		$headers = array_merge( array( 'Accept' => 'application/json' ), $headers );
		$request = array(
			'method'              => $method,
			'timeout'             => max( 1, min( 120, (int) ( $args['timeout'] ?? 15 ) ) ),
			'redirection'         => max( 0, min( 5, (int) ( $args['redirection'] ?? 0 ) ) ),
			'headers'             => $headers,
			'sslverify'           => ! empty( $args['sslverify'] ) || ! array_key_exists( 'sslverify', $args ),
			'reject_unsafe_urls'  => ! self::allows_local_origin( $url, $args ),
			'limit_response_size' => max( 1024, min( 50 * MB_IN_BYTES, (int) ( $args['limit_response_size'] ?? 2 * MB_IN_BYTES ) ) ),
		);
		if ( array_key_exists( 'body', $args ) ) {
			$request['body'] = $args['body'];
			if ( ! empty( $args['json'] ) ) {
				$encoded = wp_json_encode( $args['body'], JSON_UNESCAPED_SLASHES );
				if ( false === $encoded ) {
					return new WP_Error( 'mds_suite_http_encode', 'The HTTP request body could not be encoded.' );
				}
				$request['body']                    = $encoded;
				$request['headers']['Content-Type'] = 'application/json';
			}
		}

		$response = wp_remote_request( $url, $request );
		if ( is_wp_error( $response ) ) {
			return $response;
		}

		$status  = (int) wp_remote_retrieve_response_code( $response );
		$raw     = (string) wp_remote_retrieve_body( $response );
		$decoded = '' === $raw ? array() : json_decode( $raw, true );
		if ( JSON_ERROR_NONE !== json_last_error() || ! is_array( $decoded ) ) {
			return new WP_Error(
				'mds_suite_http_json',
				'The remote service did not return valid JSON.',
				array(
					'status' => $status,
					'body'   => substr( $raw, 0, 1000 ),
				)
			);
		}

		return array(
			'status'  => $status,
			'body'    => $decoded,
			'headers' => wp_remote_retrieve_headers( $response )->getAll(),
			'raw'     => $raw,
		);
	}

	/**
	 * Validate and normalize the destination URL.
	 *
	 * @param string               $url URL.
	 * @param array<string, mixed> $args Policy.
	 * @return string
	 */
	private static function validated_url( string $url, array $args ): string {
		unset( $args );
		return esc_url_raw( trim( $url ), array( 'http', 'https' ) );
	}

	/**
	 * Enforce the configured origin trust policy.
	 *
	 * @param string               $url URL.
	 * @param string               $method Method.
	 * @param array<string, mixed> $args Policy.
	 * @return WP_Error|null
	 */
	private static function url_error( string $url, string $method, array $args ): ?WP_Error {
		unset( $method );
		if ( '' === $url ) {
			return new WP_Error( 'mds_suite_http_url', 'A valid HTTP(S) URL is required.' );
		}

		$trust   = sanitize_key( (string) ( $args['trust'] ?? self::TRUST_ARBITRARY_SAFE ) );
		$origins = array();
		if ( self::TRUST_SAME_ORIGIN === $trust ) {
			$origins[] = home_url();
		} elseif ( self::TRUST_ALLOWED_ORIGIN === $trust ) {
			$allowed = is_array( $args['allowed_origins'] ?? null ) ? $args['allowed_origins'] : array();
			$origins = array_values( array_filter( array_map( 'strval', $allowed ) ) );
		} elseif ( self::TRUST_ARBITRARY_SAFE !== $trust ) {
			return new WP_Error( 'mds_suite_http_trust', 'The HTTP destination trust policy is invalid.' );
		}

		if ( array() !== $origins && ! self::matches_origin( $url, $origins ) ) {
			return new WP_Error( 'mds_suite_http_origin', 'The HTTP destination does not match an approved origin.' );
		}

		$allow_local = self::allows_local_origin( $url, $args, $origins );
		if ( ! $allow_local && false === wp_http_validate_url( $url ) ) {
			return new WP_Error( 'mds_suite_http_unsafe_url', 'The HTTP destination is not safe.' );
		}
		return null;
	}

	/**
	 * Determine whether a non-production exact-origin LocalWP exception applies.
	 *
	 * @param string                  $url URL.
	 * @param array<string, mixed>    $args Policy.
	 * @param array<int, string>|null $origins Already resolved origins.
	 * @return bool
	 */
	private static function allows_local_origin( string $url, array $args, ?array $origins = null ): bool {
		if ( empty( $args['allow_local_same_origin'] ) || ! function_exists( 'wp_get_environment_type' ) || 'production' === wp_get_environment_type() ) {
			return false;
		}
		$origins = $origins ?? ( self::TRUST_SAME_ORIGIN === sanitize_key( (string) ( $args['trust'] ?? '' ) )
			? array( home_url() )
			: ( array_values( array_filter( array_map( 'strval', (array) ( $args['allowed_origins'] ?? array() ) ) ) ) ) );
		return array() !== $origins
			&& self::matches_origin( $url, $origins )
			&& str_ends_with( strtolower( (string) wp_parse_url( $url, PHP_URL_HOST ) ), '.local' );
	}

	/**
	 * Compare URL origins exactly, excluding path/query/fragment.
	 *
	 * @param string             $url URL.
	 * @param array<int, string> $origins Allowed origins.
	 * @return bool
	 */
	private static function matches_origin( string $url, array $origins ): bool {
		$origin = self::origin( $url );
		if ( '' === $origin ) {
			return false;
		}
		foreach ( $origins as $allowed ) {
			if ( '' !== self::origin( $allowed ) && hash_equals( self::origin( $allowed ), $origin ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Return a normalized scheme/host/port origin.
	 *
	 * @param string $url URL.
	 * @return string
	 */
	private static function origin( string $url ): string {
		$parts = wp_parse_url( $url );
		if ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] ) ) {
			return '';
		}
		$scheme = strtolower( (string) $parts['scheme'] );
		$host   = strtolower( (string) $parts['host'] );
		$port   = isset( $parts['port'] ) ? (int) $parts['port'] : ( 'https' === $scheme ? 443 : 80 );
		return $scheme . '://' . $host . ':' . $port;
	}
}
