<?php
/**
 * Shared grouped admin navigation registry.
 *
 * @package MDS\AdminUi
 */

namespace MDS\AdminUi;

defined( 'ABSPATH' ) || exit;

if ( ! class_exists( NavigationRegistry::class ) ) {
	/**
	 * Registers and projects bounded navigation for PageShell and classic screens.
	 */
	final class NavigationRegistry {

		/**
		 * Registered navigation groups.
		 *
		 * @var array<string, array<string, array<string, mixed>>>
		 */
		private static array $groups = array();

		/**
		 * Registered navigation items.
		 *
		 * @var array<string, array<string, array<string, mixed>>>
		 */
		private static array $items = array();

		/**
		 * Titles for registered hidden admin routes.
		 *
		 * @var array<string, string>
		 */
		private static array $hidden_titles = array();

		/**
		 * Register a navigation group.
		 *
		 * @param string               $scope Scope identifier such as `release-studio`.
		 * @param array<string, mixed> $group Group definition.
		 * @return void
		 */
		public static function register_group( string $scope, array $group ): void {
			$scope = sanitize_key( $scope );
			$id    = sanitize_key( (string) ( $group['id'] ?? '' ) );
			if ( '' === $scope || '' === $id || '' === (string) ( $group['label'] ?? '' ) ) {
				return;
			}

			self::$groups[ $scope ][ $id ] = array(
				'id'            => $id,
				'label'         => (string) $group['label'],
				'launcher_slug' => (string) ( $group['launcher_slug'] ?? '' ),
				'capability'    => (string) ( $group['capability'] ?? 'read' ),
				'priority'      => (int) ( $group['priority'] ?? 50 ),
			);
		}

		/**
		 * Register a direct or grouped navigation item.
		 *
		 * @param string               $scope Scope identifier.
		 * @param array<string, mixed> $item  Item definition.
		 * @return void
		 */
		public static function register_item( string $scope, array $item ): void {
			$scope = sanitize_key( $scope );
			$id    = sanitize_key( (string) ( $item['id'] ?? '' ) );
			$slug  = (string) ( $item['slug'] ?? '' );
			if ( '' === $scope || '' === $id || '' === $slug || '' === (string) ( $item['label'] ?? '' ) ) {
				return;
			}

			self::$items[ $scope ][ $id ] = array(
				'id'         => $id,
				'label'      => (string) $item['label'],
				'slug'       => $slug,
				'group'      => sanitize_key( (string) ( $item['group'] ?? '' ) ),
				'capability' => (string) ( $item['capability'] ?? 'read' ),
				'priority'   => (int) ( $item['priority'] ?? 50 ),
				'owner'      => sanitize_key( (string) ( $item['owner'] ?? 'core' ) ),
			);
		}

		/**
		 * Register an admin callback without leaving a flat sidebar row.
		 *
		 * WordPress resolves hidden admin-page callbacks through the top-level
		 * hook alias, while the visible menu is projected by the registry.
		 *
		 * @param string   $parent_slug Parent menu slug.
		 * @param string   $page_title  Page title.
		 * @param string   $menu_title  Hidden menu title.
		 * @param string   $capability  Required capability.
		 * @param string   $menu_slug   Admin page slug.
		 * @param callable $callback    Page callback.
		 * @return string|false
		 */
		public static function register_hidden_page(
			string $parent_slug,
			string $page_title,
			string $menu_title,
			string $capability,
			string $menu_slug,
			callable $callback
		) {
			global $_registered_pages;

			$hook = add_submenu_page(
				$parent_slug,
				$page_title,
				$menu_title,
				$capability,
				$menu_slug,
				$callback
			);
			if ( false === $hook ) {
				return false;
			}

			remove_submenu_page( $parent_slug, $menu_slug );
			$hidden_hook                                       = get_plugin_page_hookname( $menu_slug, $menu_slug );
			self::$hidden_titles[ sanitize_key( $menu_slug ) ] = $page_title;
			add_filter( 'admin_title', array( self::class, 'filter_admin_title' ), 10, 2 );
			add_action( $hidden_hook, $callback );
			// phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- Register the hidden route with WordPress 7's page-existence gate.
			$_registered_pages[ $hidden_hook ] = true;
			return $hook;
		}

		/**
		 * Restore the registered title for a hidden admin route.
		 *
		 * @param string $admin_title Admin document title.
		 * @param string $title       Native page title.
		 * @return string
		 */
		public static function filter_admin_title( string $admin_title, string $title ): string {
			$page = sanitize_key( (string) ( $GLOBALS['plugin_page'] ?? '' ) );
			if ( '' === $title && isset( self::$hidden_titles[ $page ] ) ) {
				return self::$hidden_titles[ $page ] . ' ' . $admin_title;
			}
			return $admin_title;
		}

		/**
		 * Return all visible scoped projections for client boot state.
		 *
		 * @param string $active_slug Active menu slug.
		 * @return array<string, array<int, array<string, mixed>>>
		 */
		public static function all( string $active_slug = '' ): array {
			$config = array();
			$scopes = array_unique(
				array_merge( array_keys( self::$groups ), array_keys( self::$items ) )
			);
			foreach ( $scopes as $scope ) {
				$config[ $scope ] = self::get( $scope, $active_slug );
			}
			return $config;
		}

		/**
		 * Return visible direct and grouped nodes for a scope.
		 *
		 * @param string $scope       Scope identifier.
		 * @param string $active_slug Active menu slug.
		 * @return array<int, array<string, mixed>>
		 */
		public static function get( string $scope, string $active_slug = '' ): array {
			$scope       = sanitize_key( $scope );
			$direct      = array();
			$group_items = array();

			foreach ( self::$items[ $scope ] ?? array() as $item ) {
				if ( ! self::can_access( $item['capability'] ) ) {
					continue;
				}
				$item['url']    = self::menu_url( $item['slug'] );
				$item['active'] = $active_slug === $item['slug'];
				if ( '' === $item['group'] ) {
					$direct[] = array_merge( $item, array( 'type' => 'item' ) );
					continue;
				}
				$group_items[ $item['group'] ][] = $item;
			}

			$nodes = $direct;
			foreach ( self::$groups[ $scope ] ?? array() as $group ) {
				$children = $group_items[ $group['id'] ] ?? array();
				if ( empty( $children ) || ! self::can_access( $group['capability'] ) ) {
					continue;
				}
				usort( $children, array( self::class, 'sort_nodes' ) );
				$active = false;
				foreach ( $children as $child ) {
					$active = $active || ! empty( $child['active'] );
				}
				$nodes[] = array(
					'id'       => $group['id'],
					'label'    => $group['label'],
					'type'     => 'group',
					'priority' => $group['priority'],
					'slug'     => $group['launcher_slug'],
					'url'      => '' !== $group['launcher_slug']
						? self::menu_url( $group['launcher_slug'] )
						: '',
					'active'   => $active || $active_slug === $group['launcher_slug'],
					'items'    => $children,
				);
			}

			usort( $nodes, array( self::class, 'sort_nodes' ) );
			return $nodes;
		}

		/**
		 * Return visible items registered to a group.
		 *
		 * @param string $scope Scope identifier.
		 * @param string $group Group identifier.
		 * @return array<int, array<string, mixed>>
		 */
		public static function group_items( string $scope, string $group ): array {
			foreach ( self::get( $scope ) as $node ) {
				if ( 'group' === $node['type'] && $group === $node['id'] ) {
					return $node['items'];
				}
			}
			return array();
		}

		/**
		 * Resolve an admin menu slug to a URL.
		 *
		 * @param string $slug Menu slug or absolute URL.
		 * @return string
		 */
		public static function menu_url( string $slug ): string {
			$slug = trim( $slug );
			if ( '' === $slug ) {
				return '';
			}
			if ( str_contains( $slug, '://' ) ) {
				return $slug;
			}
			return admin_url(
				str_contains( $slug, '.php' )
					? $slug
					: 'admin.php?page=' . rawurlencode( $slug )
			);
		}

		/**
		 * Sort nodes by priority and then label.
		 *
		 * @param array<string, mixed> $left  Left node.
		 * @param array<string, mixed> $right Right node.
		 * @return int
		 */
		private static function sort_nodes( array $left, array $right ): int {
			$priority = ( (int) ( $left['priority'] ?? 50 ) ) <=> ( (int) ( $right['priority'] ?? 50 ) );
			return 0 !== $priority
				? $priority
				: strcasecmp( (string) ( $left['label'] ?? '' ), (string) ( $right['label'] ?? '' ) );
		}

		/**
		 * Check a navigation capability.
		 *
		 * @param string $capability WordPress capability.
		 * @return bool
		 */
		private static function can_access( string $capability ): bool {
			return '' === $capability || ! function_exists( 'current_user_can' ) || current_user_can( $capability );
		}

		/**
		 * Reset registry state for isolated tests.
		 *
		 * @return void
		 */
		public static function reset(): void {
			self::$groups        = array();
			self::$items         = array();
			self::$hidden_titles = array();
		}
	}
}
