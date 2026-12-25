const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

const source = fs.readFileSync(
	path.join( __dirname, '..', 'js', 'rs-tools-app.js' ),
	'utf8'
);

function render( search, tabs ) {
	let app;
	let replacement;
	const PageShell = function PageShell() {};
	const wp = {
		element: {
			createElement: ( type, props, ...children ) => ( {
				type,
				props,
				children,
			} ),
			useState: ( value ) => [
				typeof value === 'function' ? value() : value,
				() => {},
			],
			useEffect: () => {},
			render: ( tree ) => {
				app = tree;
			},
		},
		i18n: { __: ( text ) => text },
	};
	const window = {
		wp,
		location: { search, pathname: '/wp-admin/admin.php', hash: '#tools' },
		history: {
			state: null,
			replaceState: ( state, title, url ) => {
				replacement = url;
			},
		},
		MdsAdminUi: { PageShell },
		MdsExtensionRegistry: {
			getToolsTabs: () => tabs,
			subscribe: () => () => {},
		},
	};
	const document = {
		readyState: 'complete',
		getElementById: () => ( {} ),
	};
	vm.runInNewContext( source, { window, document, URLSearchParams } );
	return { view: app.type( app.props ), replacement: () => replacement };
}

const tabs = [
	{ id: 'bulk-import', label: 'Bulk Import', render: () => 'import' },
	{ id: 'bulk-matching', label: 'Bulk Matching', render: () => 'matching' },
	{ id: 'invalid', label: 'Invalid' },
];
let result = render( '?page=mds-release-tools&tab=bulk-matching', tabs );
let view = result.view;
assert.equal( view.props.activeTab, 'bulk-matching' );
assert.equal(
	view.props.navigationActiveSlug,
	'admin.php?page=mds-release-tools&tab=bulk-matching'
);
assert.deepEqual(
	Array.from( view.props.tabs, ( tab ) => tab.label ),
	[ 'Bulk Import', 'Bulk Matching' ]
);
assert.equal( view.children[ 0 ], 'matching' );
view.props.onTabChange( 'bulk-import' );
assert.equal(
	result.replacement(),
	'/wp-admin/admin.php?page=mds-release-tools&tab=bulk-import#tools'
);
view = render( '?tab=missing', tabs ).view;
assert.equal( view.props.activeTab, 'bulk-import' );
process.stdout.write( 'Global tool navigation checks passed.\n' );
