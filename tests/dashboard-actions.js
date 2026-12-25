const assert = require( 'node:assert/strict' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const vm = require( 'node:vm' );

const source = fs.readFileSync(
	path.join( __dirname, '..', 'js', 'rs-dashboard-app.js' ),
	'utf8'
);
const types = Object.fromEntries(
	[
		'PageShell',
		'DashboardFrame',
		'ArtistHomeView',
		'DashboardDeck',
		'InfoBox',
	].map( ( name ) => [ name, function component() {} ] )
);
const data = {
	canManage: true,
	canCreate: { release: true, artist: true, label: true },
	counts: {
		releasesPublished: 0,
		releasesDraft: 2,
		releasesScanned: 2,
		releaseCatalog: 1,
		releasesPreparing: 1,
	},
	artistCounts: { 101: { releaseCatalog: 0, releasesPreparing: 1 } },
	artists: [
		{ id: 101, name: 'Artist A', editUrl: '/edit-101' },
		{ id: 102, name: 'Artist B', editUrl: '/edit-102' },
	],
	completeness: {
		score: 50,
		missingCover: 1,
		missingUpc: 1,
		missingArtist: 0,
	},
	portal: {
		attention: [
			{ id: 'a', artist_id: 101, title: 'Review A' },
			{ id: 'b', artist_id: 102, title: 'Review B' },
		],
		healthy: [
			{ id: 'healthy-a', artist_id: 101 },
			{ id: 'healthy-b', artist_id: 102 },
		],
		recent: [
			{ id: 1, artist_id: 101, title: 'Release A', editUrl: '/edit-1' },
			{ id: 2, artist_id: 102, title: 'Release B', editUrl: '/edit-2' },
		],
		upcoming: [
			{
				id: 'release-1',
				artist_id: 101,
				title: 'Upcoming A',
				primary_action: { url: '/edit-1' },
			},
		],
	},
};

function render(
	selectedArtist,
	savedMode,
	canManage = true,
	canCreate = data.canCreate
) {
	let app;
	let hook = 0;
	const wp = {
		element: {
			createElement: ( type, props, ...children ) => ( {
				type,
				props: props || {},
				children,
			} ),
			useState: ( initial ) => {
				let value = typeof initial === 'function' ? initial() : initial;
				if ( hook++ === 2 ) {
					value = selectedArtist;
				}
				return [ value, () => {} ];
			},
			useEffect: () => {},
			render: ( tree ) => {
				app = tree;
			},
		},
	};
	const registry = {
		getDashboardWidgets: () => [],
		getDashboardActions: () => [],
		getPortalContributions: () => [],
		subscribe: () => () => {},
	};
	const window = {
		wp,
		MdsAdminUi: types,
		MdsExtensionRegistry: registry,
		localStorage: { getItem: () => savedMode },
		mdsRsDashboardConfig: {
			initialData: { ...data, canManage, canCreate },
			initialOnboarding: {},
			adminUrls: {
				addRelease: '/add-release',
				addArtist: '/add-artist',
				addLabel: '/add-label',
				labels: '/labels',
				releases: '/releases',
				artists: '/artists',
			},
		},
	};
	const document = {
		readyState: 'complete',
		getElementById: () => ( {} ),
	};
	vm.runInNewContext( source, { window, document, AbortController } );
	return app.type( app.props );
}

function find( tree, predicate ) {
	if ( ! tree || typeof tree !== 'object' ) {
		return null;
	}
	if ( predicate( tree ) ) {
		return tree;
	}
	for ( const child of tree.children || [] ) {
		for ( const item of Array.isArray( child ) ? child : [ child ] ) {
			const result = find( item, predicate );
			if ( result ) {
				return result;
			}
		}
	}
	return null;
}

const artist = render( 101, 'artist' );
const home = find( artist, ( node ) => node.type === types.ArtistHomeView );
const artistFrame = find(
	artist,
	( node ) => node.type === types.DashboardFrame
);
assert.equal( home.props.nextAction.id, 'a' );
assert.deepEqual(
	Array.from( home.props.healthy, ( item ) => item.id ),
	[ 'healthy-a' ]
);
assert.equal( home.props.activeRecord.primary_action.url, '/edit-1' );
assert.equal( home.props.upcoming[ 0 ].title.props.href, '/edit-1' );
assert.equal( artistFrame.props.kpis[ 0 ].value, '0' );
assert.ok(
	find( artist.props.meta, ( node ) => node.props.href === '/edit-101' )
);
assert.ok(
	find( artist.props.meta, ( node ) => node.props.href === '/artists' )
);
assert.ok(
	find( artist.props.meta, ( node ) => node.props.href === '/releases' )
);

const label = render( 101, 'label' );
const labelFrame = find(
	label,
	( node ) => node.type === types.DashboardFrame
);
assert.equal( labelFrame.props.kpis[ 3 ].value, '2' );
assert.equal( labelFrame.props.kpis[ 2 ].value, '50%' );
assert.ok(
	find( label.props.meta, ( node ) => node.props.href === '/add-label' )
);
assert.ok(
	find( label.props.meta, ( node ) => node.props.href === '/labels' )
);
assert.ok( find( label, ( node ) => node.type === types.DashboardDeck ) );
const spoke = render( 0, 'label', true, {
	release: false,
	artist: false,
	label: false,
} );
assert.equal(
	find( spoke.props.meta, ( node ) => node.props.href === '/add-label' ),
	null
);
assert.equal(
	find( spoke.props.meta, ( node ) => node.props.href === '/add-release' ),
	null
);
assert.ok(
	find(
		render( 0, 'label', false ),
		( node ) => node.type === types.ArtistHomeView
	)
);
process.stdout.write( 'Dashboard action and mode checks passed.\n' );
