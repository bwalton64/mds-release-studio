<?php
/**
 * Hierarchical admin-only Split Roles taxonomy (`split_role`) under Attributes,
 * providing editable, documented CWR/DDEX roles for Composition & Publishing Splits
 * and Master Recording Splits.
 *
 * @package   MDS\ReleaseStudio
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     3.9.0
 */

declare(strict_types=1);

namespace MDS\ReleaseStudio\Core;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages the hierarchical `split_role` taxonomy, idempotent default seeding with
 * documented industry acronyms, term meta (`code`, `scope`), and admin columns.
 *
 * @since 3.9.0
 */
final class SplitRoleTaxonomy {

	public const TAXONOMY       = 'split_role';
	public const SEEDED_OPTION  = 'mds_rs_split_roles_seeded_v1';
	public const META_CODE      = '_mds_sr_code';
	public const META_SCOPE     = '_mds_sr_scope';
	public const META_IS_GROUP  = '_mds_sr_is_group';

	/**
	 * Parent group definitions.
	 *
	 * @return array<string, array<string, string>>
	 */
	public static function groups(): array {
		return array(
			'composition' => array(
				'slug'        => 'group-composition',
				'name'        => __( 'Composition & Publishing Roles', 'mds-release-studio' ),
				'description' => __( 'CISAC / CWR 2.1 roles for songwriters, composers, lyricists, and music publishers.', 'mds-release-studio' ),
			),
			'master'      => array(
				'slug'        => 'group-master',
				'name'        => __( 'Master Recording Roles', 'mds-release-studio' ),
				'description' => __( 'Sound recording ownership and contributor roles for SoundExchange, labels, artists, and producers.', 'mds-release-studio' ),
			),
		);
	}

	/**
	 * Seeded split roles with documented acronyms and plain-English descriptions.
	 *
	 * @return array<int, array<string, string>>
	 */
	public static function default_roles(): array {
		return array(
			// Composition & Publishing (CWR 2.1 / CISAC acronyms documented).
			array(
				'scope'       => 'composition',
				'slug'        => 'ca-composer-author',
				'code'        => 'CA',
				'name'        => 'CA — Composer & Author (Music + Lyrics)',
				'description' => 'CWR code CA: Wrote both the melody/music and the lyrics (most common for solo songwriters).',
			),
			array(
				'scope'       => 'composition',
				'slug'        => 'c-composer',
				'code'        => 'C',
				'name'        => 'C — Composer (Music Only)',
				'description' => 'CWR code C: Created the musical composition, melody, or instrumental arrangement without writing lyrics.',
			),
			array(
				'scope'       => 'composition',
				'slug'        => 'a-author-lyricist',
				'code'        => 'A',
				'name'        => 'A — Author / Lyricist (Lyrics Only)',
				'description' => 'CWR code A: Wrote the lyrics/words to the song without composing the music.',
			),
			array(
				'scope'       => 'composition',
				'slug'        => 'e-original-publisher',
				'code'        => 'E',
				'name'        => 'E — Original Publisher',
				'description' => 'CWR code E (Editeur): Primary music publishing company administering the composition share (typically 50% of total song).',
			),
			array(
				'scope'       => 'composition',
				'slug'        => 'se-sub-publisher',
				'code'        => 'SE',
				'name'        => 'SE — Sub-Publisher',
				'description' => 'CWR code SE: Foreign or territorial publisher administering rights outside the original territory.',
			),
			array(
				'scope'       => 'composition',
				'slug'        => 'am-administrator',
				'code'        => 'AM',
				'name'        => 'AM — Publishing Administrator',
				'description' => 'CWR code AM: Administers registration and royalty collection without holding underlying copyright ownership.',
			),
			array(
				'scope'       => 'composition',
				'slug'        => 'ar-arranger',
				'code'        => 'AR',
				'name'        => 'AR — Arranger',
				'description' => 'CWR code AR: Arranged an existing musical work (e.g., orchestral, choral, or public-domain arrangement).',
			),
			array(
				'scope'       => 'composition',
				'slug'        => 'ad-adapter',
				'code'        => 'AD',
				'name'        => 'AD — Adapter / Translator',
				'description' => 'CWR code AD: Adapted or translated existing lyrics into another language or version.',
			),

			// Master Recording Roles.
			array(
				'scope'       => 'master',
				'slug'        => 'primary-artist',
				'code'        => 'ARTIST',
				'name'        => 'Primary Artist',
				'description' => 'Main performing artist credited on the master sound recording (eligible for SoundExchange featured artist share).',
			),
			array(
				'scope'       => 'master',
				'slug'        => 'record-label',
				'code'        => 'LABEL',
				'name'        => 'Record Label (Master Owner)',
				'description' => 'Label or entity owning or financing the master sound recording copyright (P-line owner).',
			),
			array(
				'scope'       => 'master',
				'slug'        => 'featured-artist',
				'code'        => 'FEAT',
				'name'        => 'Featured Artist',
				'description' => 'Guest vocalist or instrumentalist prominently featured on the recording.',
			),
			array(
				'scope'       => 'master',
				'slug'        => 'producer',
				'code'        => 'PROD',
				'name'        => 'Producer',
				'description' => 'Record producer receiving master points or Letter of Direction (LOD) royalties.',
			),
			array(
				'scope'       => 'master',
				'slug'        => 'remixer',
				'code'        => 'REMIX',
				'name'        => 'Remixer',
				'description' => 'Created a remix or alternate club/radio master version.',
			),
			array(
				'scope'       => 'master',
				'slug'        => 'mixing-engineer',
				'code'        => 'MIX',
				'name'        => 'Mixing Engineer',
				'description' => 'Audio engineer who mixed the multitrack recording.',
			),
			array(
				'scope'       => 'master',
				'slug'        => 'mastering-engineer',
				'code'        => 'MAST',
				'name'        => 'Mastering Engineer',
				'description' => 'Engineer who performed final stereo/Dolby Atmos mastering.',
			),
			array(
				'scope'       => 'master',
				'slug'        => 'session-musician',
				'code'        => 'SESS',
				'name'        => 'Session Musician / Non-Featured',
				'description' => 'Studio instrumentalist or backing vocalist contributing to the recording.',
			),
		);
	}

	/**
	 * Registers hooks for taxonomy registration, seeding, term meta UI, and columns.
	 *
	 * @return void
	 */
	public static function register_hooks(): void {
		add_action( 'init', array( self::class, 'register_taxonomy' ), 5 );
		add_action( 'admin_init', array( self::class, 'maybe_seed_defaults' ), 26 );
		add_action( self::TAXONOMY . '_add_form_fields', array( self::class, 'render_add_fields' ) );
		add_action( self::TAXONOMY . '_edit_form_fields', array( self::class, 'render_edit_fields' ), 10, 2 );
		add_action( 'created_' . self::TAXONOMY, array( self::class, 'save_term_meta' ) );
		add_action( 'edited_' . self::TAXONOMY, array( self::class, 'save_term_meta' ) );
		add_filter( 'manage_edit-' . self::TAXONOMY . '_columns', array( self::class, 'filter_columns' ) );
		add_filter( 'manage_' . self::TAXONOMY . '_custom_column', array( self::class, 'render_column' ), 10, 3 );
	}

	/**
	 * Registers the hierarchical admin-only `split_role` taxonomy.
	 *
	 * @return void
	 */
	public static function register_taxonomy(): void {
		register_taxonomy(
			self::TAXONOMY,
			array( 'track' ),
			array(
				'labels'             => array(
					'name'              => __( 'Split Roles', 'mds-release-studio' ),
					'singular_name'     => __( 'Split Role', 'mds-release-studio' ),
					'menu_name'         => __( 'Split Roles', 'mds-release-studio' ),
					'parent_item'       => __( 'Split Category', 'mds-release-studio' ),
					'parent_item_colon' => __( 'Split Category:', 'mds-release-studio' ),
					'add_new_item'      => __( 'Add New Split Role', 'mds-release-studio' ),
					'edit_item'         => __( 'Edit Split Role', 'mds-release-studio' ),
					'search_items'      => __( 'Search Split Roles', 'mds-release-studio' ),
				),
				'public'             => false,
				'publicly_queryable' => false,
				'show_ui'            => true,
				'show_in_menu'       => false,
				'show_in_nav_menus'  => false,
				'show_in_rest'       => false,
				'show_admin_column'  => false,
				'hierarchical'       => true,
				'meta_box_cb'        => false,
				'rewrite'            => false,
			)
		);
	}

	/**
	 * One-time idempotent seeding of Split Role parent categories and documented roles.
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
	 * Seeds all split role groups and roles idempotently.
	 *
	 * @return int Number of terms created.
	 */
	public static function seed_defaults(): int {
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			return 0;
		}
		$created   = 0;
		$group_ids = array();

		foreach ( self::groups() as $scope => $g ) {
			$existing = get_term_by( 'slug', $g['slug'], self::TAXONOMY );
			if ( ! $existing instanceof \WP_Term ) {
				$res = wp_insert_term(
					$g['name'],
					self::TAXONOMY,
					array(
						'slug'        => $g['slug'],
						'description' => $g['description'],
					)
				);
				if ( is_wp_error( $res ) || ! isset( $res['term_id'] ) ) {
					continue;
				}
				$tid = (int) $res['term_id'];
				++$created;
			} else {
				$tid = (int) $existing->term_id;
			}
			update_term_meta( $tid, self::META_IS_GROUP, '1' );
			update_term_meta( $tid, self::META_SCOPE, $scope );
			$group_ids[ $scope ] = $tid;
		}

		foreach ( self::default_roles() as $role ) {
			$parent_id = (int) ( $group_ids[ $role['scope'] ] ?? 0 );
			$existing  = get_term_by( 'slug', $role['slug'], self::TAXONOMY );
			if ( ! $existing instanceof \WP_Term ) {
				$res = wp_insert_term(
					$role['name'],
					self::TAXONOMY,
					array(
						'slug'        => $role['slug'],
						'parent'      => $parent_id,
						'description' => $role['description'],
					)
				);
				if ( is_wp_error( $res ) || ! isset( $res['term_id'] ) ) {
					continue;
				}
				$tid = (int) $res['term_id'];
				++$created;
			} else {
				$tid = (int) $existing->term_id;
			}
			update_term_meta( $tid, self::META_IS_GROUP, '' );
			update_term_meta( $tid, self::META_SCOPE, $role['scope'] );
			if ( '' === (string) get_term_meta( $tid, self::META_CODE, true ) ) {
				update_term_meta( $tid, self::META_CODE, $role['code'] );
			}
		}

		return $created;
	}

	/**
	 * Returns split roles grouped by scope (`composition` and `master`) for editors.
	 *
	 * @return array{composition:array<int,array<string,string>>,master:array<int,array<string,string>>}
	 */
	public static function get_grouped_roles(): array {
		$out = array(
			'composition' => array(),
			'master'      => array(),
		);
		if ( ! taxonomy_exists( self::TAXONOMY ) ) {
			foreach ( self::default_roles() as $r ) {
				$out[ $r['scope'] ][] = array(
					'code'        => $r['code'],
					'name'        => $r['name'],
					'description' => $r['description'],
				);
			}
			return $out;
		}
		$terms = get_terms(
			array(
				'taxonomy'   => self::TAXONOMY,
				'hide_empty' => false,
			)
		);
		if ( is_wp_error( $terms ) || empty( $terms ) ) {
			foreach ( self::default_roles() as $r ) {
				$out[ $r['scope'] ][] = array(
					'code'        => $r['code'],
					'name'        => $r['name'],
					'description' => $r['description'],
				);
			}
			return $out;
		}

		$scope_by_parent = array();
		foreach ( $terms as $t ) {
			if ( $t instanceof \WP_Term && '1' === (string) get_term_meta( $t->term_id, self::META_IS_GROUP, true ) ) {
				$scope_by_parent[ (int) $t->term_id ] = (string) get_term_meta( $t->term_id, self::META_SCOPE, true );
			}
		}

		foreach ( $terms as $t ) {
			if ( ! $t instanceof \WP_Term ) {
				continue;
			}
			if ( '1' === (string) get_term_meta( $t->term_id, self::META_IS_GROUP, true ) ) {
				continue;
			}
			$scope = (string) get_term_meta( $t->term_id, self::META_SCOPE, true );
			if ( '' === $scope && isset( $scope_by_parent[ (int) $t->parent ] ) ) {
				$scope = $scope_by_parent[ (int) $t->parent ];
			}
			$scope = 'master' === $scope ? 'master' : 'composition';
			$code  = (string) get_term_meta( $t->term_id, self::META_CODE, true );
			$out[ $scope ][] = array(
				'code'        => '' !== $code ? $code : html_entity_decode( (string) $t->name, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
				'name'        => html_entity_decode( (string) $t->name, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
				'description' => html_entity_decode( (string) $t->description, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
			);
		}
		return $out;
	}

	/**
	 * Renders custom fields on Add New Split Role.
	 *
	 * @return void
	 */
	public static function render_add_fields(): void {
		?>
		<div class="form-field">
			<label for="mds_sr_code"><?php esc_html_e( 'Industry / CWR Code', 'mds-release-studio' ); ?></label>
			<input type="text" id="mds_sr_code" name="mds_sr_code" value="" placeholder="CA, C, A, E, PROD" />
			<p class="description"><?php esc_html_e( 'Short code used in CWR 2.1 / DDEX exports (e.g. CA = Composer & Author, E = Original Publisher).', 'mds-release-studio' ); ?></p>
		</div>
		<?php
	}

	/**
	 * Renders custom fields on Edit Split Role.
	 *
	 * @param \WP_Term $term     Term object.
	 * @param string   $taxonomy Taxonomy slug.
	 * @return void
	 */
	public static function render_edit_fields( \WP_Term $term, string $taxonomy ): void {
		unset( $taxonomy );
		$code = (string) get_term_meta( $term->term_id, self::META_CODE, true );
		?>
		<tr class="form-field">
			<th scope="row"><label for="mds_sr_code"><?php esc_html_e( 'Industry / CWR Code', 'mds-release-studio' ); ?></label></th>
			<td><input type="text" id="mds_sr_code" name="mds_sr_code" value="<?php echo esc_attr( $code ); ?>" class="small-text code" /></td>
		</tr>
		<?php
	}

	/**
	 * Saves custom term meta for a Split Role term.
	 *
	 * @param int $term_id Term ID.
	 * @return void
	 */
	public static function save_term_meta( int $term_id ): void {
		if ( ! current_user_can( 'manage_categories' ) ) {
			return;
		}
		// phpcs:disable WordPress.Security.NonceVerification.Missing -- WP verifies taxonomy nonce before firing hook.
		if ( isset( $_POST['mds_sr_code'] ) ) {
			update_term_meta( $term_id, self::META_CODE, strtoupper( sanitize_text_field( (string) wp_unslash( $_POST['mds_sr_code'] ) ) ) );
		}
		// phpcs:enable WordPress.Security.NonceVerification.Missing
	}

	/**
	 * Custom list-table columns for Split Roles.
	 *
	 * @param array<string, string> $columns Existing columns.
	 * @return array<string, string>
	 */
	public static function filter_columns( array $columns ): array {
		return array(
			'cb'          => $columns['cb'] ?? '<input type="checkbox" />',
			'name'        => __( 'Role / Category', 'mds-release-studio' ),
			'mds_sr_code' => __( 'CWR / Code', 'mds-release-studio' ),
			'description' => __( 'Acronym & Usage Documentation', 'mds-release-studio' ),
		);
	}

	/**
	 * Renders custom column values for Split Roles.
	 *
	 * @param string $content     Default content.
	 * @param string $column_name Column key.
	 * @param int    $term_id     Term ID.
	 * @return string
	 */
	public static function render_column( string $content, string $column_name, int $term_id ): string {
		if ( 'mds_sr_code' === $column_name ) {
			if ( '1' === (string) get_term_meta( $term_id, self::META_IS_GROUP, true ) ) {
				return '<em>' . esc_html__( 'Category', 'mds-release-studio' ) . '</em>';
			}
			$code = (string) get_term_meta( $term_id, self::META_CODE, true );
			return '' !== $code ? '<code>' . esc_html( $code ) . '</code>' : '&mdash;';
		}
		return $content;
	}
}
