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
	'admin-console-audit.json'
);

function runHelper( args ) {
	return runSuiteHelper( args );
}

async function auditAdminScreen( page, label, url, tabClicks = [] ) {
	const consoleErrors = [];
	const consoleWarnings = [];
	const pageErrors = [];
	const httpErrors = [];
	const uiIssues = [];

	const onConsole = ( msg ) => {
		const loc = msg.location();
		const src = loc && loc.url ? ` (${ loc.url }:${ loc.lineNumber })` : '';
		if ( msg.type() === 'error' ) {
			consoleErrors.push( msg.text() + src );
		}
		if (
			msg.type() === 'warning' &&
			! msg.text().includes( 'JQMIGRATE' )
		) {
			consoleWarnings.push( msg.text() + src );
		}
	};
	const onPageError = ( err ) => pageErrors.push( String( err ) );
	const onResponse = ( res ) => {
		if ( res.status() >= 400 ) {
			httpErrors.push(
				`${ res.status() } ${ res.request().method() } ${ res.url() }`
			);
		}
	};

	page.on( 'console', onConsole );
	page.on( 'pageerror', onPageError );
	page.on( 'response', onResponse );

	let status = 0;
	try {
		const resp = await page
			.goto( url, { waitUntil: 'networkidle', timeout: 25000 } )
			.catch( () => null );
		status = resp ? resp.status() : 0;
		await page.waitForTimeout( 1000 );

		const initialText = await page.evaluate( () =>
			document.body ? document.body.innerText : ''
		);
		if ( initialText.includes( '[object Object]' ) ) {
			uiIssues.push( 'Initial view contains [object Object]' );
		}
		if (
			initialText.includes( 'Fatal error' ) ||
			initialText.includes( 'Uncaught Error' )
		) {
			uiIssues.push( 'Initial view contains PHP Fatal error' );
		}

		for ( const tabLabel of tabClicks ) {
			const btn = page
				.locator(
					'#wpbody-content button, #wpbody-content [role="tab"], #wpbody-content .nav-tab'
				)
				.filter( { hasText: tabLabel } )
				.first();
			if (
				await btn.isVisible( { timeout: 2500 } ).catch( () => false )
			) {
				await btn
					.click( { timeout: 5000 } )
					.catch( ( e ) =>
						uiIssues.push(
							`Click failed on "${ tabLabel }": ${ e.message }`
						)
					);
				await page.waitForTimeout( 800 );
				const txt = await page.evaluate( () =>
					document.body ? document.body.innerText : ''
				);
				if ( txt.includes( '[object Object]' ) ) {
					uiIssues.push(
						`Tab "${ tabLabel }" rendered [object Object]`
					);
				}
			} else {
				uiIssues.push( `Tab/Button "${ tabLabel }" not found` );
			}
		}
	} catch ( e ) {
		pageErrors.push( `Audit exception: ${ e.message }` );
	} finally {
		page.off( 'console', onConsole );
		page.off( 'pageerror', onPageError );
		page.off( 'response', onResponse );
	}

	return {
		label,
		url,
		status,
		consoleErrors: [ ...new Set( consoleErrors ) ],
		consoleWarnings: [ ...new Set( consoleWarnings ) ],
		pageErrors: [ ...new Set( pageErrors ) ],
		httpErrors: [ ...new Set( httpErrors ) ],
		uiIssues: [ ...new Set( uiIssues ) ],
	};
}

test( 'Read-Only Deep Visual & Console Audit of Every MDS Admin UI', async ( {
	browser,
} ) => {
	test.setTimeout( 300000 );
	const creds = JSON.parse( runHelper( [ 'seed' ] ) );
	const results = [];

	try {
		const context = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 900 },
		} );
		const page = await context.newPage();

		for ( const base of [
			'http://bgw-dev.local',
			'http://api.bgw-dev.local',
			'http://store.bgw-dev.local',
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

		// 1. MDS Cloud Gateway (all 5 tabs + Settings sub-tabs)
		results.push(
			await auditAdminScreen(
				page,
				'Cloud Gateway — Main SPA & All Tabs',
				'http://api.bgw-dev.local/wp-admin/admin.php?page=mds-cloud-gateway',
				[
					'Dashboard',
					'Licenses',
					'Tiers',
					'Packages',
					'Settings',
					'Environment',
					'GitHub',
					'AI',
					'Commerce',
					'Installed Plugins',
				]
			)
		);

		// 2. MDS Backstage (all 7 tabs + Catalog sub-tabs + Settings sub-tabs)
		results.push(
			await auditAdminScreen(
				page,
				'Backstage — Main SPA & All Tabs/Sub-Tabs',
				'http://bgw-dev.local/wp-admin/admin.php?page=mds-backstage',
				[
					'Dashboard',
					'Topology & Sync',
					'Spoke Management',
					'Catalog & Rights',
					'Catalog Health & Bulk Enrich',
					'ISRC / UPC Pools',
					'DDEX / CWR Exports',
					'Content ID Allowlist',
					'Audit Trail',
					'White-Label Studio',
					'Settings',
					'License & Gateway',
					'Cache Management',
					'Secrets Vault',
					'AI & BYO-LLM',
					'Catalog & Rights Defaults',
					'Installed Plugins',
				]
			)
		);

		// 3. MDS Release Studio Dashboard
		results.push(
			await auditAdminScreen(
				page,
				'Release Studio — Dashboard',
				'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-studio'
			)
		);

		// 4. MDS Release Studio Settings (Core + Frontstage + Audiohead + Commerce + Promote AddOn tabs)
		results.push(
			await auditAdminScreen(
				page,
				'Release Studio — Settings & All AddOn Sub-Tabs',
				'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings',
				[ 'General', 'Frontstage', 'Audio', 'Commerce', 'Promote' ]
			)
		);

		// 5. Release 92 CPT Editor (triggers Backstage Studio, Commerce, Frontstage/Audiohead, Promote CPT Modals)
		results.push(
			await auditAdminScreen(
				page,
				'Release 92 — CPT Editor',
				'http://bgw-dev.local/wp-admin/post.php?post=92&action=edit'
			)
		);

		// 6. Artist 70 CPT Editor (triggers Frontstage Studio Modal, Commerce Artist Stores, etc.)
		results.push(
			await auditAdminScreen(
				page,
				'Artist 70 — CPT Editor',
				'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit'
			)
		);

		// 7. Promote Campaigns List
		results.push(
			await auditAdminScreen(
				page,
				'Promote — Campaigns List',
				'http://bgw-dev.local/wp-admin/edit.php?post_type=mds_campaign'
			)
		);

		// 8. Store Spoke — Plugins Page & Product 126 Editor
		results.push(
			await auditAdminScreen(
				page,
				'Store Spoke — Plugins Page',
				'http://store.bgw-dev.local/wp-admin/plugins.php'
			)
		);
		results.push(
			await auditAdminScreen(
				page,
				'Store Spoke — Product 126 Editor',
				'http://store.bgw-dev.local/wp-admin/post.php?post=126&action=edit'
			)
		);

		await context.close();
	} finally {
		runHelper( [ 'cleanup' ] );
		fs.writeFileSync( REPORT, JSON.stringify( results, null, 2 ) );
	}
} );
