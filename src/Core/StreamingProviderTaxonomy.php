<?php
/**
 * Admin-only Streaming Providers taxonomy (`streaming_provider`) under Attributes,
 * serving as the Single Source of Truth for DSP brand colors, Font Awesome icons,
 * URL/hostname aliases, and exact `{artist}` / `{title}` / `{album}` / `{isrc}` search templates.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     3.7.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages the `streaming_provider` taxonomy, default DSP seeding, term meta fields,
 * admin columns, and search URL template resolution.
 *
 * @since 3.7.0
 */
final class StreamingProviderTaxonomy {

	public const TAXONOMY        = 'streaming_provider';
	public const SEEDED_OPTION   = 'mds_rs_streaming_providers_seeded_v1';
	public const META_COLOR      = '_mds_sp_color';
	public const META_ICON       = '_mds_sp_icon';
	public const META_ALIASES    = '_mds_sp_aliases';
	public const META_SEARCH_URL = '_mds_sp_search_url';
	public const META_SORT_ORDER = '_mds_sp_sort_order';

	/**
	 * Canonical built-in music streaming & store providers with verified search URL templates.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function default_providers(): array {
		return array(
			array(
				'slug'       => 'spotify',
				'name'       => 'Spotify',
				'color'      => '#1DB954',
				'icon'       => 'fab fa-spotify',
				'aliases'    => 'spotify, open.spotify.com, play.spotify.com, spotify.link',
				'search_url' => 'https://open.spotify.com/search/{artist}%20{title}',
				'sort_order' => 10,
			),
			array(
				'slug'       => 'apple-music',
				'name'       => 'Apple Music',
				'color'      => '#FA243C',
				'icon'       => 'fab fa-apple',
				'aliases'    => 'apple_music, applemusic, music.apple.com, itunes.apple.com',
				'search_url' => 'https://music.apple.com/search?term={artist}%20{title}',
				'sort_order' => 20,
			),
			array(
				'slug'       => 'amazon-music',
				'name'       => 'Amazon Music',
				'color'      => '#00A8E1',
				'icon'       => 'fab fa-amazon',
				'aliases'    => 'amazon_music, amazonmusic, music.amazon.com',
				'search_url' => 'https://music.amazon.com/search/{artist}%20{title}',
				'sort_order' => 30,
			),
			array(
				'slug'       => 'youtube-music',
				'name'       => 'YouTube Music',
				'color'      => '#FF0000',
				'icon'       => 'fab fa-youtube',
				'aliases'    => 'youtube_music, youtubemusic, music.youtube.com, youtube.com, youtu.be',
				'search_url' => 'https://music.youtube.com/search?q={artist}%20{title}',
				'sort_order' => 40,
			),
			array(
				'slug'       => 'soundcloud',
				'name'       => 'SoundCloud',
				'color'      => '#FF5500',
				'icon'       => 'fab fa-soundcloud',
				'aliases'    => 'soundcloud, soundcloud.com',
				'search_url' => 'https://soundcloud.com/search?q={artist}%20{title}',
				'sort_order' => 50,
			),
			array(
				'slug'       => 'bandcamp',
				'name'       => 'Bandcamp',
				'color'      => '#1DA0C3',
				'icon'       => 'fab fa-bandcamp',
				'aliases'    => 'bandcamp, bandcamp.com',
				'search_url' => 'https://bandcamp.com/search?q={artist}%20{title}',
				'sort_order' => 60,
			),
			array(
				'slug'       => 'tidal',
				'name'       => 'Tidal',
				'color'      => '#000000',
				'icon'       => 'fas fa-water',
				'aliases'    => 'tidal, listen.tidal.com, tidal.com',
				'search_url' => 'https://listen.tidal.com/search?q={artist}%20{title}',
				'sort_order' => 70,
			),
			array(
				'slug'       => 'deezer',
				'name'       => 'Deezer',
				'color'      => '#A238FF',
				'icon'       => 'fab fa-deezer',
				'aliases'    => 'deezer, deezer.com',
				'search_url' => 'https://www.deezer.com/search/{artist}%20{title}',
				'sort_order' => 80,
			),
			array(
				'slug'       => 'qobuz',
				'name'       => 'Qobuz',
				'color'      => '#000000',
				'icon'       => 'fas fa-compact-disc',
				'aliases'    => 'qobuz, play.qobuz.com, open.qobuz.com, qobuz.com',
				'search_url' => 'https://www.qobuz.com/us-en/search?q={artist}%20{title}',
				'sort_order' => 90,
			),
			array(
				'slug'       => 'pandora',
				'name'       => 'Pandora',
				'color'      => '#3668FF',
				'icon'       => 'fas fa-broadcast-tower',
				'aliases'    => 'pandora, pandora.com',
				'search_url' => 'https://www.pandora.com/search/{artist}%20{title}/all',
				'sort_order' => 100,
			),
			array(
				'slug'       => 'audiomack',
				'name'       => 'Audiomack',
				'color'      => '#FFA200',
				'icon'       => 'fas fa-headphones',
				'aliases'    => 'audiomack, audiomack.com',
				'search_url' => 'https://audiomack.com/search?q={artist}%20{title}',
				'sort_order' => 110,
			),
			array(
				'slug'       => 'beatport',
				'name'       => 'Beatport',
				'color'      => '#01FF95',
				'icon'       => 'fas fa-sliders-h',
				'aliases'    => 'beatport, beatport.com',
				'search_url' => 'https://www.beatport.com/search?q={artist}%20{title}',
				'sort_order' => 120,
			),
			array(
				'slug'       => 'napster',
				'name'       => 'Napster',
				'color'      => '#000000',
				'icon'       => 'fab fa-napster',
				'aliases'    => 'napster, web.napster.com, napster.com',
				'search_url' => 'https://web.napster.com/search?query={artist}%20{title}',
				'sort_order' => 130,
			),
			array(
				'slug'       => 'iheartradio',
				'name'       => 'iHeartRadio',
				'color'      => '#C6002B',
				'icon'       => 'fas fa-heart',
				'aliases'    => 'iheart, iheartradio, iheart.com',
				'search_url' => 'https://www.iheart.com/search/?q={artist}%20{title}',
				'sort_order' => 140,
			),
		);
	}

	/**
	 * Registers hooks for taxonomy registration, seeding, term meta UI, and admin columns.
	 *
	 * @return void
	 */
	public static function register_hooks(): void {
		add_action( 'init', array( self::class, 'register_taxonomy' ), 5 );
		add_action( 'admin_init', array( self::class, 'maybe_seed_defaults' ), 25 );
		add_action( self::TAXONOMY . '_add_form_fields', array( self::class, 'render_add_fields' ) );
		add_action( self::TAXONOMY . '_edit_form_fields', array( self::class, 'render_edit_fields' ), 10, 2 );
		add_action( 'created_' . self::TAXONOMY, array( self::class, 'save_term_meta' ) );
		add_action( 'edited_' . self::TAXONOMY, array( self::class, 'save_term_meta' ) );
		add_filter( 'manage_edit-' . self::TAXONOMY . '_columns', array( self::class, 'filter_columns' ) );
		add_filter( 'manage_' . self::TAXONOMY . '_custom_column', array( self::class, 'render_column' ), 10, 3 );
	}

	/**
	 * Registers the admin-only `streaming_provider` taxonomy.
	 *
	 * @return void
	 */
	public static function register_taxonomy(): void {
		register_taxonomy(
			self::TAXONOMY,
			array( 'release' ),
			array(
				'labels'             => array(
					'name'          => __( 'Streaming Providers', 'mds-release-studio' ),
					'singular_name' => __( 'Streaming Provider', 'mds-release-studio' ),
					'menu_name'     => __( 'Streaming Providers', 'mds-release-studio' ),
					'add_new_item'  => __( 'Add New Streaming Provider', 'mds-release-studio' ),
					'edit_item'     => __( 'Edit Streaming Provider', 'mds-release-studio' ),
					'search_items'  => __( 'Search Streaming Providers', 'mds-release-studio' ),
				),
				'public'             => false,
				'publicly_queryable' => false,
				'show_ui'            => true,
				'show_in_menu'       => false,
				'show_in_nav_menus'  => false,
				'show_in_rest'       => false,
				'show_admin_column'  => false,
				'hierarchical'       => false,
				'meta_box_cb'        => false,
				'rewrite'            => false,
			)
		);
	}

	/**
	 * Seeds built-in streaming providers and migrates any custom `mds_rs_providers` entries once.
	 *
	 * @return int Number of terms created.
	 */
	public static function maybe_seed_defaults(): int {
		if ( ! taxonomy_exists( self::TAXONOMY ) || get_option( self::SEEDED_OPTION ) ) {
			return 0;
		}
		$created = self::seed_defaults();
		update_option( self::SEEDED_OPTION, '1', false );
		return $created;
	}

	/**
	 * Idempotently seeds default streaming providers plus any legacy `mds_rs_providers` option rows.
	 *
	 * @return int Number of new terms inserted.
	 */
	public static function seed_defaults(): int {
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			return 0;
		}
		$created = 0;

		foreach ( self::default_providers() as $item ) {
			$existing = get_term_by( 'slug', (string) $item['slug'], self::TAXONOMY );
			if ( ! $existing instanceof \WP_Term ) {
				$res = wp_insert_term(
					(string) $item['name'],
					self::TAXONOMY,
					array( 'slug' => (string) $item['slug'] )
				);
				if ( is_wp_error( $res ) || ! isset( $res['term_id'] ) ) {
					continue;
				}
				$term_id = (int) $res['term_id'];
				++$created;
			} else {
				$term_id = (int) $existing->term_id;
			}

			if ( '' === (string) get_term_meta( $term_id, self::META_COLOR, true ) ) {
				update_term_meta( $term_id, self::META_COLOR, (string) $item['color'] );
			}
			if ( '' === (string) get_term_meta( $term_id, self::META_ICON, true ) ) {
				update_term_meta( $term_id, self::META_ICON, (string) $item['icon'] );
			}
			if ( '' === (string) get_term_meta( $term_id, self::META_ALIASES, true ) ) {
				update_term_meta( $term_id, self::META_ALIASES, (string) $item['aliases'] );
			}
			if ( '' === (string) get_term_meta( $term_id, self::META_SEARCH_URL, true ) ) {
				update_term_meta( $term_id, self::META_SEARCH_URL, (string) $item['search_url'] );
			}
			if ( '' === (string) get_term_meta( $term_id, self::META_SORT_ORDER, true ) ) {
				update_term_meta( $term_id, self::META_SORT_ORDER, (int) $item['sort_order'] );
			}
		}

		// Migrate any user-added custom providers from legacy `mds_rs_providers` option.
		$legacy = get_option( 'mds_rs_providers', array() );
		if ( is_array( $legacy ) ) {
			$order = 200;
			foreach ( $legacy as $row ) {
				if ( ! is_array( $row ) || empty( $row['name'] ) ) {
					continue;
				}
				$name = sanitize_text_field( (string) $row['name'] );
				$slug = sanitize_title( $name );
				if ( '' === $slug || get_term_by( 'slug', $slug, self::TAXONOMY ) instanceof \WP_Term ) {
					continue;
				}
				$res = wp_insert_term( $name, self::TAXONOMY, array( 'slug' => $slug ) );
				if ( ! is_wp_error( $res ) && isset( $res['term_id'] ) ) {
					$tid         = (int) $res['term_id'];
					$clean_color = sanitize_hex_color( (string) ( $row['color'] ?? '' ) );
					update_term_meta( $tid, self::META_COLOR, $clean_color ? $clean_color : '#333333' );
					update_term_meta( $tid, self::META_ICON, sanitize_text_field( (string) ( $row['icon'] ?? 'fas fa-music' ) ) );
					update_term_meta( $tid, self::META_ALIASES, $slug );
					update_term_meta( $tid, self::META_SORT_ORDER, $order );
					$order += 10;
					++$created;
				}
			}
		}

		return $created;
	}

	/**
	 * Syncs provider edits from Settings -> Block Defaults back into `streaming_provider`
	 * taxonomy terms so Settings and Attributes never drift out of sync.
	 *
	 * @param array<int, array<string, mixed>> $providers Submitted provider rows.
	 * @return void
	 */
	public static function sync_from_settings_providers( array $providers ): void {
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			return;
		}
		$order = 10;
		foreach ( $providers as $row ) {
			if ( ! is_array( $row ) || empty( $row['name'] ) ) {
				continue;
			}
			$name = sanitize_text_field( (string) $row['name'] );
			$slug = sanitize_title( $name );
			if ( '' === $slug ) {
				continue;
			}
			$existing = get_term_by( 'slug', $slug, self::TAXONOMY );
			if ( ! $existing instanceof \WP_Term ) {
				$existing = get_term_by( 'name', $name, self::TAXONOMY );
			}
			if ( $existing instanceof \WP_Term ) {
				$tid = (int) $existing->term_id;
			} else {
				$res = wp_insert_term( $name, self::TAXONOMY, array( 'slug' => $slug ) );
				if ( is_wp_error( $res ) || ! isset( $res['term_id'] ) ) {
					continue;
				}
				$tid = (int) $res['term_id'];
			}
			$color = sanitize_hex_color( (string) ( $row['color'] ?? '' ) );
			if ( $color ) {
				update_term_meta( $tid, self::META_COLOR, $color );
			}
			$icon = sanitize_text_field( (string) ( $row['icon'] ?? '' ) );
			if ( '' !== $icon ) {
				update_term_meta( $tid, self::META_ICON, $icon );
			}
			update_term_meta( $tid, self::META_SORT_ORDER, $order );
			$order += 10;
		}
	}

	/**
	 * Returns all configured streaming providers ordered by `sort_order`, then name.
	 * Compatible with `Providers::defaults()` consumers (`name`, `icon`, `color`) plus
	 * `slug`, `aliases`, `search_url`, `sort_order`, and `term_id`.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function get_all(): array {
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			return self::default_providers();
		}
		$terms = get_terms(
			array(
				'taxonomy'   => self::TAXONOMY,
				'hide_empty' => false,
			)
		);
		if ( is_wp_error( $terms ) || empty( $terms ) ) {
			return self::default_providers();
		}

		$list = array();
		foreach ( $terms as $term ) {
			if ( ! $term instanceof \WP_Term ) {
				continue;
			}
			$aliases_raw = (string) get_term_meta( $term->term_id, self::META_ALIASES, true );
			$aliases     = array_values(
				array_filter(
					array_map( 'trim', explode( ',', $aliases_raw ) )
				)
			);
			$icon_meta  = (string) get_term_meta( $term->term_id, self::META_ICON, true );
			$color_meta = (string) get_term_meta( $term->term_id, self::META_COLOR, true );
			$order_meta = (int) get_term_meta( $term->term_id, self::META_SORT_ORDER, true );
			$list[]     = array(
				'term_id'    => (int) $term->term_id,
				'slug'       => (string) $term->slug,
				'name'       => (string) $term->name,
				'icon'       => '' !== $icon_meta ? $icon_meta : 'fas fa-music',
				'color'      => '' !== $color_meta ? $color_meta : '#333333',
				'aliases'    => $aliases,
				'search_url' => (string) get_term_meta( $term->term_id, self::META_SEARCH_URL, true ),
				'sort_order' => $order_meta > 0 ? $order_meta : 100,
			);
		}

		usort(
			$list,
			static function ( array $a, array $b ): int {
				$cmp = (int) $a['sort_order'] <=> (int) $b['sort_order'];
				return 0 !== $cmp ? $cmp : strcasecmp( (string) $a['name'], (string) $b['name'] );
			}
		);

		return $list;
	}

	/**
	 * Expands a provider's search URL template using `{artist}`, `{title}`, `{album}`, `{isrc}`, `{query}`.
	 *
	 * @param string               $template Search URL template.
	 * @param array<string,string> $vars     Replacement variables.
	 * @return string Expanded URL or empty string.
	 */
	public static function build_search_url( string $template, array $vars ): string {
		$template = trim( $template );
		if ( '' === $template ) {
			return '';
		}
		$artist = trim( (string) ( $vars['artist'] ?? '' ) );
		$title  = trim( (string) ( $vars['title'] ?? '' ) );
		$album  = trim( (string) ( $vars['album'] ?? $title ) );
		$isrc   = trim( (string) ( $vars['isrc'] ?? '' ) );
		$query  = trim( $artist . ' ' . $title );

		$replacements = array(
			'{artist}' => rawurlencode( $artist ),
			'{title}'  => rawurlencode( $title ),
			'{album}'  => rawurlencode( $album ),
			'{isrc}'   => rawurlencode( $isrc ),
			'{query}'  => rawurlencode( $query ),
		);
		return esc_url_raw( strtr( $template, $replacements ) );
	}

	/**
	 * Renders custom term meta fields on the Add New Streaming Provider form.
	 *
	 * @return void
	 */
	public static function render_add_fields(): void {
		?>
		<div class="form-field">
			<label for="mds_sp_color"><?php esc_html_e( 'Brand Color (Hex)', 'mds-release-studio' ); ?></label>
			<input type="color" id="mds_sp_color" name="mds_sp_color" value="#1DB954" />
		</div>
		<div class="form-field">
			<label for="mds_sp_icon"><?php esc_html_e( 'Font Awesome Icon Class', 'mds-release-studio' ); ?></label>
			<input type="text" id="mds_sp_icon" name="mds_sp_icon" value="" placeholder="fab fa-spotify" />
			<p class="description"><?php esc_html_e( 'Example: fab fa-spotify, fab fa-apple, fab fa-bandcamp, fas fa-music', 'mds-release-studio' ); ?></p>
		</div>
		<div class="form-field">
			<label for="mds_sp_aliases"><?php esc_html_e( 'Aliases & URL Hostnames', 'mds-release-studio' ); ?></label>
			<input type="text" id="mds_sp_aliases" name="mds_sp_aliases" value="" placeholder="spotify, open.spotify.com, spotify.link" />
			<p class="description"><?php esc_html_e( 'Comma-separated slugs or hostnames for URL auto-detection and imports.', 'mds-release-studio' ); ?></p>
		</div>
		<div class="form-field">
			<label for="mds_sp_search_url"><?php esc_html_e( 'Search URL Template', 'mds-release-studio' ); ?></label>
			<input type="text" id="mds_sp_search_url" name="mds_sp_search_url" value="" placeholder="https://open.spotify.com/search/{artist}%20{title}" />
			<p class="description"><?php esc_html_e( 'Supported placeholders: {artist}, {title}, {album}, {isrc}, {query}. Used as default until overwritten by Lookup.', 'mds-release-studio' ); ?></p>
		</div>
		<div class="form-field">
			<label for="mds_sp_sort_order"><?php esc_html_e( 'Display Order', 'mds-release-studio' ); ?></label>
			<input type="number" id="mds_sp_sort_order" name="mds_sp_sort_order" value="100" min="0" step="10" />
		</div>
		<?php
	}

	/**
	 * Renders custom term meta fields on the Edit Streaming Provider screen.
	 *
	 * @param \WP_Term $term     Term object.
	 * @param string   $taxonomy Taxonomy slug.
	 * @return void
	 */
	public static function render_edit_fields( \WP_Term $term, string $taxonomy ): void {
		unset( $taxonomy );
		$color_raw  = (string) get_term_meta( $term->term_id, self::META_COLOR, true );
		$color      = '' !== $color_raw ? $color_raw : '#333333';
		$icon       = (string) get_term_meta( $term->term_id, self::META_ICON, true );
		$aliases    = (string) get_term_meta( $term->term_id, self::META_ALIASES, true );
		$search_url = (string) get_term_meta( $term->term_id, self::META_SEARCH_URL, true );
		$order_raw  = (int) get_term_meta( $term->term_id, self::META_SORT_ORDER, true );
		$sort_order = $order_raw > 0 ? $order_raw : 100;
		?>
		<tr class="form-field">
			<th scope="row"><label for="mds_sp_color"><?php esc_html_e( 'Brand Color (Hex)', 'mds-release-studio' ); ?></label></th>
			<td><input type="color" id="mds_sp_color" name="mds_sp_color" value="<?php echo esc_attr( $color ); ?>" /> <code><?php echo esc_html( $color ); ?></code></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_sp_icon"><?php esc_html_e( 'Font Awesome Icon Class', 'mds-release-studio' ); ?></label></th>
			<td><input type="text" id="mds_sp_icon" name="mds_sp_icon" value="<?php echo esc_attr( $icon ); ?>" class="regular-text code" /></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_sp_aliases"><?php esc_html_e( 'Aliases & URL Hostnames', 'mds-release-studio' ); ?></label></th>
			<td><input type="text" id="mds_sp_aliases" name="mds_sp_aliases" value="<?php echo esc_attr( $aliases ); ?>" class="large-text" /></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_sp_search_url"><?php esc_html_e( 'Search URL Template', 'mds-release-studio' ); ?></label></th>
			<td>
				<input type="text" id="mds_sp_search_url" name="mds_sp_search_url" value="<?php echo esc_attr( $search_url ); ?>" class="large-text code" />
				<p class="description"><?php esc_html_e( 'Placeholders: {artist}, {title}, {album}, {isrc}, {query}.', 'mds-release-studio' ); ?></p>
			</td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_sp_sort_order"><?php esc_html_e( 'Display Order', 'mds-release-studio' ); ?></label></th>
			<td><input type="number" id="mds_sp_sort_order" name="mds_sp_sort_order" value="<?php echo esc_attr( (string) $sort_order ); ?>" min="0" step="10" class="small-text" /></td>
		</tr>
		<?php
	}

	/**
	 * Saves custom term meta for a Streaming Provider term.
	 *
	 * @param int $term_id Term ID.
	 * @return void
	 */
	public static function save_term_meta( int $term_id ): void {
		if ( ! current_user_can( 'manage_categories' ) ) {
			return;
		}
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- WordPress verifies taxonomy add/edit nonces before firing created_/edited_ hooks.
		if ( isset( $_POST['mds_sp_color'] ) ) {
			$color = sanitize_hex_color( (string) wp_unslash( $_POST['mds_sp_color'] ) );
			update_term_meta( $term_id, self::META_COLOR, $color ? $color : '#333333' );
		}
		if ( isset( $_POST['mds_sp_icon'] ) ) {
			update_term_meta( $term_id, self::META_ICON, sanitize_text_field( (string) wp_unslash( $_POST['mds_sp_icon'] ) ) );
		}
		if ( isset( $_POST['mds_sp_aliases'] ) ) {
			update_term_meta( $term_id, self::META_ALIASES, sanitize_text_field( (string) wp_unslash( $_POST['mds_sp_aliases'] ) ) );
		}
		if ( isset( $_POST['mds_sp_search_url'] ) ) {
			$raw_tpl = trim( sanitize_text_field( (string) wp_unslash( $_POST['mds_sp_search_url'] ) ) );
			update_term_meta( $term_id, self::META_SEARCH_URL, $raw_tpl );
		}
		if ( isset( $_POST['mds_sp_sort_order'] ) ) {
			update_term_meta( $term_id, self::META_SORT_ORDER, max( 0, absint( wp_unslash( $_POST['mds_sp_sort_order'] ) ) ) );
		}
		// phpcs:enable WordPress.Security.NonceVerification.Missing
	}

	/**
	 * Custom list-table columns for Streaming Providers.
	 *
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string>
	 */
	public static function filter_columns( array $columns ): array {
		return array(
			'cb'             => $columns['cb'] ?? '<input type="checkbox" />',
			'name'           => __( 'Provider', 'mds-release-studio' ),
			'mds_sp_brand'   => __( 'Color & Icon', 'mds-release-studio' ),
			'mds_sp_aliases' => __( 'Aliases', 'mds-release-studio' ),
			'mds_sp_search'  => __( 'Search Template', 'mds-release-studio' ),
			'mds_sp_order'   => __( 'Order', 'mds-release-studio' ),
		);
	}

	/**
	 * Renders custom column values for Streaming Providers.
	 *
	 * @param string $content     Default content.
	 * @param string $column_name Column key.
	 * @param int    $term_id     Term ID.
	 * @return string
	 */
	public static function render_column( string $content, string $column_name, int $term_id ): string {
		switch ( $column_name ) {
			case 'mds_sp_brand':
				$color_raw = (string) get_term_meta( $term_id, self::META_COLOR, true );
				$color     = '' !== $color_raw ? $color_raw : '#333333';
				$icon      = (string) get_term_meta( $term_id, self::META_ICON, true );
				return '<span style="display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:middle;margin-right:6px;background:' . esc_attr( $color ) . ';"></span><code>' . esc_html( '' !== $icon ? $icon : $color ) . '</code>';
			case 'mds_sp_aliases':
				$aliases = (string) get_term_meta( $term_id, self::META_ALIASES, true );
				return '' !== $aliases ? esc_html( $aliases ) : '&mdash;';
			case 'mds_sp_search':
				$tpl = (string) get_term_meta( $term_id, self::META_SEARCH_URL, true );
				return '' !== $tpl ? '<code style="font-size:11px;">' . esc_html( $tpl ) . '</code>' : '&mdash;';
			case 'mds_sp_order':
				$ord = (int) get_term_meta( $term_id, self::META_SORT_ORDER, true );
				return esc_html( (string) ( $ord > 0 ? $ord : 100 ) );
		}
		return $content;
	}
}
