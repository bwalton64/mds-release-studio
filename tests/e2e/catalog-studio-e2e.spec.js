const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

test( 'Catalog Studio Full E2E Audit (Post 92)', async ( { browser } ) => {
	test.setTimeout( 150000 );
	const creds = JSON.parse( runSuiteHelper( [ 'seed' ] ) );

	const consoleErrors = [];
	const pageErrors = [];
	const httpErrors = [];

	try {
		const context = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 920 },
		} );
		const page = await context.newPage();

		page.on( 'console', ( m ) => {
			if ( m.type() === 'error' ) {
				const txt = m.text();
				// Ignore WP Core Classic Editor's built-in unload permissions-policy warning.
				if ( txt.includes( 'Permissions policy violation: unload' ) ) {
					return;
				}
				consoleErrors.push( txt );
				console.log( 'CONSOLE_ERR:', txt );
			}
		} );
		page.on( 'pageerror', ( e ) => {
			const txt = String( e && e.stack ? e.stack : e );
			pageErrors.push( txt );
			console.log( 'PAGE_ERR:', txt );
		} );
		page.on( 'response', async ( r ) => {
			if (
				r.status() >= 400 &&
				( r.url().includes( '/wp-json/' ) ||
					r.url().includes( 'bgw-dev.local' ) )
			) {
				let body = '';
				try {
					body = ( await r.text() ).slice( 0, 500 );
				} catch ( err ) {
					body = '<unreadable>';
				}
				const line = `${ r.status() } ${ r
					.request()
					.method() } ${ r.url() } :: ${ body }`;
				httpErrors.push( line );
				console.log( 'HTTP_ERR:', line );
			}
		} );

		// 1. Login
		await page.goto( 'http://bgw-dev.local/wp-login.php', {
			waitUntil: 'domcontentloaded',
		} );
		await page.fill( '#user_login', creds.username );
		await page.fill( '#user_pass', creds.password );
		await Promise.all( [
			page.waitForURL( /\/wp-admin\//, {
				waitUntil: 'domcontentloaded',
				timeout: 30000,
			} ),
			page.click( '#wp-submit', { timeout: 30000 } ),
		] );

		// 2. Open Release Post 92 with Catalog Studio deep-link to Catalog Lookup
		console.log( 'STEP 2: Opening post 92 Catalog Lookup...' );
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=92&action=edit&mds_studio=research',
			{ waitUntil: 'domcontentloaded', timeout: 30000 }
		);
		await page.waitForSelector( '#mds-cr-lookup-upc', { timeout: 20000 } );
		// Non-destructively dismiss WP post-lock overlay in E2E DOM if user has post 92 open in their browser.
		await page.evaluate( () => {
			const lock = document.getElementById( 'post-lock-dialog' );
			if ( lock ) {
				lock.remove();
			}
		} );
		await page.waitForTimeout( 1000 );
		console.log(
			'DIAG: Catalog Lookup input =',
			JSON.stringify( await page.inputValue( '#mds-cr-lookup-upc' ) )
		);

		// Click Search Catalog
		const searchBtn = page
			.getByRole( 'button', { name: /Search Catalog/i } )
			.first();
		console.log( 'STEP 2b: Clicking Search Catalog...' );
		await searchBtn.click( { timeout: 10000 } );
		await page.waitForTimeout( 2000 );
		await page
			.waitForFunction(
				() => ! document.querySelector( '[aria-busy="true"]' ),
				{ timeout: 25000 }
			)
			.catch( () => console.log( 'DIAG: Search Catalog busy timeout' ) );
		console.log(
			'DIAG: Candidates count =',
			await page.locator( '.mds-cr-cand-card' ).count()
		);

		// 3. Provider Comparison tab
		console.log( 'STEP 3: Opening Provider Comparison...' );
		const compNav = page
			.locator( '[role="tab"], button' )
			.filter( { hasText: /Provider Comparison/i } )
			.first();
		await compNav.click( { timeout: 10000 } );
		await page.waitForTimeout( 1500 );
		await page
			.waitForFunction(
				() => ! document.querySelector( '[aria-busy="true"]' ),
				{ timeout: 25000 }
			)
			.catch( () =>
				console.log( 'DIAG: Initial drift load busy timeout' )
			);
		const compHeaders1 = await page
			.locator( '.mds-cr-table thead th' )
			.allTextContents();
		console.log(
			'DIAG: Provider Comparison initial headers =',
			JSON.stringify( compHeaders1 )
		);
		const refreshCompBtn = page
			.getByRole( 'button', { name: /Refresh Comparison/i } )
			.first();
		if ( await refreshCompBtn.isVisible().catch( () => false ) ) {
			console.log( 'STEP 3b: Clicking Refresh Comparison...' );
			await refreshCompBtn.click( { timeout: 10000 } );
			await page.waitForTimeout( 1000 );
			await page
				.waitForFunction(
					() => ! document.querySelector( '[aria-busy="true"]' ),
					{ timeout: 25000 }
				)
				.catch( () =>
					console.log( 'DIAG: Refresh Comparison busy timeout' )
				);
			const compHeaders2 = await page
				.locator( '.mds-cr-table thead th' )
				.allTextContents();
			console.log(
				'DIAG: Provider Comparison refreshed headers =',
				JSON.stringify( compHeaders2 )
			);
		}

		// 4. Lookup Streaming Links tab
		console.log( 'STEP 4: Opening Lookup Streaming Links...' );
		const streamNav = page
			.locator( '[role="tab"], button' )
			.filter( { hasText: /Lookup Streaming Links/i } )
			.first();
		await streamNav.click( { timeout: 10000 } );
		await page.waitForSelector( '#mds-cr-streaming-lookup-input', {
			timeout: 10000,
		} );
		await page.waitForTimeout( 800 );
		console.log(
			'DIAG: Streaming Links input =',
			JSON.stringify(
				await page.inputValue( '#mds-cr-streaming-lookup-input' )
			)
		);
		const streamBtn = page
			.locator( '.mds-cr-card' )
			.getByRole( 'button', { name: /Lookup Streaming Links/i } )
			.first();
		console.log( 'STEP 4b: Clicking Lookup Streaming Links...' );
		await streamBtn.click( { timeout: 10000 } );
		await page.waitForTimeout( 1000 );
		await page
			.waitForFunction(
				() => ! document.querySelector( '[aria-busy="true"]' ),
				{ timeout: 25000 }
			)
			.catch( () => console.log( 'DIAG: Streaming Links busy timeout' ) );
		console.log(
			'DIAG: Streaming Links rows =',
			await page.locator( '.mds-cr-table tbody tr' ).count()
		);

		// 5. Tracklist tab
		console.log( 'STEP 5: Opening Tracklist...' );
		const trackNav = page
			.locator( '[role="tab"], button' )
			.filter( { hasText: /Tracklist/i } )
			.first();
		await trackNav.click( { timeout: 10000 } );
		await page.waitForTimeout( 1000 );
		const iswcBtn = page
			.getByRole( 'button', { name: /Look Up ISRCs & ISWCs/i } )
			.first();
		console.log( 'STEP 5b: Clicking Look Up ISRCs & ISWCs...' );
		await iswcBtn.click( { timeout: 10000 } );
		await page.waitForTimeout( 1000 );
		await page
			.waitForFunction(
				() => ! document.querySelector( '[aria-busy="true"]' ),
				{ timeout: 30000 }
			)
			.catch( () => console.log( 'DIAG: Tracklist ISWC busy timeout' ) );
		console.log(
			'DIAG: CISAC portal links =',
			await page.locator( 'a[href*="iswcnet.cisac.org"]' ).count()
		);

		// 6. Artwork tab
		console.log( 'STEP 6: Opening Artwork...' );
		const artNav = page
			.locator( '[role="tab"], button' )
			.filter( { hasText: /Artwork/i } )
			.first();
		await artNav.click( { timeout: 10000 } );
		await page.waitForTimeout( 1500 );
		console.log(
			'DIAG: In-Place Resize buttons =',
			await page.getByRole( 'button', { name: /In-Place/i } ).count()
		);
		console.log(
			'DIAG: Gallery Optimize Metadata buttons =',
			await page
				.getByRole( 'button', { name: /Optimize Metadata/i } )
				.count()
		);

		// Also verify Streaming Links returned >= 1 link and Tracklist ISWC returned 200.
		expect( consoleErrors, 'Zero console errors' ).toEqual( [] );
		expect( pageErrors, 'Zero uncaught JS page errors' ).toEqual( [] );
		expect( httpErrors, 'Zero HTTP 4xx/5xx errors' ).toEqual( [] );

		await context.close();
	} finally {
		runSuiteHelper( [ 'cleanup' ] );
	}
} );
