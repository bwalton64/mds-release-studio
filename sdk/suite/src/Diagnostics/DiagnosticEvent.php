<?php
/**
 * Versioned diagnostic and audit event contract.
 *
 * @package MDS\SuiteSdk
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Diagnostics;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\DiagnosticEvent', false ) ) {

	/**
	 * Validates and sanitizes bounded events before they cross logging hooks.
	 */
	final class DiagnosticEvent {

		public const SCHEMA             = 'mds-diagnostic-event/v1';
		public const SCHEMA_VERSION     = 1;
		private const MAX_DEPTH         = 8;
		private const MAX_ARRAY_ITEMS   = 100;
		private const MAX_STRING        = 2048;
		private const MAX_CONTEXT_BYTES = 16384;

		/**
		 * Normalize an event into the v1 wire contract.
		 *
		 * @param array<string, mixed> $event Raw event.
		 * @return array<string, mixed>
		 */
		public static function normalize( array $event ): array {
			$kind    = (string) ( $event['kind'] ?? 'diagnostic' );
			$kind    = in_array( $kind, array( 'diagnostic', 'audit' ), true ) ? $kind : 'diagnostic';
			$level   = sanitize_key( (string) ( $event['level'] ?? 'info' ) );
			$level   = in_array( $level, array( 'debug', 'info', 'notice', 'warning', 'error', 'critical' ), true ) ? $level : 'info';
			$channel = sanitize_key( (string) ( $event['channel'] ?? 'suite' ) );
			$message = self::clean_string( (string) ( $event['message'] ?? '' ) );
			$message = '' !== $message ? $message : 'event';
			$context = self::sanitize_value( $event['context'] ?? array(), 0, '' );
			$context = is_array( $context ) ? $context : array( 'value' => $context );
			$json    = self::encode( $context );

			if ( strlen( $json ) > self::MAX_CONTEXT_BYTES ) {
				$context = array(
					'truncated' => true,
					'bytes'     => strlen( $json ),
					'limit'     => self::MAX_CONTEXT_BYTES,
				);
			}

			$normalized                         = array(
				'schema'         => self::SCHEMA,
				'schema_version' => self::SCHEMA_VERSION,
				'kind'           => $kind,
				'event_id'       => self::identifier( $event['event_id'] ?? '', true ),
				'occurred_at'    => self::timestamp( $event['occurred_at'] ?? '' ),
				'correlation_id' => self::identifier( $event['correlation_id'] ?? '', false ),
				'trace_id'       => self::identifier( $event['trace_id'] ?? '', false ),
				'node_id'        => self::identifier( $event['node_id'] ?? self::local_node_id(), true ),
				'level'          => $level,
				'channel'        => '' !== $channel ? $channel : 'suite',
				'message'        => $message,
				'context'        => $context,
			);
			$normalized['incident_fingerprint'] = self::fingerprint( $normalized );

			return $normalized;
		}

		/**
		 * Validate a normalized event without trusting its fingerprint.
		 *
		 * @param mixed $event Candidate event.
		 * @return bool
		 */
		public static function is_valid( mixed $event ): bool {
			if ( ! is_array( $event ) || self::SCHEMA !== ( $event['schema'] ?? '' ) || self::SCHEMA_VERSION !== ( $event['schema_version'] ?? null ) ) {
				return false;
			}
			foreach ( array( 'event_id', 'occurred_at', 'node_id', 'channel', 'message', 'incident_fingerprint' ) as $required ) {
				if ( ! isset( $event[ $required ] ) || ! is_string( $event[ $required ] ) || '' === $event[ $required ] ) {
					return false;
				}
			}
			return is_array( $event['context'] ?? null )
				&& strlen( self::encode( $event['context'] ) ) <= self::MAX_CONTEXT_BYTES
				&& hash_equals( self::fingerprint( $event ), (string) $event['incident_fingerprint'] );
		}

		/**
		 * Produce a stable fingerprint for equivalent incident events.
		 *
		 * @param array<string, mixed> $event Normalized event.
		 * @return string
		 */
		public static function fingerprint( array $event ): string {
			$material = array(
				'schema_version' => self::SCHEMA_VERSION,
				'kind'           => (string) ( $event['kind'] ?? 'diagnostic' ),
				'level'          => (string) ( $event['level'] ?? 'info' ),
				'channel'        => (string) ( $event['channel'] ?? 'suite' ),
				'message'        => (string) ( $event['message'] ?? '' ),
				'context'        => self::sort_recursive( self::sanitize_value( $event['context'] ?? array(), 0, '' ) ),
			);

			return hash( 'sha256', self::encode( $material ) );
		}

		/**
		 * Recursively sanitize a bounded event value.
		 *
		 * @param mixed  $value Current value.
		 * @param int    $depth Current nesting depth.
		 * @param string $key Parent array key.
		 * @return mixed
		 */
		private static function sanitize_value( mixed $value, int $depth, string $key ): mixed {
			if ( self::is_sensitive_key( $key ) ) {
				return '****[REDACTED]';
			}
			if ( $depth >= self::MAX_DEPTH ) {
				return '[MAX_DEPTH]';
			}
			if ( is_array( $value ) ) {
				$result = array();
				$count  = 0;
				foreach ( $value as $child_key => $child ) {
					if ( $count >= self::MAX_ARRAY_ITEMS ) {
						$result['__truncated_items'] = count( $value ) - $count;
						break;
					}
					$result[ $child_key ] = self::sanitize_value( $child, $depth + 1, (string) $child_key );
					++$count;
				}
				return $result;
			}
			if ( is_string( $value ) ) {
				return self::clean_string( $value );
			}
			if ( is_scalar( $value ) || null === $value ) {
				return $value;
			}
			if ( $value instanceof \Throwable ) {
				return self::clean_string( $value->getMessage() );
			}
			if ( is_object( $value ) ) {
				return '[OBJECT ' . get_class( $value ) . ']';
			}
			return '[' . strtoupper( gettype( $value ) ) . ']';
		}

		/**
		 * Identify field names that must never leave the sanitization boundary.
		 *
		 * @param string $key Field name.
		 * @return bool
		 */
		private static function is_sensitive_key( string $key ): bool {
			return '' !== $key && 1 === preg_match( '/key|secret|token|password|passwd|authorization|auth|cookie|nonce|signature|sig|credential/i', $key );
		}

		/**
		 * Sanitize an externally supplied identifier or generate one.
		 *
		 * @param mixed $value Raw identifier.
		 * @param bool  $generate Whether an empty identifier should be generated.
		 * @return string
		 */
		private static function identifier( mixed $value, bool $generate ): string {
			$value = preg_replace( '/[^a-zA-Z0-9_.:-]/', '', (string) $value ) ?? '';
			$value = substr( $value, 0, 128 );
			if ( '' !== $value ) {
				return $value;
			}
			if ( ! $generate ) {
				return '';
			}
			if ( function_exists( 'wp_generate_uuid4' ) ) {
				return wp_generate_uuid4();
			}
			return bin2hex( random_bytes( 16 ) );
		}

		/**
		 * Normalize an event timestamp.
		 *
		 * @param mixed $value Raw timestamp.
		 * @return string
		 */
		private static function timestamp( mixed $value ): string {
			$value = self::clean_string( (string) $value, 64 );
			if ( '' !== $value && false !== strtotime( $value ) ) {
				return $value;
			}
			return gmdate( 'c' );
		}

		/**
		 * Remove control bytes and bound a string.
		 *
		 * @param string $value Raw string.
		 * @param int    $limit Maximum byte count.
		 * @return string
		 */
		private static function clean_string( string $value, int $limit = self::MAX_STRING ): string {
			$value = preg_replace( '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $value ) ?? '';
			return substr( $value, 0, $limit );
		}

		/**
		 * Derive a privacy-preserving local node identifier.
		 *
		 * @return string
		 */
		private static function local_node_id(): string {
			$host = function_exists( 'gethostname' ) ? (string) gethostname() : '';
			return '' !== $host ? substr( hash( 'sha256', $host ), 0, 16 ) : 'unknown-node';
		}

		/**
		 * Encode a contract value using the WordPress canonical helper when available.
		 *
		 * @param mixed $value JSON-compatible value.
		 * @return string
		 */
		private static function encode( mixed $value ): string {
			$json = function_exists( 'wp_json_encode' ) ? wp_json_encode( $value ) : json_encode( $value ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- Standalone SDK fallback.
			return is_string( $json ) ? $json : 'null';
		}

		/**
		 * Sort associative arrays so fingerprints do not depend on key insertion order.
		 *
		 * @param mixed $value Current value.
		 * @return mixed
		 */
		private static function sort_recursive( mixed $value ): mixed {
			if ( ! is_array( $value ) ) {
				return $value;
			}
			$is_list = array() === $value || array_keys( $value ) === range( 0, count( $value ) - 1 );
			foreach ( $value as $key => $child ) {
				$value[ $key ] = self::sort_recursive( $child );
			}
			if ( ! $is_list ) {
				ksort( $value );
			}
			return $value;
		}
	}
}
