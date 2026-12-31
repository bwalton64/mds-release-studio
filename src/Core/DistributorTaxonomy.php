<?php
/**
 * Admin-only Distributors taxonomy (`release_distributor`) with seeded indie & pro
 * distributors and portal/automation metadata.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     3.5.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages the `release_distributor` taxonomy, default seeding, term meta, and Release sync.
 *
 * @since 3.5.0
 */
final class DistributorTaxonomy {

	public const TAXONOMY         = 'release_distributor';
	public const SEEDED_OPTION    = 'mds_rs_distributors_seeded_v1';
	public const META_PORTAL_URL  = '_mds_dist_portal_url';
	public const META_LYRICS_URL  = '_mds_dist_lyrics_url';
	public const META_ISRC_SCRAPE = '_mds_dist_isrc_scrape';
	public const META_DDEX_DPID   = '_mds_dist_ddex_dpid';
	public const META_AUTOMATION  = '_mds_dist_automation_notes';

	/**
	 * Canonical catalog of indie and professional music distributors.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function default_distributors(): array {
		return array(
			array(
				'name'        => 'DistroKid',
				'portal_url'  => 'https://distrokid.com/mymusic/',
				'lyrics_url'  => 'https://distrokid.com/lyrics/',
				'isrc_scrape' => true,
				'ddex_dpid'   => 'PADPIDA2013042401U',
				'notes'       => 'Supports Plain Lyrics autofill and ISRC/UPC scraping via MDS Portal Autofill.',
			),
			array(
				'name'        => 'TuneCore',
				'portal_url'  => 'https://web.tunecore.com/',
				'lyrics_url'  => 'https://web.tunecore.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => 'PADPIDA2009092901U',
				'notes'       => 'Indie aggregator with optional TuneCore Publishing Admin.',
			),
			array(
				'name'        => 'CD Baby',
				'portal_url'  => 'https://members.cdbaby.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => 'PADPIDA2007040502I',
				'notes'       => 'One-time fee indie distributor with optional CDB Boost publishing.',
			),
			array(
				'name'        => 'SoundCloud for Artists',
				'portal_url'  => 'https://artists.soundcloud.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Native SoundCloud distribution & Artist Pro API ecosystem.',
			),
			array(
				'name'        => 'Symphonic Distribution',
				'portal_url'  => 'https://ms.symdistro.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => 'PADPIDA2011051901Y',
				'notes'       => 'Independent & label services distributor with SplitShare.',
			),
			array(
				'name'        => 'AWAL',
				'portal_url'  => 'https://workstation.awal.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => 'PADPIDA2007081601W',
				'notes'       => 'Sony Music selective artist & label services distributor.',
			),
			array(
				'name'        => 'The Orchard',
				'portal_url'  => 'https://workstation.theorchard.com/',
				'lyrics_url'  => 'https://workstation.theorchard.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => 'PADPIDA2006110801B',
				'notes'       => 'Enterprise label & catalog distribution (Sony Music).',
			),
			array(
				'name'        => 'Believe',
				'portal_url'  => 'https://www.believebackstage.com/',
				'lyrics_url'  => 'https://www.believebackstage.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => 'PADPIDA2007052101L',
				'notes'       => 'Global label & artist services distributor.',
			),
			array(
				'name'        => 'UnitedMasters',
				'portal_url'  => 'https://unitedmasters.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Independent artist distribution & brand sync partnerships.',
			),
			array(
				'name'        => 'Amuse',
				'portal_url'  => 'https://artist.amuse.io/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Mobile-first indie distribution & artist advances.',
			),
			array(
				'name'        => 'Ditto Music',
				'portal_url'  => 'https://dashboard.dittomusic.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Independent artist & label distribution.',
			),
			array(
				'name'        => 'LANDR',
				'portal_url'  => 'https://app.landr.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Distribution bundled with mastering and sample tools.',
			),
			array(
				'name'        => 'RouteNote',
				'portal_url'  => 'https://routenote.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Free revenue-share and paid 100% indie distribution.',
			),
			array(
				'name'        => 'Too Lost',
				'portal_url'  => 'https://toolost.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Independent label & artist distribution with publishing admin.',
			),
			array(
				'name'        => 'ONErpm',
				'portal_url'  => 'https://onerpm.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Global distribution, YouTube MCN, and marketing services.',
			),
			array(
				'name'        => 'Stem',
				'portal_url'  => 'https://stem.is/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Distribution with automated royalty split accounting.',
			),
			array(
				'name'        => 'Vydia',
				'portal_url'  => 'https://vydia.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'End-to-end audio/video label supply chain (gamma.).',
			),
			array(
				'name'        => 'FUGA',
				'portal_url'  => 'https://next.fuga.com/',
				'lyrics_url'  => 'https://next.fuga.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => 'PADPIDA2009091401P',
				'notes'       => 'B2B DDEX supply chain & distribution for labels (Downtown).',
			),
			array(
				'name'        => 'Virgin Music / Ingrooves',
				'portal_url'  => 'https://www.virginmusic.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => 'PADPIDA2007040501K',
				'notes'       => 'Universal Music Group global independent label services.',
			),
			array(
				'name'        => 'EMPIRE',
				'portal_url'  => 'https://empiredistribution.com/',
				'lyrics_url'  => 'https://pro.musixmatch.com/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Independent label & distribution partner.',
			),
			array(
				'name'        => 'Independent / Self-Distributed',
				'portal_url'  => '',
				'lyrics_url'  => 'https://lrclib.net/',
				'isrc_scrape' => false,
				'ddex_dpid'   => '',
				'notes'       => 'Direct-to-fan (Bandcamp, WooCommerce, Shopify) or direct DDEX.',
			),
		);
	}

	/**
	 * Registers hooks for seeding, term meta UI, columns, and migration.
	 *
	 * @return void
	 */
	public static function register_hooks(): void {
		add_action( 'init', array( self::class, 'seed_defaults' ), 25 );
		add_action( self::TAXONOMY . '_add_form_fields', array( self::class, 'render_add_fields' ) );
		add_action( self::TAXONOMY . '_edit_form_fields', array( self::class, 'render_edit_fields' ) );
		add_action( 'created_' . self::TAXONOMY, array( self::class, 'save_term_meta' ) );
		add_action( 'edited_' . self::TAXONOMY, array( self::class, 'save_term_meta' ) );
		add_filter( 'manage_edit-' . self::TAXONOMY . '_columns', array( self::class, 'filter_columns' ) );
		add_filter( 'manage_' . self::TAXONOMY . '_custom_column', array( self::class, 'render_column' ), 10, 3 );
	}

	/**
	 * Seeds default distributors once (idempotent).
	 *
	 * @return void
	 */
	public static function seed_defaults(): void {
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			return;
		}
		if ( get_option( self::SEEDED_OPTION ) ) {
			return;
		}

		foreach ( self::default_distributors() as $item ) {
			$existing = term_exists( $item['name'], self::TAXONOMY );
			if ( ! $existing ) {
				$created = wp_insert_term( $item['name'], self::TAXONOMY );
				$term_id = ! is_wp_error( $created ) ? (int) ( $created['term_id'] ?? 0 ) : 0;
			} else {
				$term_id = is_array( $existing ) ? (int) ( $existing['term_id'] ?? 0 ) : (int) $existing;
			}
			if ( $term_id > 0 ) {
				update_term_meta( $term_id, self::META_PORTAL_URL, esc_url_raw( (string) $item['portal_url'] ) );
				update_term_meta( $term_id, self::META_LYRICS_URL, esc_url_raw( (string) $item['lyrics_url'] ) );
				update_term_meta( $term_id, self::META_ISRC_SCRAPE, ! empty( $item['isrc_scrape'] ) ? '1' : '0' );
				update_term_meta( $term_id, self::META_DDEX_DPID, sanitize_text_field( (string) $item['ddex_dpid'] ) );
				update_term_meta( $term_id, self::META_AUTOMATION, sanitize_text_field( (string) $item['notes'] ) );
			}
		}

		update_option( self::SEEDED_OPTION, '1', false );
	}

	/**
	 * Returns all distributors formatted for the Release Editor dropdown and companion tools.
	 *
	 * @return array<int, array<string, mixed>>
	 */
	public static function get_options(): array {
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			return array();
		}
		self::seed_defaults();
		$terms = get_terms(
			array(
				'taxonomy'   => self::TAXONOMY,
				'hide_empty' => false,
				'orderby'    => 'name',
				'order'      => 'ASC',
			)
		);
		if ( is_wp_error( $terms ) || ! is_array( $terms ) ) {
			return array();
		}

		$out = array();
		foreach ( $terms as $term ) {
			if ( ! $term instanceof \WP_Term ) {
				continue;
			}
			$out[] = array(
				'id'          => (int) $term->term_id,
				'slug'        => (string) $term->slug,
				'name'        => html_entity_decode( (string) $term->name, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
				'portal_url'  => (string) get_term_meta( $term->term_id, self::META_PORTAL_URL, true ),
				'lyrics_url'  => (string) get_term_meta( $term->term_id, self::META_LYRICS_URL, true ),
				'isrc_scrape' => '1' === (string) get_term_meta( $term->term_id, self::META_ISRC_SCRAPE, true ),
				'ddex_dpid'   => (string) get_term_meta( $term->term_id, self::META_DDEX_DPID, true ),
				'notes'       => (string) get_term_meta( $term->term_id, self::META_AUTOMATION, true ),
			);
		}
		return $out;
	}

	/**
	 * Syncs a Release's `distributor` post meta and `release_distributor` taxonomy term.
	 *
	 * @param int    $post_id          Release post ID.
	 * @param string $distributor_name Distributor name.
	 * @return void
	 */
	public static function sync_release_distributor( int $post_id, string $distributor_name ): void {
		$clean = trim( sanitize_text_field( $distributor_name ) );
		update_post_meta( $post_id, 'distributor', $clean );
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			return;
		}
		if ( '' === $clean ) {
			wp_set_object_terms( $post_id, array(), self::TAXONOMY, false );
			return;
		}
		$existing = term_exists( $clean, self::TAXONOMY );
		if ( ! $existing ) {
			$created = wp_insert_term( $clean, self::TAXONOMY );
			$term_id = ! is_wp_error( $created ) ? (int) ( $created['term_id'] ?? 0 ) : 0;
		} else {
			$term_id = is_array( $existing ) ? (int) ( $existing['term_id'] ?? 0 ) : (int) $existing;
		}
		if ( $term_id > 0 ) {
			wp_set_object_terms( $post_id, array( $term_id ), self::TAXONOMY, false );
		}
	}

	/**
	 * Renders extra term meta fields on the Add New Distributor screen.
	 *
	 * @return void
	 */
	public static function render_add_fields(): void {
		wp_nonce_field( 'mds_save_distributor_meta', 'mds_distributor_meta_nonce' );
		?>
		<div class="form-field">
			<label for="mds_dist_portal_url"><?php esc_html_e( 'Distributor Portal URL', 'mds-release-studio' ); ?></label>
			<input type="url" name="mds_dist_portal_url" id="mds_dist_portal_url" value="" placeholder="https://..." />
		</div>
		<div class="form-field">
			<label for="mds_dist_lyrics_url"><?php esc_html_e( 'Lyrics Submission URL', 'mds-release-studio' ); ?></label>
			<input type="url" name="mds_dist_lyrics_url" id="mds_dist_lyrics_url" value="" placeholder="https://..." />
		</div>
		<div class="form-field">
			<label for="mds_dist_ddex_dpid"><?php esc_html_e( 'DDEX Party ID (DPID)', 'mds-release-studio' ); ?></label>
			<input type="text" name="mds_dist_ddex_dpid" id="mds_dist_ddex_dpid" value="" placeholder="PADPIDA..." />
		</div>
		<div class="form-field">
			<label>
				<input type="checkbox" name="mds_dist_isrc_scrape" value="1" />
				<?php esc_html_e( 'Supports ISRC / UPC scraping via MDS Portal Autofill extension', 'mds-release-studio' ); ?>
			</label>
		</div>
		<div class="form-field">
			<label for="mds_dist_automation_notes"><?php esc_html_e( 'Automation & Portal Notes', 'mds-release-studio' ); ?></label>
			<textarea name="mds_dist_automation_notes" id="mds_dist_automation_notes" rows="3"></textarea>
		</div>
		<?php
	}

	/**
	 * Renders extra term meta fields on the Edit Distributor screen.
	 *
	 * @param \WP_Term $term Term being edited.
	 * @return void
	 */
	public static function render_edit_fields( \WP_Term $term ): void {
		$portal_url = (string) get_term_meta( $term->term_id, self::META_PORTAL_URL, true );
		$lyrics_url = (string) get_term_meta( $term->term_id, self::META_LYRICS_URL, true );
		$dpid       = (string) get_term_meta( $term->term_id, self::META_DDEX_DPID, true );
		$scrape     = '1' === (string) get_term_meta( $term->term_id, self::META_ISRC_SCRAPE, true );
		$notes      = (string) get_term_meta( $term->term_id, self::META_AUTOMATION, true );
		wp_nonce_field( 'mds_save_distributor_meta', 'mds_distributor_meta_nonce' );
		?>
		<tr class="form-field">
			<th scope="row"><label for="mds_dist_portal_url"><?php esc_html_e( 'Distributor Portal URL', 'mds-release-studio' ); ?></label></th>
			<td><input type="url" name="mds_dist_portal_url" id="mds_dist_portal_url" value="<?php echo esc_attr( $portal_url ); ?>" class="regular-text" /></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_dist_lyrics_url"><?php esc_html_e( 'Lyrics Submission URL', 'mds-release-studio' ); ?></label></th>
			<td><input type="url" name="mds_dist_lyrics_url" id="mds_dist_lyrics_url" value="<?php echo esc_attr( $lyrics_url ); ?>" class="regular-text" /></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_dist_ddex_dpid"><?php esc_html_e( 'DDEX Party ID (DPID)', 'mds-release-studio' ); ?></label></th>
			<td><input type="text" name="mds_dist_ddex_dpid" id="mds_dist_ddex_dpid" value="<?php echo esc_attr( $dpid ); ?>" class="regular-text" /></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><?php esc_html_e( 'Extension ISRC Scrape', 'mds-release-studio' ); ?></th>
			<td>
				<label>
					<input type="checkbox" name="mds_dist_isrc_scrape" value="1" <?php checked( $scrape ); ?> />
					<?php esc_html_e( 'Supports ISRC / UPC scraping via MDS Portal Autofill extension', 'mds-release-studio' ); ?>
				</label>
			</td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_dist_automation_notes"><?php esc_html_e( 'Automation & Portal Notes', 'mds-release-studio' ); ?></label></th>
			<td><textarea name="mds_dist_automation_notes" id="mds_dist_automation_notes" rows="3" class="large-text"><?php echo esc_textarea( $notes ); ?></textarea></td>
		</tr>
		<?php
	}

	/**
	 * Saves distributor term metadata.
	 *
	 * @param int $term_id Term ID.
	 * @return void
	 */
	public static function save_term_meta( int $term_id ): void {
		if ( ! isset( $_POST['mds_distributor_meta_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['mds_distributor_meta_nonce'] ) ), 'mds_save_distributor_meta' ) ) {
			return;
		}
		if ( ! current_user_can( 'manage_categories' ) ) {
			return;
		}
		update_term_meta( $term_id, self::META_PORTAL_URL, esc_url_raw( (string) wp_unslash( $_POST['mds_dist_portal_url'] ?? '' ) ) );
		update_term_meta( $term_id, self::META_LYRICS_URL, esc_url_raw( (string) wp_unslash( $_POST['mds_dist_lyrics_url'] ?? '' ) ) );
		update_term_meta( $term_id, self::META_DDEX_DPID, sanitize_text_field( (string) wp_unslash( $_POST['mds_dist_ddex_dpid'] ?? '' ) ) );
		update_term_meta( $term_id, self::META_ISRC_SCRAPE, ! empty( $_POST['mds_dist_isrc_scrape'] ) ? '1' : '0' );
		update_term_meta( $term_id, self::META_AUTOMATION, sanitize_textarea_field( (string) wp_unslash( $_POST['mds_dist_automation_notes'] ?? '' ) ) );
	}

	/**
	 * Adds Portal and Automation columns to the Distributors taxonomy list table.
	 *
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string>
	 */
	public static function filter_columns( array $columns ): array {
		$columns['mds_dist_portal'] = __( 'Portal', 'mds-release-studio' );
		$columns['mds_dist_dpid']   = __( 'DDEX DPID', 'mds-release-studio' );
		return $columns;
	}

	/**
	 * Renders custom Distributor columns.
	 *
	 * @param string $content     Default cell content.
	 * @param string $column_name Column key.
	 * @param int    $term_id     Term ID.
	 * @return string
	 */
	public static function render_column( string $content, string $column_name, int $term_id ): string {
		if ( 'mds_dist_portal' === $column_name ) {
			$url = (string) get_term_meta( $term_id, self::META_PORTAL_URL, true );
			if ( '' !== $url ) {
				$host = wp_parse_url( $url, PHP_URL_HOST );
				return sprintf( '<a href="%s" target="_blank" rel="noopener noreferrer">%s</a>', esc_url( $url ), esc_html( is_string( $host ) && '' !== $host ? $host : $url ) );
			}
			return '—';
		}
		if ( 'mds_dist_dpid' === $column_name ) {
			$dpid = (string) get_term_meta( $term_id, self::META_DDEX_DPID, true );
			return '' !== $dpid ? '<code>' . esc_html( $dpid ) . '</code>' : '—';
		}
		return $content;
	}
}
