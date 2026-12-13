const fs = require( 'node:fs' );
const path = require( 'node:path' );
const { execFileSync } = require( 'node:child_process' );

const PLUGINS_ROOT = path.resolve( __dirname, '..', '..', '..' );
const WP_ROOT = path.resolve( PLUGINS_ROOT, '..', '..' );
const RM_ROOT = path.resolve( __dirname, '..', '..' );

function resolveLocalWpPaths() {
	const localRoot = path.join( process.env.APPDATA || '', 'Local' );
	let phpBin = process.env.MDS_E2E_PHP || process.env.MDS_RS_PHP || 'php';
	let phpExtDir = '';
	const lsDir = path.join( localRoot, 'lightning-services' );
	if (
		! process.env.MDS_E2E_PHP &&
		! process.env.MDS_RS_PHP &&
		fs.existsSync( lsDir )
	) {
		const dirs = fs
			.readdirSync( lsDir )
			.filter( ( d ) => d.startsWith( 'php-' ) )
			.sort()
			.reverse();
		for ( const d of dirs ) {
			const cand = path.join( lsDir, d, 'bin', 'win64', 'php.exe' );
			if ( fs.existsSync( cand ) ) {
				phpBin = cand;
				const ext = path.join( lsDir, d, 'bin', 'win64', 'ext' );
				if ( fs.existsSync( ext ) ) {
					phpExtDir = ext;
				}
				break;
			}
		}
	}

	let phpIni =
		process.env.MDS_E2E_PHP_INI || process.env.MDS_RS_PHP_INI || '';
	const runDir = path.join( localRoot, 'run' );
	if ( ! phpIni && fs.existsSync( runDir ) ) {
		for ( const siteId of fs.readdirSync( runDir ) ) {
			const iniCand = path.join(
				runDir,
				siteId,
				'conf',
				'php',
				'php.ini'
			);
			if ( fs.existsSync( iniCand ) ) {
				const raw = fs.readFileSync( iniCand, 'utf8' );
				if ( raw.includes( 'bgw-dev' ) || ! phpIni ) {
					phpIni = iniCand;
					if ( raw.includes( 'bgw-dev' ) ) {
						break;
					}
				}
			}
		}
	}

	return {
		phpBin,
		phpIni,
		phpExtDir,
		pluginsRoot: PLUGINS_ROOT,
		wpRoot: WP_ROOT,
		rmRoot: RM_ROOT,
		helperPath: path.join( __dirname, 'suite-e2e-helper.php' ),
		stateFile: path.join( RM_ROOT, 'test-results', 'e2e-suite-state.json' ),
	};
}

function runSuiteHelper( args ) {
	const env = resolveLocalWpPaths();
	const phpArgs = [];
	if ( env.phpIni ) {
		phpArgs.push( '-c', env.phpIni );
	}
	if ( env.phpExtDir ) {
		phpArgs.push( '-d', `extension_dir=${ env.phpExtDir }` );
	}
	phpArgs.push( env.helperPath, ...args );

	const raw = execFileSync( env.phpBin, phpArgs, {
		encoding: 'utf8',
		stdio: [ 'ignore', 'pipe', 'pipe' ],
		env: {
			...process.env,
			MDS_E2E_STATE_FILE: env.stateFile,
			MDS_E2E_WP_ROOT: process.env.MDS_RS_WP_PATH || env.wpRoot,
			MDS_E2E_TEST_URL: process.env.MDS_RS_TEST_URL || '',
		},
	} ).trim();
	const marker = 'MDS_E2E_JSON:';
	const idx = raw.lastIndexOf( marker );
	if ( idx !== -1 ) {
		return raw.slice( idx + marker.length ).trim();
	}
	const lines = raw.split( /\r?\n/ ).filter( ( l ) => l.trim().length > 0 );
	return lines[ lines.length - 1 ] || '';
}

module.exports = {
	resolveLocalWpPaths,
	runSuiteHelper,
};
