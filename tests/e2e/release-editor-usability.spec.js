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

const RELEASE_EDIT_URL = 'http://bgw-dev.local/wp-admin/post.php?post=92&action=edit';

async function getVisibleDialog( page ) {
	return page.evaluate( () => {
		const dlgs = Array.from(
			document.querySelectorAll( '[role="dialog"], .mds-ui-drawer, .components-modal__frame' )
		).filter( ( el ) => {
			const r = el.getBoundingClientRect();
			const st = window.getComputedStyle( el );
			return (
				st.display !== 'none' &&
				st.visibility !== 'hidden' &&
				r.width > 50 &&
				r.height > 50 &&
				el.id !== 'wp-link-wrap'
			);
		} );
		const d = dlgs[ dlgs.length - 1 ];
		if ( ! d ) {
			return null;
		}
		const title = (
			d.querySelector( '.components-modal__header-heading, .mds-ui-drawer-title, h1, h2' ) || {}
		).textContent?.trim() || '';
		const legacyCards = d.querySelectorAll( '.mds-cr-card' ).length;
		const legacyTables = d.querySelectorAll( '.mds-cr-table' ).length;
		const rawButtons = Array.from( d.querySelectorAll( 'button.button, a.button' ) ).filter(
			( b ) => b.offsetParent !== null && ! b.classList.contains( 'mds-ui-action-button' ) && ! b.classList.contains( 'mds-ui-link-button' )
		).length;
		const text = ( d.innerText || '' ).replace( /\s+/g, ' ' );
		return { title, legacyCards, legacyTables, rawButtons, text };
	} );
}

test( 'Release Editor — Full Usability, Layman Ergonomics & SDK Compliance Suite', async ( { browser } ) => {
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
			if ( msg.type() === 'error' ) {
				const text = msg.text();
				if ( ! /Permissions policy violation: unload/i.test( text ) ) {
					consoleErrors.push( text );
				}
			}
		} );
		page.on( 'pageerror', ( err ) => pageErrors.push( String( err ) ) );
		page.on( 'response', ( res ) => {
			if ( res.status() >= 400 ) {
				httpErrors.push( `${ res.status() } ${ res.request().method() } ${ res.url() }` );
			}
		} );

		// Login
		await page.goto( 'http://bgw-dev.local/wp-login.php', { waitUntil: 'domcontentloaded' } );
		if ( await page.locator( '#user_login' ).isVisible() ) {
			await page.fill( '#user_login', creds.username );
			await page.fill( '#user_pass', creds.password );
			await Promise.all( [
				page.waitForURL( /\/wp-admin\//, { timeout: 20000 } ),
				page.click( '#wp-submit' ),
			] );
		}

		await page.goto( RELEASE_EDIT_URL, { waitUntil: 'networkidle', timeout: 30000 } );
		await page.waitForTimeout( 800 );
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
		expect( preambleActions.some( ( a ) => /^Activity$/i.test( a.text ) ) ).toBe( false );
		await expect( page.locator( '#wp-admin-bar-mds-record-activity a' ) ).toBeVisible();

		// 2. Activity Modal from Admin Bar
		await page.locator( '#wp-admin-bar-mds-record-activity a' ).click();
		await page.waitForTimeout( 800 );
		const actDlg = await getVisibleDialog( page );
		expect( actDlg ).not.toBeNull();
		expect( actDlg.title ).toContain( 'Record Activity' );
		expect( actDlg.legacyCards ).toBe( 0 );
		expect( actDlg.legacyTables ).toBe( 0 );
		expect( actDlg.rawButtons ).toBe( 0 );
		expect( actDlg.text ).not.toContain( 'SSOT Decision Timeline' );
		await page.keyboard.press( 'Escape' );
		await page.waitForTimeout( 300 );

		// 3. Readiness Checklist Drawer
		await page.locator( '.wrap .page-title-action', { hasText: /Readiness Checklist/i } ).first().click();
		await page.waitForTimeout( 800 );
		const clDlg = await getVisibleDialog( page );
		expect( clDlg ).not.toBeNull();
		expect( clDlg.title ).toContain( 'Release Readiness Checklist' );
		expect( /\biswc\b/i.test( clDlg.text ) ).toBe( false );
		expect( clDlg.text ).not.toContain( 'human_made' );
		await page.keyboard.press( 'Escape' );
		await page.waitForTimeout( 300 );

		// 4. Lookup Release Modal
		await page.locator( '.wrap .page-title-action', { hasText: /Lookup Release/i } ).first().click();
		await page.waitForTimeout( 800 );
		const lookupDlg = await getVisibleDialog( page );
		expect( lookupDlg ).not.toBeNull();
		expect( lookupDlg.title ).toContain( 'Lookup Release' );
		expect( lookupDlg.legacyCards ).toBe( 0 );
		expect( lookupDlg.legacyTables ).toBe( 0 );
		expect( lookupDlg.text ).not.toContain( 'No Gateway UUID linked yet' );
		await page.keyboard.press( 'Escape' );
		await page.waitForTimeout( 300 );

		// 5. Live Preview Modal
		await page.locator( '.wrap .page-title-action', { hasText: /Live Preview/i } ).first().click();
		await page.waitForTimeout( 1000 );
		const prevDlg = await getVisibleDialog( page );
		expect( prevDlg ).not.toBeNull();
		expect( prevDlg.title ).toContain( 'Live Release Preview' );
		await page.keyboard.press( 'Escape' );
		await page.waitForTimeout( 300 );

		// 6. Tracklist & ALL 3 Per-Track Modals (Lyrics, Splits, Sync)
		await page.locator( '#mds-subtab-tracklist' ).click();
		await page.waitForTimeout( 500 );
		const headers = await page.locator( '#mds_release_details table.widefat thead th' ).allTextContents();
		expect( headers ).toContain( 'ISRC' );
		expect( headers ).toContain( 'ISWC' );

		for ( const [ btnLabel, expectedTitle ] of [
			[ /^Lyrics/i, 'Track Lyrics' ],
			[ /^Splits/i, 'Track Splits & Ownership' ],
			[ /^Sync/i, 'Track Sync & Deliverables' ],
		] ) {
			await page.locator( 'table.widefat tbody tr:first-child button', { hasText: btnLabel } ).first().click();
			await page.waitForTimeout( 900 );
			const dlg = await getVisibleDialog( page );
			expect( dlg, `Modal for ${ expectedTitle } should open` ).not.toBeNull();
			expect( dlg.title ).toContain( expectedTitle );
			expect( dlg.rawButtons ).toBe( 0 );
			await page.keyboard.press( 'Escape' );
			await page.waitForTimeout( 300 );
		}

		// 7. Streaming & Audio
		await page.locator( '#mds-subtab-streaming' ).click();
		await page.waitForTimeout( 500 );
		const audioSameRow = await page.evaluate( () => {
			const card = Array.from( document.querySelectorAll( '.mds-ui-standard-card' ) ).find(
				( c ) => /Audio Preview/i.test( c.textContent ) && c.offsetParent !== null
			);
			const input = card && card.querySelector( 'input[type="url"], input[type="text"]' );
			const btn = card && Array.from( card.querySelectorAll( 'button' ) ).find( ( b ) => /Select Audio/i.test( b.textContent ) );
			return Boolean( input && btn && Math.abs( input.getBoundingClientRect().top - btn.getBoundingClientRect().top ) < 12 );
		} );
		expect( audioSameRow ).toBe( true );

		// 8. Rights & Licensing (all 3 sub-tabs + DDEX ERN 4.3 preview)
		await page.locator( '#mds-subtab-rights-licensing' ).click();
		await page.waitForTimeout( 600 );
		await page.locator( '#mds-subtab-licensing' ).click();
		await page.waitForTimeout( 600 );
		await page.locator( '#mds-subtab-publish' ).click();
		await page.waitForTimeout( 800 );
		const fmtSel = page.locator( '#mds-cr-release-export-format' );
		await fmtSel.selectOption( 'ddex_xml' );
		await page.waitForTimeout( 300 );
		await expect( page.locator( 'pre[aria-label="Selected export file preview"]' ) ).toBeVisible();

		// 9. Commerce (all 5 sub-tabs) + Campaign + Release Tracker
		await page.locator( '#mds-subtab-commerce' ).click();
		await page.waitForTimeout( 600 );
		for ( const subId of [ '#mds-subtab-buy-links', '#mds-subtab-stores', '#mds-subtab-variations', '#mds-subtab-promos', '#mds-subtab-pod' ] ) {
			await page.locator( subId ).click();
			await page.waitForTimeout( 500 );
		}
		await page.locator( '#mds-subtab-promote-campaign' ).click();
		await page.waitForTimeout( 500 );
		await page.locator( '#mds-subtab-tracker' ).click();
		await page.waitForTimeout( 500 );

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
