<?php
/**
 * Shared compact header for native WordPress list, edit, and taxonomy screens.
 *
 * @package MDS\AdminUi
 */

declare(strict_types=1);

namespace MDS\AdminUi;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! class_exists( __NAMESPACE__ . '\ClassicScreenHeader', false ) ) {

	/**
	 * Renders a branded header from a registered WordPress parent submenu.
	 */
	final class ClassicScreenHeader {

		/**
		 * Render the compact header.
		 *
		 * Navigation is read directly from the WordPress submenu registry so the
		 * admin menu and header cannot drift.
		 *
		 * The `context` selects the appearance profile. Custom brand assets are
		 * rendered as images, while `fallback_icon_svg` follows PageShell's
		 * `currentColor` treatment for the official SDK mark.
		 *
		 * @param string               $parent_slug Registered WordPress parent menu slug.
		 * @param array<string, mixed> $args        Rendering arguments.
		 * @return void
		 */
		public static function render( string $parent_slug, array $args = array() ): void {
			global $submenu;

			$navigation_scope = sanitize_key( (string) ( $args['navigation_scope'] ?? '' ) );
			$registry_file    = __DIR__ . '/NavigationRegistry.php';
			if ( '' !== $navigation_scope && is_readable( $registry_file ) ) {
				require_once $registry_file;
			}
			$items = '' !== $navigation_scope && class_exists( NavigationRegistry::class )
				? NavigationRegistry::get(
					$navigation_scope,
					(string) ( $args['active_key'] ?? '' )
				)
				: self::menu_items( $parent_slug );
			if ( empty( $items ) ) {
				return;
			}

			$context      = sanitize_key( (string) ( $args['context'] ?? 'backstage' ) );
			$brand_config = apply_filters( 'mds_admin_brand_config', array(), $context );
			$brand_logo   = '';
			foreach ( array( 'compact_icon_url', 'header_logo_url', 'logo_url' ) as $brand_key ) {
				if ( is_array( $brand_config ) && ! empty( $brand_config[ $brand_key ] ) ) {
					$brand_logo = esc_url( (string) $brand_config[ $brand_key ] );
					break;
				}
			}
			$hide_vendor_brand = is_array( $brand_config )
				&& ! empty( $brand_config['hide_mds_branding'] );
			$fallback_icon_svg = '' === $brand_logo && ! $hide_vendor_brand
				? (string) ( $args['fallback_icon_svg'] ?? '' )
				: '';
			$title             = (string) ( $args['title'] ?? '' );
			$version           = (string) ( $args['version'] ?? '' );
			$label             = (string) ( $args['aria_label'] ?? 'Product Navigation' );
			$active_key        = (string) ( $args['active_key'] ?? '' );
			$nav_label         = (string) ( $args['nav_label'] ?? 'Product Sections' );
			$class_name        = sanitize_html_class( (string) ( $args['class_name'] ?? '' ) );
			?>
			<div
				class="mds-ui-classic-screen-header<?php echo '' !== $class_name ? ' ' . esc_attr( $class_name ) : ''; ?>"
				data-mds-ui-context="<?php echo esc_attr( $context ); ?>"
				role="region"
				aria-label="<?php echo esc_attr( $label ); ?>"
			>
				<div class="mds-ui-classic-screen-header__inner">
					<div class="mds-ui-classic-screen-header__brand">
						<?php if ( '' !== $brand_logo ) : ?>
							<img
								src="<?php echo esc_url( $brand_logo ); ?>"
								alt=""
								class="mds-ui-classic-screen-header__logo-img"
								aria-hidden="true"
							/>
						<?php elseif ( '' !== $fallback_icon_svg ) : ?>
							<span
								class="mds-brand-icon mds-ui-classic-screen-header__logo"
								aria-hidden="true"
							>
								<?php echo self::sanitize_icon_svg( $fallback_icon_svg ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Sanitized by sanitize_icon_svg(). ?>
							</span>
						<?php endif; ?>
						<?php if ( '' !== $title ) : ?>
							<strong class="mds-ui-classic-screen-header__title">
								<?php echo esc_html( $title ); ?>
							</strong>
						<?php endif; ?>
						<?php if ( '' !== $version ) : ?>
							<span class="mds-ui-classic-screen-header__version">
								<?php echo esc_html( $version ); ?>
							</span>
						<?php endif; ?>
					</div>
					<nav
						class="mds-ui-classic-screen-header__nav mds-ui-header-navigation"
						aria-label="<?php echo esc_attr( $nav_label ); ?>"
					>
						<?php foreach ( $items as $item ) : ?>
							<?php $is_active = ! empty( $item['active'] ) || (string) ( $item['slug'] ?? '' ) === $active_key; ?>
							<?php if ( 'group' === ( $item['type'] ?? 'item' ) ) : ?>
								<details
									name="mds-header-navigation-<?php echo esc_attr( $navigation_scope ); ?>"
									class="mds-ui-header-navigation__group<?php echo $is_active ? ' is-active' : ''; ?>"
								>
									<summary class="mds-ui-classic-screen-header__link">
										<?php echo esc_html( $item['label'] ); ?>
									</summary>
									<div class="mds-ui-header-navigation__menu">
										<?php foreach ( $item['items'] as $child ) : ?>
											<a
												href="<?php echo esc_url( $child['url'] ); ?>"
												class="mds-ui-header-navigation__item<?php echo ! empty( $child['active'] ) ? ' is-active' : ''; ?>"
												<?php echo ! empty( $child['active'] ) ? 'aria-current="page"' : ''; ?>
											>
												<?php echo esc_html( $child['label'] ); ?>
											</a>
										<?php endforeach; ?>
									</div>
								</details>
							<?php else : ?>
								<a
									href="<?php echo esc_url( $item['url'] ); ?>"
									class="mds-ui-classic-screen-header__link<?php echo $is_active ? ' is-active' : ''; ?>"
									<?php echo $is_active ? 'aria-current="page"' : ''; ?>
								>
									<?php echo esc_html( $item['label'] ); ?>
								</a>
							<?php endif; ?>
						<?php endforeach; ?>
					</nav>
				</div>
			</div>
			<?php
		}

		/**
		 * Sanitize a host-provided monochrome SVG mark.
		 *
		 * @param string $svg Raw SVG markup.
		 * @return string Sanitized SVG markup.
		 */
		private static function sanitize_icon_svg( string $svg ): string {
			$allowed = array(
				'svg'  => array(
					'xmlns'       => true,
					'viewbox'     => true,
					'width'       => true,
					'height'      => true,
					'class'       => true,
					'aria-hidden' => true,
					'focusable'   => true,
					'role'        => true,
				),
				'path' => array(
					'd'               => true,
					'fill'            => true,
					'fill-rule'       => true,
					'stroke'          => true,
					'stroke-linejoin' => true,
					'stroke-width'    => true,
				),
			);

			return wp_kses( $svg, $allowed );
		}

		/**
		 * Return capability-filtered submenu items.
		 *
		 * @param string $parent_slug Registered parent menu slug.
		 * @return array<int, array{label:string,url:string,slug:string}>
		 */
		public static function menu_items( string $parent_slug ): array {
			global $submenu;

			if ( ! isset( $submenu[ $parent_slug ] ) || ! is_array( $submenu[ $parent_slug ] ) ) {
				return array();
			}

			$items = array();
			foreach ( $submenu[ $parent_slug ] as $item ) {
				if ( ! is_array( $item ) || count( $item ) < 3 ) {
					continue;
				}
				$capability = (string) ( $item[1] ?? 'manage_options' );
				$slug       = (string) ( $item[2] ?? '' );
				$label      = wp_strip_all_tags( (string) ( $item[0] ?? '' ) );
				if ( '' === $slug || '' === $label || ! current_user_can( $capability ) ) {
					continue;
				}
				$items[] = array(
					'label' => $label,
					'url'   => self::menu_url( $slug ),
					'slug'  => $slug,
				);
			}

			return $items;
		}

		/**
		 * Resolve a submenu slug into an admin URL.
		 *
		 * @param string $slug Registered submenu slug.
		 * @return string
		 */
		private static function menu_url( string $slug ): string {
			return false !== strpos( $slug, '.php' )
				? admin_url( $slug )
				: admin_url( 'admin.php?page=' . $slug );
		}
	}
}
