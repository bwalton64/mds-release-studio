<?php
/**
 * Bounded diagnostic evidence redaction.
 *
 * @package MDS\SuiteSdk
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Diagnostics;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Redacts credentials and common personal data from bounded diagnostic values.
 */
final class Redactor {

	private const MAX_STRING_BYTES = 2048;
	private const MAX_VALUES       = 250;
	private const MAX_DEPTH        = 10;

	/**
	 * Redact sensitive values recursively.
	 *
	 * @param mixed  $value Input value.
	 * @param string $key_replacement Sensitive-key replacement.
	 * @return mixed
	 */
	public static function redact( $value, string $key_replacement = '[REDACTED]' ) {
		$remaining = self::MAX_VALUES;
		return self::redact_value( $value, 0, $remaining, $key_replacement );
	}

	/**
	 * Encode bounded evidence.
	 *
	 * @param mixed $value Value.
	 * @param int   $max_bytes Maximum encoded size.
	 * @return string
	 */
	public static function bounded_json( $value, int $max_bytes = 65536 ): string {
		$json = (string) wp_json_encode( self::redact( $value ), JSON_UNESCAPED_SLASHES );
		if ( strlen( $json ) <= $max_bytes ) {
			return $json;
		}
		return (string) wp_json_encode(
			array(
				'_truncated'     => true,
				'original_bytes' => strlen( $json ),
				'limit_bytes'    => $max_bytes,
			)
		);
	}

	/**
	 * Encode a value deterministically for hashing.
	 *
	 * @param mixed $value Value.
	 * @return string
	 */
	public static function canonical_json( $value ): string {
		return (string) wp_json_encode( self::sort_keys( $value ), JSON_UNESCAPED_SLASHES );
	}

	/**
	 * Redact one value with shared traversal bounds.
	 *
	 * @param mixed  $value Value.
	 * @param int    $depth Nesting depth.
	 * @param int    $remaining Remaining values.
	 * @param string $key_replacement Sensitive-key replacement.
	 * @return mixed
	 */
	private static function redact_value( $value, int $depth, int &$remaining, string $key_replacement ) {
		if ( 0 >= $remaining || $depth > self::MAX_DEPTH ) {
			return '[TRUNCATED]';
		}
		--$remaining;
		if ( is_array( $value ) ) {
			$redacted = array();
			foreach ( $value as $key => $child ) {
				$redacted[ $key ] = self::is_sensitive_key( (string) $key )
					? $key_replacement
					: self::redact_value( $child, $depth + 1, $remaining, $key_replacement );
				if ( 0 >= $remaining ) {
					$redacted['_truncated'] = true;
					break;
				}
			}
			return $redacted;
		}
		if ( ! is_string( $value ) ) {
			return $value;
		}
		$value = preg_replace(
			array(
				'/[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}/i',
				'/\bBearer\s+[A-Za-z0-9._~+\/=-]+/i',
				'/(eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/',
				'/(^|[?&\s])(access_token|token|secret|api[_-]?key|password)=([^&\s]+)/i',
				'/(https?:\/\/[^\/\s:@]+:)[^@\s]+(@)/i',
			),
			array( '[REDACTED_EMAIL]', '[REDACTED_BEARER]', '[REDACTED_JWT]', '$1$2=[REDACTED]', '$1[REDACTED]$2' ),
			$value
		);
		$value = is_string( $value ) ? $value : '[REDACTED]';
		return strlen( $value ) > self::MAX_STRING_BYTES
			? substr( $value, 0, self::MAX_STRING_BYTES ) . '...[TRUNCATED]'
			: $value;
	}

	/**
	 * Test a sensitive key.
	 *
	 * @param string $key Key.
	 * @return bool
	 */
	private static function is_sensitive_key( string $key ): bool {
		$normalized = strtolower( $key );
		if ( in_array( $normalized, array( 'masked_key', 'key_masked', 'feature_key', 'has_gemini_key', 'has_openai_key' ), true ) ) {
			return false;
		}
		return (bool) preg_match( '/(password|passwd|secret|token|authorization|cookie|credential|api[_-]?key|private[_-]?key|email|phone|address|nonce|signature|sig|pat)/i', $key );
	}

	/**
	 * Sort associative keys recursively.
	 *
	 * @param mixed $value Value.
	 * @return mixed
	 */
	private static function sort_keys( $value ) {
		if ( ! is_array( $value ) ) {
			return $value;
		}
		foreach ( $value as $key => $child ) {
			$value[ $key ] = self::sort_keys( $child );
		}
		if ( array_keys( $value ) !== range( 0, count( $value ) - 1 ) ) {
			ksort( $value );
		}
		return $value;
	}
}
