<?php
/**
 * Fired when the plugin is uninstalled.
 *
 * @package MDS\ReleaseStudio
 */

declare(strict_types=1);

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	die;
}

( static function (): void {
	$wipe_all = get_site_option( 'mds_rs_wipe_on_uninstall', '0' ) === '1';

	// We clear out localized plugin settings to clean up the options table.
	$options = array(
		'mds_rs_fa_support',
		'mds_rs_widget_bg_color',
		'mds_rs_links_icon_bg',
		'mds_rs_links_color',
		'mds_rs_links_bg',
		'mds_rs_links_radius',
		'mds_rs_links_gap',
		'mds_rs_links_padding',
		'mds_rs_links_align',
		'mds_rs_buy_now_icon',
		'mds_rs_buy_now_color',
		'mds_rs_buy_now_bg',
		'mds_rs_meta_color',
		'mds_rs_meta_bg',
		'mds_rs_meta_radius',
		'mds_rs_meta_gap',
		'mds_rs_meta_padding',
		'mds_rs_meta_align',
		'mds_rs_woo_meta_bg',
		'mds_rs_woo_meta_color',
		'mds_rs_woo_meta_gap',
		'mds_rs_woo_meta_align',
		'mds_rs_providers',
		'mds_rs_global_redirect',
		'mds_rs_block_defaults',
		'mds_rs_template_defaults',
		'mds_rs_active_scheme_fingerprint',
		'mds_rs_cache_settings',
		'mds_rs_network_sync_job',
		'mds_rs_network_sync_lock',
		'mds_rs_release_type_migrated',
		'mds_rs_seeded_media_formats_hash',
		'mds_rs_media_formats_seeded',
		'mds_rs_normalized_upc_migration_complete',
		'mds_rs_artist_image_cleanup_complete',
		'mds_rs_tdm_settings',
		'mds_rs_tdm_reservation',
		'mds_rs_ai_crawler_policy',
		'mds_rs_tdm_policy_url',
		'mds_rs_default_sort',
		'mds_rs_archive_page_id',
		'mds_rs_artist_routing_enabled',
		'mds_rs_cache_last_purge',
		'mds_rs_obj_cache_salt',
		'mds_rs_catalog_facets_ver',
	);

	$delete_local_options = static function () use ( $options ): void {
		foreach ( $options as $opt ) {
			delete_option( $opt );
		}

		if ( function_exists( 'delete_transient' ) ) {
			delete_transient( 'mds_rs_release_audit' );
			delete_transient( 'mds_rs_scheme_reset_notice' );
		}
		if ( function_exists( 'delete_site_transient' ) ) {
			delete_site_transient( 'mds_rs_network_topology_v1' );
		}

		global $wpdb;
		if ( isset( $wpdb ) && is_object( $wpdb ) && method_exists( $wpdb, 'query' ) ) {
			$like_facet_val     = $wpdb->esc_like( '_transient_mds_rs_catalog_facets_' ) . '%';
			$like_facet_timeout = $wpdb->esc_like( '_transient_timeout_mds_rs_catalog_facets_' ) . '%';
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- Targeted uninstall cleanup of Release Studio transients.
			$wpdb->query(
				$wpdb->prepare(
					"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s",
					$like_facet_val,
					$like_facet_timeout
				)
			);
		}
	};

	$delete_local_options();

	if ( ! $wipe_all ) {
		return;
	}

	$delete_plugin_posts = static function (): void {
		$statuses = array_keys( get_post_stati() ); // Unlike 'any', this includes Trash.
		$batches  = 0;
		do {
			$post_ids = get_posts(
				array(
					'post_type'              => array( 'release', 'artist' ),
					// phpcs:ignore WordPress.WP.PostsPerPage.posts_per_page_numberposts -- Uninstall deletes plugin posts in bounded batches.
					'numberposts'            => 200,
					'post_status'            => $statuses,
					'fields'                 => 'ids',
					'no_found_rows'          => true,
					'update_post_meta_cache' => false,
					'update_post_term_cache' => false,
				)
			);
			foreach ( $post_ids as $post_id ) {
				wp_delete_post( $post_id, true );
			}
			$batch_count = count( $post_ids );
			++$batches;
		} while ( 200 === $batch_count && $batches < 500 );
	};

	delete_site_option( 'mds_rs_master_blog_id' );
	delete_site_option( 'mds_rs_db_templates' );
	delete_site_option( 'mds_rs_wipe_on_uninstall' );
	delete_site_option( 'mds_rs_excluded_spokes' );

	if ( ! is_multisite() ) {
		$delete_plugin_posts();
		return;
	}

	delete_site_option( 'mds_rs_spoke_sites' );
	delete_site_option( 'spoke_sites' );
	$delete_plugin_posts();

	$current_blog_id = get_current_blog_id();
	$site_ids        = get_sites(
		array(
			'network_id' => get_current_network_id(),
			'fields'     => 'ids',
			'number'     => 0,
		)
	);
	foreach ( $site_ids as $site_id ) {
		if ( $current_blog_id === (int) $site_id ) {
			continue;
		}

		switch_to_blog( (int) $site_id );
		try {
			$delete_local_options();
			$delete_plugin_posts();
		} finally {
			restore_current_blog();
		}
	}
} )();
