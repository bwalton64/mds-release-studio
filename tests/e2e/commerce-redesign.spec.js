const { test, expect } = require( '@playwright/test' );
const { execFileSync } = require( 'node:child_process' );

const PHP_BIN =
	'C:\\Users\\Brian\\AppData\\Roaming\\Local\\lightning-services\\php-8.2.29+0\\bin\\win64\\php.exe';
const PHP_INI =
	'C:\\Users\\Brian\\AppData\\Roaming\\Local\\run\\y0ABrIuRL\\conf\\php\\php.ini';
const HELPER =
	'C:\\Users\\Brian\\.gemini\\antigravity\\brain\\3debe574-2eeb-4d00-8515-3d972d93e27a\\scratch\\e2e-pw-helper.php';

function runHelper( args ) {
	const raw = execFileSync( PHP_BIN, [ '-c', PHP_INI, HELPER, ...args ], {
		encoding: 'utf8',
		stdio: [ 'ignore', 'pipe', 'pipe' ],
	} ).trim();
	const lines = raw.split( /\r?\n/ ).filter( ( l ) => l.trim().length > 0 );
	return lines[ lines.length - 1 ] || '';
}

test( 'MDS Commerce Redesign E2E: Screens 1-4 (Settings, Artist Studio, Release Studio, Backstage Commerce Ops)', async ( {
	browser,
} ) => {
	test.setTimeout( 180000 );
	const creds = JSON.parse( runHelper( [ 'seed' ] ) );
	const consoleErrors = [];
	const pageErrors = [];
	const httpErrors = [];

	try {
		const context = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 900 },
		} );
		const page = await context.newPage();

		page.on( 'console', ( m ) => {
			if (
				m.type() === 'error' &&
				! m.text().includes( 'Permissions policy violation: unload' )
			) {
				consoleErrors.push( m.text() );
			}
		} );
		page.on( 'pageerror', ( e ) => pageErrors.push( String( e ) ) );
		page.on( 'response', ( r ) => {
			if ( r.status() >= 400 && ! r.url().includes( 'favicon.ico' ) ) {
				httpErrors.push( `${ r.status() } ${ r.url() }` );
			}
		} );

		// Login to Hub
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

		// ================================================================
		// SCREEN 1: Release Studio -> Settings -> Commerce
		// ================================================================
		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings&subtab=commerce',
			{ waitUntil: 'domcontentloaded' }
		);
		const s1Panel = page.locator( '[data-mds-commerce-settings="true"]' );
		await expect(
			s1Panel,
			'Screen 1 CommerceSettingsPanel mounts'
		).toBeVisible( { timeout: 15000 } );
		await expect( s1Panel ).toContainText( '1. Connected Storefronts' );
		await expect( s1Panel ).toContainText( '2. Print-on-Demand Vendors' );
		await expect( s1Panel ).toContainText(
			'3. Storefront & Product Defaults'
		);
		await expect( s1Panel ).toContainText( 'Kunaki' );
		await expect( s1Panel ).toContainText( 'elasticStage' );

		// Click AI Commerce Setup Advisor
		await s1Panel
			.getByRole( 'button', { name: 'Run AI Setup Audit' } )
			.click();
		await expect( s1Panel.locator( 'pre' ) ).toBeVisible( {
			timeout: 20000,
		} );
		console.log(
			'[PASS] Screen 1: Settings -> Commerce + AI Setup Advisor'
		);

		// ================================================================
		// SCREEN 2: Artist / Commerce Studio (Artist 70)
		// ================================================================
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		const artTrigger = page
			.locator(
				'#mds-cm-cpt-modal-trigger, button:has-text("Commerce Studio")'
			)
			.first();
		await expect(
			artTrigger,
			'Artist Commerce Studio trigger visible'
		).toBeVisible( { timeout: 15000 } );
		await artTrigger.click();

		const dialog = page
			.locator( '[role="dialog"]:not(#wp-link-wrap)' )
			.last();
		await expect(
			dialog,
			'Artist Commerce Studio modal opens'
		).toBeVisible( { timeout: 15000 } );
		await expect( dialog ).toContainText( 'Overview' );
		await expect( dialog ).toContainText( 'Store Manager' );
		await expect( dialog ).toContainText( 'Catalog Manager' );

		// Overview AI Monetization Audit
		await dialog
			.getByRole( 'button', { name: 'Run Monetization Audit' } )
			.click();
		await expect( dialog.locator( 'pre.mds-cm-ai-pre' ) ).toBeVisible( {
			timeout: 20000,
		} );

		// Store Manager tab
		await dialog
			.locator( 'button, [role="tab"]' )
			.filter( { hasText: 'Store Manager' } )
			.first()
			.click();
		await expect( dialog ).toContainText( '1. Assigned Storefronts' );
		await expect( dialog ).toContainText( '2. Default Format Strategy' );

		// Catalog Manager tab
		await dialog
			.locator( 'button, [role="tab"]' )
			.filter( { hasText: 'Catalog Manager' } )
			.first()
			.click();
		await expect( dialog ).toContainText( 'Open Release Studio' );
		await expect( dialog ).toContainText(
			'AI Store Collection Copy & Bundle Ideas'
		);

		await page.keyboard.press( 'Escape' );
		console.log(
			'[PASS] Screen 2: Artist / Commerce Studio (Overview, Store Manager, Catalog Manager + AI)'
		);

		// ================================================================
		// SCREEN 3: Release / Commerce Studio (Release 92)
		// ================================================================
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=92&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		const relTrigger = page
			.locator(
				'#mds-cm-cpt-modal-trigger, button:has-text("Commerce Studio")'
			)
			.first();
		await expect(
			relTrigger,
			'Release Commerce Studio trigger visible'
		).toBeVisible( { timeout: 15000 } );
		await relTrigger.click();

		const relDialog = page
			.locator( '[role="dialog"]:not(#wp-link-wrap)' )
			.last();
		await expect(
			relDialog,
			'Release Commerce Studio modal opens'
		).toBeVisible( { timeout: 15000 } );
		for ( const tabName of [
			'Overview',
			'Product Manager',
			'Product Variations',
			'Store Promotions',
			'OnDemand Products',
		] ) {
			await expect(
				relDialog,
				`Release tab ${ tabName } present`
			).toContainText( tabName );
		}

		// Overview AI Release Pricing
		await relDialog
			.getByRole( 'button', { name: 'Get Pricing & Launch Advice' } )
			.click();
		await expect( relDialog.locator( 'pre.mds-cm-ai-pre' ) ).toBeVisible( {
			timeout: 20000,
		} );

		// Product Manager tab + AI SEO Copy
		await relDialog
			.locator( 'button, [role="tab"]' )
			.filter( { hasText: 'Product Manager' } )
			.first()
			.click();
		await expect( relDialog ).toContainText(
			'AI SEO Product Copy & Smart Drift Merge'
		);
		await relDialog
			.getByRole( 'button', { name: 'Generate SEO Product Copy' } )
			.click();
		await expect( relDialog.locator( 'pre.mds-cm-ai-pre' ) ).toBeVisible( {
			timeout: 20000,
		} );

		// Product Variations tab
		await relDialog
			.locator( 'button, [role="tab"]' )
			.filter( { hasText: 'Product Variations' } )
			.first()
			.click();
		await expect( relDialog ).toContainText(
			'AI Edition & Upsell Suggester'
		);

		// Store Promotions tab
		await relDialog
			.locator( 'button, [role="tab"]' )
			.filter( { hasText: 'Store Promotions' } )
			.first()
			.click();
		await expect( relDialog ).toContainText(
			'AI Launch Promo & Coupon Generator'
		);

		// OnDemand Products tab — verify zero credit-nagging and working Settings link
		await relDialog
			.locator( 'button, [role="tab"]' )
			.filter( { hasText: 'OnDemand Products' } )
			.first()
			.click();
		await expect( relDialog ).not.toContainText( '1–2 Credits' );
		const vendorSettingsHref = await relDialog
			.locator( 'a:has-text("Vendor Settings")' )
			.getAttribute( 'href' );
		expect(
			vendorSettingsHref || '',
			'Vendor Settings points to Settings -> Commerce'
		).toContain( 'page=mds-release-settings&subtab=commerce' );
		expect(
			vendorSettingsHref || '',
			'Vendor Settings does NOT point to dead page=mds-commerce'
		).not.toContain( 'page=mds-commerce' );

		await page.keyboard.press( 'Escape' );
		console.log(
			'[PASS] Screen 3: Release / Commerce Studio (All 5 tabs + AI + Vendor Settings link)'
		);

		// ================================================================
		// SCREEN 4: MDS Backstage -> Catalog & Rights -> Commerce Ops
		// ================================================================
		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-backstage',
			{ waitUntil: 'domcontentloaded' }
		);
		const catNav = page
			.locator( 'button, [role="tab"], a' )
			.filter( { hasText: 'Catalog & Rights' } )
			.first();
		await expect(
			catNav,
			'Backstage Catalog & Rights nav visible'
		).toBeVisible( { timeout: 15000 } );
		await catNav.click();
		const opsTab = page
			.locator( 'button, [role="tab"]' )
			.filter( { hasText: 'Commerce Ops' } )
			.first();
		await expect(
			opsTab,
			'Backstage Catalog & Rights -> Commerce Ops tab visible'
		).toBeVisible( { timeout: 15000 } );
		await opsTab.click();

		const opsPanel = page.locator(
			'[data-mds-backstage-commerce-ops="true"]'
		);
		await expect(
			opsPanel,
			'Backstage Commerce Ops panel mounts'
		).toBeVisible( { timeout: 15000 } );
		await expect( opsPanel ).toContainText( 'Catalog Store Health' );
		await expect( opsPanel ).toContainText(
			'On-Demand Fulfillment Orders'
		);
		await opsPanel
			.getByRole( 'button', { name: 'Generate Label Briefing' } )
			.click();
		await expect( opsPanel.locator( 'pre' ) ).toBeVisible( {
			timeout: 20000,
		} );
		console.log(
			'[PASS] Screen 4: MDS Backstage -> Catalog & Rights -> Commerce Ops + AI Briefing'
		);

		expect( pageErrors, 'Zero uncaught page errors' ).toEqual( [] );
		expect( httpErrors, 'Zero HTTP 4xx/5xx responses' ).toEqual( [] );
		expect( consoleErrors, 'Zero console errors' ).toEqual( [] );

		await context.close();
	} finally {
		runHelper( [ 'cleanup' ] );
	}
} );
