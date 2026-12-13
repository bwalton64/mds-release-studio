const { realpathSync } = require( 'node:fs' );
const { isAbsolute, resolve } = require( 'node:path' );
const { readWpJson, runWpCli } = require( './wp-cli' );

module.exports = async function globalSetup() {
	for ( const name of [
		'MDS_RS_PHP',
		'MDS_RS_WP_CLI',
		'MDS_RS_TEST_URL',
		'MDS_RS_WP_PATH',
	] ) {
		if ( ! process.env[ name ] ) {
			throw new Error( `${ name } must be set to run the smoke suite.` );
		}
	}

	const url = new URL( process.env.MDS_RS_TEST_URL );
	if (
		process.env.MDS_RS_TEST_ALLOW_MUTATIONS !== '1' ||
		! [ 'http:', 'https:' ].includes( url.protocol ) ||
		url.username ||
		url.password ||
		! (
			/\.local$|\.test$/.test( url.hostname ) ||
			[ 'localhost', '127.0.0.1', '[::1]' ].includes( url.hostname )
		)
	) {
		throw new Error(
			'Run only against a disposable local site with MDS_RS_TEST_ALLOW_MUTATIONS=1.'
		);
	}

	const root = process.env.MDS_RS_WP_PATH;
	const checkout = realpathSync( resolve( __dirname, '..', '..' ) );
	const installedPlugin = realpathSync(
		resolve( root, 'wp-content', 'plugins', 'mds-release-studio' )
	);
	if (
		! isAbsolute( root ) ||
		checkout.toLowerCase() !== installedPlugin.toLowerCase()
	) {
		throw new Error(
			'Use an absolute WordPress root containing this Release Studio checkout.'
		);
	}

	const site = readWpJson( [
		'eval',
		"echo 'MDS_RS_TEST_JSON:' . wp_json_encode(array(home_url(), site_url(), is_multisite(), count(get_sites(array('number' => 2)))));",
	] );
	const normalize = ( value ) => new URL( value ).href.replace( /\/$/, '' );
	if (
		! site[ 2 ] ||
		normalize( site[ 0 ] ) !== normalize( url.href ) ||
		normalize( site[ 1 ] ) !== normalize( url.href )
	) {
		throw new Error(
			'The configured root and URL must identify the same local multisite network.'
		);
	}

	runWpCli( [ 'plugin', 'is-active', 'mds-release-studio' ] );
};
