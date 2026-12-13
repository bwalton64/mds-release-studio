const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

function runHelper( args ) {
	return runSuiteHelper( args );
}

function log( ...parts ) {
	process.stdout.write( `${ parts.join( ' ' ) }\n` );
}

async function verifyCoreSpa( page, label, url, clickSettingsTab = false ) {
	const consoleErrors = [];
	const pageErrors = [];
	const httpErrors = [];

	const onConsole = ( m ) => {
		if ( m.type() === 'error' ) {
			consoleErrors.push( m.text() );
		}
	};
	const onPageError = ( e ) => pageErrors.push( String( e ) );
	const onResp = ( r ) => {
		if ( r.status() >= 400 ) {
			httpErrors.push( `${ r.status() } ${ r.url() }` );
		}
	};

	page.on( 'console', onConsole );
	page.on( 'pageerror', onPageError );
	page.on( 'response', onResp );

	try {
		await page.goto( url, { waitUntil: 'domcontentloaded' } );
		await expect(
			page.locator( '.mds-ui-header' ).first(),
			`${ label } renders unified PageShell header`
		).toBeVisible( { timeout: 10000 } );
		await expect(
			page.locator( '.mds-ui-tabs .mds-ui-tab' ).first(),
			`${ label } renders horizontal PageShell.tabs`
		).toBeVisible();

		const badHeaderBtns = await page
			.locator( '.mds-ui-header .button' )
			.count();
		expect(
			badHeaderBtns,
			`${ label } has zero blue WP .button inside dark header`
		).toBe( 0 );

		if ( clickSettingsTab ) {
			await page
				.locator( '.mds-ui-tabs .mds-ui-tab' )
				.filter( { hasText: 'Settings' } )
				.first()
				.click();
			await page
				.locator( '.mds-ui-settings-shell' )
				.first()
				.waitFor( { state: 'visible', timeout: 8000 } )
				.catch( () => {} );
		}

		const settingsShellCount = await page
			.locator( '.mds-ui-settings-shell' )
			.count();
		const subtabsCount = await page
			.locator( '.mds-ui-subtabs .mds-ui-subtab' )
			.count();
		const topTabCount = await page
			.locator( '.mds-ui-tabs .mds-ui-tab' )
			.count();
		log(
			`[CORE SPA] ${ label }: topTabs=${ topTabCount }, subtabs=${ subtabsCount }, badHeaderBtns=${ badHeaderBtns }, httpErrs=${ httpErrors.length }, consoleErrs=${ consoleErrors.length }`
		);

		if ( clickSettingsTab || label.includes( 'Settings' ) ) {
			expect(
				settingsShellCount,
				`${ label } renders unified SettingsShell`
			).toBeGreaterThanOrEqual( 1 );
			const minimumSubtabs = 'Release Studio Settings' === label ? 1 : 4;
			expect(
				subtabsCount,
				`${ label } renders unified MdsAdminUi.SubTabs`
			).toBeGreaterThanOrEqual( minimumSubtabs );
		}
		expect( pageErrors, `${ label } zero pageErrors` ).toEqual( [] );
		expect( httpErrors, `${ label } zero HTTP 4xx/5xx` ).toEqual( [] );
		expect( consoleErrors, `${ label } zero consoleErrors` ).toEqual( [] );
	} finally {
		page.off( 'console', onConsole );
		page.off( 'pageerror', onPageError );
		page.off( 'response', onResp );
	}
}

test( 'Verify Unified PageShell & SubTabs Parity Across All 3 Core Plugins', async ( {
	browser,
} ) => {
	test.setTimeout( 180000 );
	const creds = JSON.parse( runHelper( [ 'seed' ] ) );
	try {
		const context = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 900 },
		} );
		const page = await context.newPage();

		for ( const base of [
			'http://bgw-dev.local',
			'http://api.bgw-dev.local',
		] ) {
			await page.goto( `${ base }/wp-login.php`, {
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
		}

		await verifyCoreSpa(
			page,
			'MDS Backstage',
			'http://bgw-dev.local/wp-admin/options-general.php?page=mds-system-manager',
			false
		);
		await verifyCoreSpa(
			page,
			'Release Studio Dashboard',
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-studio',
			false
		);
		await verifyCoreSpa(
			page,
			'Release Studio Settings',
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings',
			false
		);
		await verifyCoreSpa(
			page,
			'MDS Cloud Gateway',
			'http://api.bgw-dev.local/wp-admin/admin.php?page=mds-cloud-gateway',
			true
		);

		await context.close();
	} finally {
		runHelper( [ 'cleanup' ] );
	}
} );
