<?php
/**
 * Shared durable outbox policy.
 *
 * @package MDS\SuiteSdk
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Queue;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Provides protocol-neutral retry, lease, payload, and terminal-state rules.
 */
final class OutboxPolicy {

	/**
	 * Terminal sender and receiver states.
	 *
	 * @var array<int, string>
	 */
	private const TERMINAL = array( 'completed', 'failed', 'dead_letter', 'delivered', 'stale' );

	/**
	 * Return whether a state is terminal.
	 *
	 * @param string $status Status.
	 * @return bool
	 */
	public static function is_terminal( string $status ): bool {
		return in_array( sanitize_key( $status ), self::TERMINAL, true );
	}

	/**
	 * Resolve dead-letter state after a failed attempt.
	 *
	 * @param int      $attempts Current attempts including the current one.
	 * @param int      $max_attempts Maximum attempts.
	 * @param int      $created_at Creation timestamp.
	 * @param int      $expires_at Explicit expiry timestamp.
	 * @param int      $max_window Maximum retry window.
	 * @param int|null $now Current timestamp.
	 * @return bool
	 */
	public static function should_dead_letter(
		int $attempts,
		int $max_attempts,
		int $created_at,
		int $expires_at = 0,
		int $max_window = 86400,
		?int $now = null
	): bool {
		$now = null === $now ? time() : $now;
		return $attempts >= max( 1, $max_attempts )
			|| ( $expires_at > 0 && $expires_at <= $now )
			|| ( $created_at > 0 && $created_at + max( 1, $max_window ) <= $now );
	}

	/**
	 * Calculate bounded exponential retry delay.
	 *
	 * @param int $attempts Current attempts.
	 * @param int $initial_seconds Initial delay.
	 * @param int $maximum_seconds Maximum delay.
	 * @return int
	 */
	public static function retry_delay( int $attempts, int $initial_seconds, int $maximum_seconds ): int {
		$exponent = min( 8, max( 0, $attempts - 1 ) );
		return min(
			max( 1, $maximum_seconds ),
			max( 1, $initial_seconds ) * ( 2 ** $exponent )
		);
	}

	/**
	 * Determine whether an encoded payload fits its queue bound.
	 *
	 * @param string $payload Encoded payload.
	 * @param int    $max_bytes Maximum bytes.
	 * @return bool
	 */
	public static function payload_fits( string $payload, int $max_bytes ): bool {
		return '' !== $payload && strlen( $payload ) <= max( 1, $max_bytes );
	}

	/**
	 * Return the next lease expiry timestamp.
	 *
	 * @param int      $lease_seconds Lease duration.
	 * @param int|null $now Current timestamp.
	 * @return int
	 */
	public static function lease_expires_at( int $lease_seconds, ?int $now = null ): int {
		return ( null === $now ? time() : $now ) + max( 1, $lease_seconds );
	}
}
