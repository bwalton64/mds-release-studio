const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

let rendered;
let listener;
let mount;
let compatibilityUrl = 'admin.php?page=toolkit&post=42';
const loggedErrors = [];
const modals = [
	{
		id: 'catalog',
		label: 'Catalog',
		workspaceUrl: ( context ) => `admin.php?page=catalog&post=${ context.postId }`,
	},
	{
		id: 'commerce',
		label: 'Commerce',
		workspaceUrl: 'admin.php?page=commerce&post=42',
	},
	{ id: 'legacy', label: 'Legacy extension' },
];
const registry = {
	getToolkitConfig: () => ( { recordWorkspaceUrl: compatibilityUrl } ),
	getCptModals: () => modals,
	subscribe: ( callback ) => {
		listener = callback;
		return () => {};
	},
};
const anchor = {
	insertAdjacentElement: ( position, node ) => {
		mount = node;
	},
};
const document = {
	readyState: 'complete',
	querySelector: ( selector ) =>
		selector === '.wrap .page-title-action' ? anchor : null,
	getElementById: ( id ) =>
		id === 'mds-rs-cpt-host-mount' ? mount : null,
	createElement: () => ( {} ),
};
const wp = {
	element: {
		createElement: ( type, props, ...children ) => ( {
			type,
			props: props || {},
			children,
		} ),
		createRoot: () => ( {
			render: ( tree ) => {
				rendered = tree;
			},
		} ),
	},
};
const window = {
	wp,
	MdsAdminUi: { RecordToolkit: function OldModal() {} },
	MdsExtensionRegistry: registry,
	mdsRsCptHost: { postId: 42, postType: 'release' },
	requestAnimationFrame: () => {},
	console: { error: ( ...args ) => loggedErrors.push( args ) },
};
vm.runInNewContext(
	fs.readFileSync(
		path.join( __dirname, '..', 'js', 'rs-cpt-host.js' ),
		'utf8'
	),
	{ window, document }
);

function links( tree ) {
	if ( ! tree || typeof tree !== 'object' ) {
		return [];
	}
	return ( tree.type === 'a' ? [ tree.props.href ] : [] ).concat(
		( tree.children || [] ).flatMap( ( child ) =>
			Array.isArray( child ) ? child.flatMap( links ) : links( child )
		)
	);
}
assert.deepEqual( links( rendered ), [
	'admin.php?page=catalog&post=42',
	'admin.php?page=commerce&post=42',
	'admin.php?page=toolkit&post=42',
] );
assert.ok( listener, 'Late registrations must update the links.' );
modals.pop();
listener();
assert.deepEqual( links( rendered ), [
	'admin.php?page=catalog&post=42',
	'admin.php?page=commerce&post=42',
] );
modals.push( { id: 'legacy', label: 'Legacy extension' } );
compatibilityUrl = '';
listener();
assert.deepEqual( links( rendered ), [
	'admin.php?page=catalog&post=42',
	'admin.php?page=commerce&post=42',
] );
assert.ok(
	JSON.stringify( rendered ).includes(
		'Update the Toolkit provider to access legacy record workspaces.'
	)
);
const failure = new Error( 'Workspace resolver failed' );
modals.push( {
	id: 'broken',
	label: 'Broken plugin',
	workspaceUrl: () => {
		throw failure;
	},
} );
compatibilityUrl = 'admin.php?page=toolkit&post=42';
listener();
assert.equal( loggedErrors[ 0 ][ 1 ], 'broken' );
assert.equal( loggedErrors[ 0 ][ 2 ], failure );
assert.ok( links( rendered ).includes( compatibilityUrl ) );
assert.ok( JSON.stringify( rendered ).includes( 'Broken plugin: Could not open this workspace.' ) );
assert.ok( JSON.stringify( rendered ).includes( '"role":"alert"' ) );
process.stdout.write( 'Record workspace navigation checks passed.\n' );
