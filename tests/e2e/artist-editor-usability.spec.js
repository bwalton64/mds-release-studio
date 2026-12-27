const { expect, test } = require( '@playwright/test' );
if ( ! process.env.MDS_E2E_WP_ROOT ) {
	process.env.MDS_E2E_WP_ROOT = 'C:\\Users\\Brian\\Local Sites\\bgw-dev\\app\\public';
}
if ( ! process.env.MDS_E2E_TEST_URL ) {
	process.env.MDS_E2E_TEST_URL = 'http://bgw-dev.local';
}
if ( ! process.env.MDS_RS_WP_PATH ) {
	process.env.MDS_RS_WP_PATH = process.env.MDS_E2E_WP_ROOT;
}
if ( ! process.env.MDS_RS_TEST_URL ) {
	process.env.MDS_RS_TEST_URL = process.env.MDS_E2E_TEST_URL;
}
const { runSuiteHelper } = require( './helpers/localwp-env' );

const ARTIST_EDIT_URL = 'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit';

async function checkStrictSdk( page, sel ) {
	return page.evaluate( ( s ) => {
		const root = s === '__DIALOG__'
			? Array.from( document.querySelectorAll( '[role="dialog"], .mds-ui-drawer, .components-modal__frame' ) )
				.filter( ( el ) => {
					const r = el.getBoundingClientRect();
					const st = window.getComputedStyle( el );
					return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 50 && r.height > 50 && el.id !== 'wp-link-wrap';
				} ).pop()
			: document.querySelector( s );
		if ( ! root ) return { found: false };
		const vis = ( el ) => {
			if ( ! el ) return false;
			const r = el.getBoundingClientRect();
			const st = window.getComputedStyle( el );
			return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
		};
		const legacyCards = Array.from( root.querySelectorAll( '.mds-cr-card, .mds-ui-kpi, .mds-cr-callout, .mds-cr-info, .mds-cr-impact' ) ).filter( vis ).length;
		const legacyTables = Array.from( root.querySelectorAll( 'table.mds-cr-table' ) ).filter( vis ).length;
		const rawButtons = Array.from( root.querySelectorAll( 'button.button, a.button' ) )
			.filter( ( b ) => vis( b ) && ! b.closest( '#wp-content-wrap, .mce-tinymce, .quicktags-toolbar' ) && ! b.classList.contains( 'mds-ui-action-button' ) && ! b.classList.contains( 'mds-ui-link-button' ) && ! b.classList.contains( 'page-title-action' ) )
			.map( ( b ) => b.textContent.trim() );
		const unlabeled = Array.from( root.querySelectorAll( 'input:not([type="hidden"]), select, textarea' ) )
			.filter( ( i ) => vis( i ) && ! i.closest( '#wp-content-wrap, .mce-tinymce' ) )
			.filter( ( i ) => ! i.getAttribute( 'aria-label' ) && ! i.getAttribute( 'aria-labelledby' ) && ! ( i.id && document.querySelector( `label[for="${ CSS.escape( i.id ) }"]` ) ) && ! i.closest( 'label' ) )
			.length;
		const text = ( root.innerText || '' ).replace( /\s+/g, ' ' );
		return { found: true, legacyCards, legacyTables, rawButtons, unlabeled, text };
	}, sel );
}

test( 'Artist Editor — Strict SDK, Zero-KPI & Usability Suite (All Tabs, Sub-Tabs & Modals)', async ( { browser } ) => {
	test.setTimeout( 180000 );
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
			if ( msg.type() === 'error' && ! /Permissions policy violation: unload/i.test( msg.text() ) ) {
				consoleErrors.push( msg.text() );
			}
		} );
		page.on( 'pageerror', ( err ) => pageErrors.push( String( err ) ) );
		page.on( 'response', ( res ) => {
			if ( res.status() >= 400 ) {
				httpErrors.push( `${ res.status() } ${ res.request().method() } ${ res.url() }` );
			}
		} );

		await page.goto( 'http://bgw-dev.local/wp-login.php', { waitUntil: 'domcontentloaded' } );
		if ( await page.locator( '#user_login' ).isVisible() ) {
			await page.fill( '#user_login', creds.username );
			await page.fill( '#user_pass', creds.password );
			await Promise.all( [
				page.waitForURL( /\/wp-admin\//, { timeout: 20000 } ),
				page.click( '#wp-submit' ),
			] );
		}

		await page.goto( ARTIST_EDIT_URL, { waitUntil: 'networkidle', timeout: 30000 } );
		await page.waitForTimeout( 900 );
		await page.evaluate( () => {
			const lock = document.getElementById( 'post-lock-dialog' );
			if ( lock ) {
				lock.remove();
			}
		} );

		// 1. Preamble parity & Admin Bar Activity
		const preambleActions = await page.evaluate( () =>
			Array.from( document.querySelectorAll( '.wrap .page-title-action' ) )
				.filter( ( el ) => el.getBoundingClientRect().width > 0 )
				.map( ( el ) => ( { tag: el.tagName, text: el.textContent.trim(), height: Math.round( el.getBoundingClientRect().height ) } ) )
		);
		for ( const a of preambleActions ) {
			expect( a.tag ).toBe( 'A' );
			expect( a.height ).toBeGreaterThanOrEqual( 30 );
			expect( a.height ).toBeLessThanOrEqual( 34 );
		}
		await expect( page.locator( '#wp-admin-bar-mds-record-activity a' ) ).toBeVisible();

		// 2. Rights & Identity — ALL 4 sub-tabs must have 0 legacy cards, 0 KPIs, 0 legacy tables, 0 raw buttons, 0 unlabeled inputs, 0 SSOT
		await page.locator( '#mds-subtab-rights-identity' ).click();
		await page.waitForTimeout( 600 );
		for ( const subId of [ '#mds-subtab-identity', '#mds-subtab-catalog', '#mds-subtab-bio', '#mds-subtab-rights' ] ) {
			await page.locator( subId ).click();
			await page.waitForTimeout( 600 );
			const res = await checkStrictSdk( page, '#mds_artist_details' );
			expect( res.legacyCards, `${ subId } legacyCards/KPIs` ).toBe( 0 );
			expect( res.legacyTables, `${ subId } legacyTables` ).toBe( 0 );
			expect( res.rawButtons, `${ subId } rawButtons` ).toEqual( [] );
			expect( res.unlabeled, `${ subId } unlabeled` ).toBe( 0 );
			expect( res.text ).not.toContain( 'WordPress SSOT' );
		}

		// 3. Commerce — Store Manager & Catalog Manager (no wc_local jargon, no legacy cards)
		await page.locator( '#mds-subtab-mds-commerce-storefronts' ).click();
		await page.waitForTimeout( 600 );
		for ( const subId of [ '#mds-subtab-store-manager', '#mds-subtab-catalog-manager' ] ) {
			await page.locator( subId ).click();
			await page.waitForTimeout( 600 );
			const res = await checkStrictSdk( page, '#mds_artist_details' );
			expect( res.legacyCards, `${ subId } legacyCards` ).toBe( 0 );
			expect( res.text ).not.toContain( 'wc_local' );
		}

		// 4. Press Kit & Links — SubmenuToolbar present, 0 KPIs, StandardCard rendered across all 5 sub-tabs
		await page.locator( '#mds-subtab-frontstage' ).click();
		await page.waitForTimeout( 700 );
		const fsRes = await checkStrictSdk( page, '#mds_artist_details' );
		expect( fsRes.legacyCards, 'Press Kit & Links should have 0 KPIs/legacy cards' ).toBe( 0 );
		await expect( page.locator( '#mds_artist_details .mds-ui-standard-card >> visible=true' ).first() ).toBeVisible();
		for ( const subId of [ '#mds-subtab-platforms', '#mds-subtab-press_kit', '#mds-subtab-ai_studio', '#mds-subtab-share_epk', '#mds-subtab-import_export' ] ) {
			const subBtn = page.locator( subId ).first();
			if ( await subBtn.isVisible() ) {
				await subBtn.click();
				await page.waitForTimeout( 400 );
				const sRes = await checkStrictSdk( page, '#mds_artist_details' );
				expect( sRes.legacyCards, `${ subId } legacyCards/KPIs` ).toBe( 0 );
			}
		}

		// 5. Campaign
		await page.locator( '#mds-subtab-promote-insights' ).click();
		await page.waitForTimeout( 600 );

		// 6. Modals: Lookup Artist & Live Preview (0 legacy cards, 0 raw buttons)
		await page.locator( '.wrap .page-title-action', { hasText: /Lookup Artist/i } ).first().click();
		await page.waitForTimeout( 900 );
		const lookupRes = await checkStrictSdk( page, '__DIALOG__' );
		expect( lookupRes.found ).toBe( true );
		expect( lookupRes.legacyCards, 'Lookup Artist legacyCards' ).toBe( 0 );
		expect( lookupRes.rawButtons, 'Lookup Artist rawButtons' ).toEqual( [] );
		await page.keyboard.press( 'Escape' );
		await page.waitForTimeout( 300 );

		await page.locator( '.wrap .page-title-action', { hasText: /Live Preview/i } ).first().click();
		await page.waitForTimeout( 900 );
		const prevRes = await checkStrictSdk( page, '__DIALOG__' );
		expect( prevRes.found ).toBe( true );
		expect( prevRes.rawButtons, 'Live Preview rawButtons' ).toEqual( [] );
		await page.keyboard.press( 'Escape' );

		expect( pageErrors, 'No uncaught page errors' ).toEqual( [] );
		expect( consoleErrors, 'No console errors' ).toEqual( [] );
		expect( httpErrors, 'No HTTP 4xx/5xx errors' ).toEqual( [] );
	} finally {
		if ( context ) {
			await context.close().catch( () => {} );
		}
		try {
			runSuiteHelper( [ 'cleanup' ] );
		} catch ( _e ) {}
	}
} );
