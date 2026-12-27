const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

test( 'Release Studio Dashboard — Clean Header, Zero KPIs, All-Entity Needs Attention & Jump Search', async ( {
	browser,
} ) => {
	test.setTimeout( 120000 );
	const creds = JSON.parse( runSuiteHelper( [ 'seed' ] ) );
	const consoleErrors = [];
	const pageErrors = [];
	const httpErrors = [];
	let context;

	try {
		context = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 900 },
		} );
		const page = await context.newPage();

		page.on( 'console', ( msg ) => {
			if (
				msg.type() === 'error' &&
				! /Permissions policy violation: unload/i.test( msg.text() )
			) {
				consoleErrors.push( msg.text() );
			}
		} );
		page.on( 'pageerror', ( err ) => pageErrors.push( String( err ) ) );
		page.on( 'response', ( res ) => {
			if ( res.status() >= 400 ) {
				httpErrors.push(
					`${ res.status() } ${ res.request().method() } ${ res.url() }`
				);
			}
		} );

		await page.goto( 'http://bgw-dev.local/wp-login.php', {
			waitUntil: 'domcontentloaded',
		} );
		await page.fill( '#user_login', creds.username );
		await page.fill( '#user_pass', creds.password );
		await Promise.all( [
			page.waitForURL( /\/wp-admin\//, {
				waitUntil: 'domcontentloaded',
				timeout: 45000,
			} ),
			page.click( '#wp-submit' ),
		] );

		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-studio',
			{ waitUntil: 'domcontentloaded' }
		);
		await expect( page.locator( '.mds-ui-header' ) ).toBeVisible( {
			timeout: 15000,
		} );

		// 1. Header has zero ghost action buttons and zero Artist/Label mode switchers.
		await expect(
			page.locator( '.mds-ui-header .mds-ui-ghost-btn' )
		).toHaveCount( 0 );
		await expect( page.locator( '.mds-ui-kpi-grid' ) ).toHaveCount( 0 );
		await expect( page.locator( '.mds-ui-info-box' ) ).toHaveCount( 0 );
		await expect( page.locator( '[data-mode="artist"], [data-mode="label"]' ) ).toHaveCount( 0 );

		// 2. Suite navigation includes Attributes (renamed from Manage).
		await expect(
			page.locator( '.mds-ui-header-navigation__trigger', {
				hasText: 'Attributes',
			} )
		).toBeVisible();

		// 3. Action bar & Jump Search work.
		await expect(
			page.locator( '.mds-rs-dash-toolbar a', {
				hasText: '+ New Release',
			} )
		).toBeVisible();
		const jumpInput = page.locator( '.mds-rs-dash-jump__input' );
		await expect( jumpInput ).toBeVisible();
		await jumpInput.fill( 'a' );
		await expect(
			page.locator( '.mds-rs-dash-jump__results' )
		).toBeVisible();
		await jumpInput.fill( '' );

		// 4. Needs Attention card renders with all-entity filters and clickable rows.
		const needsCard = page
			.locator( '.mds-ui-standard-card' )
			.filter( { hasText: 'Needs Attention' } );
		await expect( needsCard ).toBeVisible();
		for ( const label of [ 'All', 'Releases', 'Artists', 'Labels' ] ) {
			const btn = needsCard
				.locator( '.mds-rs-dash-filters button' )
				.filter( { hasText: new RegExp( '^' + label + '\\s*\\(' ) } );
			await expect( btn ).toBeVisible();
			await btn.click();
		}

		// 5. No static companion brochure widgets rendered.
		await expect(
			page.locator( '.mds-ui-standard-card', {
				hasText: /Catalog, Metadata & Rights Studio|Commerce — Stores|Frontstage — Profiles|Promote — Campaigns/,
			} )
		).toHaveCount( 0 );

		expect( pageErrors, 'No uncaught page errors' ).toEqual( [] );
		expect( httpErrors, 'No HTTP 4xx/5xx errors' ).toEqual( [] );
		expect( consoleErrors, 'No console errors' ).toEqual( [] );
	} finally {
		if ( context ) {
			await context.close().catch( () => {} );
		}
		try {
			runSuiteHelper( [ 'cleanup' ] );
		} catch ( _e ) {}
	}
} );
