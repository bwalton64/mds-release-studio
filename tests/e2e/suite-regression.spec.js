const { test } = require( '@playwright/test' );
const fs = require( 'node:fs' );
const path = require( 'node:path' );
const {
	runSuiteHelper,
	resolveLocalWpPaths,
} = require( './helpers/localwp-env' );

const REPORT = path.join(
	resolveLocalWpPaths().rmRoot,
	'test-results',
	'pw-e2e-results.json'
);

function runHelper( args ) {
	return runSuiteHelper( args );
}

async function auditUrl( page, url, tier, label, clickTabs = [] ) {
	const consoleErrors = [];
	const pageErrors = [];
	const failedRequests = [];

	const onConsole = ( msg ) => {
		if ( msg.type() === 'error' ) {
			consoleErrors.push( msg.text() );
		}
	};
	const onPageError = ( err ) => pageErrors.push( String( err ) );
	const onResponse = ( res ) => {
		if ( res.status() >= 400 && res.url().includes( '/wp-json/' ) ) {
			failedRequests.push( `${ res.status() } ${ res.url() }` );
		}
	};

	page.on( 'console', onConsole );
	page.on( 'pageerror', onPageError );
	page.on( 'response', onResponse );

	let status = 0;
	let bodyText = '';
	let hasObjectObject = false;
	const tabFindings = [];

	try {
		const resp = await page.goto( url, {
			waitUntil: 'networkidle',
			timeout: 25000,
		} );
		status = resp ? resp.status() : 0;
		await page.waitForTimeout( 800 );
		bodyText = await page.evaluate( () =>
			document.body ? document.body.innerText : ''
		);
		hasObjectObject = bodyText.includes( '[object Object]' );

		for ( const tabLabel of clickTabs ) {
			const btn = page
				.locator(
					'#wpbody-content button, #wpbody-content [role="tab"]'
				)
				.filter( { hasText: tabLabel } )
				.first();
			if (
				await btn.isVisible( { timeout: 2500 } ).catch( () => false )
			) {
				await btn.click( { timeout: 5000 } );
				await page.waitForTimeout( 700 );
				const txt = await page.evaluate( () =>
					document.body ? document.body.innerText : ''
				);
				if ( txt.includes( '[object Object]' ) ) {
					tabFindings.push(
						`Tab "${ tabLabel }" rendered [object Object]`
					);
				}
				const mainLen = await page.evaluate( () => {
					const m = document.querySelector(
						'.mds-ui-content, .mds-ui-body, .mds-cg-spa-body, #wpbody-content'
					);
					return m ? m.innerText.trim().length : 0;
				} );
				if ( mainLen < 30 ) {
					tabFindings.push(
						`Tab "${ tabLabel }" appears empty/blank (len=${ mainLen })`
					);
				}
			} else {
				tabFindings.push( `Tab "${ tabLabel }" not visible` );
			}
		}
	} catch ( e ) {
		pageErrors.push( `Navigation/Interaction error: ${ e.message }` );
	} finally {
		page.off( 'console', onConsole );
		page.off( 'pageerror', onPageError );
		page.off( 'response', onResponse );
	}

	return {
		tier,
		label,
		url,
		status,
		hasObjectObject,
		consoleErrors,
		pageErrors,
		failedRequests,
		tabFindings,
	};
}

test( 'Full 7-Plugin UI E2E Regression (Agency -> Pro -> Free)', async ( {
	browser,
} ) => {
	test.setTimeout( 300000 );
	const creds = JSON.parse( runHelper( [ 'seed' ] ) );
	const allFindings = [];

	try {
		const context = await browser.newContext( { ignoreHTTPSErrors: true } );
		const page = await context.newPage();

		// Log into Hub (bgw-dev.local) and Gateway (api.bgw-dev.local).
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
				page.waitForURL( /\/wp-admin\//, { timeout: 20000 } ),
				page.click( '#wp-submit' ),
			] );
		}

		for ( const tier of [ 'agency', 'pro', 'free' ] ) {
			runHelper( [ 'set-tier', tier ] );

			// 1. Cloud Gateway SPA (only need full click-through on agency, quick verify on pro/free)
			if ( tier === 'agency' ) {
				allFindings.push(
					await auditUrl(
						page,
						'http://api.bgw-dev.local/wp-admin/admin.php?page=mds-cloud-gateway',
						tier,
						'GW SPA (5 tabs)',
						[
							'Dashboard',
							'Licenses',
							'Tiers',
							'Packages',
							'Settings',
						]
					)
				);
			}

			// 2. MDS Backstage SPA (all 7 tabs)
			allFindings.push(
				await auditUrl(
					page,
					'http://bgw-dev.local/wp-admin/options-general.php?page=mds-system-manager',
					tier,
					'Backstage SPA (6 tabs)',
					[
						'Dashboard',
						'Topology & Sync',
						'Spoke Management',
						'Catalog & Rights',
						'White-Label Studio',
						'Settings',
					]
				)
			);

			// 4. MDS Release Studio Settings SPA (hosts Frontstage, Commerce, Promote AddOn sub-tabs)
			allFindings.push(
				await auditUrl(
					page,
					'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings',
					tier,
					'Release Studio Settings SPA',
					[ 'General' ]
				)
			);

			// 5. Release 92 & Artist 70 Frontend Fallback Pages
			allFindings.push(
				await auditUrl(
					page,
					'http://bgw-dev.local/release/what-the-gold/',
					tier,
					'Frontend Release 92'
				)
			);
			allFindings.push(
				await auditUrl(
					page,
					'http://bgw-dev.local/artist/brian-walton/',
					tier,
					'Frontend Artist 70'
				)
			);

			// 6. Store Spoke Product 126 + SkinnyPlayer interactive Play click on agency/pro
			const storeAudit = await auditUrl(
				page,
				'http://store.bgw-dev.local/product/what-the-gold/',
				tier,
				'Store Spoke Product 126'
			);
			const hasImg = await page
				.locator( 'img[src*="what_the_gold_cover-artwork"]' )
				.count();
			const hasPlayer = await page
				.locator( '[data-mds-spk-player]' )
				.count();
			storeAudit.domChecks = {
				hasImg: hasImg > 0,
				hasPlayer: hasPlayer > 0,
			};
			if ( tier !== 'free' && hasPlayer > 0 ) {
				await page
					.locator( '[data-mds-spk-player] .mds-spk-play-btn' )
					.first()
					.click();
				await page
					.locator( '[data-mds-spk-player] audio' )
					.first()
					.waitFor( { state: 'attached', timeout: 8000 } )
					.catch( () => {} );
				storeAudit.domChecks.audioRendered =
					( await page
						.locator( '[data-mds-spk-player] audio' )
						.count() ) > 0;
			}
			allFindings.push( storeAudit );
		}

		await context.close();
	} finally {
		runHelper( [ 'cleanup' ] );
		fs.writeFileSync( REPORT, JSON.stringify( allFindings, null, 2 ) );
	}
} );
