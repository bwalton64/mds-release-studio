const { expect, test: base } = require( '@playwright/test' );
const { join } = require( 'node:path' );
const { readFileSync } = require( 'node:fs' );
const { readWpJson, runWpCli } = require( './wp-cli' );

const script = join( __dirname, 'smoke-fixtures.php' );

const test = base.extend( {
	fixture: [
		async ( {}, use ) => {
			const fixture = readWpJson( [ 'eval-file', script, 'seed' ] );
			try {
				await use( fixture );
			} finally {
				runWpCli( [ 'eval-file', script, 'cleanup' ], {
					MDS_RS_FIXTURE_STATE: JSON.stringify( fixture.state ),
				} );
			}
		},
		{ timeout: 30_000 },
	],
} );

function saveMarkup( postId, markup ) {
	runWpCli( [
		'eval',
		`if (is_wp_error(wp_update_post(array('ID' => ${ postId }, 'post_content' => ${ JSON.stringify(
			markup
		) }), true))) WP_CLI::error('Could not save block fixture.');`,
	] );
}

async function openBlockEditor( page, postId ) {
	await page.goto( `/wp-admin/post.php?post=${ postId }&action=edit` );
	const welcome = page.getByRole( 'dialog', {
		name: 'Welcome to the editor',
	} );
	const canvas = page
		.locator(
			'iframe[name="editor-canvas"], .block-editor-block-list__layout'
		)
		.first();
	await expect(
		welcome.or( canvas ).filter( { visible: true } ).first()
	).toBeVisible();
	if ( await welcome.isVisible() ) {
		await welcome
			.getByRole( 'button', { name: 'Close', exact: true } )
			.click();
	}
}

async function login( page, fixture ) {
	await page.goto( '/wp-login.php' );
	await page
		.getByLabel( 'Username or Email Address' )
		.fill( fixture.username );
	await page
		.getByLabel( 'Password', { exact: true } )
		.fill( fixture.password );
	await page.getByRole( 'button', { name: 'Log In' } ).click();
	await expect( page ).toHaveURL( /\/wp-admin\// );
}

async function setCustomColor( page, label, hex ) {
	const button = page
		.getByRole( 'button', {
			name: `Choose color for ${ label }`,
			exact: true,
		} )
		.first();
	await button.click();
	const hexInput = page.getByLabel( 'Hex color', { exact: true } ).last();
	await expect( hexInput ).toBeVisible();
	await expect(
		page.getByLabel( 'Alpha', { exact: true } ).last()
	).toBeVisible();
	await hexInput.fill( hex );
	await expect( button ).toContainText( `#${ hex.toLowerCase() }` );
	await button.click();
}

test( 'Design Studio provider controls preserve saved block overrides and release links', async ( {
	page,
	fixture,
} ) => {
	test.setTimeout( 90_000 );
	runWpCli( [
		'eval',
		`
		update_option('mds_rs_providers', array(
			array('name' => 'Spotify', 'icon' => 'fab fa-spotify', 'color' => '#1DB954'),
			array('name' => 'Apple Music', 'color' => '#FA243C')
		));
		update_option('mds_rs_block_defaults', array('release-links' => array('items' => array(
			array('name' => 'Spotify', 'enabled' => true, 'icon' => 'fas fa-star', 'title' => 'Listen here'),
			array('name' => 'Retired', 'enabled' => false, 'icon' => 'fas fa-music'),
			array('name' => '__buy_now', 'enabled' => true)
		))));
		update_post_meta(${
			fixture.state.release
		}, 'streaming_links', wp_slash(wp_json_encode(array('Spotify' => ${ JSON.stringify(
			fixture.spotify
		) }, 'Retired' => 'https://example.com/retired'))));
		update_post_meta(${
			fixture.state.release
		}, 'buy_now_link', 'https://example.com/buy');
	`,
	] );
	const storedLinks = readWpJson( [
		'eval',
		`echo 'MDS_RS_TEST_JSON:' . wp_json_encode(get_post_meta(${ fixture.state.release }, 'streaming_links', true));`,
	] );
	const publish = async () => {
		const [ response ] = await Promise.all( [
			page.waitForResponse(
				( res ) =>
					res.request().method() === 'POST' &&
					res
						.url()
						.includes(
							'/mds-system-manager/v1/design-studio/providers'
						)
			),
			page
				.getByRole( 'button', { name: 'Publish Design', exact: true } )
				.click(),
		] );
		expect( response.status() ).toBe( 200 );
		await expect(
			page.getByText( 'Design Studio changes published.' )
		).toBeVisible();
	};

	await login( page, fixture );
	await page.goto( '/wp-admin/themes.php?page=mds-design-studio' );
	const component = page.locator( '.mds-ds-component-picker select' );
	await expect( component ).toBeEnabled( { timeout: 30_000 } );
	await component.selectOption( 'mds-rs-release-links' );
	await expect( component ).toBeEnabled( { timeout: 30_000 } );
	const spotifyCard = page
		.locator( '.mds-ui-accordion-card' )
		.filter( { hasText: 'Spotify' } )
		.first();
	await spotifyCard
		.getByRole( 'button', { name: /Spotify/ } )
		.first()
		.click();
	await spotifyCard
		.getByLabel( /Font Awesome classes/ )
		.fill( 'fas fa-star' );
	await setCustomColor( page, 'Spotify button background', '000000' );
	await publish();

	const providers = readWpJson( [
		'eval',
		"echo 'MDS_RS_TEST_JSON:' . wp_json_encode(get_option('mds_rs_providers'));",
	] );
	expect( providers ).toEqual(
		expect.arrayContaining( [
			expect.objectContaining( {
				name: 'Spotify',
				icon: 'fas fa-star',
				color: '#000000',
			} ),
		] )
	);

	await page.goto( fixture.releaseUrl );
	const spotify = page.getByRole( 'link', {
		name: 'Listen here',
		exact: true,
	} );
	await expect(
		spotify.locator( '.fa-star, .fas.fa-star, .svg-inline--fa.fa-star' )
	).toHaveCount( 1 );
	await expect( spotify ).toHaveAttribute(
		'style',
		/--mds-links-provider-background:\s*#000000/i
	);
	await expect(
		page.getByRole( 'link', { name: 'Buy Now', exact: true } ).first()
	).toBeVisible();

	const savedBlock = {
		releaseId: fixture.state.release,
		items: [
			{
				name: 'Spotify',
				enabled: true,
				icon: 'far fa-heart',
				title: 'Saved block icon',
			},
		],
	};
	saveMarkup(
		fixture.state.host,
		`<!-- wp:mds-rs/release-links ${ JSON.stringify( savedBlock ) } /-->`
	);
	await page.goto( fixture.hostUrl );
	await expect(
		page
			.locator( '.mds-release-links__link[title="Saved block icon"]' )
			.locator( '.fa-heart, .far.fa-heart, .svg-inline--fa.fa-heart' )
	).toHaveCount( 1 );
	expect(
		readWpJson( [
			'eval',
			`echo 'MDS_RS_TEST_JSON:' . wp_json_encode(get_post_meta(${ fixture.state.release }, 'streaming_links', true));`,
		] )
	).toBe( storedLinks );
} );

test( 'network extension tab names are not treated as site tab aliases', async ( {
	page,
	fixture,
} ) => {
	await login( page, fixture );
	await page.goto(
		'/wp-admin/edit.php?post_type=release&page=mds-release-settings'
	);
	await page.evaluate( () => {
		document.body.innerHTML =
			'<div class="mds-settings-wrap"><div id="mds-settings-tabs"><a href="#tab-network">Network</a><a href="#tab-integrations">Extension</a></div><div id="tab-network" class="mds-tab-pane"></div><div id="tab-integrations" class="mds-tab-pane"></div></div>';
	} );
	await page.addScriptTag( {
		content: readFileSync(
			join( __dirname, '..', '..', 'js', 'settings-tabs.js' ),
			'utf8'
		),
	} );
	await expect(
		page.getByRole( 'link', { name: 'Network', exact: true } )
	).toHaveClass( /nav-tab-active/ );
	await page.getByRole( 'link', { name: 'Extension', exact: true } ).click();
	await expect(
		page.getByRole( 'link', { name: 'Extension', exact: true } )
	).toHaveClass( /nav-tab-active/ );
	await expect( page.locator( '#tab-integrations' ) ).toHaveClass( /active/ );
} );

test( 'fallback blocks reflect site-wide Design Studio settings', async ( {
	page,
	fixture,
} ) => {
	test.setTimeout( 90_000 );
	const origin = new URL( process.env.MDS_RS_TEST_URL ).origin;
	await page.route( '**/*', ( route ) =>
		new URL( route.request().url() ).origin === origin
			? route.continue()
			: route.abort()
	);
	await login( page, fixture );
	await page.goto( '/wp-admin/themes.php?page=mds-design-studio' );
	const component = page.locator( '.mds-ds-component-picker select' );
	await expect( component ).toBeEnabled( { timeout: 30_000 } );
	await component.selectOption( 'mds-rs-release-meta' );
	await expect( component ).toBeEnabled( { timeout: 30_000 } );
	await setCustomColor( page, 'Container background', '17304A80' );

	await component.selectOption( 'mds-rs-release-links' );
	await expect( component ).toBeEnabled( { timeout: 30_000 } );
	await page
		.getByLabel( 'Open provider links in a new tab', { exact: true } )
		.uncheck();
	await setCustomColor( page, 'Container background', '25403880' );

	await component.selectOption( 'mds-rs-artist-discography' );
	await expect( component ).toBeEnabled( { timeout: 30_000 } );
	await setCustomColor( page, 'Card background', 'DCE6F080' );
	await setCustomColor( page, 'Table background', 'E9D8C280' );

	await page
		.getByRole( 'button', { name: 'Publish Design', exact: true } )
		.click();
	await expect(
		page.getByText( 'Design Studio changes published.' )
	).toBeVisible();
	await expect
		.poll( () => {
			const policy = readWpJson( [
				'eval',
				"echo 'MDS_RS_TEST_JSON:' . wp_json_encode(get_option('mds_sm_presentation_policy'));",
			] );
			return policy.components;
		} )
		.toMatchObject( {
			'release-links': {
				linkStyles: { background: '#25403880' },
			},
			'artist-discography': {
				style: { color: { background: '#dce6f080' } },
				tableStyles: { 'table-background': '#e9d8c280' },
			},
		} );

	await page.goto( fixture.releaseUrl );
	const release = page.locator( '.mds-release-fallback' );
	await expect( release.locator( '.mds-release-meta' ) ).toHaveCSS(
		'background-color',
		'rgba(23, 48, 74, 0.5)'
	);
	await expect( release.locator( '.mds-release-links' ) ).toHaveCSS(
		'background-color',
		'rgba(37, 64, 56, 0.5)'
	);
	const spotify = release.getByRole( 'link', { name: /spotify/i } );
	await expect( spotify ).toHaveAttribute( 'href', fixture.spotify );
	await expect( spotify ).not.toHaveAttribute( 'target' );

	await page.goto( fixture.artistUrl );
	const discography = page.locator(
		'.mds-artist-fallback .wp-block-mds-rs-artist-discography'
	);
	await expect( discography ).toHaveCSS(
		'background-color',
		'rgba(220, 230, 240, 0.5)'
	);
	await expect( discography.locator( 'table' ) ).toHaveCSS(
		'background-color',
		'rgba(233, 216, 194, 0.5)'
	);
	await expect(
		discography.getByRole( 'link', { name: fixture.title } )
	).toHaveAttribute( 'href', fixture.releaseUrl );
} );

test( 'block editor custom color pickers save transparent per-block styles', async ( {
	page,
	fixture,
} ) => {
	test.setTimeout( 120_000 );
	const origin = new URL( process.env.MDS_RS_TEST_URL ).origin;
	await page.route( '**/*', ( route ) =>
		new URL( route.request().url() ).origin === origin
			? route.continue()
			: route.abort()
	);
	await login( page, fixture );
	const cases = [
		{
			name: 'mds-rs/release-meta',
			attrs: { releaseId: fixture.state.release },
			panel: 'Container & Layout',
			label: 'Container Background Color',
			key: 'metaStyles',
			field: 'background',
			selector: '.wp-block-mds-rs-release-meta .mds-release-meta',
		},
		{
			name: 'mds-rs/release-links',
			attrs: { releaseId: fixture.state.release },
			panel: 'Container & Layout',
			label: 'Container Background Color',
			key: 'linkStyles',
			field: 'background',
			selector: '.wp-block-mds-rs-release-links.mds-release-links',
		},
		{
			name: 'mds-rs/artist-discography',
			attrs: { artistId: fixture.state.artist },
			panel: 'Table Frame & Base Text',
			label: 'Table Background Color',
			key: 'tableStyles',
			field: 'table-background',
			selector: '.wp-block-mds-rs-artist-discography table',
		},
	];
	for ( const item of cases ) {
		saveMarkup(
			fixture.state.host,
			`<!-- wp:${ item.name } ${ JSON.stringify( item.attrs ) } /-->`
		);
		await openBlockEditor( page, fixture.state.host );
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						wp.data.select( 'core/block-editor' ).getBlocks()[ 0 ]
							?.clientId
				)
			)
			.toBeTruthy();
		await page.evaluate( () =>
			wp.data
				.dispatch( 'core/block-editor' )
				.selectBlock(
					wp.data.select( 'core/block-editor' ).getBlocks()[ 0 ]
						.clientId
				)
		);
		await page
			.getByRole( 'tab', { name: 'Settings', exact: true } )
			.click();
		await page
			.getByRole( 'button', { name: item.panel, exact: true } )
			.click();
		await setCustomColor( page, item.label, '12345680' );
		await expect
			.poll( () =>
				page.evaluate(
					( styleKey ) =>
						wp.data.select( 'core/block-editor' ).getBlocks()[ 0 ]
							?.attributes?.[ styleKey ],
					item.key
				)
			)
			.toMatchObject( { [ item.field ]: '#12345680' } );
		await page.getByRole( 'button', { name: 'Save', exact: true } ).click();
		await expect
			.poll( () =>
				readWpJson( [
					'eval',
					`echo 'MDS_RS_TEST_JSON:' . wp_json_encode(parse_blocks(get_post_field('post_content', ${ fixture.state.host }, 'raw'))[0]['attrs']);`,
				] )
			)
			.toMatchObject( { [ item.key ]: { [ item.field ]: '#12345680' } } );
		await page.goto( fixture.hostUrl );
		await expect( page.locator( item.selector ) ).toHaveCSS(
			'background-color',
			'rgba(18, 52, 86, 0.5)'
		);
	}
} );

test( 'baseline: frontend fallbacks, Gutenberg metadata, and settings save', async ( {
	page,
	fixture,
} ) => {
	test.setTimeout( 120_000 );
	const origin = new URL( process.env.MDS_RS_TEST_URL ).origin;
	await page.route( '**/*', ( route ) =>
		new URL( route.request().url() ).origin === origin
			? route.continue()
			: route.abort()
	);

	await test.step( 'Release and Artist fallbacks render metadata, links, and discography', async () => {
		expect( ( await page.goto( fixture.releaseUrl ) ).status() ).toBe(
			200
		);
		const fallback = page.locator( '.mds-release-fallback' );
		await expect(
			fallback.getByText( fixture.label, { exact: true } )
		).toBeVisible();
		await expect(
			fallback.getByRole( 'link', { name: /spotify/i } )
		).toHaveAttribute( 'href', fixture.spotify );

		expect( ( await page.goto( fixture.artistUrl ) ).status() ).toBe( 200 );
		const artistFallback = page.locator( '.mds-artist-fallback' );
		await expect(
			artistFallback.getByRole( 'link', { name: fixture.title } )
		).toHaveAttribute( 'href', fixture.releaseUrl );
	} );

	await test.step( 'Release workspace saves metadata and excerpt', async () => {
		await login( page, fixture );
		await page.goto(
			`/wp-admin/post.php?post=${ fixture.state.release }&action=edit`
		);
		await expect( page.locator( '#postcustom' ) ).toHaveCount( 0 );
		const labelField = page.getByLabel( 'Record Label', { exact: true } );
		await expect( labelField ).toBeVisible();
		const label = `${ fixture.label } edited`;
		const excerpt = `Smoke excerpt ${ fixture.label }`;
		await labelField.fill( label );
		await page.locator( '#title' ).fill( `${ fixture.title } edited` );
		await page.locator( '#excerpt' ).fill( excerpt );
		await page
			.getByRole( 'button', { name: 'Update', exact: true } )
			.click();
		await expect
			.poll( () =>
				readWpJson( [
					'eval',
					`echo 'MDS_RS_TEST_JSON:' . wp_json_encode(get_post_meta(${ fixture.state.release }, 'record_label', true));`,
				] )
			)
			.toBe( label );
		expect(
			readWpJson( [
				'eval',
				`echo 'MDS_RS_TEST_JSON:' . wp_json_encode(get_post_field('post_excerpt', ${ fixture.state.release }, 'raw'));`,
			] )
		).toBe( excerpt );
	} );

	await test.step( 'Design Studio persists component defaults and provider identity', async () => {
		await page.goto( '/wp-admin/themes.php?page=mds-design-studio' );
		const component = page.locator( '.mds-ds-component-picker select' );
		await expect( component ).toBeEnabled( { timeout: 30_000 } );
		await component.selectOption( 'mds-rs-artist-discography' );
		await expect( component ).toBeEnabled( { timeout: 30_000 } );
		await page.getByLabel( 'Stripe table rows', { exact: true } ).check();
		await component.selectOption( 'mds-rs-release-links' );
		await expect( component ).toBeEnabled( { timeout: 30_000 } );
		await page
			.getByLabel( 'Open provider links in a new tab', { exact: true } )
			.uncheck();
		await page
			.getByRole( 'button', { name: 'Add provider', exact: true } )
			.click();
		const newProvider = page
			.locator( '.mds-ui-accordion-card' )
			.filter( { hasText: 'New Provider' } )
			.last();
		await newProvider
			.getByRole( 'button', { name: /New Provider/ } )
			.click();
		await newProvider
			.getByLabel( 'Provider name (fixed after creation)', {
				exact: true,
			} )
			.fill( fixture.label );
		await page
			.getByRole( 'button', { name: 'Publish Design', exact: true } )
			.click();
		await expect(
			page.getByText( 'Design Studio changes published.' )
		).toBeVisible();
		const providers = readWpJson( [
			'eval',
			"echo 'MDS_RS_TEST_JSON:' . wp_json_encode(get_option('mds_rs_providers'));",
		] );
		expect( providers ).toEqual(
			expect.arrayContaining( [
				expect.objectContaining( { name: fixture.label } ),
			] )
		);
		const presentationPolicy = readWpJson( [
			'eval',
			"echo 'MDS_RS_TEST_JSON:' . wp_json_encode(get_option('mds_sm_presentation_policy'));",
		] );
		expect( presentationPolicy ).toMatchObject( {
			components: {
				'artist-discography': { tableStyles: { striped: true } },
			},
		} );
		expect(
			presentationPolicy.components?.[ 'release-links' ]?.newTab ?? false
		).toBe( false );
	} );

	await test.step( 'Existing blocks inherit defaults while explicit overrides win', async () => {
		const name = 'mds-rs/release-links';
		const inherited = { releaseId: fixture.state.release };
		const explicit = { ...inherited, newTab: true };
		saveMarkup(
			fixture.state.host,
			`<!-- wp:${ name } ${ JSON.stringify(
				inherited
			) } /--><!-- wp:${ name } ${ JSON.stringify( explicit ) } /-->`
		);
		await page.goto( fixture.hostUrl );
		const links = page.locator(
			'.wp-block-mds-rs-release-links .mds-release-links__link[aria-label="Spotify"]'
		);
		await expect( links ).toHaveCount( 2 );
		await expect( links.nth( 0 ) ).not.toHaveAttribute( 'target' );
		await expect( links.nth( 1 ) ).toHaveAttribute( 'target', '_blank' );
		runWpCli( [ 'eval', "delete_option('mds_sm_presentation_policy');" ] );
	} );

	await test.step( 'CSV transfer and Artist admin views remain usable', async () => {
		await page.goto(
			'/wp-admin/admin.php?page=mds-release-settings&subtab=system-manager-transfer'
		);
		await expect(
			page.getByRole( 'button', { name: 'Export Catalog (CSV)' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'textbox', { name: 'Import Releases JSON Array' } )
		).toBeVisible();

		await page.goto(
			`/wp-admin/post.php?post=${ fixture.state.artist }&action=edit`
		);
		await expect(
			page.getByLabel( 'Official Website URL', { exact: true } )
		).toBeVisible();
	} );
} );
