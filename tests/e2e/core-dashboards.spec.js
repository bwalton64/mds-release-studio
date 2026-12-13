const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

function runHelper( args ) {
	return runSuiteHelper( args );
}

async function verifyPortal( page, label, url, kind ) {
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
		await page.waitForTimeout( 700 );
		if ( kind === 'artist' ) {
			await expect(
				page.getByRole( 'heading', {
					name: 'Release Studio',
					exact: true,
				} ),
				`${ label } uses Release Studio name`
			).toBeVisible();
			await expect(
				page.getByRole( 'radio', { name: 'Artist', exact: true } ),
				`${ label } exposes Artist mode`
			).toBeChecked();
			await expect(
				page.getByRole( 'radio', { name: 'Label', exact: true } ),
				`${ label } exposes Label mode`
			).not.toBeChecked();
			await expect(
				page.locator( '.mds-ui-studio-home' ),
				`${ label } renders the populated-site artist portal`
			).toBeVisible( { timeout: 12000 } );
			await expect(
				page.locator( '.mds-ui-dashboard-deck' )
			).toBeVisible();
			await expect(
				page.locator(
					'.mds-ui-dashboard-deck .mds-ui-settings-section-card'
				)
			).toHaveCount( 6 );
			await expect(
				page.locator( '.mds-ui-next-action' ),
				`${ label } prioritizes one next action`
			).toBeVisible();
			await expect(
				page.locator( '.mds-ui-studio-catalog-summary' ),
				`${ label } renders release-state summary`
			).toContainText( 'Released Catalog' );
			await expect(
				page.locator( '.mds-ui-healthy-completed' ),
				`${ label } collapses healthy items`
			).toBeVisible();
			expect(
				await page.locator( '[data-mode="label"]' ).count(),
				`${ label } starts in Artist mode`
			).toBe( 0 );
			await page
				.getByRole( 'radio', { name: 'Label', exact: true } )
				.check();
			await expect(
				page.locator( '[data-mode="label"] .mds-ui-dashboard-deck' ),
				`${ label } renders compact Label reporting`
			).toBeVisible();
			await expect(
				page.locator(
					'[data-mode="label"] .mds-ui-settings-section-card'
				)
			).toHaveCount( 7 );
			for ( const labelText of [
				'Published Releases',
				'Published Artists',
				'Catalog Readiness',
				'Releases In Progress',
			] ) {
				await expect(
					page.getByText( labelText, { exact: true } )
				).toBeVisible();
			}
			await expect(
				page.getByRole( 'button', {
					name: 'Screen Options',
					exact: true,
				} ),
				`${ label } preserves Screen Options`
			).toBeVisible();
			expect(
				await page.evaluate( () =>
					window.localStorage.getItem( 'mds_release_studio_mode' )
				)
			).toBe( 'label' );
			await page.reload( { waitUntil: 'domcontentloaded' } );
			await expect(
				page.getByRole( 'radio', { name: 'Label', exact: true } ),
				`${ label } restores Label mode`
			).toBeChecked();
			await page
				.getByRole( 'radio', { name: 'Artist', exact: true } )
				.check();
			await expect(
				page.locator( '.mds-ui-studio-home' ),
				`${ label } returns to Artist runway`
			).toBeVisible();
		} else if ( label === 'MDS Backstage Dashboard' ) {
			await expect(
				page.locator( '#mds-system-manager-app-root' ),
				`${ label } renders the System Manager workspace`
			).toBeVisible( { timeout: 12000 } );
			await expect(
				page
					.locator( '.mds-ui-tabs .mds-ui-tab' )
					.filter( { hasText: 'General' } )
			).toBeVisible();
		} else {
			await expect(
				page.getByRole( 'heading', {
					name: 'AI Assistance & Diagnostics',
					exact: true,
				} ),
				`${ label } renders its control-plane diagnostics`
			).toBeVisible( { timeout: 12000 } );
			await expect(
				page.getByRole( 'heading', {
					name: 'Collection Operations',
					exact: true,
				} ),
				`${ label } presents collection state`
			).toBeVisible();
			await expect(
				page.getByRole( 'heading', {
					name: 'Operational Alerts',
					exact: true,
				} ),
				`${ label } renders operational health`
			).toBeVisible();
		}
		expect(
			await page.locator( '[data-mode="label"]' ).count(),
			`${ label } returns to Artist reporting before responsive checks`
		).toBe( 0 );
		await page.setViewportSize( { width: 320, height: 800 } );
		const layout = await page.evaluate( () => ( {
			scroll: document.documentElement.scrollWidth,
			viewport: window.innerWidth,
		} ) );
		expect(
			layout.scroll,
			`${ label } reflows at 320 CSS pixels`
		).toBeLessThanOrEqual( layout.viewport );
		await page.setViewportSize( { width: 1440, height: 900 } );
		expect( pageErrors, `${ label } zero pageErrors` ).toEqual( [] );
		expect( httpErrors, `${ label } zero HTTP 4xx/5xx` ).toEqual( [] );
		expect( consoleErrors, `${ label } zero consoleErrors` ).toEqual( [] );
	} finally {
		page.off( 'console', onConsole );
		page.off( 'pageerror', onPageError );
		page.off( 'response', onResp );
	}
}

test( 'Verify Active Audience-Specific Core Portals (WCAG 2.2 AA)', async ( {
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

		await verifyPortal(
			page,
			'Release Studio Dashboard',
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-studio',
			'artist'
		);
		await verifyPortal(
			page,
			'MDS Backstage Dashboard',
			'http://bgw-dev.local/wp-admin/options-general.php?page=mds-system-manager',
			'administrator'
		);
		await verifyPortal(
			page,
			'Cloud Gateway Dashboard',
			'http://api.bgw-dev.local/wp-admin/admin.php?page=mds-cloud-gateway',
			'administrator'
		);

		await context.close();
	} finally {
		runHelper( [ 'cleanup' ] );
	}
} );
