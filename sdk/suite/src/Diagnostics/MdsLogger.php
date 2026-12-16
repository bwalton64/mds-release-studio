<?php
/**
 * Unified Secret-Redacting Suite Logger (`MDS\SuiteSdk\Diagnostics\MdsLogger`).
 *
 * Routes structured log events across all non-Core MDS plugins:
 *   1. Query Monitor (`do_action( 'qm/' . $level, ... )`) whenever Query Monitor is active.
 *   2. Structured JSON `error_log()` when `verbose_php_logging` is enabled (or always for `error`/`critical`).
 *   3. Optional external error-monitoring hook (`mds_suite_error_reported`) for Sentry/GlitchTip in staging/prod.
 *
 * Zero overhead in production when debug logging is off. Never loaded in `mds-release-studio` Core.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.3.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Diagnostics;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\MdsLogger', false ) ) {

	/**
	 * Centralized PSR-3-style logger for the MDS commercial plugin suite.
	 *
	 * @since 1.3.0
	 */
	final class MdsLogger {

		/**
		 * In-memory ring buffer of recent log entries for the current request (max 100).
		 *
		 * @var array<int, array<string, mixed>>
		 */
		private static array $request_buffer = array();

		/**
		 * Maximum entries retained in the per-request ring buffer.
		 *
		 * @var int
		 */
		private const MAX_BUFFER = 100;

		/**
		 * Log a debug message (suppressed in production unless verbose logging or Query Monitor is active).
		 *
		 * @param string               $channel Plugin/subsystem channel (e.g. `backstage`, `gateway`, `commerce`).
		 * @param string               $message Human-readable log message.
		 * @param array<string, mixed> $context Optional structured context (auto-redacted).
		 * @return void
		 */
		public static function debug( string $channel, string $message, array $context = array() ): void {
			self::log( 'debug', $channel, $message, $context );
		}

		/**
		 * Log an informational message.
		 *
		 * @param string               $channel Plugin/subsystem channel.
		 * @param string               $message Human-readable log message.
		 * @param array<string, mixed> $context Optional structured context (auto-redacted).
		 * @return void
		 */
		public static function info( string $channel, string $message, array $context = array() ): void {
			self::log( 'info', $channel, $message, $context );
		}

		/**
		 * Log a warning message.
		 *
		 * @param string               $channel Plugin/subsystem channel.
		 * @param string               $message Human-readable log message.
		 * @param array<string, mixed> $context Optional structured context (auto-redacted).
		 * @return void
		 */
		public static function warning( string $channel, string $message, array $context = array() ): void {
			self::log( 'warning', $channel, $message, $context );
		}

		/**
		 * Log an error message (always emitted to operational error log and `mds_suite_error_reported`).
		 *
		 * @param string               $channel Plugin/subsystem channel.
		 * @param string               $message Human-readable log message.
		 * @param array<string, mixed> $context Optional structured context (auto-redacted).
		 * @return void
		 */
		public static function error( string $channel, string $message, array $context = array() ): void {
			self::log( 'error', $channel, $message, $context );
		}

		/**
		 * Core structured log dispatcher.
		 *
		 * @param string               $level   One of `debug`, `info`, `warning`, `error`.
		 * @param string               $channel Plugin/subsystem channel.
		 * @param string               $message Human-readable message.
		 * @param array<string, mixed> $context Optional context array.
		 * @return void
		 */
		public static function log( string $level, string $channel, string $message, array $context = array() ): void {
			$allowed = array( 'debug', 'info', 'warning', 'error' );
			if ( ! in_array( $level, $allowed, true ) ) {
				$level = 'info';
			}

			$is_high_severity = in_array( $level, array( 'warning', 'error' ), true );
			$qm_active        = class_exists( 'QM_Collectors', false ) || defined( 'QM_VERSION' );
			$verbose_enabled  = class_exists( __NAMESPACE__ . '\DebugFlags', false )
				&& ( DebugFlags::is_enabled( 'verbose_php_logging', 'backstage' ) || DebugFlags::is_enabled( 'verbose_php_logging', 'gateway' ) );
			$event_listener   = function_exists( 'has_action' ) && has_action( 'mds_suite_diagnostic_event' );

			// Fast-path short-circuit in production when nothing is listening.
			if ( ! $is_high_severity && ! $qm_active && ! $verbose_enabled && ! $event_listener ) {
				return;
			}

			$safe_channel = sanitize_key( $channel );
			$safe_context = class_exists( __NAMESPACE__ . '\DiagnosticsEngine', false )
				? DiagnosticsEngine::redact( $context )
				: $context;

			if ( ! is_array( $safe_context ) ) {
				$safe_context = array();
			}

			$entry = array(
				'ts'      => gmdate( 'c' ),
				'level'   => $level,
				'channel' => $safe_channel,
				'message' => $message,
				'context' => $safe_context,
			);
			$event = class_exists( __NAMESPACE__ . '\DiagnosticEvent' )
				? DiagnosticEvent::normalize(
					array(
						'kind'           => 'audit' === (string) ( $safe_context['event_kind'] ?? '' ) ? 'audit' : 'diagnostic',
						'level'          => $level,
						'channel'        => $safe_channel,
						'message'        => $message,
						'context'        => $safe_context,
						'event_id'       => $safe_context['event_id'] ?? '',
						'correlation_id' => $safe_context['correlation_id'] ?? '',
						'trace_id'       => $safe_context['trace_id'] ?? '',
						'node_id'        => $safe_context['node_id'] ?? '',
						'occurred_at'    => $entry['ts'],
					)
				)
				: null;

			self::$request_buffer[] = $entry;
			if ( count( self::$request_buffer ) > self::MAX_BUFFER ) {
				array_shift( self::$request_buffer );
			}

			// 1. Query Monitor native logging panel (`qm/debug`, `qm/info`, `qm/warning`, `qm/error`).
			if ( $qm_active && function_exists( 'do_action' ) ) {
				$qm_msg = sprintf( '[MDS:%s] %s', $safe_channel, $message );
				switch ( $level ) {
					case 'debug':
						// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound, WordPress.NamingConventions.ValidHookName.UseUnderscores -- Query Monitor native action.
						do_action( 'qm/debug', $qm_msg, $safe_context );
						break;
					case 'info':
						// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound, WordPress.NamingConventions.ValidHookName.UseUnderscores -- Query Monitor native action.
						do_action( 'qm/info', $qm_msg, $safe_context );
						break;
					case 'warning':
						// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound, WordPress.NamingConventions.ValidHookName.UseUnderscores -- Query Monitor native action.
						do_action( 'qm/warning', $qm_msg, $safe_context );
						break;
					case 'error':
						// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound, WordPress.NamingConventions.ValidHookName.UseUnderscores -- Query Monitor native action.
						do_action( 'qm/error', $qm_msg, $safe_context );
						break;
				}
			}

			// 2. Durable, versioned event contract for optional storage and audit subscribers.
			if ( is_array( $event ) && function_exists( 'do_action' ) ) {
				/**
				 * Fires after a diagnostic event has been bounded, redacted, and validated.
				 *
				 * Subscribers are responsible for durable storage; this hook remains no-op in production
				 * unless one is registered.
				 *
				 * @param array<string, mixed> $event DiagnosticEvent v1 payload.
				 */
				do_action( 'mds_suite_diagnostic_event', $event );
			}

			// 3. Structured JSON line to PHP error_log when verbose logging or error severity.
			$wp_debug_log = defined( 'WP_DEBUG' ) && WP_DEBUG && defined( 'WP_DEBUG_LOG' ) && WP_DEBUG_LOG;
			if ( 'error' === $level || ( $verbose_enabled && $wp_debug_log ) ) {
				$encoded = wp_json_encode( $entry );
				if ( is_string( $encoded ) && '' !== $encoded ) {
					// phpcs:ignore WordPress.PHP.DevelopmentFunctions.error_log_error_log -- Intentional structured JSON logger gated by debug flags or error severity.
					error_log( '[MDS] ' . $encoded );
				}
			}

			// 4. Optional staging/production external error-monitoring hook (e.g. Sentry / GlitchTip).
			if ( 'error' === $level && function_exists( 'do_action' ) ) {
				do_action( 'mds_suite_error_reported', $safe_channel, $message, $safe_context );
			}
		}

		/**
		 * Return the per-request redacted log ring buffer.
		 *
		 * @return array<int, array<string, mixed>>
		 */
		public static function get_request_buffer(): array {
			return self::$request_buffer;
		}
	}
}
