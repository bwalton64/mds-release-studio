<?php
/**
 * Bounded Multisite site iteration.
 *
 * @package MDS\SuiteSdk\Multisite
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Multisite;

defined( 'ABSPATH' ) || exit;

/**
 * Iterates sites while restoring the previous blog in a finally block.
 */
final class SiteIterator {

	/**
	 * Visit sites in the current network.
	 *
	 * @param callable $callback Callback receiving site ID.
	 * @param int      $batch_size Sites requested per batch.
	 * @return void
	 */
	public static function each( callable $callback, int $batch_size = 100 ): void {
		$limit   = max( 1, min( 500, $batch_size ) );
		$offset  = 0;
		$network = function_exists( 'get_current_network_id' ) ? get_current_network_id() : 1;
		do {
			$ids = get_sites(
				array(
					'fields'     => 'ids',
					'network_id' => $network,
					'number'     => $limit,
					'offset'     => $offset,
				)
			);
			foreach ( is_array( $ids ) ? $ids : array() as $id ) {
				$current  = (int) get_current_blog_id();
				$target   = (int) $id;
				$switched = $current !== $target;
				if ( $switched ) {
					switch_to_blog( $target );
				}
				try {
					$callback( $target );
				} finally {
					if ( $switched ) {
						restore_current_blog();
					}
				}
			}
			$count   = is_array( $ids ) ? count( $ids ) : 0;
			$offset += $count;
		} while ( $limit === $count );
	}
}
