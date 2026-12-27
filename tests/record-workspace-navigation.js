const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

const source = fs.readFileSync(
	path.join( __dirname, '..', 'js', 'rs-cpt-host.js' ),
	'utf8'
);

for ( const postType of [ 'artist', 'release', 'label' ] ) {
	const providers = [];
	const readiness = {
		classList: {
			add: () => {},
			remove: () => {},
		},
		addEventListener: () => {},
		setAttribute: () => {},
	};
	const heading = {
		insertAdjacentElement: () => {},
	};
	const wrap = {
		querySelector: ( sel ) => ( sel.includes( 'h1' ) ? heading : null ),
		appendChild: () => {},
	};
	const document = {
		readyState: 'complete',
		getElementById: ( id ) => {
			if ( id === 'mds-editor-readiness-strip' ) return readiness;
			if ( id === `mds-${ postType }-editor-root` ) return {};
			return null;
		},
		querySelector: ( sel ) => {
			if ( sel.includes( '.wrap' ) ) return wrap;
			return null;
		},
		querySelectorAll: () => [],
		addEventListener: () => {},
	};
	const window = {
		wp: { i18n: { __: ( s ) => s } },
		mdsRsCptHost: { postType },
		MdsAdminUi: {
			ExtensionRegistry: {
				registerChecklistProvider: ( core, item ) => {
					assert.equal( core, 'release-studio' );
					providers.push( item );
				},
			},
		},
		addEventListener: () => {},
		dispatchEvent: () => {},
	};

	vm.runInNewContext( source, { window, document } );
	assert.ok(
		providers.some( ( p ) => Array.isArray( p.postTypes ) && p.postTypes.includes( postType ) ),
		`Core checklist provider must be registered for ${ postType }`
	);
}

process.stdout.write( 'Record workspace checklist & preamble checks passed.\n' );
