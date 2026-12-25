<?php
/**
 * Unified per-provider rate limiter, pacing, and HTTP 429/503 cooldown engine.
 *
 * Replaces duplicated `RateLimiter.php` classes across `mds-backstage`, `mds-commerce`,
 * and `mds-promote` with a single namespaced implementation.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.0.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Http;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Shared cooldown, Retry-After inspection, sub-second pacing, and rolling window telemetry.
 *
 * @since 1.0.0
 */
final class RateLimiter {

	/**
	 * In-memory timestamp of the last request per provider for sub-second pacing.
	 *
	 * @var array<string, float>
	 */
	private static array $last_request_at = array();

	/**
	 * Records a transient cooldown window for a namespaced provider/store key.
	 *
	 * @param string $scope           Plugin scope prefix (e.g. `mds_pr_`, `mds_cm_`).
	 * @param string $key             Provider or store key.
	 * @param int    $retry_after_sec Cooldown duration in seconds (clamped 5–3600).
	 * @param string $reason          Optional diagnostic message.
	 * @param bool   $network_wide    Use site transient when true.
	 * @param string $action_hook     Optional WordPress action hook to fire on throttle.
	 * @return void
	 */
	public static function set_cooldown(
		string $scope,
		string $key,
		int $retry_after_sec = 60,
		string $reason = '',
		bool $network_wide = false,
		string $action_hook = ''
	): void {
		$ttl   = max( 5, min( 3600, $retry_after_sec ) );
		$t_key = self::transient_key( $scope, $key );
		$data  = array(
			'until'  => time() + $ttl,
			'reason' => function_exists( 'sanitize_text_field' ) ? sanitize_text_field( $reason ) : $reason,
		);

		if ( $network_wide && function_exists( 'set_site_transient' ) ) {
			set_site_transient( $t_key, $data, $ttl );
		} elseif ( function_exists( 'set_transient' ) ) {
			set_transient( $t_key, $data, $ttl );
		}

		if ( '' !== $action_hook && function_exists( 'do_action' ) ) {
			// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound -- Caller passes canonical prefixed hook name.
			do_action( $action_hook, $key, $ttl );
		}
	}

	/**
	 * Returns remaining cooldown seconds (0 if not cooling down).
	 *
	 * @param string $scope        Plugin scope prefix.
	 * @param string $key          Provider or store key.
	 * @param bool   $network_wide Use site transient when true.
	 * @return int
	 */
	public static function remaining_seconds( string $scope, string $key, bool $network_wide = false ): int {
		$t_key = self::transient_key( $scope, $key );
		$data  = $network_wide
			? ( function_exists( 'get_site_transient' ) ? get_site_transient( $t_key ) : false )
			: ( function_exists( 'get_transient' ) ? get_transient( $t_key ) : false );

		if ( is_numeric( $data ) ) {
			return max( 0, (int) $data - time() );
		}
		if ( ! is_array( $data ) || empty( $data['until'] ) ) {
			return 0;
		}
		return max( 0, (int) $data['until'] - time() );
	}

	/**
	 * Checks whether a provider/store key is currently throttled.
	 *
	 * @param string $scope        Plugin scope prefix.
	 * @param string $key          Provider or store key.
	 * @param bool   $network_wide Use site transient when true.
	 * @return bool
	 */
	public static function is_cooling_down( string $scope, string $key, bool $network_wide = false ): bool {
		return self::remaining_seconds( $scope, $key, $network_wide ) > 0;
	}

	/**
	 * Clears an active cooldown window.
	 *
	 * @param string $scope        Plugin scope prefix.
	 * @param string $key          Provider or store key.
	 * @param bool   $network_wide Use site transient when true.
	 * @return void
	 */
	public static function clear( string $scope, string $key, bool $network_wide = false ): void {
		$t_key = self::transient_key( $scope, $key );
		if ( $network_wide && function_exists( 'delete_site_transient' ) ) {
			delete_site_transient( $t_key );
		} elseif ( function_exists( 'delete_transient' ) ) {
			delete_transient( $t_key );
		}
	}

	/**
	 * Inspects a `wp_remote_*` response and records cooldown on HTTP 429 or 503.
	 *
	 * @param string               $scope        Plugin scope prefix.
	 * @param string               $provider     Provider slug.
	 * @param array<string, mixed> $response     WP HTTP response array.
	 * @param bool                 $network_wide Use site transient when true.
	 * @param string               $action_hook  Optional action hook name.
	 * @return bool True when rate-limited.
	 */
	public static function inspect_response(
		string $scope,
		string $provider,
		array $response,
		bool $network_wide = false,
		string $action_hook = ''
	): bool {
		$code = function_exists( 'wp_remote_retrieve_response_code' )
			? (int) wp_remote_retrieve_response_code( $response )
			: 0;
		if ( 429 !== $code && 503 !== $code ) {
			return false;
		}

		$retry_header = function_exists( 'wp_remote_retrieve_header' )
			? wp_remote_retrieve_header( $response, 'retry-after' )
			: '';
		$seconds      = is_numeric( $retry_header ) ? (int) $retry_header : 60;
		self::set_cooldown( $scope, $provider, $seconds, 'HTTP ' . $code, $network_wide, $action_hook );
		return true;
	}

	/**
	 * Record provider telemetry and cooldown state in a plugin-owned option.
	 *
	 * @param string               $option_key Plugin-owned state option.
	 * @param string               $provider Provider slug.
	 * @param int                  $status_code HTTP status.
	 * @param array<string, mixed> $headers Response headers.
	 * @param string               $action_hook Optional throttle action.
	 * @return array<string, mixed> Updated provider state.
	 */
	public static function record_provider_response(
		string $option_key,
		string $provider,
		int $status_code,
		array $headers = array(),
		string $action_hook = ''
	): array {
		$all   = self::read_provider_states( $option_key );
		$slug  = sanitize_key( $provider );
		$state = self::normalize_provider_state( $all[ $slug ] ?? array() );
		$now   = time();
		if ( $now - $state['minute_start'] >= MINUTE_IN_SECONDS ) {
			$state['minute_start'] = $now;
			$state['minute_count'] = 0;
		}
		if ( $now - $state['hour_start'] >= HOUR_IN_SECONDS ) {
			$state['hour_start'] = $now;
			$state['hour_count'] = 0;
		}
		if ( $now - $state['day_start'] >= DAY_IN_SECONDS ) {
			$state['day_start'] = $now;
			$state['day_count'] = 0;
		}
		++$state['minute_count'];
		++$state['hour_count'];
		++$state['day_count'];
		$state['last_request_at'] = $now;
		$state['last_status']     = $status_code;
		$normalized               = array();
		foreach ( $headers as $key => $value ) {
			$normalized[ strtolower( (string) $key ) ] = is_array( $value ) ? (string) reset( $value ) : (string) $value;
		}
		foreach ( array( 'x-discogs-ratelimit-remaining', 'x-ratelimit-remaining' ) as $header ) {
			if ( isset( $normalized[ $header ] ) && is_numeric( $normalized[ $header ] ) ) {
				$state['header_remaining'] = (int) $normalized[ $header ];
			}
		}
		foreach ( array( 'x-discogs-ratelimit', 'x-ratelimit-limit' ) as $header ) {
			if ( isset( $normalized[ $header ] ) && is_numeric( $normalized[ $header ] ) ) {
				$state['header_limit'] = (int) $normalized[ $header ];
			}
		}
		if ( in_array( $status_code, array( 429, 503 ), true ) ) {
			$retry_after = 429 === $status_code ? 60 : 1;
			if ( isset( $normalized['retry-after'] ) && is_numeric( $normalized['retry-after'] ) ) {
				$retry_after = 429 === $status_code
					? max( 10, min( 900, (int) $normalized['retry-after'] ) )
					: max( 1, min( 60, (int) $normalized['retry-after'] ) );
			}
			$state['cooldown_until'] = $now + $retry_after;
			if ( 429 === $status_code ) {
				++$state['throttle_count'];
			}
			if ( '' !== $action_hook && function_exists( 'do_action' ) ) {
				// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound -- Callers pass an owned prefixed integration hook.
				do_action( $action_hook, $slug, $retry_after, $status_code );
			}
		}
		$all[ $slug ] = $state;
		update_option( $option_key, $all, false );
		return self::provider_state_from_raw( $state );
	}

	/**
	 * Return provider telemetry from a plugin-owned option.
	 *
	 * @param string $option_key Plugin-owned state option.
	 * @param string $provider Provider slug.
	 * @return array<string, mixed>
	 */
	public static function provider_state( string $option_key, string $provider ): array {
		$all = self::read_provider_states( $option_key );
		return self::provider_state_from_raw( $all[ sanitize_key( $provider ) ] ?? array() );
	}

	/**
	 * Clear one or all provider cooldown states.
	 *
	 * @param string $option_key Plugin-owned state option.
	 * @param string $provider Optional provider slug.
	 * @return void
	 */
	public static function clear_provider_state( string $option_key, string $provider = '' ): void {
		if ( '' === $provider ) {
			update_option( $option_key, array(), false );
			return;
		}
		$all  = self::read_provider_states( $option_key );
		$slug = sanitize_key( $provider );
		if ( isset( $all[ $slug ] ) && is_array( $all[ $slug ] ) ) {
			$all[ $slug ]['cooldown_until'] = 0;
			update_option( $option_key, $all, false );
		}
	}

	/**
	 * Enforces a minimum interval between consecutive requests to a provider (e.g. MusicBrainz 1 req/s).
	 *
	 * @param string $provider_slug    Provider slug.
	 * @param float  $min_interval_sec Minimum seconds between requests.
	 * @return void
	 */
	public static function pace( string $provider_slug, float $min_interval_sec ): void {
		if ( $min_interval_sec <= 0.0 ) {
			return;
		}
		$slug = function_exists( 'sanitize_key' ) ? sanitize_key( $provider_slug ) : strtolower( $provider_slug );
		$now  = microtime( true );
		$last = self::$last_request_at[ $slug ] ?? 0.0;

		if ( $last > 0.0 ) {
			$elapsed = $now - $last;
			if ( $elapsed < $min_interval_sec ) {
				$sleep_us = (int) round( ( $min_interval_sec - $elapsed ) * 1000000 );
				if ( $sleep_us > 0 && $sleep_us <= 2000000 ) {
					usleep( $sleep_us );
				}
			}
		}

		self::$last_request_at[ $slug ] = microtime( true );
	}

	/**
	 * Builds a bounded transient key for a scope + key pair.
	 *
	 * @param string $scope Scope prefix.
	 * @param string $key   Provider/store key.
	 * @return string
	 */
	private static function transient_key( string $scope, string $key ): string {
		return $scope . 'cd_' . md5( $key );
	}

	/**
	 * Read provider state.
	 *
	 * @param string $option_key State option.
	 * @return array<string, array<string, mixed>>
	 */
	private static function read_provider_states( string $option_key ): array {
		$value = get_option( $option_key, array() );
		return is_array( $value ) ? $value : array();
	}

	/**
	 * Normalize persisted provider state.
	 *
	 * @param mixed $raw Raw state.
	 * @return array<string, int|null>
	 */
	private static function normalize_provider_state( $raw ): array {
		$raw = is_array( $raw ) ? $raw : array();
		$now = time();
		return array(
			'minute_start'     => (int) ( $raw['minute_start'] ?? $now ),
			'minute_count'     => (int) ( $raw['minute_count'] ?? 0 ),
			'hour_start'       => (int) ( $raw['hour_start'] ?? $now ),
			'hour_count'       => (int) ( $raw['hour_count'] ?? 0 ),
			'day_start'        => (int) ( $raw['day_start'] ?? $now ),
			'day_count'        => (int) ( $raw['day_count'] ?? 0 ),
			'last_request_at'  => (int) ( $raw['last_request_at'] ?? 0 ),
			'last_status'      => (int) ( $raw['last_status'] ?? 0 ),
			'cooldown_until'   => (int) ( $raw['cooldown_until'] ?? 0 ),
			'throttle_count'   => (int) ( $raw['throttle_count'] ?? 0 ),
			'header_remaining' => isset( $raw['header_remaining'] ) && is_numeric( $raw['header_remaining'] ) ? (int) $raw['header_remaining'] : null,
			'header_limit'     => isset( $raw['header_limit'] ) && is_numeric( $raw['header_limit'] ) ? (int) $raw['header_limit'] : null,
		);
	}

	/**
	 * Add computed cooldown fields to provider state.
	 *
	 * @param mixed $raw Raw state.
	 * @return array<string, mixed>
	 */
	private static function provider_state_from_raw( $raw ): array {
		$state = self::normalize_provider_state( $raw );
		$now   = time();
		if ( $now - $state['minute_start'] >= MINUTE_IN_SECONDS ) {
			$state['minute_count'] = 0;
		}
		if ( $now - $state['hour_start'] >= HOUR_IN_SECONDS ) {
			$state['hour_count'] = 0;
		}
		if ( $now - $state['day_start'] >= DAY_IN_SECONDS ) {
			$state['day_count'] = 0;
		}
		$remaining                   = max( 0, (int) $state['cooldown_until'] - $now );
		$state['in_cooldown']        = $remaining > 0;
		$state['cooldown_remaining'] = $remaining;
		return $state;
	}
}
