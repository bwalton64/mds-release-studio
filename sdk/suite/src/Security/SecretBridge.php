<?php
/**
 * Unified Secret & Encryption Bridge (`MDS\SuiteSdk\Security\SecretBridge`).
 *
 * Consolidates `getenv()` / `wp-config.php` constant overrides, System Manager
 * credential storage, and authenticated payload encryption across client plugins.
 *
 * @package   MDS\SuiteSdk
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     1.0.0
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Security;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Shared secret resolution and authenticated encryption helper.
 *
 * @since 1.0.0
 */
final class SecretBridge {

	/**
	 * Resolve a secret from environment variable or `wp-config.php` constant first.
	 *
	 * @param string $constant_name Constant/env name (e.g. `MDS_PR_META_ACCESS_TOKEN`).
	 * @return string Empty string when not defined.
	 */
	public static function from_env_or_constant( string $constant_name ): string {
		$clean = preg_replace( '/[^A-Z0-9_]/', '', strtoupper( $constant_name ) ) ?? '';
		if ( '' === $clean ) {
			return '';
		}

		$env = getenv( $clean );
		if ( is_string( $env ) && '' !== trim( $env ) ) {
			return trim( $env );
		}

		if ( defined( $clean ) ) {
			$val = constant( $clean );
			return is_scalar( $val ) ? trim( (string) $val ) : '';
		}

		return '';
	}

	/**
	 * Retrieve a secret from the System Manager credential vault.
	 *
	 * @param string               $namespace Vault namespace (e.g. `promote_meta`).
	 * @param string               $field     Field key.
	 * @param array<string, mixed> $options   Optional `SecretVault::get()` options.
	 * @return string
	 */
	public static function get_vault_secret( string $namespace, string $field, array $options = array() ): string { // phpcs:ignore Universal.NamingConventions.NoReservedKeywordParameterNames.namespaceFound -- Public SDK parameter contract.
		if ( class_exists( \MDS\SystemManager\Hub\Security\CredentialVault::class ) ) {
			return trim(
				(string) \MDS\SystemManager\Hub\Security\CredentialVault::get(
					sanitize_key( $namespace ),
					sanitize_key( $field ),
					$options
				)
			);
		}
		return '';
	}

	/**
	 * Persist a secret into the System Manager credential vault.
	 *
	 * @param string $namespace Vault namespace.
	 * @param string $field     Field key.
	 * @param string $value     Plaintext secret value.
	 * @return bool True if stored via Core SecretVault.
	 */
	public static function set_vault_secret( string $namespace, string $field, string $value ): bool { // phpcs:ignore Universal.NamingConventions.NoReservedKeywordParameterNames.namespaceFound -- Public SDK parameter contract.
		if ( class_exists( \MDS\SystemManager\Hub\Security\CredentialVault::class ) ) {
			$result = \MDS\SystemManager\Hub\Security\CredentialVault::set(
				sanitize_key( $namespace ),
				sanitize_key( $field ),
				trim( $value )
			);
			return ! empty( $result['saved'] );
		}
		return false;
	}

	/**
	 * Encrypt an arbitrary plaintext payload using XChaCha20-Poly1305 (libsodium) or OpenSSL AES-256-GCM.
	 *
	 * @param string $plaintext Plaintext string or JSON.
	 * @param string $key       32-byte binary key.
	 * @param string $aad       Optional authenticated context.
	 * @return string Version-prefixed ciphertext or empty string on failure.
	 */
	public static function encrypt_payload( string $plaintext, string $key, string $aad = '' ): string {
		if ( '' === $plaintext ) {
			return '';
		}

		if ( function_exists( 'sodium_crypto_aead_xchacha20poly1305_ietf_encrypt' ) ) {
			$nonce  = random_bytes( SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES );
			$cipher = sodium_crypto_aead_xchacha20poly1305_ietf_encrypt( $plaintext, $aad, $nonce, $key );
			return 'v1s:' . base64_encode( $nonce . $cipher ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
		}

		if ( function_exists( 'openssl_encrypt' ) ) {
			$iv     = random_bytes( 12 );
			$tag    = '';
			$cipher = openssl_encrypt( $plaintext, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, $aad );
			if ( is_string( $cipher ) ) {
				return 'v1o:' . base64_encode( $iv . $tag . $cipher ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
			}
		}

		return '';
	}

	/**
	 * Decrypt a payload produced by `encrypt_payload()` (or legacy `mds_v2:` / `mds_sodium_v1:` / `mds_openssl_v1:` formats).
	 *
	 * @param string $encoded Encoded ciphertext.
	 * @param string $key     32-byte binary key.
	 * @param string $aad     Optional Hub SecretVault AAD context.
	 * @return string Plaintext or empty string on failure.
	 */
	public static function decrypt_payload( string $encoded, string $key, string $aad = '' ): string {
		if ( '' === $encoded ) {
			return '';
		}

		if ( str_starts_with( $encoded, 'v1s:' ) && function_exists( 'sodium_crypto_aead_xchacha20poly1305_ietf_decrypt' ) ) {
			$bin = base64_decode( substr( $encoded, 4 ), true ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
			if ( ! is_string( $bin ) || strlen( $bin ) <= SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES ) {
				return '';
			}
			$nonce  = substr( $bin, 0, SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES );
			$cipher = substr( $bin, SODIUM_CRYPTO_AEAD_XCHACHA20POLY1305_IETF_NPUBBYTES );
			$plain  = sodium_crypto_aead_xchacha20poly1305_ietf_decrypt( $cipher, $aad, $nonce, $key );
			return is_string( $plain ) ? $plain : '';
		}

		if ( str_starts_with( $encoded, 'v1o:' ) && function_exists( 'openssl_decrypt' ) ) {
			return self::decrypt_openssl_gcm( substr( $encoded, 4 ), $key, $aad );
		}

		if ( str_starts_with( $encoded, 'mds_sodium_v1:' ) && function_exists( 'sodium_crypto_secretbox_open' ) ) {
			$raw = base64_decode( substr( $encoded, 14 ), true ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
			if ( ! is_string( $raw ) || strlen( $raw ) <= SODIUM_CRYPTO_SECRETBOX_NONCEBYTES ) {
				return '';
			}
			$nonce  = substr( $raw, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES );
			$cipher = substr( $raw, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES );
			$plain  = sodium_crypto_secretbox_open( $cipher, $nonce, $key );
			return is_string( $plain ) ? $plain : '';
		}

		if ( str_starts_with( $encoded, 'mds_openssl_v1:' ) && function_exists( 'openssl_decrypt' ) ) {
			return self::decrypt_openssl_gcm( substr( $encoded, 15 ), $key, $aad );
		}

		return '';
	}

	/**
	 * Derives a deterministic 32-byte key from WordPress auth salts + optional domain salt.
	 *
	 * @param string $domain_salt Optional domain prefix (e.g. `mds_commerce_vault|`).
	 * @return string 32-byte binary key.
	 */
	public static function derive_key( string $domain_salt = '' ): string {
		$wp_auth = defined( 'AUTH_KEY' ) ? (string) AUTH_KEY : '';
		$wp_sec  = defined( 'SECURE_AUTH_KEY' ) ? (string) SECURE_AUTH_KEY : '';
		$wp_log  = defined( 'LOGGED_IN_SALT' ) ? (string) LOGGED_IN_SALT : '';

		if ( '' !== $domain_salt ) {
			$salt = function_exists( 'wp_salt' ) ? wp_salt( 'auth' ) : ( '' !== $wp_auth ? $wp_auth : self::get_or_create_site_salt() );
			return hash( 'sha256', $domain_salt . $salt, true );
		}

		$material = $wp_auth . $wp_sec . $wp_log;
		if ( '' === $material ) {
			$material = self::get_or_create_site_salt();
		}

		return hash( 'sha256', $material, true );
	}

	/**
	 * Generates and persists a cryptographically random per-site fallback salt when WP salts are undefined.
	 *
	 * @return string
	 */
	private static function get_or_create_site_salt(): string {
		static $ephemeral = '';
		if ( function_exists( 'get_option' ) && function_exists( 'update_option' ) ) {
			$stored = (string) get_option( 'mds_suite_ephemeral_salt', '' );
			if ( strlen( $stored ) >= 32 ) {
				return $stored;
			}
			$stored = bin2hex( random_bytes( 32 ) );
			update_option( 'mds_suite_ephemeral_salt', $stored, false );
			return $stored;
		}
		if ( '' === $ephemeral ) {
			$ephemeral = bin2hex( random_bytes( 32 ) );
		}
		return $ephemeral;
	}

	/**
	 * Decrypts base64-encoded IV (12) + Tag (16) + AES-256-GCM ciphertext.
	 *
	 * @param string $base64_payload Base64 ciphertext payload.
	 * @param string $key            32-byte binary key.
	 * @param string $aad            Authenticated associated data.
	 * @return string
	 */
	private static function decrypt_openssl_gcm( string $base64_payload, string $key, string $aad = '' ): string {
		$bin = base64_decode( $base64_payload, true ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_decode
		if ( ! is_string( $bin ) || strlen( $bin ) <= 28 ) {
			return '';
		}
		$iv     = substr( $bin, 0, 12 );
		$tag    = substr( $bin, 12, 16 );
		$cipher = substr( $bin, 28 );
		$plain  = openssl_decrypt( $cipher, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, $aad );
		return is_string( $plain ) ? $plain : '';
	}
}
