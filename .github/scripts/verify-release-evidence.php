<?php
/**
 * Verify committed release evidence before a tagged GitHub publication.
 *
 * @package WPDevKit\Release
 */

declare(strict_types=1);

$repo      = dirname( __DIR__, 2 );
$file      = $repo . '/.agents/release-evidence.json';
$arguments = getopt( '', array( 'plugin:', 'version:' ) );
if ( ! is_file( $file ) ) {
	fwrite( STDERR, "ERROR: Missing .agents/release-evidence.json.\n" );
	exit( 1 );
}
$raw      = file_get_contents( $file );
$evidence = is_string( $raw ) ? json_decode( $raw, true ) : null;
if ( ! is_array( $evidence ) || 1 !== (int) ( $evidence['schema_version'] ?? 0 ) ) {
	fwrite( STDERR, "ERROR: Invalid release evidence schema.\n" );
	exit( 1 );
}

exec( 'git -C ' . escapeshellarg( $repo ) . ' ls-files', $tracked_lines, $tracked_code );
exec( 'git -C ' . escapeshellarg( $repo ) . ' ls-files --others --exclude-standard', $untracked_lines, $untracked_code );
if ( 0 !== $tracked_code || 0 !== $untracked_code ) {
	fwrite( STDERR, "ERROR: Could not enumerate source files.\n" );
	exit( 1 );
}
$paths = array_values(
	array_filter(
		array_unique( array_merge( $tracked_lines, $untracked_lines ) ),
		static fn( string $path ): bool =>
			'' !== $path
			&& ! str_starts_with( $path, '.agents/review-evidence/' )
			&& ! str_starts_with( $path, '.agents/release-evidence/' )
			&& '.agents/release-evidence.json' !== $path
			&& ! str_starts_with( $path, 'dist/' )
	)
);
sort( $paths );
$hash = hash_init( 'sha256' );
foreach ( $paths as $path ) {
	$source = $repo . DIRECTORY_SEPARATOR . str_replace( '/', DIRECTORY_SEPARATOR, $path );
	if ( ! is_file( $source ) ) {
		continue;
	}
	hash_update( $hash, $path . "\0" );
	hash_update_file( $hash, $source );
	hash_update( $hash, "\0" );
}
$actual_fingerprint = hash_final( $hash );
if ( ! hash_equals( (string) ( $evidence['candidate_fingerprint'] ?? '' ), $actual_fingerprint ) ) {
	fwrite( STDERR, "ERROR: Release evidence does not match the tagged source fingerprint.\n" );
	exit( 1 );
}
if ( 'passed' !== (string) ( $evidence['status'] ?? '' ) ) {
	fwrite( STDERR, "ERROR: Release evidence status is not passed.\n" );
	exit( 1 );
}
if (
	! in_array( (string) ( $evidence['review']['mode'] ?? '' ), array( 'full', 'delta' ), true )
	||
	0 < (int) ( $evidence['review']['open_critical'] ?? 1 )
	|| 0 < (int) ( $evidence['review']['open_high'] ?? 1 )
) {
	fwrite( STDERR, "ERROR: Open Critical or High review findings block publication.\n" );
	exit( 1 );
}
if (
	'' !== (string) ( $arguments['plugin'] ?? '' )
	&& ! hash_equals( (string) $arguments['plugin'], (string) ( $evidence['plugin'] ?? '' ) )
) {
	fwrite( STDERR, "ERROR: Release evidence plugin does not match the workflow.\n" );
	exit( 1 );
}
if (
	'' !== (string) ( $arguments['version'] ?? '' )
	&& ! hash_equals( (string) $arguments['version'], (string) ( $evidence['version'] ?? '' ) )
) {
	fwrite( STDERR, "ERROR: Release evidence version does not match the tag.\n" );
	exit( 1 );
}
foreach ( (array) ( $evidence['gates'] ?? array() ) as $gate ) {
	if ( ! is_array( $gate ) || 'passed' !== (string) ( $gate['status'] ?? '' ) ) {
		fwrite( STDERR, 'ERROR: Required gate did not pass: ' . (string) ( $gate['name'] ?? 'unknown' ) . "\n" );
		exit( 1 );
	}
}
if ( 'passed' !== (string) ( $evidence['artifact']['rehearsal']['status'] ?? '' ) ) {
	fwrite( STDERR, "ERROR: ZIP rehearsal did not pass.\n" );
	exit( 1 );
}

echo 'Release evidence verified for ' . (string) ( $evidence['plugin'] ?? '' ) . ' ' . (string) ( $evidence['version'] ?? '' ) . PHP_EOL;
