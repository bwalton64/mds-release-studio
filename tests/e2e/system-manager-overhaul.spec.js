const { test, expect } = require( '@playwright/test' );
const AxeBuilder = require( '@axe-core/playwright' ).default;
const { runSuiteHelper } = require( './helpers/localwp-env' );

test( 'MDS System Manager & Pure Backstage Overhaul E2E + WCAG 2.2 AA', async ( {
	browser,
	request,
} ) => {
	test.setTimeout( 180000 );
	const creds = JSON.parse( runSuiteHelper( [ 'seed' ] ) );

	try {
		const context = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 920 },
		} );
		const page = await context.newPage();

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
			page.click( '#wp-submit', { timeout: 45000 } ),
		] );

		// Ensure MDS System Manager is active on bgw-dev.local.
		await page.goto( 'http://bgw-dev.local/wp-admin/plugins.php', {
			waitUntil: 'domcontentloaded',
			timeout: 45000,
		} );
		const activateBroker = page.locator(
			'tr[data-slug="mds-system-manager"] .activate a, tr[data-plugin="mds-system-manager/mds-system-manager.php"] .activate a'
		);
		if ( ( await activateBroker.count() ) > 0 ) {
			await Promise.all( [
				page.waitForLoadState( 'domcontentloaded', { timeout: 45000 } ),
				activateBroker.first().click( { timeout: 45000 } ),
			] );
		}

		// 1. WP Admin Menu Hygiene & Dashboard Widget
		await page.goto( 'http://bgw-dev.local/wp-admin/', {
			waitUntil: 'domcontentloaded',
		} );
		const brokerSettingsLink = page.locator(
			'#menu-settings a[href="options-general.php?page=mds-system-manager"]'
		);
		await expect(
			brokerSettingsLink,
			'Settings -> System Manager submenu exists'
		).toHaveCount( 1 );
		await expect( brokerSettingsLink ).toHaveText( 'System Manager' );

		const docsSettingsLink = page.locator(
			'#menu-settings a[href="options-general.php?page=mds-docs"]'
		);
		await expect(
			docsSettingsLink,
			'Settings -> MDS Docs suppressed when System Manager Hub is active'
		).toHaveCount( 0 );

		const backstageTopMenu = page.locator( '#toplevel_page_mds-backstage' );
		await expect(
			backstageTopMenu,
			'MDS Backstage top-level menu is retired'
		).toHaveCount( 0 );

		await expect(
			page.locator( '#mds_system_manager_status' ),
			'MDS System Manager WP Dashboard widget visible'
		).toBeVisible();

		// 2. Settings -> MDS System Manager SPA + Core Tabs + Interactive Persistence + WCAG 2.2 AA
		const consoleErrors = [];
		const pageErrors = [];
		const httpErrors = [];
		page.on( 'console', ( m ) => {
			if ( m.type() === 'error' ) {
				consoleErrors.push( m.text() );
			}
		} );
		page.on( 'pageerror', ( e ) => pageErrors.push( String( e ) ) );
		page.on( 'response', ( r ) => {
			if (
				r.url().includes( '/wp-json/mds-system-manager/v1/' ) &&
				r.status() >= 400
			) {
				httpErrors.push( `${ r.status() } ${ r.url() }` );
			}
		} );

		await page.goto(
			'http://bgw-dev.local/wp-admin/options-general.php?page=mds-system-manager',
			{ waitUntil: 'domcontentloaded' }
		);
		await expect( page.locator( '.mds-ui-header' ).first() ).toBeVisible( {
			timeout: 15000,
		} );

		// Preserve the approved WordPress admin-bar Diagnostics off-canvas tray.
		const diagnosticsLauncher = page.locator(
			'#wp-admin-bar-mds-diagnostics-tray .ab-item'
		);
		const diagnosticsPanel = page.locator( '#mds-diagnostics-panel' );
		await expect(
			diagnosticsLauncher,
			'Diagnostics remains in the WordPress admin bar'
		).toBeVisible();
		await diagnosticsLauncher.click();
		await expect( diagnosticsLauncher ).toHaveAttribute(
			'aria-expanded',
			'true'
		);
		await expect( diagnosticsPanel ).toBeVisible();
		await expect( diagnosticsPanel ).toBeFocused();
		await expect(
			diagnosticsPanel.locator( '[data-mds-diagnostics-tab="overview"]' )
		).toHaveAttribute( 'aria-current', 'page' );
		await diagnosticsPanel
			.locator( '[data-mds-diagnostics-tab="spy"]' )
			.click();
		await expect(
			diagnosticsPanel.locator( '[data-mds-diagnostics-pane="spy"]' )
		).toBeVisible();
		await diagnosticsPanel.locator( '.mds-diagnostics-close' ).click();
		await expect( diagnosticsPanel ).toBeHidden();
		await expect( diagnosticsLauncher ).toHaveAttribute(
			'aria-expanded',
			'false'
		);
		await expect( diagnosticsLauncher ).toBeFocused();

		// Verify all top-level Backplane tabs + Design Studio + Settings.
		for ( const label of [ 'Dashboard', 'Design Studio', 'Settings' ] ) {
			const tab = page
				.locator( '.mds-ui-tabs .mds-ui-tab' )
				.filter( { hasText: label } )
				.first();
			await expect( tab, `Top tab "${ label }" visible` ).toBeVisible();
			await tab.click();
		}

		// Verify all 7 detailed Settings SubTabs render inside Settings.
		for ( const sub of [
			'Account Settings',
			'License & Gateway',
			'Cache Management',
			'Secrets Vault',
			'AI & BYO-LLM',
			'Installed Plugins',
			'Diagnostics & Debug',
		] ) {
			const st = page
				.locator( '.mds-ui-subtabs .mds-ui-subtab' )
				.filter( { hasText: sub } )
				.first();
			await expect(
				st,
				`Detailed Settings subtab "${ sub }" visible`
			).toBeVisible();
			await st.click();
		}

		// Verify injected MDS Docs Documentation tab with full detailed settings.
		const docsTab = page
			.locator( '.mds-ui-tabs .mds-ui-tab' )
			.filter( { hasText: 'Documentation' } );
		if ( ( await docsTab.count() ) > 0 ) {
			await docsTab.first().click();
			await expect(
				page.locator( '.mds-docs-broker-tab' )
			).toBeVisible();
			await expect(
				page.locator( '#mds_docs_hub_page_id' )
			).toBeVisible();
			await expect(
				page.locator( '#mds_docs_github_pat' )
			).toBeVisible();
			await expect(
				page.getByRole( 'button', {
					name: 'Save & Flush Rewrite Rules',
				} )
			).toBeVisible();
			await expect(
				page.getByRole( 'button', {
					name: 'Rebuild Search Index & Flush Rewrites',
				} )
			).toBeVisible();
		}

		const a11y = await new AxeBuilder( { page } )
			.include( '#mds-system-manager-app-root' )
			.withTags( [ 'wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa' ] )
			.analyze();
		expect(
			a11y.violations,
			'Zero WCAG 2.2 AA violations in Settings -> MDS System Manager'
		).toEqual( [] );
		expect(
			httpErrors,
			'Zero HTTP 4xx/5xx from /mds-system-manager/v1/*'
		).toEqual( [] );
		expect( pageErrors, 'Zero pageErrors' ).toEqual( [] );
		expect( consoleErrors, 'Zero consoleErrors' ).toEqual( [] );

		// 3. Security: unauthenticated GET /wp-json/mds-system-manager/v1/bootstrap returns 401/403
		const unauthRes = await request.get(
			'http://bgw-dev.local/wp-json/mds-system-manager/v1/bootstrap'
		);
		expect(
			[ 401, 403 ],
			'Unauthenticated bootstrap request blocked'
		).toContain( unauthRes.status() );

		await context.close();
	} finally {
		runSuiteHelper( [ 'cleanup' ] );
	}
} );
