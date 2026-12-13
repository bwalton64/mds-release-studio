const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

test( 'Release Studio dashboard uses the MDS Dashboard Deck', async ( {
	browser,
} ) => {
	test.setTimeout( 120000 );
	const creds = JSON.parse( runSuiteHelper( [ 'seed' ] ) );
	const baseUrl = process.env.MDS_RS_TEST_URL.replace( /\/$/, '' );
	const context = await browser.newContext( {
		ignoreHTTPSErrors: true,
		viewport: { width: 1440, height: 900 },
	} );
	const page = await context.newPage();

	try {
		await page.goto( `${ baseUrl }/wp-login.php`, {
			waitUntil: 'domcontentloaded',
		} );
		await page.fill( '#user_login', creds.username );
		await page.fill( '#user_pass', creds.password );
		await Promise.all( [
			page.waitForURL( /\/wp-admin\//, { timeout: 45000 } ),
			page.click( '#wp-submit' ),
		] );

		await page.goto(
			`${ baseUrl }/wp-admin/admin.php?page=mds-release-studio`,
			{ waitUntil: 'domcontentloaded' }
		);
		await expect( page.locator( '.mds-ui-dashboard-deck' ) ).toBeVisible( {
			timeout: 15000,
		} );
		await expect(
			page.locator( '.mds-ui-studio-catalog-summary .mds-ui-kpi' )
		).toHaveCount( 3 );
		await expect(
			page.getByRole( 'heading', { name: 'Upcoming' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'heading', { name: 'Needs Attention' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: 'Screen Options', exact: true } )
		).toBeVisible();

		await page
			.getByRole( 'button', { name: 'Screen Options', exact: true } )
			.click();
		await page.getByRole( 'button', { name: 'Reset Layout' } ).click();
		const screenOptions = page.getByRole( 'button', {
			name: 'Screen Options',
			exact: true,
		} );
		if (
			( await screenOptions.getAttribute( 'aria-expanded' ) ) === 'true'
		) {
			await screenOptions.click();
		}
		const initialTitles = await page
			.locator(
				'.mds-ui-dashboard-deck .mds-ui-settings-section-card h2'
			)
			.allTextContents();
		const firstHandle = page.getByRole( 'button', {
			name: /Reorder Upcoming/,
		} );
		await firstHandle.focus();
		await firstHandle.press( 'ArrowDown' );
		await expect
			.poll( () =>
				page
					.locator(
						'.mds-ui-dashboard-deck .mds-ui-settings-section-card h2'
					)
					.allTextContents()
			)
			.not.toEqual( initialTitles );

		await screenOptions.click();
		await page.getByRole( 'button', { name: 'Reset Layout' } ).click();
		await expect
			.poll( () =>
				page
					.locator(
						'.mds-ui-dashboard-deck .mds-ui-settings-section-card h2'
					)
					.allTextContents()
			)
			.toEqual( initialTitles );

		await page.getByRole( 'radio', { name: 'Label', exact: true } ).check();
		await expect(
			page.locator( '[data-mode="label"] .mds-ui-kpi' )
		).toHaveCount( 4 );
		await expect(
			page.locator( '[data-mode="label"] .mds-ui-dashboard-deck' )
		).toBeVisible();
		await expect(
			page.getByRole( 'heading', {
				name: 'Release Pipeline',
				exact: true,
			} )
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: 'Screen Options', exact: true } )
		).toBeVisible();

		await page.setViewportSize( { width: 320, height: 800 } );
		const overflow = await page.evaluate(
			() =>
				document.documentElement.scrollWidth >
				document.documentElement.clientWidth
		);
		expect( overflow ).toBe( false );

		await page.setViewportSize( { width: 1440, height: 900 } );
		await page.goto(
			`${ baseUrl }/wp-admin/admin.php?page=mds-release-settings`,
			{ waitUntil: 'domcontentloaded' }
		);
		const settingsDeck = page.locator( '.mds-ui-settings-deck' );
		await expect( settingsDeck ).toBeVisible( { timeout: 15000 } );
		const settingsTitles = await settingsDeck
			.locator( '.mds-ui-settings-section-card h2' )
			.allTextContents();
		const settingsGrip = settingsDeck
			.locator( '.mds-ui-settings-section-grip' )
			.first();
		await settingsGrip.focus();
		await settingsGrip.press( 'ArrowDown' );
		await expect
			.poll( () =>
				settingsDeck
					.locator( '.mds-ui-settings-section-card h2' )
					.allTextContents()
			)
			.not.toEqual( settingsTitles );
	} finally {
		await context.close();
		runSuiteHelper( [ 'cleanup' ] );
	}
} );
