<?php
/**
 * Canonical cross-product integration definition catalog.
 *
 * @package MDS\SuiteSdk\Integrations
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Integrations;

/**
 * Owns detailed provider setup definitions shared by Gateway and System Manager.
 */
final class IntegrationCatalog {

	/**
	 * Runtime registrations supplied by companion plugins.
	 *
	 * @var array<string, array<string, mixed>>
	 */
	private static array $registered = array();

	/**
	 * Register or extend an integration definition.
	 *
	 * @param array<string, mixed> $definition Integration definition.
	 * @return void
	 */
	public static function register( array $definition ): void {
		$id = sanitize_key( (string) ( $definition['id'] ?? '' ) );
		if ( '' !== $id ) {
			self::$registered[ $id ] = self::normalize(
				array_merge(
					self::$registered[ $id ] ?? array(),
					$definition
				)
			);
		}
	}

	/**
	 * Return definitions available to one runtime.
	 *
	 * @param string $runtime Runtime identifier (`gateway` or `system-manager`).
	 * @return array<int, array<string, mixed>>
	 */
	public static function all( string $runtime = '' ): array {
		$items = self::metadata();
		foreach ( self::$registered as $id => $registered ) {
			$items[ $id ] = array_merge( $items[ $id ] ?? array(), $registered );
		}
		foreach ( $items as $id => &$item ) {
			$item['id'] = (string) ( $item['id'] ?? $id );
			$item       = self::normalize( $item );
		}
		unset( $item );
		$items = array_filter(
			$items,
			static fn( array $item ): bool => '' === $runtime || in_array( $runtime, (array) ( $item['runtimes'] ?? array() ), true )
		);
		uasort( $items, static fn( array $a, array $b ): int => (int) ( $a['order'] ?? 100 ) <=> (int) ( $b['order'] ?? 100 ) );
		return array_values( $items );
	}

	/**
	 * Canonical music metadata and artist-provider definitions.
	 *
	 * @return array<string, array<string, mixed>>
	 */
	private static function metadata(): array {
		return array(
			'deezer'                => array(
				'label'      => 'Deezer',
				'category'   => 'metadata',
				'runtimes'   => array( 'gateway', 'system-manager' ),
				'scopes'     => array( 'release' ),
				'stage'      => 'digital',
				'auth_mode'  => 'zero_auth',
				'zero_setup' => true,
				'priority'   => 'core',
				'endpoint'   => 'https://api.deezer.com/album/upc:{upc}',
				'impact'     => 'Zero-auth UPC album metadata, tracklist, artist, artwork, label, release date, and Deezer release links.',
				'notice'     => 'Gateway uses the public catalog endpoint for server-side metadata lookup. No developer application or consumer credentials are required.',
				'steps'      => array(
					'Active automatically—no Deezer developer application is required.',
					'Run Test Connection to verify the public album-by-UPC endpoint.',
				),
				'apply_url'  => 'https://developers.deezer.com/api',
				'fields'     => array(),
				'order'      => 5,
			),
			'musicbrainz'           => array(
				'label'      => 'MusicBrainz',
				'category'   => 'metadata',
				'runtimes'   => array( 'gateway', 'system-manager' ),
				'scopes'     => array( 'release', 'artist' ),
				'stage'      => 'physical',
				'auth_mode'  => 'zero_auth',
				'zero_setup' => true,
				'priority'   => 'core',
				'endpoint'   => 'https://musicbrainz.org/ws/2/release/ & /artist/',
				'impact'     => 'Zero-setup open music encyclopedia powering barcode, ISRC, ISWC, tracklist, Cover Art Archive, and Artist MBID lookups.',
				'notice'     => 'No key is required. MusicBrainz limits by User-Agent and source IP, normally to one request per second, and may return a retryable 503 when globally busy.',
				'steps'      => array( 'Active automatically—no API keys required. Run Test Connection to verify live reachability.' ),
				'apply_url'  => 'https://musicbrainz.org/',
				'fields'     => array(),
				'order'      => 10,
			),
			'itunes'                => array(
				'label'      => 'Apple / iTunes Search',
				'category'   => 'metadata',
				'runtimes'   => array( 'gateway', 'system-manager' ),
				'scopes'     => array( 'release', 'artist' ),
				'stage'      => 'digital',
				'auth_mode'  => 'zero_auth',
				'zero_setup' => true,
				'priority'   => 'core',
				'endpoint'   => 'https://itunes.apple.com/lookup & /search',
				'impact'     => 'Zero-setup Apple catalog lookup for UPC barcodes, tracklists, previews, and Apple Music Artist IDs.',
				'notice'     => 'The Search API is zero-auth but promotional assets and previews must be displayed next to an Apple store destination and may not be used as standalone entertainment.',
				'steps'      => array( 'Active automatically—no API keys required. Run Test Connection to verify live reachability.' ),
				'apply_url'  => 'https://performance-partners.apple.com/',
				'fields'     => array(),
				'order'      => 20,
			),
			'apple_music'           => array(
				'label'     => 'Apple Music (MusicKit)',
				'category'  => 'metadata',
				'runtimes'  => array( 'gateway', 'system-manager' ),
				'scopes'    => array( 'release' ),
				'stage'     => 'digital',
				'auth_mode' => 'optional_paid',
				'endpoint'  => 'https://api.music.apple.com/v1/catalog/{storefront}/albums?filter[upc]=...',
				'impact'    => 'Optional Apple Music API upgrade for official catalog, UPC, ISRC, artist, and storefront data.',
				'notice'    => 'Keep the .p8 private key server-side. Gateway generates short-lived MusicKit developer tokens from it. No browser OAuth callback is required.',
				'steps'     => array(
					'Open Apple Developer → Certificates, Identifiers & Profiles → Keys.',
					'Create a key with MusicKit enabled and download the .p8 file.',
					'Save Team ID, Key ID, Storefront, and the complete PEM key.',
				),
				'apply_url' => 'https://developer.apple.com/account/resources/authkeys/list',
				'fields'    => array(
					array(
						'field'    => 'team_id',
						'label'    => 'Apple Team ID (10-char)',
						'type'     => 'text',
						'required' => true,
					),
					array(
						'field'    => 'key_id',
						'label'    => 'MusicKit Key ID (10-char)',
						'type'     => 'text',
						'required' => true,
					),
					array(
						'field'    => 'private_key',
						'label'    => 'MusicKit Private Key (.p8 PEM)',
						'type'     => 'textarea',
						'secret'   => true,
						'required' => true,
					),
					array(
						'field'       => 'storefront',
						'label'       => 'Storefront',
						'type'        => 'text',
						'placeholder' => 'us, gb, ca',
						'required'    => false,
					),
				),
				'order'     => 30,
			),
			'discogs'               => array(
				'label'     => 'Discogs',
				'category'  => 'metadata',
				'runtimes'  => array( 'gateway', 'system-manager' ),
				'scopes'    => array( 'release', 'artist' ),
				'stage'     => 'physical',
				'auth_mode' => 'optional_paid',
				'endpoint'  => 'https://api.discogs.com/database/search & /artists/{id}',
				'impact'    => 'Authenticated barcode searches, vinyl/CD metadata, artist discographies, and catalog-number coverage.',
				'notice'    => 'Every request requires a unique User-Agent. For this Gateway metadata integration, use a Discogs User Token or Consumer Key + Consumer Secret. A callback URL is not used because Gateway does not run a Discogs user-login OAuth flow.',
				'steps'     => array(
					'Open Discogs → Settings → Developers and choose the application you use for Gateway.',
					'Copy either the generated User Token, or both the Consumer Key and Consumer Secret.',
					'Do not configure an OAuth callback for this integration; Gateway uses Discogs application authentication and does not sign in Discogs users.',
					'Save the selected credential group and wait for the Saved in Gateway Vault confirmation before testing.',
				),
				'apply_url' => 'https://www.discogs.com/settings/developers',
				'fields'    => array(
					array(
						'field' => 'client_id',
						'label' => 'Consumer Key',
						'type'  => 'text',
					),
					array(
						'field'  => 'client_secret',
						'label'  => 'Consumer Secret',
						'type'   => 'password',
						'secret' => true,
					),
					array(
						'field'  => 'token',
						'label'  => 'Discogs User Token',
						'type'   => 'password',
						'secret' => true,
					),
				),
				'order'     => 40,
			),
			'bandsintown'           => array(
				'label'     => 'Bandsintown',
				'category'  => 'artist',
				'runtimes'  => array( 'system-manager' ),
				'scopes'    => array( 'artist' ),
				'stage'     => 'enrichment',
				'auth_mode' => 'required_free_key',
				'endpoint'  => 'https://rest.bandsintown.com/artists/{name}',
				'impact'    => 'Artist follower and upcoming-event lookup for Profile and Biography workflows.',
				'notice'    => 'Self-service keys are linked to one artist. Multi-artist use requires Bandsintown approval and required calls to action.',
				'steps'     => array( 'Open Bandsintown for Artists → Settings → General.', 'Copy the App ID and linked artist name.', 'Save and test the connection.' ),
				'apply_url' => 'https://artists.bandsintown.com/artist/settings/general',
				'fields'    => array(
					array(
						'field'    => 'app_id',
						'label'    => 'Bandsintown App ID',
						'type'     => 'text',
						'required' => true,
					),
					array(
						'field'    => 'artist_name',
						'label'    => 'Linked Artist Name',
						'type'     => 'text',
						'required' => true,
					),
				),
				'order'     => 50,
			),
			'musicfetch'            => array(
				'label'     => 'Musicfetch',
				'category'  => 'metadata',
				'runtimes'  => array( 'gateway', 'system-manager' ),
				'scopes'    => array( 'release' ),
				'stage'     => 'enrichment',
				'auth_mode' => 'paid_only',
				'endpoint'  => 'https://api.musicfetch.io/upc',
				'impact'    => 'Commercial UPC/ISRC cross-platform metadata and link matching across major DSPs.',
				'notice'    => 'Use the Access Token from the Musicfetch Account page with the x-token header. Tokens and account rate-limit capacity are shared by the account.',
				'steps'     => array( 'Choose a Musicfetch plan.', 'Copy an Access Token from the account page.', 'Save the token and test the connection.' ),
				'apply_url' => 'https://musicfetch.io/',
				'fields'    => array(
					array(
						'field'    => 'api_key',
						'label'    => 'Musicfetch API Token',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
				),
				'order'     => 60,
			),
			'soundcharts'           => array(
				'label'     => 'Soundcharts',
				'category'  => 'metadata',
				'runtimes'  => array( 'gateway', 'system-manager' ),
				'scopes'    => array( 'release' ),
				'stage'     => 'enrichment',
				'auth_mode' => 'paid_only',
				'endpoint'  => 'https://account.soundcharts.com/oauth/token & https://customer.api.soundcharts.com/',
				'impact'    => 'Label-grade catalog, ISRC, chart, playlist, radio, and audience data.',
				'notice'    => 'New integrations use server-side client credentials and short-lived bearer tokens. No browser callback URL is used. Legacy x-app-id/x-api-key credentials remain supported for existing accounts.',
				'steps'     => array( 'Create an API client in the Soundcharts console Credentials section.', 'Copy Client ID and Client Secret; add Team ID for accounts with multiple teams.', 'Save and test. Gateway exchanges the client credentials for a bearer token and renews it automatically.' ),
				'apply_url' => 'https://developers.soundcharts.com/login',
				'fields'    => array(
					array(
						'field'    => 'client_id',
						'label'    => 'Client ID',
						'type'     => 'text',
						'required' => true,
					),
					array(
						'field'    => 'client_secret',
						'label'    => 'Client Secret',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
					array(
						'field' => 'team_id',
						'label' => 'Team ID or Name',
						'type'  => 'text',
					),
					array(
						'field' => 'app_id',
						'label' => 'Legacy App ID',
						'type'  => 'text',
					),
					array(
						'field'  => 'api_key',
						'label'  => 'Legacy API Key',
						'type'   => 'password',
						'secret' => true,
					),
				),
				'order'     => 70,
			),
			'acrcloud'              => array(
				'label'     => 'ACRCloud',
				'category'  => 'metadata',
				'runtimes'  => array( 'gateway', 'system-manager' ),
				'scopes'    => array( 'release' ),
				'stage'     => 'digital',
				'auth_mode' => 'paid_only',
				'endpoint'  => 'https://eu-api-v2.acrcloud.com/api/external-metadata/tracks',
				'impact'    => 'ISRC/UPC metadata and platform-link resolution across major DSPs.',
				'notice'    => 'Use an External Metadata API Bearer token from ACRCloud Developer settings, not Audio/Video Recognition access keys or project secrets.',
				'steps'     => array( 'Open ACRCloud Account → Developer.', 'Create an External Metadata API token.', 'Save the Bearer token and test the connection.' ),
				'apply_url' => 'https://console.acrcloud.com/account#/developer',
				'fields'    => array(
					array(
						'field'    => 'bearer_token',
						'label'    => 'External Metadata Bearer Token',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
				),
				'order'     => 80,
			),
			'kkbox'                 => array(
				'label'     => 'KKBOX',
				'category'  => 'metadata',
				'runtimes'  => array( 'gateway', 'system-manager' ),
				'scopes'    => array( 'release' ),
				'stage'     => 'digital',
				'auth_mode' => 'required_free_key',
				'endpoint'  => 'https://account.kkbox.com/oauth2/token & https://api.kkbox.com/v1.1/search',
				'impact'    => 'Asia-Pacific release and ISRC catalog lookup with localized titles.',
				'notice'    => 'Use KKBOX client-credentials OAuth; there is no browser callback URL. Commercial reuse, audio/lyrics, caching, and redistribution remain subject to KKBOX approval and terms.',
				'steps'     => array( 'Register a client-credentials app in the KKBOX Developer Portal.', 'Copy Client ID and Client Secret.', 'Choose a supported territory and test the connection.' ),
				'apply_url' => 'https://developer.kkbox.com/#/app',
				'fields'    => array(
					array(
						'field'    => 'client_id',
						'label'    => 'KKBOX Client ID',
						'type'     => 'text',
						'required' => true,
					),
					array(
						'field'    => 'client_secret',
						'label'    => 'KKBOX Client Secret',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
					array(
						'field'       => 'territory',
						'label'       => 'Territory',
						'type'        => 'text',
						'placeholder' => 'TW, HK, JP, SG, or MY',
						'required'    => true,
					),
				),
				'order'     => 90,
			),
			'gemini'                => array(
				'id'        => 'gemini',
				'label'     => 'Google Gemini',
				'category'  => 'ai',
				'runtimes'  => array( 'gateway' ),
				'scopes'    => array( 'ai' ),
				'auth_mode' => 'paid_key',
				'endpoint'  => 'https://generativelanguage.googleapis.com/',
				'impact'    => 'Managed multimodal, editorial, audio sync-tagging, and structured JSON AI execution.',
				'steps'     => array( 'Create or select a Google AI Studio project.', 'Create an API key and billing/budget limits.', 'Save the key in Gateway and run the live connection test.' ),
				'apply_url' => 'https://aistudio.google.com/app/apikey',
				'fields'    => array(
					array(
						'field'    => 'api_key',
						'label'    => 'Gemini API Key',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
				),
				'order'     => 110,
			),
			'openai'                => array(
				'id'        => 'openai',
				'label'     => 'OpenAI',
				'category'  => 'ai',
				'runtimes'  => array( 'gateway' ),
				'scopes'    => array( 'ai' ),
				'auth_mode' => 'paid_key',
				'endpoint'  => 'https://api.openai.com/v1',
				'impact'    => 'Managed editorial, structured JSON, embedding, and fallback AI execution.',
				'steps'     => array( 'Create a project in the OpenAI dashboard.', 'Create a project API key and spending limits.', 'Save the key in Gateway and run the live connection test.' ),
				'apply_url' => 'https://platform.openai.com/api-keys',
				'fields'    => array(
					array(
						'field'    => 'api_key',
						'label'    => 'OpenAI API Key',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
				),
				'order'     => 120,
			),
			'anthropic'             => array(
				'id'        => 'anthropic',
				'label'     => 'Anthropic',
				'category'  => 'ai',
				'runtimes'  => array( 'gateway' ),
				'scopes'    => array( 'ai' ),
				'auth_mode' => 'paid_key',
				'endpoint'  => 'https://api.anthropic.com/v1',
				'impact'    => 'Managed long-form editorial and review-oriented AI execution.',
				'steps'     => array( 'Create an Anthropic Console workspace.', 'Create an API key and usage limits.', 'Save the key in Gateway and run the live connection test.' ),
				'apply_url' => 'https://console.anthropic.com/settings/keys',
				'fields'    => array(
					array(
						'field'    => 'api_key',
						'label'    => 'Anthropic API Key',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
				),
				'order'     => 130,
			),
			'cloudflare_ai_gateway' => array(
				'id'        => 'cloudflare_ai_gateway',
				'label'     => 'Cloudflare AI Gateway',
				'category'  => 'ai',
				'runtimes'  => array( 'gateway' ),
				'scopes'    => array( 'ai' ),
				'auth_mode' => 'platform',
				'endpoint'  => 'https://gateway.ai.cloudflare.com/v1/{account_id}/{gateway_id}',
				'impact'    => 'Gateway-side caching, retries, rate limits, and analytics in front of managed AI providers.',
				'steps'     => array( 'Create an AI Gateway in Cloudflare.', 'Copy the Account ID and Gateway ID.', 'Enter the values in Gateway and verify the resolved base URL.' ),
				'apply_url' => 'https://dash.cloudflare.com/',
				'fields'    => array(
					array(
						'field'    => 'account_id',
						'label'    => 'Cloudflare Account ID',
						'type'     => 'text',
						'required' => true,
					),
					array(
						'field'    => 'gateway_id',
						'label'    => 'AI Gateway ID',
						'type'     => 'text',
						'required' => true,
					),
				),
				'order'     => 140,
			),
			'wordpress_connectors'  => array(
				'id'        => 'wordpress_connectors',
				'label'     => 'WordPress Connectors',
				'category'  => 'ai',
				'runtimes'  => array( 'system-manager' ),
				'scopes'    => array( 'ai' ),
				'auth_mode' => 'platform',
				'endpoint'  => 'WordPress Core AI Client',
				'impact'    => 'Customer-site BYO AI routing through WordPress-managed connectors without crossing into Gateway billing.',
				'steps'     => array( 'Open Settings → Connectors.', 'Configure the customer-owned provider.', 'Select WordPress Connectors in System Manager → AI.' ),
				'apply_url' => 'options-connectors.php',
				'fields'    => array(),
				'order'     => 150,
			),
			'woocommerce'           => array(
				'id'        => 'woocommerce',
				'label'     => 'WooCommerce Webhooks',
				'category'  => 'platform',
				'runtimes'  => array( 'gateway' ),
				'scopes'    => array( 'commerce' ),
				'auth_mode' => 'hmac',
				'endpoint'  => '/wp-json/mds-gw/v1/webhooks/woocommerce',
				'impact'    => 'License and seat lifecycle from WooCommerce order and subscription events.',
				'steps'     => array( 'Create an order-created webhook in WooCommerce.', 'Use the Gateway webhook URL and one strong shared secret.', 'Configure the matching secret in Gateway and test an order event.' ),
				'fields'    => array(
					array(
						'field'    => 'webhook_secret',
						'label'    => 'Webhook Secret',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
				),
				'order'     => 160,
			),
			'stripe'                => array(
				'id'        => 'stripe',
				'label'     => 'Stripe Webhooks',
				'category'  => 'platform',
				'runtimes'  => array( 'gateway' ),
				'scopes'    => array( 'commerce' ),
				'auth_mode' => 'hmac',
				'endpoint'  => '/wp-json/mds-gw/v1/webhooks/stripe',
				'impact'    => 'License, renewal, refund, and seat lifecycle from Stripe events.',
				'steps'     => array( 'Add the Gateway webhook endpoint in Stripe Workbench.', 'Select checkout and subscription lifecycle events.', 'Save the signing secret and map Price IDs to tiers.' ),
				'apply_url' => 'https://dashboard.stripe.com/webhooks',
				'fields'    => array(
					array(
						'field'    => 'webhook_secret',
						'label'    => 'Signing Secret',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
				),
				'order'     => 170,
			),
			'lemonsqueezy'          => array(
				'id'        => 'lemonsqueezy',
				'label'     => 'Lemon Squeezy Webhooks',
				'category'  => 'platform',
				'runtimes'  => array( 'gateway' ),
				'scopes'    => array( 'commerce' ),
				'auth_mode' => 'hmac',
				'endpoint'  => '/wp-json/mds-gw/v1/webhooks/lemonsqueezy',
				'impact'    => 'License, renewal, refund, and seat lifecycle from Lemon Squeezy events.',
				'steps'     => array( 'Create a webhook in Lemon Squeezy.', 'Subscribe to order and subscription lifecycle events.', 'Save the signing secret and map Variant IDs to tiers.' ),
				'apply_url' => 'https://app.lemonsqueezy.com/settings/webhooks',
				'fields'    => array(
					array(
						'field'    => 'webhook_secret',
						'label'    => 'Signing Secret',
						'type'     => 'password',
						'secret'   => true,
						'required' => true,
					),
				),
				'order'     => 180,
			),
		);
	}

	/**
	 * Normalize one definition for safe public/admin transport.
	 *
	 * @param array<string, mixed> $definition Raw definition.
	 * @return array<string, mixed>
	 */
	private static function normalize( array $definition ): array {
		$apply_url = (string) ( $definition['apply_url'] ?? '' );
		$apply_url = str_starts_with( $apply_url, 'options-' ) ? $apply_url : esc_url_raw( $apply_url );
		$fields    = array();
		foreach ( (array) ( $definition['fields'] ?? array() ) as $field ) {
			if ( ! is_array( $field ) ) {
				continue;
			}
			$key = sanitize_key( (string) ( $field['key'] ?? $field['field'] ?? '' ) );
			if ( '' === $key ) {
				continue;
			}
			$fields[] = array(
				'key'         => $key,
				'label'       => sanitize_text_field( (string) ( $field['label'] ?? $key ) ),
				'type'        => sanitize_key( (string) ( $field['type'] ?? ( ! empty( $field['secret'] ) ? 'password' : 'text' ) ) ),
				'placeholder' => sanitize_text_field( (string) ( $field['placeholder'] ?? '' ) ),
				'help'        => sanitize_text_field( (string) ( $field['help'] ?? '' ) ),
				'required'    => ! empty( $field['required'] ),
				'secret'      => ! empty( $field['secret'] ) || ! empty( $field['is_secret'] ),
				'multiline'   => ! empty( $field['multiline'] ),
			);
		}
		return array(
			'id'         => sanitize_key( (string) ( $definition['id'] ?? '' ) ),
			'label'      => sanitize_text_field( (string) ( $definition['label'] ?? '' ) ),
			'category'   => sanitize_key( (string) ( $definition['category'] ?? 'integration' ) ),
			'runtimes'   => array_values( array_filter( array_map( 'sanitize_key', (array) ( $definition['runtimes'] ?? array( 'gateway', 'system-manager' ) ) ) ) ),
			'scopes'     => array_values( array_filter( array_map( 'sanitize_key', (array) ( $definition['scopes'] ?? array() ) ) ) ),
			'stage'      => sanitize_key( (string) ( $definition['stage'] ?? '' ) ),
			'auth_mode'  => sanitize_key( (string) ( $definition['auth_mode'] ?? 'custom' ) ),
			'zero_setup' => ! empty( $definition['zero_setup'] ),
			'priority'   => sanitize_key( (string) ( $definition['priority'] ?? 'optional' ) ),
			'endpoint'   => sanitize_text_field( (string) ( $definition['endpoint'] ?? '' ) ),
			'impact'     => sanitize_text_field( (string) ( $definition['impact'] ?? '' ) ),
			'notice'     => sanitize_text_field( (string) ( $definition['notice'] ?? '' ) ),
			'steps'      => array_values( array_filter( array_map( 'sanitize_text_field', (array) ( $definition['steps'] ?? array() ) ) ) ),
			'apply_url'  => $apply_url,
			'fields'     => $fields,
			'order'      => absint( $definition['order'] ?? 100 ),
		);
	}
}
