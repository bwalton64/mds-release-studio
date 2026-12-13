const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

function runHelper( args ) {
	return runSuiteHelper( args );
}

function log( ...parts ) {
	process.stdout.write( `${ parts.join( ' ' ) }\n` );
}

async function verifyUnifiedStudio(
	page,
	postTitle,
	minGroups = 3,
	minNavItems = 8
) {
	const consoleErrors = [];
	const pageErrors = [];
	const httpErrors = [];

	const onConsole = ( m ) => {
		if (
			m.type() === 'error' &&
			! m.text().includes( 'Permissions policy violation' )
		) {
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
		const btn = page.locator( '.mds-ui-toolkit-trigger' ).first();
		await expect( btn, 'Backstage Toolkit trigger visible' ).toBeVisible( {
			timeout: 10000,
		} );
		const hasTriggerIcon =
			( await btn
				.locator( '.mds-ui-toolkit-trigger-logo svg' )
				.count() ) > 0;
		expect(
			hasTriggerIcon,
			'Backstage Toolkit trigger has the brand logo'
		).toBe( true );

		await btn.click();
		const frame = page.locator( '.mds-ui-app-modal-frame' ).first();
		await expect(
			frame,
			`Backstage Toolkit opens unified ${ postTitle }`
		).toBeVisible( { timeout: 8000 } );
		await expect(
			frame.locator( '.mds-ui-app-modal-title' ),
			'Unified Toolkit title'
		).toHaveText( 'Backstage Toolkit' );

		// 1. Flush-docked sidebar exists inside StudioModalShell, and NO nested legacy sidebar inside <main>
		const dockedNavCount = await frame
			.locator( '.mds-ui-app-modal-body > nav.mds-ui-app-modal-nav' )
			.count();
		const nestedSidebarCount = await frame
			.locator(
				'.mds-ui-app-modal-main .mds-cr-app-sidebar, .mds-ui-app-modal-main .mds-cm-app-sidebar'
			)
			.count();
		const navBtnCount = await frame
			.locator( '.mds-ui-app-modal-nav .mds-ui-app-modal-nav-btn' )
			.count();
		const navGroupCount = await frame
			.locator( '.mds-ui-app-modal-nav .mds-ui-app-modal-nav-group' )
			.count();
		const navIconCount = await frame
			.locator( '.mds-ui-app-modal-nav .mds-ui-app-modal-nav-btn svg' )
			.count();

		// 2. The shared Toolkit Overview renders immediately.
		const overviewCount = await frame
			.getByRole( 'button', { name: 'Overview', exact: true } )
			.count();
		const dashboardCount = await frame
			.getByRole( 'button', { name: 'Dashboard', exact: true } )
			.count();
		const mainText = await frame
			.locator( '.mds-ui-app-modal-main' )
			.innerText();
		const hasOverview = mainText.trim().length > 0;
		const hasObjectObject = mainText.includes( '[object Object]' );

		log(
			`[TOOLKIT] ${ postTitle }: dockedNav=${ dockedNavCount }, nestedSidebar=${ nestedSidebarCount }, navGroups=${ navGroupCount }, navBtns=${ navBtnCount }, navIcons=${ navIconCount }, overview=${ hasOverview }, httpErrs=${ httpErrors.length }, consoleErrs=${ consoleErrors.length }`
		);

		expect(
			dockedNavCount,
			`${ postTitle } has flush-docked StudioModalShell sidebar`
		).toBe( 1 );
		expect(
			nestedSidebarCount,
			`${ postTitle } has zero disconnected nested sidebars`
		).toBe( 0 );
		expect(
			navGroupCount,
			`${ postTitle } groups all installed workflows`
		).toBeGreaterThanOrEqual( minGroups );
		expect(
			navBtnCount,
			`${ postTitle } sidebar has nav items`
		).toBeGreaterThanOrEqual( minNavItems );
		expect(
			navIconCount,
			`${ postTitle } sidebar items have icons`
		).toBeGreaterThanOrEqual( minNavItems );
		expect(
			overviewCount,
			`${ postTitle } keeps one shared Toolkit Overview`
		).toBe( 1 );
		expect(
			dashboardCount,
			`${ postTitle } has no duplicate Dashboard tab`
		).toBe( 0 );
		expect(
			hasOverview,
			`${ postTitle } renders Toolkit Overview content immediately`
		).toBe( true );
		expect(
			await frame
				.locator(
					'.mds-ui-tier-badge, .mds-ui-studio-tier, .mds-ui-header-pill.is-tier-pro, .mds-ui-header-pill.is-tier-free'
				)
				.count()
		).toBe( 0 );
		expect( hasObjectObject, `${ postTitle } has no [object Object]` ).toBe(
			false
		);
		expect( pageErrors, `${ postTitle } zero pageErrors` ).toEqual( [] );
		expect( httpErrors, `${ postTitle } zero HTTP 4xx/5xx` ).toEqual( [] );
		expect(
			consoleErrors,
			`${ postTitle } zero MDS consoleErrors`
		).toEqual( [] );

		// Close modal cleanly via Escape
		await page.keyboard.press( 'Escape' );
		await expect( frame ).toBeHidden( { timeout: 5000 } );
	} finally {
		page.off( 'console', onConsole );
		page.off( 'pageerror', onPageError );
		page.off( 'response', onResp );
	}
}

test( 'Verify Unified Record Toolkits on Release 92 & Artist 70', async ( {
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

		// Release 92: one Toolkit grouping Catalog, Commerce, and Promotion.
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=92&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		await page.waitForTimeout( 1500 );
		await page.evaluate( () => {
			const d = document.getElementById( 'post-lock-dialog' );
			if ( d ) {
				d.remove();
			}
		} );
		await verifyUnifiedStudio( page, 'Release Studio', 3, 12 );

		// Artist 70: one Toolkit grouping Catalog, Commerce, and Frontstage.
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		await page.waitForTimeout( 1500 );
		await page.evaluate( () => {
			const d = document.getElementById( 'post-lock-dialog' );
			if ( d ) {
				d.remove();
			}
		} );
		await verifyUnifiedStudio( page, 'Artist Studio', 3, 8 );

		await context.close();
	} finally {
		runHelper( [ 'cleanup' ] );
	}
} );
