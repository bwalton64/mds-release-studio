<?php
/**
 * Transport-neutral node delivery contract.
 *
 * @package MDS\SuiteSdk
 */

declare(strict_types=1);

namespace MDS\SuiteSdk\Transport;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Delivers an already validated and signed node message.
 */
interface NodeDispatcherInterface {

	/**
	 * Return the stable adapter name used for diagnostics.
	 */
	public function name(): string;

	/**
	 * Determine whether this adapter can deliver to the node in this topology.
	 *
	 * @param array<string, mixed> $node Node identity and topology.
	 * @param array<string, mixed> $context Validated endpoint and process topology.
	 * @return bool
	 */
	public function supports( array $node, array $context ): bool;

	/**
	 * Deliver one exact signed envelope and return the receiver receipt.
	 *
	 * @param array<string, mixed>  $node Node identity and topology.
	 * @param array<string, mixed>  $context Validated endpoint and process topology.
	 * @param string                $body Exact signed request body.
	 * @param array<string, string> $headers Canonical HMAC V2 headers.
	 * @return array<string, mixed>|\WP_Error
	 */
	public function dispatch( array $node, array $context, string $body, array $headers );
}
