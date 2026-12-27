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

const LABEL_EDIT_URL = 'http://bgw-dev.local/wp-admin/post.php?post=3825&action=edit';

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
		const cards = Array.from( root.querySelectorAll( '.mds-ui-standard-card' ) )
			.filter( vis )
			.map( ( c ) => ( c.querySelector( '.mds-ui-standard-card-title h2, h2' ) || {} ).textContent?.trim() || '' );
		return { found: true, legacyCards, legacyTables, rawButtons, unlabeled, cards };
	}, sel );
}

test( 'Label Editor — Strict SDK, Roster, Identifier Pools & Usability Suite', async ( { browser } ) => {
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

		await page.goto( LABEL_EDIT_URL, { waitUntil: 'networkidle', timeout: 30000 } );
		await page.waitForTimeout( 900 );
		await page.evaluate( () => {
			const lock = document.getElementById( 'post-lock-dialog' );
			if ( lock ) {
				lock.remove();
			}
		} );

		// 1. Preamble parity & Admin Bar Activity (Identifier pools moved to dedicated tab)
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
		expect( preambleActions.some( ( a ) => /Identifier pools/i.test( a.text ) ) ).toBe( false );
		await expect( page.locator( '#wp-admin-bar-mds-record-activity a' ) ).toBeVisible();

		// 2. Canonical 4-tab layout: Info, Roster & Catalog, Identifier Pools, Campaign
		const tabLabels = await page.evaluate( () =>
			Array.from( document.querySelectorAll( '#mds_label_details .mds-ui-editor-tabs [role="tab"]' ) )
				.map( ( t ) => t.textContent.trim() )
		);
		expect( tabLabels[ 0 ] ).toBe( 'Info' );
		expect( tabLabels[ 1 ] ).toMatch( /^Roster & Catalog/ );
		expect( tabLabels ).toContain( 'Identifier Pools' );
		expect( tabLabels ).toContain( 'Campaign' );

		// 3. Info tab: About + unified Label Details
		const infoRes = await checkStrictSdk( page, '#mds_label_details' );
		expect( infoRes.cards ).toEqual( [ 'About', 'Label Details' ] );
		expect( infoRes.legacyCards ).toBe( 0 );
		expect( infoRes.rawButtons ).toEqual( [] );
		expect( infoRes.unlabeled ).toBe( 0 );

		// 4. Roster & Catalog tab
		await page.locator( '#mds-subtab-roster' ).click();
		await page.waitForTimeout( 500 );
		const rosterRes = await checkStrictSdk( page, '#mds_label_details' );
		expect( rosterRes.cards.some( ( c ) => /^Signed Artists/.test( c ) ) ).toBe( true );
		expect( rosterRes.cards.some( ( c ) => /^Label Releases/.test( c ) ) ).toBe( true );
		expect( rosterRes.rawButtons ).toEqual( [] );

		// 5. Identifier Pools tab
		await page.locator( '#mds-subtab-label-identifier-pools' ).click();
		await page.waitForTimeout( 700 );
		const poolRes = await checkStrictSdk( page, '#mds_label_details' );
		expect( poolRes.cards ).toContain( 'ISRC & Catalog Numbering' );
		expect( poolRes.cards ).toContain( 'UPC / EAN Barcode Pool' );
		expect( poolRes.cards.some( ( c ) => /^Allocation History/.test( c ) ) ).toBe( true );
		expect( poolRes.legacyCards ).toBe( 0 );
		expect( poolRes.rawButtons ).toEqual( [] );
		expect( poolRes.unlabeled ).toBe( 0 );

		// 6. Campaign tab
		await page.locator( '#mds-subtab-promote-insights' ).click();
		await page.waitForTimeout( 500 );

		// 7. Live Label Preview Modal (zero raw buttons, zero console errors)
		await page.locator( '.wrap .page-title-action', { hasText: /Live Preview/i } ).first().click();
		await page.waitForTimeout( 900 );
		const prevRes = await checkStrictSdk( page, '__DIALOG__' );
		expect( prevRes.found ).toBe( true );
		expect( prevRes.rawButtons ).toEqual( [] );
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
