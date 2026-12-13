<?php
/**
 * Deterministic Live LocalWP E2E Seed / Tier-Switch / Cleanup Helper.
 *
 * Uses REAL Cloud Gateway License keys & TierRegistry across:
 *   agency -> label -> pro -> e2e_pro_custom -> free
 * Safely snapshots and restores all original license/option/user/post state on cleanup.
 *
 * Usage:
 *   php suite-e2e-helper.php seed
 *   php suite-e2e-helper.php set-tier <agency|label|pro|e2e_pro_custom|free>
 *   php suite-e2e-helper.php track-post <post_id>
 *   php suite-e2e-helper.php cleanup
 *
 * @package MDS\E2E
 */

declare(strict_types=1);

$test_url = getenv( 'MDS_E2E_TEST_URL' );
$test_host = false !== $test_url ? (string) parse_url( $test_url, PHP_URL_HOST ) : '';
if ( '' === $test_host ) {
	$test_host = 'bgw-dev.local';
}
$_SERVER['HTTP_HOST']   = $test_host;
$_SERVER['REQUEST_URI'] = '/';
$_SERVER['SERVER_NAME'] = $test_host;
$_SERVER['SERVER_PORT'] = '80';

$wp_root = getenv( 'MDS_E2E_WP_ROOT' );
if ( false === $wp_root || '' === $wp_root ) {
	$wp_root = dirname( __DIR__, 6 );
}
require_once $wp_root . '/wp-load.php';

$state_file = getenv( 'MDS_E2E_STATE_FILE' );
if ( ! is_string( $state_file ) || '' === $state_file ) {
	$state_file = __DIR__ . '/../../test-results/e2e-suite-state.json';
}
$state_dir = dirname( $state_file );
if ( ! is_dir( $state_dir ) ) {
	mkdir( $state_dir, 0777, true );
}

$cmd = $argv[1] ?? 'seed';
$arg = $argv[2] ?? '';

$load_state = static function () use ( $state_file ): array {
	if ( ! file_exists( $state_file ) ) {
		return array();
	}
	$decoded = json_decode( (string) file_get_contents( $state_file ), true );
	return is_array( $decoded ) ? $decoded : array();
};

$save_state = static function ( array $data ) use ( $state_file ): void {
	file_put_contents( $state_file, wp_json_encode( $data, JSON_PRETTY_PRINT ) );
};

$gateway_blog_id = 3;
$hub_blog_id     = 1;

if ( 'seed' === $cmd ) {
	wp_set_current_user( 1 );

	$state = $load_state();
	if ( empty( $state['seeded'] ) ) {
		// Snapshot original Hub license state.
		$state['original_hub'] = array(
			'site_state' => get_site_option( 'mds_bs_license_state', null ),
			'blog_state' => get_blog_option( $hub_blog_id, 'mds_bs_license_state', null ),
			'site_key'   => get_site_option( 'mds_bs_license_key', null ),
			'blog_key'   => get_blog_option( $hub_blog_id, 'mds_bs_license_key', null ),
			'site_tok'   => get_site_option( 'mds_bs_license_token', null ),
			'blog_tok'   => get_blog_option( $hub_blog_id, 'mds_bs_license_token', null ),
		);

		// Create temporary E2E test users (Administrator + low-privilege roles for capability boundary tests).
		$pass  = '@MdsE2eTest#2026!';
		$roles = array(
			'admin'       => array( 'user' => 'mds_e2e_admin', 'role' => 'administrator', 'super' => true ),
			'editor'      => array( 'user' => 'mds_e2e_editor', 'role' => 'editor', 'super' => false ),
			'author'      => array( 'user' => 'mds_e2e_author', 'role' => 'author', 'super' => false ),
			'contributor' => array( 'user' => 'mds_e2e_contributor', 'role' => 'contributor', 'super' => false ),
			'subscriber'  => array( 'user' => 'mds_e2e_subscriber', 'role' => 'subscriber', 'super' => false ),
		);
		$users = array();
		$created_users = array();
		foreach ( $roles as $rk => $rinfo ) {
			$existing = get_user_by( 'login', $rinfo['user'] );
			if ( $existing ) {
				wp_set_password( $pass, $existing->ID );
				$uid = (int) $existing->ID;
			} else {
				$uid = (int) wp_create_user( $rinfo['user'], $pass, $rinfo['user'] . '@mydomain.com' );
				$created_users[] = $uid;
			}
			foreach ( array( 1, 2, 3 ) as $bid ) {
				add_user_to_blog( $bid, $uid, $rinfo['role'] );
			}
			if ( ! empty( $rinfo['super'] ) && function_exists( 'grant_super_admin' ) ) {
				grant_super_admin( $uid );
			}
			$users[ $rk ] = array( 'id' => $uid, 'username' => $rinfo['user'], 'password' => $pass, 'role' => $rinfo['role'] );
		}

		// Issue REAL Cloud Gateway licenses on Blog 3 + scaffold temporary custom cloned tier `e2e_pro_custom`.
		$licenses = array();
		$created_lic_ids = array();
		$created_custom_tier = false;
		if ( function_exists( 'switch_to_blog' ) ) {
			switch_to_blog( $gateway_blog_id );
		}
		if ( ! defined( 'MDS_CG_FILE' ) ) {
			$cg_entry = $wp_root . '/wp-content/plugins/mds-cloud-gateway/mds-cloud-gateway.php';
			if ( file_exists( $cg_entry ) ) {
				require_once $cg_entry;
			}
		}
		if ( class_exists( \MDS\CloudGateway\Core\TierRegistry::class ) ) {
			$state['original_gateway_tiers'] = get_option( \MDS\CloudGateway\Core\TierRegistry::OPTION_KEY, null );
			update_option( \MDS\CloudGateway\Core\TierRegistry::OPTION_KEY, \MDS\CloudGateway\Core\TierRegistry::defaults(), false );
			\MDS\CloudGateway\Core\TierRegistry::flush_cache();
			\MDS\CloudGateway\Core\TierRegistry::refresh_network_snapshot();
			\MDS\CloudGateway\Core\TierRegistry::flush_cache();
			$cloned = \MDS\CloudGateway\Core\TierRegistry::clone_tier( 'pro', 'e2e_pro_custom', 'E2E Custom Pro' );
			$created_custom_tier = ! empty( $cloned['slug'] );
		}
		if ( class_exists( \MDS\CloudGateway\Core\LocalLicenseStore::class ) ) {
			$store = new \MDS\CloudGateway\Core\LocalLicenseStore();
			foreach ( array( 'agency', 'label', 'pro', 'e2e_pro_custom', 'free' ) as $tslug ) {
				$lic = $store->create_license(
					array(
						'customer_email' => "e2e-{$tslug}@mydomain.com",
						'tier'           => $tslug,
						'max_sites'      => 'free' === $tslug ? 1 : 25,
						'monthly_credits'=> 'free' === $tslug ? 100 : 10000,
					)
				);
				if ( is_array( $lic ) && ! empty( $lic['id'] ) ) {
					$created_lic_ids[]  = (int) $lic['id'];
					$licenses[ $tslug ] = array(
						'id'  => (int) $lic['id'],
						'key' => (string) $lic['license_key'],
					);
				}
			}
		}
		if ( function_exists( 'restore_current_blog' ) ) {
			restore_current_blog();
		}

		$state['seeded']              = true;
		$state['username']            = $users['admin']['username'];
		$state['password']            = $pass;
		$state['users']               = $users;
		$state['created_users']       = $created_users;
		$state['licenses']            = $licenses;
		$state['created_lic_ids']     = $created_lic_ids;
		$state['created_custom_tier'] = $created_custom_tier;
		$state['created_posts']       = array();
		$save_state( $state );
	}

	echo 'MDS_E2E_JSON:' . wp_json_encode(
		array(
			'ok'       => true,
			'username' => $state['username'],
			'password' => $state['password'],
			'users'    => $state['users'],
			'licenses' => array_map( static fn( $v ) => array( 'id' => $v['id'] ), $state['licenses'] ?? array() ),
		)
	) . "\n";
	exit( 0 );
}

if ( 'set-tier' === $cmd ) {
	$tier  = sanitize_key( $arg ?: 'free' );
	$state = $load_state();

	// Clear any stale legacy cache options/transients on Hub before switching tier.
	delete_transient( 'mds_suite_gateway_token' );
	delete_site_transient( 'mds_bs_spokes_list_v1' );

	$result = null;
	if ( 'free' === $tier ) {
		if ( class_exists( \MDS\SystemManager\Hub\Api\LicenseBroker::class ) && method_exists( \MDS\SystemManager\Hub\Api\LicenseBroker::class, 'deactivate' ) ) {
			\MDS\SystemManager\Hub\Api\LicenseBroker::deactivate();
		} else {
			$free_state = array( 'active' => false, 'tier' => 'free', 'access_level' => 'free', 'tier_name' => 'Free', 'feature_matrix' => array() );
			update_site_option( 'mds_bs_license_state', $free_state );
			update_blog_option( $hub_blog_id, 'mds_bs_license_state', $free_state );
		}
		$result = \MDS\SystemManager\Hub\Api\LicenseBroker::get_status();
	} elseif ( ! empty( $state['licenses'][ $tier ]['key'] ) ) {
		$key = (string) $state['licenses'][ $tier ]['key'];
		$res = \MDS\SystemManager\Hub\Api\LicenseBroker::activate( $key );
		if ( is_wp_error( $res ) ) {
			fwrite( STDERR, 'License activation failed for ' . $tier . ': ' . $res->get_error_message() . "\n" );
			exit( 1 );
		}
		$result = $res;
	} else {
		fwrite( STDERR, 'Missing seeded license key for tier: ' . $tier . "\n" );
		exit( 1 );
	}

	echo 'MDS_E2E_JSON:' . wp_json_encode(
		array(
			'ok'           => true,
			'requested'    => $tier,
			'active'       => ! empty( $result['active'] ),
			'tier'         => $result['tier'] ?? 'free',
			'access_level' => $result['access_level'] ?? 'free',
			'tier_name'    => $result['tier_name'] ?? 'Free',
		)
	) . "\n";
	exit( 0 );
}

if ( 'track-post' === $cmd && (int) $arg > 0 ) {
	$state = $load_state();
	$state['created_posts'][] = (int) $arg;
	$state['created_posts'] = array_values( array_unique( $state['created_posts'] ) );
	$save_state( $state );
	echo 'MDS_E2E_JSON:' . wp_json_encode( array( 'ok' => true, 'tracked' => (int) $arg ) ) . "\n";
	exit( 0 );
}

if ( 'onboarding-reset' === $cmd ) {
	$state = $load_state();
	$user  = get_user_by( 'login', (string) ( $state['username'] ?? 'mds_e2e_admin' ) );
	if ( $user ) {
		delete_user_meta( (int) $user->ID, 'mds_rs_release_studio_onboarding' );
	}
	echo 'MDS_E2E_JSON:' . wp_json_encode( array( 'ok' => true, 'reset' => true ) ) . "\n";
	exit( 0 );
}

if ( 'cleanup' === $cmd ) {
	$state = $load_state();

	// 1. Delete tracked temp posts/campaigns/artists created by tests.
	foreach ( (array) ( $state['created_posts'] ?? array() ) as $pid ) {
		if ( (int) $pid > 0 ) {
			wp_delete_post( (int) $pid, true );
		}
	}

	// 2. Clean up temporary Gateway licenses & cloned custom tier on Blog 3.
	if ( function_exists( 'switch_to_blog' ) ) {
		switch_to_blog( $gateway_blog_id );
	}
	if ( ! defined( 'MDS_CG_FILE' ) ) {
		$cg_entry = $wp_root . '/wp-content/plugins/mds-cloud-gateway/mds-cloud-gateway.php';
		if ( file_exists( $cg_entry ) ) {
			require_once $cg_entry;
		}
	}
	if ( class_exists( \MDS\CloudGateway\Core\LocalLicenseStore::class ) ) {
		$store = new \MDS\CloudGateway\Core\LocalLicenseStore();
		foreach ( (array) ( $state['created_lic_ids'] ?? array() ) as $lid ) {
			$store->delete_license( (int) $lid );
		}
	}
	if ( ! empty( $state['created_custom_tier'] ) && class_exists( \MDS\CloudGateway\Core\TierRegistry::class ) ) {
		\MDS\CloudGateway\Core\TierRegistry::delete( 'e2e_pro_custom' );
	}
	if ( array_key_exists( 'original_gateway_tiers', $state ) && class_exists( \MDS\CloudGateway\Core\TierRegistry::class ) ) {
		if ( null === $state['original_gateway_tiers'] ) {
			delete_option( \MDS\CloudGateway\Core\TierRegistry::OPTION_KEY );
		} else {
			update_option( \MDS\CloudGateway\Core\TierRegistry::OPTION_KEY, $state['original_gateway_tiers'], false );
		}
		\MDS\CloudGateway\Core\TierRegistry::flush_cache();
		\MDS\CloudGateway\Core\TierRegistry::refresh_network_snapshot();
	}
	if ( function_exists( 'restore_current_blog' ) ) {
		restore_current_blog();
	}

	// 3. Delete created/residual E2E users network-wide.
	require_once ABSPATH . 'wp-admin/includes/user.php';
	if ( function_exists( 'is_multisite' ) && is_multisite() && file_exists( ABSPATH . 'wp-admin/includes/ms.php' ) ) {
		require_once ABSPATH . 'wp-admin/includes/ms.php';
	}
	$e2e_uids = array_map( 'intval', (array) ( $state['created_users'] ?? array() ) );
	foreach ( get_users( array( 'search' => 'mds_e2e_*', 'search_columns' => array( 'user_login' ), 'blog_id' => 0, 'fields' => 'ID' ) ) as $found_uid ) {
		$e2e_uids[] = (int) $found_uid;
	}
	foreach ( array_values( array_unique( $e2e_uids ) ) as $uid ) {
		if ( $uid > 1 ) {
			delete_user_meta( $uid, 'mds_rs_release_studio_onboarding' );
			delete_user_meta( $uid, 'mds_rs_release_pipeline_views' );
			if ( function_exists( 'revoke_super_admin' ) ) {
				revoke_super_admin( $uid );
			}
			if ( function_exists( 'wpmu_delete_user' ) ) {
				wpmu_delete_user( $uid );
			} else {
				wp_delete_user( $uid );
			}
		}
	}

	// 4. Restore original Hub license state (only if a snapshot exists in state file).
	if ( ! empty( $state['seeded'] ) && array_key_exists( 'original_hub', $state ) ) {
		$orig         = $state['original_hub'];
		$restore_site = static function ( string $opt, $val ): void {
			null === $val ? delete_site_option( $opt ) : update_site_option( $opt, $val );
		};
		$restore_blog = static function ( int $bid, string $opt, $val ): void {
			null === $val ? delete_blog_option( $bid, $opt ) : update_blog_option( $bid, $opt, $val );
		};
		$restore_site( 'mds_bs_license_state', $orig['site_state'] ?? null );
		$restore_blog( $hub_blog_id, 'mds_bs_license_state', $orig['blog_state'] ?? null );
		$restore_site( 'mds_bs_license_key', $orig['site_key'] ?? null );
		$restore_blog( $hub_blog_id, 'mds_bs_license_key', $orig['blog_key'] ?? null );
		$restore_site( 'mds_bs_license_token', $orig['site_tok'] ?? null );
		$restore_blog( $hub_blog_id, 'mds_bs_license_token', $orig['blog_tok'] ?? null );
	}
	delete_site_transient( 'mds_bs_spokes_list_v1' );

	if ( file_exists( $state_file ) ) {
		@unlink( $state_file );
	}

	echo 'MDS_E2E_JSON:' . wp_json_encode( array( 'ok' => true, 'cleaned' => true ) ) . "\n";
	exit( 0 );
}
