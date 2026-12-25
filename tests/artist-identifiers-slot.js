const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

const source = fs.readFileSync(
	path.join( __dirname, '..', 'js', 'artist-editor.js' ),
	'utf8'
);

function find( tree, predicate ) {
	if ( ! tree || typeof tree !== 'object' ) {
		return null;
	}
	if ( predicate( tree ) ) {
		return tree;
	}
	for ( const child of tree.children || [] ) {
		for ( const item of Array.isArray( child ) ? child : [ child ] ) {
			const match = find( item, predicate );
			if ( match ) {
				return match;
			}
		}
	}
	return null;
}

function harness( postId, withRegistry = true, search = '', hash = '' ) {
	let app;
	let inSection = false;
	let sectionState;
	let sectionEffect;
	let listener;
	let fetches = 0;
	const entries = [];
	const EditorSlot = function EditorSlot() {};
	const EditorTabs = function EditorTabs() {};
	const SettingsSection = function SettingsSection() {};
	const registry = {
		getEditorContributions( core, slot, filters ) {
			assert.equal( core, 'release-studio' );
			assert.equal( slot, 'artist.identifiers-royalties' );
			assert.equal( filters.postType, 'artist' );
			assert.equal( filters.context, 'edit' );
			return entries.filter(
				( entry ) =>
					entry.postTypes.includes( filters.postType ) &&
					entry.contexts.includes( filters.context )
			);
		},
		subscribeEditorContributions( core, slot, filters, callback ) {
			assert.equal( core, 'release-studio' );
			assert.equal( slot, 'artist.identifiers-royalties' );
			listener = () =>
				callback(
					registry.getEditorContributions( core, slot, filters )
				);
			return () => {
				listener = undefined;
			};
		},
	};
	const wp = {
		element: {
			createElement: ( type, props, ...children ) => ( {
				type,
				props: props || {},
				children,
			} ),
			Fragment: 'fragment',
			useState( initial ) {
				const value =
					typeof initial === 'function' ? initial() : initial;
				if ( ! inSection ) {
					return [ value, () => {} ];
				}
				if ( sectionState === undefined ) {
					sectionState = value;
				}
				return [
					sectionState,
					( next ) => {
						sectionState = next;
					},
				];
			},
			useEffect( callback ) {
				if ( inSection ) {
					sectionEffect = callback;
				}
			},
			useMemo: ( callback ) => callback(),
			useRef: ( value ) => ( { current: value } ),
			render: ( tree ) => {
				app = tree;
			},
		},
		components: {},
		i18n: { __: ( text ) => text, sprintf: ( text ) => text },
		apiFetch: () => {
			fetches++;
			throw new Error( 'Unexpected host request' );
		},
	};
	const window = {
		wp,
		location: { hash, search },
		MdsAdminUi: {
			EditorSlot,
			EditorTabs,
			SettingsSection,
			ExtensionRegistry: withRegistry ? registry : undefined,
		},
		mdsArtistEditorData: { postId },
	};
	const document = {
		getElementById: ( id ) =>
			id === 'mds-artist-editor-root' ? {} : null,
	};
	vm.runInNewContext( source, { window, document, URLSearchParams } );
	const workspace = app.type( app.props );
	const actions = find(
		workspace,
		( node ) =>
			node.type === EditorSlot &&
			node.props.slot === 'artist.context-actions'
	);
	assert.ok( actions, 'Artist context actions remain available.' );
	assert.equal( actions.props.core, 'release-studio' );
	assert.equal( actions.props.postType, 'artist' );
	assert.equal( actions.props.context, 'edit' );
	assert.equal( actions.props.renderContext.postId, postId );
	const tabs = find( workspace, ( node ) => node.type === EditorTabs );
	assert.equal(
		tabs.props.coreTabs.find( ( tab ) => tab.name === 'about' ).title,
		'About Me'
	);
	const aboutTree = tabs.children[ 0 ]( { name: 'about' } );
	const aboutBody = find(
		aboutTree,
		( node ) => node.props.className === 'mds-release-tab-body'
	);
	assert.equal( aboutBody.props.hidden, false );
	const section = find(
		aboutBody,
		( node ) =>
			typeof node.type === 'function' &&
			node.type.name === 'ArtistIdentifiersSection'
	);
	assert.ok( section, 'Identifiers host is in the About Me tab.' );
	assert.equal(
		find(
			workspace,
			( node ) =>
				node.props.className === 'mds-hidden-post-inputs' &&
				find( node, ( child ) => child.type === section.type )
		),
		null,
		'The host must not be hidden with native post fields.'
	);
	return {
		EditorSlot,
		SettingsSection,
		initialTab: tabs.props.initialTabName,
		renderSection() {
			inSection = true;
			const result = section.type( section.props );
			inSection = false;
			return result;
		},
		subscribe: () => sectionEffect(),
		add( entry ) {
			entries.push( entry );
			if ( listener ) {
				listener();
			}
		},
		remove() {
			entries.length = 0;
			if ( listener ) {
				listener();
			}
		},
		get fetches() {
			return fetches;
		},
	};
}

const host = harness( 42 );
assert.equal( host.renderSection(), null );
const unsubscribe = host.subscribe();
host.add( { postTypes: [ 'release' ], contexts: [ 'edit' ] } );
assert.equal( host.renderSection(), null );
host.add( { postTypes: [ 'artist' ], contexts: [ 'view' ] } );
assert.equal( host.renderSection(), null );
host.add( { postTypes: [ 'artist' ], contexts: [ 'edit' ] } );
const section = host.renderSection();
assert.equal( section.props.sections[ 0 ].title, 'Identifiers & Royalties' );
const sectionTree = section.type( section.props );
assert.ok(
	find(
		sectionTree,
		( node ) =>
			node.type === host.SettingsSection &&
			node.props.title === 'Identifiers & Royalties'
	),
	'The SDK section renders the identifiers host.'
);
const slot = section.props.sections[ 0 ].render();
assert.equal( slot.type, host.EditorSlot );
assert.equal( slot.props.core, 'release-studio' );
assert.equal( slot.props.slot, 'artist.identifiers-royalties' );
assert.equal( slot.props.postType, 'artist' );
assert.equal( slot.props.context, 'edit' );
assert.equal( slot.props.renderContext.postId, 42 );
assert.deepEqual( Object.keys( slot.props.renderContext ), [ 'postId' ] );
assert.equal( slot.props.onSave, undefined );
assert.equal( host.fetches, 0 );
host.remove();
assert.equal( host.renderSection(), null );
unsubscribe();
host.add( { postTypes: [ 'artist' ], contexts: [ 'edit' ] } );
assert.equal( host.renderSection(), null );

const unsaved = harness( 0 );
unsaved.renderSection();
unsaved.subscribe();
unsaved.add( { postTypes: [ 'artist' ], contexts: [ 'edit' ] } );
assert.equal(
	unsaved.renderSection().props.sections[ 0 ].render().props.renderContext
		.postId,
	0
);
assert.equal( unsaved.fetches, 0 );
const withoutRegistry = harness( 42, false );
assert.equal( withoutRegistry.renderSection(), null );
assert.equal( withoutRegistry.subscribe(), undefined );
assert.equal( harness( 42, true, '?mds_rs_tab=routing' ).initialTab, 'routing' );
assert.equal( harness( 42, true, '?mds_rs_tab=invalid' ).initialTab, 'about' );
assert.equal(
	harness( 42, true, '?mds_rs_tab=about', '#mds_artist_release_routing' )
		.initialTab,
	'routing'
);
process.stdout.write( 'Artist identifiers slot checks passed.\n' );
