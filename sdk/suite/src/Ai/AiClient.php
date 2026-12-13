<?php
/**
 * Unified AI Completion Router (`MDS\SuiteSdk\Ai\AiClient`).
 *
 * Explicit routing contract (Locked-In Suite v3.x Standard):
 *   - `gateway`: Metered Cloud Gateway only.
 *   - `wp_connectors`: WordPress 7.0 AI Client only.
 *   - `deterministic_only`: Caller-supplied deterministic fallback only.
 * A selected route never silently crosses into another provider boundary.
 *
 * Built-in Safety & Cost Guardrails:
 *   - Recursive `sanitize_context()` strips secrets, tokens, passwords, license keys, and PII before any outbound prompt.
 *   - Deterministic `sha256` payload-hash transient caching prevents duplicate LLM billing on identical inputs (24h text / 7d vision).
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.0.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Ai;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Provider-agnostic AI completion facade for all MDS companion plugins.
 *
 * @since 1.0.0
 */
final class AiClient {

	public const ROUTE_GATEWAY       = 'gateway';
	public const ROUTE_WP_CONNECTORS = 'wp_connectors';
	public const ROUTE_DETERMINISTIC = 'deterministic_only';
	public const ROUTES              = array(
		self::ROUTE_GATEWAY,
		self::ROUTE_WP_CONNECTORS,
		self::ROUTE_DETERMINISTIC,
	);

	/**
	 * Key substrings that must always be stripped from outbound AI context payloads.
	 *
	 * @var string[]
	 */
	private const SENSITIVE_KEY_PATTERNS = array(
		'api_key',
		'access_token',
		'refresh_token',
		'secret',
		'password',
		'passwd',
		'license_key',
		'private_key',
		'auth_token',
		'bearer',
		'cookie',
		'nonce',
		'billing',
		'email',
		'phone',
		'ssn',
		'tax_id',
	);

	/**
	 * Recursively strip secrets, credentials, and PII from an AI context array.
	 *
	 * @param array<string, mixed> $context Raw context payload.
	 * @return array<string, mixed> Sanitized context payload safe for external LLM calls.
	 */
	public static function sanitize_context( array $context ): array {
		$clean = array();
		foreach ( $context as $key => $value ) {
			$lower_key = strtolower( (string) $key );
			$blocked   = false;
			foreach ( self::SENSITIVE_KEY_PATTERNS as $pattern ) {
				if ( false !== strpos( $lower_key, $pattern ) ) {
					$blocked = true;
					break;
				}
			}
			if ( $blocked ) {
				continue;
			}
			if ( is_array( $value ) ) {
				$clean[ $key ] = self::sanitize_context( $value );
			} elseif ( is_string( $value ) ) {
				// Redact inline email addresses and obvious bearer/API tokens.
				$redacted      = (string) preg_replace( '/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', '[redacted-email]', $value );
				$redacted      = (string) preg_replace( '/\b(sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,})\b/', '[redacted-secret]', $redacted );
				$clean[ $key ] = $redacted;
			} else {
				$clean[ $key ] = $value;
			}
		}
		return $clean;
	}

	/**
	 * Deterministic task slugs that should default to low temperature (0.15) to prevent hallucination.
	 *
	 * @var string[]
	 */
	private const DETERMINISTIC_TASKS = array(
		'csv_column_map',
		'lyrics_qa',
		'health_doctor_triage',
		'metadata_conflict_resolve',
		'ddex_cwr_explain',
		'sync_brief_match',
		'spoke_diagnose',
		'merge_spoke_drift',
		'ai-topology-advisor',
		'ai-drift-advisor',
		'pod_preflight',
		'profile_drift_brief',
	);

	/**
	 * Execute a grounded AI generation task using the best available provider.
	 *
	 * @param string               $plugin_slug Calling plugin slug (e.g. `mds-frontstage`, `mds-promote`).
	 * @param string               $task        Canonical task slug (must match `AiOrchestratorService::ALLOWED_TASKS`).
	 * @param array<string, mixed> $context     Grounded context array (auto-sanitized before outbound calls).
	 * @param string               $prompt      Optional full prompt string for WP 7.0 Connectors (`wp_ai_client_prompt()`).
	 * @param string               $tone        Desired tone (default `editorial`).
	 * @param callable|null        $fallback    Optional deterministic fallback `fn(array $context): array`.
	 * @param int                  $cache_ttl   Optional SHA-256 content-hash cache TTL in seconds (default 24h; 0 disables).
	 * @param array<string, mixed> $options     Optional WP 7.0 AI Client controls (`system_instruction`, `temperature`, `json_schema`).
	 * @return array<string, mixed>
	 */
	public static function generate(
		string $plugin_slug,
		string $task,
		array $context,
		string $prompt = '',
		string $tone = 'editorial',
		?callable $fallback = null,
		int $cache_ttl = DAY_IN_SECONDS,
		array $options = array()
	): array {
		$safe_context = self::sanitize_context( $context );
		$task_key     = sanitize_key( $task );
		$route        = self::resolve_route();
		$cache_key    = self::build_cache_key( 'gen', $plugin_slug, $task_key, $safe_context, $tone, $route );

		if ( self::ROUTE_DETERMINISTIC === $route ) {
			return self::deterministic_result( $safe_context, $fallback, $route );
		}

		if ( $cache_ttl > 0 && function_exists( 'get_transient' ) ) {
			$cached = get_transient( $cache_key );
			if ( is_array( $cached ) && ! empty( $cached['ok'] ) && 'deterministic-fallback' !== (string) ( $cached['provider'] ?? '' ) ) {
				$cached['cached'] = true;
				return $cached;
			}
		}

		$wp_options = array_merge(
			array(
				'system_instruction' => sprintf(
					'You are a music industry catalog assistant for Musty Dungeon Studios. Task: %s. Tone: %s. Use ONLY verified facts from the provided context—never invent dates, labels, credits, ISRC/UPC codes, or chart positions.',
					$task_key,
					sanitize_text_field( $tone )
				),
				'temperature'        => in_array( $task_key, self::DETERMINISTIC_TASKS, true ) ? 0.15 : 0.6,
			),
			$options
		);

		$effective_prompt = '' !== trim( $prompt )
			? $prompt
			: sprintf( 'Task: %s. Tone: %s. Return valid JSON only. Context: %s', $task_key, sanitize_text_field( $tone ), (string) wp_json_encode( $safe_context ) );

		if ( self::ROUTE_WP_CONNECTORS === $route ) {
			$route_config = self::get_route_config();
			if ( empty( $route_config['byo_unlocked'] ) ) {
				return array(
					'ok'    => false,
					'code'  => 'wp_connectors_not_entitled',
					'route' => $route,
					'error' => 'WordPress Connectors are not available for the current MDS tier.',
				);
			}

			$wp_res = self::prompt_wp_connectors( $effective_prompt, $wp_options );
			if ( ! empty( $wp_res['ok'] ) ) {
				$wp_res['route'] = $route;
				self::store_cache( $cache_key, $wp_res, $cache_ttl );
				return $wp_res;
			}
			$wp_res['route'] = $route;
			if ( null !== $fallback ) {
				$fallback_result                   = self::deterministic_result( $safe_context, $fallback, $route );
				$fallback_result['provider_error'] = (string) ( $wp_res['error'] ?? '' );
				$fallback_result['selected_route'] = $route;
				return $fallback_result;
			}
			return $wp_res;
		}

		// Metered Cloud Gateway `ai-generate` proxy.
		$bridge_class = class_exists( \MDS\SystemManagerBridge\SystemManagerBridge::class )
			? \MDS\SystemManagerBridge\SystemManagerBridge::class
			: null;
		if ( null !== $bridge_class ) {
			$res = $bridge_class::call_proxy(
				'ai-generate',
				array(
					'task'    => $task_key,
					'context' => $safe_context,
					'tone'    => sanitize_text_field( $tone ),
				),
				$plugin_slug
			);
			if ( is_array( $res ) && ! empty( $res['ok'] ) ) {
				$unwrapped          = ( isset( $res['data'] ) && is_array( $res['data'] ) && ! empty( $res['data']['ok'] ) )
					? $res['data']
					: $res;
				$unwrapped['route'] = $route;
				if ( 'deterministic-fallback' !== (string) ( $unwrapped['provider'] ?? '' ) ) {
					self::store_cache( $cache_key, $unwrapped, $cache_ttl );
					return $unwrapped;
				}
				return $unwrapped;
			}
			$error = function_exists( 'is_wp_error' ) && is_wp_error( $res )
				? $res->get_error_message()
				: 'MDS Cloud Gateway rejected the AI request.';
		} else {
			$error = 'MDS Cloud Gateway is not available.';
		}

		if ( null !== $fallback ) {
			$fallback_result                   = self::deterministic_result( $safe_context, $fallback, $route );
			$fallback_result['provider_error'] = $error;
			$fallback_result['selected_route'] = $route;
			return $fallback_result;
		}

		return array(
			'ok'       => false,
			'code'     => 'gateway_unavailable',
			'route'    => $route,
			'provider' => 'none',
			'error'    => $error,
		);
	}

	/**
	 * Return the active explicit AI route from System Manager, with Backstage as legacy compatibility.
	 *
	 * @return string
	 */
	public static function resolve_route(): string {
		$config = self::get_route_config();
		$route  = sanitize_key( (string) ( $config['provider'] ?? self::ROUTE_GATEWAY ) );
		if ( 'wp_ai_client' === $route ) {
			$route = self::ROUTE_WP_CONNECTORS;
		}
		return in_array( $route, self::ROUTES, true ) ? $route : self::ROUTE_GATEWAY;
	}

	/**
	 * Return the active routing policy owner configuration.
	 *
	 * @return array<string, mixed>
	 */
	public static function get_route_config(): array {
		if (
			class_exists( \MDS\SystemManager\Plugin::class )
			&& 'spoke' === \MDS\SystemManager\Plugin::get_booted_mode()
		) {
			return array(
				'provider'     => self::ROUTE_DETERMINISTIC,
				'byo_unlocked' => false,
			);
		}
		$ai_router_class = class_exists( \MDS\SystemManager\Hub\Ai\AiRouter::class )
			? \MDS\SystemManager\Hub\Ai\AiRouter::class
			: null;
		if ( null === $ai_router_class ) {
			return array(
				'provider'     => self::ROUTE_GATEWAY,
				'byo_unlocked' => false,
			);
		}
		$config = $ai_router_class::get_config();
		return is_array( $config ) ? $config : array(
			'provider'     => self::ROUTE_GATEWAY,
			'byo_unlocked' => false,
		);
	}

	/**
	 * Build a deterministic result envelope without invoking an AI provider.
	 *
	 * @param array<string, mixed> $context  Sanitized task context.
	 * @param callable|null        $fallback Optional deterministic callback.
	 * @param string               $route    Selected route.
	 * @return array<string, mixed>
	 */
	private static function deterministic_result( array $context, ?callable $fallback, string $route ): array {
		if ( null === $fallback ) {
			return array(
				'ok'       => false,
				'code'     => 'deterministic_only',
				'route'    => $route,
				'provider' => 'none',
				'error'    => 'No deterministic fallback is available for this task.',
			);
		}
		return array(
			'ok'       => true,
			'route'    => $route,
			'provider' => 'deterministic-fallback',
			'output'   => (array) $fallback( $context ),
		);
	}

	/**
	 * Execute a prompt via WordPress 7.0's native WP AI Client (`Settings > Connectors`).
	 *
	 * Uses `using_system_instruction()`, `using_temperature()`, and `as_json_response()` when supported.
	 *
	 * @param string               $prompt  User prompt text.
	 * @param array<string, mixed> $options Optional `system_instruction`, `temperature`, `json_schema`.
	 * @return array<string, mixed>
	 */
	public static function prompt_wp_connectors( string $prompt, array $options = array() ): array {
		if ( '' === trim( $prompt ) || ! function_exists( 'wp_ai_client_prompt' ) ) {
			return array(
				'ok'    => false,
				'error' => 'WordPress 7.0 AI Client is not available.',
			);
		}

		// Respect WordPress 7.0's `prompt_ai` capability for interactive logged-in users.
		if (
			function_exists( 'is_user_logged_in' )
			&& is_user_logged_in()
			&& function_exists( 'current_user_can' )
			&& ! current_user_can( 'manage_options' )
			&& ! current_user_can( 'prompt_ai' )
		) {
			return array(
				'ok'    => false,
				'error' => 'Current user does not have the prompt_ai capability.',
			);
		}

		try {
			$builder = wp_ai_client_prompt( $prompt );

			$sys = trim( (string) ( $options['system_instruction'] ?? '' ) );
			if ( '' !== $sys && method_exists( $builder, 'using_system_instruction' ) ) {
				$builder = $builder->using_system_instruction( $sys );
			}

			if ( isset( $options['temperature'] ) && is_numeric( $options['temperature'] ) && method_exists( $builder, 'using_temperature' ) ) {
				$builder = $builder->using_temperature( (float) $options['temperature'] );
			}

			if ( ! empty( $options['json_schema'] ) && is_array( $options['json_schema'] ) && method_exists( $builder, 'as_json_response' ) ) {
				$builder = $builder->as_json_response( $options['json_schema'] );
			}

			if ( method_exists( $builder, 'is_supported_for_text_generation' ) && ! $builder->is_supported_for_text_generation() ) {
				return array(
					'ok'    => false,
					'error' => 'No active text-generation connector is configured in Settings → Connectors.',
				);
			}

			if ( ! method_exists( $builder, 'generate_text' ) ) {
				return array(
					'ok'    => false,
					'error' => 'WP AI Client builder does not support generate_text().',
				);
			}

			$result = $builder->generate_text();
			if ( function_exists( 'is_wp_error' ) && is_wp_error( $result ) ) {
				return array(
					'ok'    => false,
					'error' => $result->get_error_message(),
				);
			}

			$text = trim( (string) $result );
			if ( '' === $text ) {
				return array(
					'ok'    => false,
					'error' => 'WP AI Client returned empty text.',
				);
			}

			// Strip markdown JSON fences if a connector wrapped the response.
			$clean   = (string) preg_replace( '/^```(?:json)?\s*|\s*```$/m', '', $text );
			$decoded = json_decode( trim( $clean ), true );

			return array(
				'ok'       => true,
				'provider' => 'wp-ai-client',
				'model'    => 'wp-connectors',
				'text'     => $text,
				'output'   => is_array( $decoded ) ? $decoded : array( 'text' => $text ),
			);
		} catch ( \Throwable $e ) {
			return array(
				'ok'    => false,
				'error' => $e->getMessage(),
			);
		}
	}

	/**
	 * Run Multimodal Cover Art / POD Bleed Vision QA (`ai-vision-qa`, 2 Cloud Gateway credits).
	 *
	 * Caches results by attachment SHA-256 hash for 7 days so identical artwork is never billed twice.
	 *
	 * @param string               $plugin_slug Calling plugin slug.
	 * @param array<string, mixed> $context     Image metadata (`image_url`, `image_hash`, `width`, `height`, `channel`, `release_title`).
	 * @param callable|null        $fallback    Deterministic fallback callable.
	 * @return array<string, mixed>
	 */
	public static function vision_qa(
		string $plugin_slug,
		array $context,
		?callable $fallback = null
	): array {
		$safe_context = self::sanitize_context( $context );
		$cache_ttl    = 7 * DAY_IN_SECONDS;
		$route        = self::resolve_route();
		$cache_key    = self::build_cache_key( 'vision', $plugin_slug, 'ai-vision-qa', $safe_context, 'qa', $route );

		if ( self::ROUTE_GATEWAY !== $route ) {
			return self::deterministic_result( $safe_context, $fallback, $route );
		}

		if ( function_exists( 'get_transient' ) ) {
			$cached = get_transient( $cache_key );
			if ( is_array( $cached ) && ! empty( $cached['ok'] ) ) {
				$cached['cached']       = true;
				$cached['credits_used'] = 0;
				return $cached;
			}
		}

		// Route through Metered Cloud Gateway `ai-vision-qa` (2 credits).
		$vision_bridge = class_exists( \MDS\SystemManagerBridge\SystemManagerBridge::class )
			? \MDS\SystemManagerBridge\SystemManagerBridge::class
			: null;
		if ( null !== $vision_bridge ) {
			$res = $vision_bridge::call_proxy(
				'ai-vision-qa',
				$safe_context,
				$plugin_slug
			);
			if ( is_array( $res ) && ! empty( $res['ok'] ) ) {
				$unwrapped = ( isset( $res['data'] ) && is_array( $res['data'] ) && ! empty( $res['data']['ok'] ) )
					? $res['data']
					: $res;
				self::store_cache( $cache_key, $unwrapped, $cache_ttl );
				return $unwrapped;
			}
		}

		if ( null !== $fallback ) {
			return array(
				'ok'           => true,
				'provider'     => 'deterministic-fallback',
				'credits_used' => 0,
				'output'       => (array) $fallback( $safe_context ),
			);
		}

		return array(
			'ok'       => false,
			'provider' => 'none',
			'error'    => 'Vision QA service unavailable.',
		);
	}

	/**
	 * Run zero-cost explicit-lyrics & UGC safety moderation (`ai-moderate`, 0 credits, Free+).
	 *
	 * @param string $plugin_slug    Calling plugin slug.
	 * @param string $text           Lyrics or UGC text to check.
	 * @param string $copyright_mode Optional copyright mode (`link_only` is blocked).
	 * @return array<string, mixed>
	 */
	public static function moderate(
		string $plugin_slug,
		string $text,
		string $copyright_mode = ''
	): array {
		$clean_text = trim( $text );
		if ( '' === $clean_text ) {
			return array(
				'ok'    => false,
				'code'  => 'missing_text',
				'error' => 'Text content is required for moderation.',
			);
		}
		if ( 'link_only' === sanitize_key( $copyright_mode ) ) {
			return array(
				'ok'    => false,
				'code'  => 'copyright_guardrail',
				'error' => 'AI lyric moderation is blocked for link_only tracks.',
			);
		}

		$payload = array(
			'text'           => $clean_text,
			'copyright_mode' => sanitize_key( $copyright_mode ),
		);
		$route   = self::resolve_route();

		if ( self::ROUTE_GATEWAY === $route ) {
			$mod_bridge = class_exists( \MDS\SystemManagerBridge\SystemManagerBridge::class )
				? \MDS\SystemManagerBridge\SystemManagerBridge::class
				: null;
			if ( null !== $mod_bridge ) {
				$res = $mod_bridge::call_proxy( 'ai-moderate', $payload, $plugin_slug );
				if ( is_array( $res ) && ! empty( $res['ok'] ) ) {
					return ( isset( $res['data'] ) && is_array( $res['data'] ) && ! empty( $res['data']['ok'] ) )
						? $res['data']
						: $res;
				}
			}
		}

		$explicit = 1 === preg_match( '/\b(fuck(?:ing|ed|er|s)?|shit(?:ty|ting|s)?|bitch(?:es)?|motherfucker|cunt)\b/i', $clean_text );
		return array(
			'ok'              => true,
			'provider'        => 'deterministic-fallback',
			'model'           => 'none',
			'route'           => $route,
			'credits_used'    => 0,
			'flagged'         => $explicit,
			'explicit_lyrics' => $explicit,
			'categories'      => array( 'profanity_heuristic' => $explicit ),
		);
	}

	/**
	 * Execute a declarative task registered by System Manager's AI Hub.
	 *
	 * Falls back to direct generation when the System Manager capability router is unavailable.
	 *
	 * @param string               $plugin_slug Calling plugin slug.
	 * @param string               $task_slug   Registered AiHub task slug.
	 * @param array<string, mixed> $context     Entity/screen context.
	 * @param string               $tone        Optional tone override.
	 * @param callable|null        $fallback    Optional deterministic fallback.
	 * @return array<string, mixed>
	 */
	public static function run_task(
		string $plugin_slug,
		string $task_slug,
		array $context = array(),
		string $tone = '',
		?callable $fallback = null
	): array {
		$cap_router = class_exists( \MDS\SystemManager\Hub\AiHub\CapabilityRouter::class )
			? \MDS\SystemManager\Hub\AiHub\CapabilityRouter::class
			: null;
		if ( null !== $cap_router ) {
			return $cap_router::run_task( $task_slug, $context, $tone );
		}

		if ( null !== $fallback ) {
			return self::deterministic_result( self::sanitize_context( $context ), $fallback, self::resolve_route() );
		}

		return array(
			'ok'       => false,
			'code'     => 'ai_capability_unavailable',
			'route'    => self::resolve_route(),
			'provider' => 'none',
			'task'     => $task_slug,
			'error'    => 'System Manager AI capability routing is unavailable.',
		);
	}

	/**
	 * Build a short deterministic transient key from payload SHA-256 hash.
	 *
	 * @param string               $prefix      Prefix (`gen` or `vision`).
	 * @param string               $plugin_slug Calling plugin slug.
	 * @param string               $task        Task identifier.
	 * @param array<string, mixed> $context     Sanitized context payload.
	 * @param string               $tone        Tone string.
	 * @param string               $route       Optional resolved route.
	 * @return string
	 */
	private static function build_cache_key( string $prefix, string $plugin_slug, string $task, array $context, string $tone, string $route = '' ): string {
		$hash = hash( 'sha256', (string) wp_json_encode( array( $plugin_slug, $task, $tone, '' !== $route ? $route : self::resolve_route(), $context ) ) );
		return 'mds_ai2_' . $prefix . '_' . substr( $hash, 0, 27 );
	}

	/**
	 * Store an AI response in WordPress transients when TTL > 0.
	 *
	 * @param string               $key   Transient key.
	 * @param array<string, mixed> $value Response array.
	 * @param int                  $ttl   Seconds.
	 * @return void
	 */
	private static function store_cache( string $key, array $value, int $ttl ): void {
		if ( $ttl > 0 && function_exists( 'set_transient' ) ) {
			set_transient( $key, $value, $ttl );
		}
	}
}
