<?php
/**
 * Admin-only Royalty Societies (PRO / CMO) taxonomy (`royalty_society`) seeded with
 * global Performing Rights Organizations and Collective Management Organizations.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     3.6.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages the `royalty_society` taxonomy, default seeding, term meta, and Artist/Label sync.
 *
 * @since 3.6.0
 */
final class RoyaltySocietyTaxonomy {

	public const TAXONOMY       = 'royalty_society';
	public const SEEDED_OPTION  = 'mds_rs_royalty_societies_seeded_v1';
	public const META_CODE      = '_mds_rsoc_code';
	public const META_TERRITORY = '_mds_rsoc_territory';
	public const META_TYPE      = '_mds_rsoc_type';
	public const META_PORTAL    = '_mds_rsoc_portal_url';
	public const META_CLAIMS    = '_mds_rsoc_claims_url';

	/**
	 * Canonical global list of Performing Rights Organizations and CMOs.
	 *
	 * @return array<int, array<string, string>>
	 */
	public static function default_societies(): array {
		return array(
			array(
				'code'      => 'ASCAP',
				'name'      => 'ASCAP (US)',
				'territory' => 'US',
				'type'      => 'PRO',
				'portal'    => 'https://www.ascap.com/member-access',
				'claims'    => 'https://www.ascap.com/repertory',
			),
			array(
				'code'      => 'BMI',
				'name'      => 'BMI (US)',
				'territory' => 'US',
				'type'      => 'PRO',
				'portal'    => 'https://ols.bmi.com/',
				'claims'    => 'https://repertoire.bmi.com/',
			),
			array(
				'code'      => 'SESAC',
				'name'      => 'SESAC (US)',
				'territory' => 'US',
				'type'      => 'PRO',
				'portal'    => 'https://www.sesac.com/',
				'claims'    => 'https://www.sesac.com/repertory/',
			),
			array(
				'code'      => 'GMR',
				'name'      => 'Global Music Rights — GMR (US)',
				'territory' => 'US',
				'type'      => 'PRO',
				'portal'    => 'https://globalmusicrights.com/',
				'claims'    => 'https://globalmusicrights.com/Catalog',
			),
			array(
				'code'      => 'SOCAN',
				'name'      => 'SOCAN (Canada)',
				'territory' => 'CA',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.socan.com/',
				'claims'    => 'https://www.socan.com/public-repertoire/',
			),
			array(
				'code'      => 'PRS',
				'name'      => 'PRS for Music (UK)',
				'territory' => 'GB',
				'type'      => 'PRO',
				'portal'    => 'https://www.prsformusic.com/',
				'claims'    => 'https://www.prsformusic.com/',
			),
			array(
				'code'      => 'MCPS',
				'name'      => 'MCPS (UK Mechanical)',
				'territory' => 'GB',
				'type'      => 'Mechanical',
				'portal'    => 'https://www.prsformusic.com/',
				'claims'    => 'https://www.prsformusic.com/',
			),
			array(
				'code'      => 'GEMA',
				'name'      => 'GEMA (Germany)',
				'territory' => 'DE',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.gema.de/en/',
				'claims'    => 'https://online.gema.de/werke/',
			),
			array(
				'code'      => 'SACEM',
				'name'      => 'SACEM (France)',
				'territory' => 'FR',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.sacem.fr/en',
				'claims'    => 'https://repertoire.sacem.fr/en',
			),
			array(
				'code'      => 'BUMA/STEMRA',
				'name'      => 'Buma/Stemra (Netherlands)',
				'territory' => 'NL',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://bumastemra.nl/en/',
				'claims'    => 'https://bumastemra.nl/en/',
			),
			array(
				'code'      => 'SGAE',
				'name'      => 'SGAE (Spain)',
				'territory' => 'ES',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.sgae.es/',
				'claims'    => 'https://www.sgae.es/',
			),
			array(
				'code'      => 'SIAE',
				'name'      => 'SIAE (Italy)',
				'territory' => 'IT',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.siae.it/en/',
				'claims'    => 'https://www.siae.it/en/',
			),
			array(
				'code'      => 'STIM',
				'name'      => 'STIM (Sweden)',
				'territory' => 'SE',
				'type'      => 'PRO',
				'portal'    => 'https://www.stim.se/en',
				'claims'    => 'https://www.stim.se/en',
			),
			array(
				'code'      => 'APRA AMCOS',
				'name'      => 'APRA AMCOS (Australia / NZ)',
				'territory' => 'AU',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.apraamcos.com.au/',
				'claims'    => 'https://www.apraamcos.com.au/',
			),
			array(
				'code'      => 'JASRAC',
				'name'      => 'JASRAC (Japan)',
				'territory' => 'JP',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.jasrac.or.jp/ejhp/',
				'claims'    => 'https://www2.jasrac.or.jp/eJwid/',
			),
			array(
				'code'      => 'KOMCA',
				'name'      => 'KOMCA (South Korea)',
				'territory' => 'KR',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.komca.or.kr/foreign2/eng/',
				'claims'    => 'https://www.komca.or.kr/foreign2/eng/',
			),
			array(
				'code'      => 'IMRO',
				'name'      => 'IMRO (Ireland)',
				'territory' => 'IE',
				'type'      => 'PRO',
				'portal'    => 'https://www.imro.ie/',
				'claims'    => 'https://www.imro.ie/',
			),
			array(
				'code'      => 'SABAM',
				'name'      => 'SABAM (Belgium)',
				'territory' => 'BE',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.sabam.be/en',
				'claims'    => 'https://www.sabam.be/en',
			),
			array(
				'code'      => 'SUISA',
				'name'      => 'SUISA (Switzerland)',
				'territory' => 'CH',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.suisa.ch/en/',
				'claims'    => 'https://www.suisa.ch/en/',
			),
			array(
				'code'      => 'AKM',
				'name'      => 'AKM / Austro Mechana (Austria)',
				'territory' => 'AT',
				'type'      => 'Combined PRO/CMO',
				'portal'    => 'https://www.akm.at/en/',
				'claims'    => 'https://www.akm.at/en/',
			),
			array(
				'code'      => 'TONO',
				'name'      => 'TONO (Norway)',
				'territory' => 'NO',
				'type'      => 'PRO',
				'portal'    => 'https://www.tono.no/en/',
				'claims'    => 'https://www.tono.no/en/',
			),
			array(
				'code'      => 'KODA',
				'name'      => 'Koda (Denmark)',
				'territory' => 'DK',
				'type'      => 'PRO',
				'portal'    => 'https://www.koda.dk/eng/',
				'claims'    => 'https://www.koda.dk/eng/',
			),
		);
	}

	/**
	 * Registers hooks for seeding, term meta forms, and admin columns.
	 *
	 * @return void
	 */
	public static function register_hooks(): void {
		add_action( 'init', array( self::class, 'seed_defaults' ), 26 );
		add_action( self::TAXONOMY . '_add_form_fields', array( self::class, 'render_add_fields' ) );
		add_action( self::TAXONOMY . '_edit_form_fields', array( self::class, 'render_edit_fields' ) );
		add_action( 'created_' . self::TAXONOMY, array( self::class, 'save_term_meta' ) );
		add_action( 'edited_' . self::TAXONOMY, array( self::class, 'save_term_meta' ) );
		add_filter( 'manage_edit-' . self::TAXONOMY . '_columns', array( self::class, 'filter_columns' ) );
		add_filter( 'manage_' . self::TAXONOMY . '_custom_column', array( self::class, 'render_column' ), 10, 3 );
	}

	/**
	 * Seeds default Royalty Societies once (idempotent).
	 *
	 * @return void
	 */
	public static function seed_defaults(): void {
		if ( ! taxonomy_exists( self::TAXONOMY ) || get_option( self::SEEDED_OPTION ) ) {
			return;
		}
		foreach ( self::default_societies() as $item ) {
			$existing = term_exists( $item['name'], self::TAXONOMY );
			if ( ! $existing ) {
				$created = wp_insert_term( $item['name'], self::TAXONOMY );
				$term_id = ! is_wp_error( $created ) ? (int) ( $created['term_id'] ?? 0 ) : 0;
			} else {
				$term_id = is_array( $existing ) ? (int) ( $existing['term_id'] ?? 0 ) : (int) $existing;
			}
			if ( $term_id > 0 ) {
				update_term_meta( $term_id, self::META_CODE, sanitize_text_field( $item['code'] ) );
				update_term_meta( $term_id, self::META_TERRITORY, sanitize_text_field( $item['territory'] ) );
				update_term_meta( $term_id, self::META_TYPE, sanitize_text_field( $item['type'] ) );
				update_term_meta( $term_id, self::META_PORTAL, esc_url_raw( $item['portal'] ) );
				update_term_meta( $term_id, self::META_CLAIMS, esc_url_raw( $item['claims'] ) );
			}
		}
		update_option( self::SEEDED_OPTION, '1', false );
	}

	/**
	 * Returns all Royalty Societies formatted for Artist/Label dropdowns.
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
			$name  = html_entity_decode( (string) $term->name, ENT_QUOTES | ENT_HTML5, 'UTF-8' );
			$code  = (string) get_term_meta( $term->term_id, self::META_CODE, true );
			$out[] = array(
				'id'         => (int) $term->term_id,
				'code'       => '' !== $code ? $code : $name,
				'name'       => $name,
				'territory'  => (string) get_term_meta( $term->term_id, self::META_TERRITORY, true ),
				'type'       => (string) get_term_meta( $term->term_id, self::META_TYPE, true ),
				'portal_url' => (string) get_term_meta( $term->term_id, self::META_PORTAL, true ),
				'claims_url' => (string) get_term_meta( $term->term_id, self::META_CLAIMS, true ),
			);
		}
		return $out;
	}

	/**
	 * Syncs an Artist or Label's PRO/CMO post meta and `royalty_society` taxonomy term.
	 *
	 * @param int    $post_id      Artist or Label post ID.
	 * @param string $code_or_name Selected society code or term name.
	 * @param string $meta_key     Post meta key (`_mds_artist_pro` or `_mds_label_default_pro`).
	 * @return void
	 */
	public static function sync_entity_society( int $post_id, string $code_or_name, string $meta_key ): void {
		$clean = trim( sanitize_text_field( $code_or_name ) );
		update_post_meta( $post_id, $meta_key, $clean );
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			return;
		}
		if ( '' === $clean ) {
			wp_set_object_terms( $post_id, array(), self::TAXONOMY, false );
			return;
		}
		$options = self::get_options();
		$term_id = 0;
		foreach ( $options as $opt ) {
			if ( 0 === strcasecmp( (string) $opt['code'], $clean ) || 0 === strcasecmp( (string) $opt['name'], $clean ) ) {
				$term_id = (int) $opt['id'];
				break;
			}
		}
		if ( $term_id > 0 ) {
			wp_set_object_terms( $post_id, array( $term_id ), self::TAXONOMY, false );
		}
	}

	/**
	 * Renders extra fields on Add New Royalty Society.
	 *
	 * @return void
	 */
	public static function render_add_fields(): void {
		wp_nonce_field( 'mds_save_rsoc_meta', 'mds_rsoc_meta_nonce' );
		?>
		<div class="form-field">
			<label for="mds_rsoc_code"><?php esc_html_e( 'Society Code (e.g. ASCAP, BMI, PRS)', 'mds-release-studio' ); ?></label>
			<input type="text" name="mds_rsoc_code" id="mds_rsoc_code" value="" />
		</div>
		<div class="form-field">
			<label for="mds_rsoc_territory"><?php esc_html_e( 'Territory (ISO-2)', 'mds-release-studio' ); ?></label>
			<input type="text" name="mds_rsoc_territory" id="mds_rsoc_territory" value="" placeholder="US" />
		</div>
		<div class="form-field">
			<label for="mds_rsoc_type"><?php esc_html_e( 'Society Type', 'mds-release-studio' ); ?></label>
			<select name="mds_rsoc_type" id="mds_rsoc_type">
				<option value="PRO">PRO</option>
				<option value="Combined PRO/CMO">Combined PRO/CMO</option>
				<option value="Mechanical">Mechanical</option>
				<option value="Neighboring">Neighboring</option>
			</select>
		</div>
		<div class="form-field">
			<label for="mds_rsoc_portal_url"><?php esc_html_e( 'Member Portal URL', 'mds-release-studio' ); ?></label>
			<input type="url" name="mds_rsoc_portal_url" id="mds_rsoc_portal_url" value="" />
		</div>
		<div class="form-field">
			<label for="mds_rsoc_claims_url"><?php esc_html_e( 'Repertoire / Claims URL', 'mds-release-studio' ); ?></label>
			<input type="url" name="mds_rsoc_claims_url" id="mds_rsoc_claims_url" value="" />
		</div>
		<?php
	}

	/**
	 * Renders extra fields on Edit Royalty Society.
	 *
	 * @param \WP_Term $term Term being edited.
	 * @return void
	 */
	public static function render_edit_fields( \WP_Term $term ): void {
		$code      = (string) get_term_meta( $term->term_id, self::META_CODE, true );
		$territory = (string) get_term_meta( $term->term_id, self::META_TERRITORY, true );
		$type      = (string) get_term_meta( $term->term_id, self::META_TYPE, true );
		$portal    = (string) get_term_meta( $term->term_id, self::META_PORTAL, true );
		$claims    = (string) get_term_meta( $term->term_id, self::META_CLAIMS, true );
		wp_nonce_field( 'mds_save_rsoc_meta', 'mds_rsoc_meta_nonce' );
		?>
		<tr class="form-field">
			<th scope="row"><label for="mds_rsoc_code"><?php esc_html_e( 'Society Code', 'mds-release-studio' ); ?></label></th>
			<td><input type="text" name="mds_rsoc_code" id="mds_rsoc_code" value="<?php echo esc_attr( $code ); ?>" class="regular-text" /></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_rsoc_territory"><?php esc_html_e( 'Territory (ISO-2)', 'mds-release-studio' ); ?></label></th>
			<td><input type="text" name="mds_rsoc_territory" id="mds_rsoc_territory" value="<?php echo esc_attr( $territory ); ?>" class="small-text" /></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_rsoc_type"><?php esc_html_e( 'Society Type', 'mds-release-studio' ); ?></label></th>
			<td>
				<select name="mds_rsoc_type" id="mds_rsoc_type">
					<?php foreach ( array( 'PRO', 'Combined PRO/CMO', 'Mechanical', 'Neighboring' ) as $opt ) : ?>
						<option value="<?php echo esc_attr( $opt ); ?>" <?php selected( $type, $opt ); ?>><?php echo esc_html( $opt ); ?></option>
					<?php endforeach; ?>
				</select>
			</td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_rsoc_portal_url"><?php esc_html_e( 'Member Portal URL', 'mds-release-studio' ); ?></label></th>
			<td><input type="url" name="mds_rsoc_portal_url" id="mds_rsoc_portal_url" value="<?php echo esc_attr( $portal ); ?>" class="regular-text" /></td>
		</tr>
		<tr class="form-field">
			<th scope="row"><label for="mds_rsoc_claims_url"><?php esc_html_e( 'Repertoire / Claims URL', 'mds-release-studio' ); ?></label></th>
			<td><input type="url" name="mds_rsoc_claims_url" id="mds_rsoc_claims_url" value="<?php echo esc_attr( $claims ); ?>" class="regular-text" /></td>
		</tr>
		<?php
	}

	/**
	 * Saves Royalty Society term metadata.
	 *
	 * @param int $term_id Term ID.
	 * @return void
	 */
	public static function save_term_meta( int $term_id ): void {
		if ( ! isset( $_POST['mds_rsoc_meta_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['mds_rsoc_meta_nonce'] ) ), 'mds_save_rsoc_meta' ) ) {
			return;
		}
		if ( ! current_user_can( 'manage_categories' ) ) {
			return;
		}
		update_term_meta( $term_id, self::META_CODE, sanitize_text_field( (string) wp_unslash( $_POST['mds_rsoc_code'] ?? '' ) ) );
		update_term_meta( $term_id, self::META_TERRITORY, strtoupper( sanitize_text_field( (string) wp_unslash( $_POST['mds_rsoc_territory'] ?? '' ) ) ) );
		update_term_meta( $term_id, self::META_TYPE, sanitize_text_field( (string) wp_unslash( $_POST['mds_rsoc_type'] ?? 'PRO' ) ) );
		update_term_meta( $term_id, self::META_PORTAL, esc_url_raw( (string) wp_unslash( $_POST['mds_rsoc_portal_url'] ?? '' ) ) );
		update_term_meta( $term_id, self::META_CLAIMS, esc_url_raw( (string) wp_unslash( $_POST['mds_rsoc_claims_url'] ?? '' ) ) );
	}

	/**
	 * Adds Code, Territory, and Type columns to the Royalty Societies list table.
	 *
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string>
	 */
	public static function filter_columns( array $columns ): array {
		$columns['mds_rsoc_code']      = __( 'Code', 'mds-release-studio' );
		$columns['mds_rsoc_territory'] = __( 'Territory', 'mds-release-studio' );
		$columns['mds_rsoc_type']      = __( 'Type', 'mds-release-studio' );
		return $columns;
	}

	/**
	 * Renders custom Royalty Society columns.
	 *
	 * @param string $content     Default cell content.
	 * @param string $column_name Column key.
	 * @param int    $term_id     Term ID.
	 * @return string
	 */
	public static function render_column( string $content, string $column_name, int $term_id ): string {
		if ( 'mds_rsoc_code' === $column_name ) {
			$code = (string) get_term_meta( $term_id, self::META_CODE, true );
			return '' !== $code ? '<code>' . esc_html( $code ) . '</code>' : '—';
		}
		if ( 'mds_rsoc_territory' === $column_name ) {
			$terr = (string) get_term_meta( $term_id, self::META_TERRITORY, true );
			return '' !== $terr ? esc_html( $terr ) : '—';
		}
		if ( 'mds_rsoc_type' === $column_name ) {
			$type = (string) get_term_meta( $term_id, self::META_TYPE, true );
			return '' !== $type ? esc_html( $type ) : '—';
		}
		return $content;
	}
}
