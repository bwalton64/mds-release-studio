const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

const mount = {};
const EditorSlot = function EditorSlot() {};
const EditorTabs = function EditorTabs() {};
let app;
const wp = {
	element: {
		createElement: ( type, props, ...children ) => ( {
			type,
			props: props || {},
			children,
		} ),
		Fragment: 'fragment',
		useEffect: () => {},
		useRef: ( value ) => ( { current: value } ),
		useState: ( value ) => [
			typeof value === 'function' ? value() : value,
			() => {},
		],
		render: ( tree ) => {
			app = tree;
		},
	},
	components: {},
	i18n: { __: ( text ) => text, sprintf: ( text ) => text },
};
const window = {
	wp,
	MdsAdminUi: { EditorSlot, EditorTabs },
	mdsReleaseEditorData: { postId: 42 },
};
const document = {
	getElementById: ( id ) =>
		id === 'mds-release-editor-root' ? mount : null,
};
vm.runInNewContext(
	fs.readFileSync(
		path.join( __dirname, '..', 'js', 'release-editor.js' ),
		'utf8'
	),
	{ window, document, URLSearchParams }
);

function find( tree, predicate ) {
	if ( ! tree || typeof tree !== 'object' ) {
		return null;
	}
	if ( predicate( tree ) ) {
		return tree;
	}
	for ( const child of tree.children || [] ) {
		if ( Array.isArray( child ) ) {
			for ( const item of child ) {
				const result = find( item, predicate );
				if ( result ) {
					return result;
				}
			}
		} else {
			const result = find( child, predicate );
			if ( result ) {
				return result;
			}
		}
	}
	return null;
}

const workspace = app.type( app.props );
for ( const slotName of [
	'release.context-actions',
	'release.readiness',
	'release.tracklist',
] ) {
	const slot = find(
		workspace,
		( node ) => node.type === EditorSlot && node.props.slot === slotName
	);
	assert.ok( slot, `${ slotName } must be available on the Release editor` );
	assert.equal( slot.props.postType, 'release' );
	assert.equal( slot.props.context, 'edit' );
	assert.equal( slot.props.renderContext.postId, 42 );
}
const tabs = find( workspace, ( node ) => node.type === EditorTabs );
const renderTab = tabs.children[ 0 ];
for ( const [ tab, sectionId, slotName ] of [
	[ 'about', 'release-identity', 'release.identifiers' ],
	[ 'about', 'legal-notices', 'release.rights-ownership' ],
	[ 'about', 'platfors-registry-ids', 'release.research' ],
	[ 'streaming', 'streaming-platforms', 'release.streaming-platforms' ],
	[ 'commerce', 'purchase-formats', 'release.store-buy-links' ],
] ) {
	const tabTree = renderTab( { name: tab } );
	const deck = find( tabTree, ( node ) =>
		Array.isArray( node.props.sections )
	);
	const section = deck.props.sections.find(
		( item ) => item.id === sectionId
	);
	const slot = find(
		section.render(),
		( node ) => node.type === EditorSlot && node.props.slot === slotName
	);
	assert.ok( slot, `${ slotName } must be in ${ sectionId }` );
	assert.equal( slot.props.core, 'release-studio' );
	assert.equal( slot.props.postType, 'release' );
	assert.equal( slot.props.context, 'edit' );
	assert.equal( slot.props.renderContext.postId, 42 );
}
window.location = { search: '?post=42&mds_rs_tab=commerce' };
vm.runInNewContext(
	fs.readFileSync(
		path.join( __dirname, '..', 'js', 'release-editor.js' ),
		'utf8'
	),
	{ window, document, URLSearchParams }
);
let linkedTabs = find(
	app.type( app.props ),
	( node ) => node.type === EditorTabs
);
assert.equal( linkedTabs.props.initialTabName, 'commerce' );
window.location.search = '?mds_rs_tab=invalid';
window.mdsReleaseEditorData.defaultTab = 'streaming';
vm.runInNewContext(
	fs.readFileSync(
		path.join( __dirname, '..', 'js', 'release-editor.js' ),
		'utf8'
	),
	{ window, document, URLSearchParams }
);
linkedTabs = find(
	app.type( app.props ),
	( node ) => node.type === EditorTabs
);
assert.equal( linkedTabs.props.initialTabName, 'streaming' );
function identityTree( postId, upcEan ) {
	window.mdsReleaseEditorData.postId = postId;
	window.mdsReleaseEditorData.upcEan = upcEan;
	vm.runInNewContext(
		fs.readFileSync(
			path.join( __dirname, '..', 'js', 'release-editor.js' ),
			'utf8'
		),
		{ window, document, URLSearchParams }
	);
	const editorTabs = find(
		app.type( app.props ),
		( node ) => node.type === EditorTabs
	);
	const deck = find(
		editorTabs.children[ 0 ]( { name: 'about' } ),
		( node ) => Array.isArray( node.props.sections )
	);
	return deck.props.sections.find( ( item ) => item.id === 'release-identity' ).render();
}
function identifiers( tree ) {
	return find(
		tree,
		( node ) =>
			node.type === EditorSlot && node.props.slot === 'release.identifiers'
	).props.renderContext;
}
let identity = identityTree( 42, '' );
let context = identifiers( identity );
assert.equal( context.applyReservedUpc( '123' ), false );
assert.equal( context.applyReservedUpc( '012345678905' ), true );
assert.equal( context.applyReservedUpc( '012345678906' ), false );
identity = identityTree( 42, '' );
context = identifiers( identity );
const upcInput = find(
	identity,
	( node ) =>
		typeof node.props.help === 'string' &&
		node.props.help.includes( 'Leading zeroes' )
);
upcInput.props.onChange( 'already entered' );
assert.equal( context.applyReservedUpc( '012345678905' ), false );
assert.equal(
	identifiers( identityTree( 42, 'existing' ) ).applyReservedUpc( '012345678905' ),
	false
);
assert.equal(
	identifiers( identityTree( 0, '' ) ).applyReservedUpc( '012345678905' ),
	false
);
process.stdout.write( 'Release editor slot placement checks passed.\n' );
