const { expect, test: base } = require( '@playwright/test' );
const { join } = require( 'node:path' );
const { readWpJson, runWpCli } = require( './wp-cli' );

const smokeScript = join( __dirname, 'smoke-fixtures.php' );
const test = base.extend( {
	fixture: [
		async ( {}, use ) => {
			const fixture = readWpJson( [ 'eval-file', smokeScript, 'seed' ] );
			try {
				await use( fixture );
			} finally {
				runWpCli( [ 'eval-file', smokeScript, 'cleanup' ], {
					MDS_RS_FIXTURE_STATE: JSON.stringify( fixture.state ),
				} );
			}
		},
		{ timeout: 30_000 },
	],
} );

async function login( page, fixture ) {
	await page.goto( '/wp-login.php' );
	await page
		.getByLabel( 'Username or Email Address' )
		.fill( fixture.username );
	await page
		.getByLabel( 'Password', { exact: true } )
		.fill( fixture.password );
	await Promise.all( [
		page.waitForURL( /\/wp-admin\//, { timeout: 45_000 } ),
		page.getByRole( 'button', { name: 'Log In' } ).click(),
	] );
}

test( 'System Manager simple settings workflows remain interactive and clean', async ( {
	page,
	fixture,
} ) => {
	test.setTimeout( 180_000 );
	const consoleErrors = [];
	const pageErrors = [];
	const failedRest = [];
	page.on( 'console', ( message ) => {
		if ( message.type() === 'error' ) {
			consoleErrors.push( message.text() );
		}
	} );
	page.on( 'pageerror', ( error ) => pageErrors.push( String( error ) ) );
	page.on( 'response', ( response ) => {
		if (
			response.status() >= 400 &&
			response.url().includes( '/wp-json/mds-system-manager/' )
		) {
			failedRest.push(
				`${ response.status() } ${ new URL( response.url() ).pathname }`
			);
		}
	} );

	runWpCli( [ 'super-admin', 'add', fixture.username ] );
	await login( page, fixture );
	await page.goto(
		'/wp-admin/options-general.php?page=mds-system-manager',
		{ waitUntil: 'domcontentloaded' }
	);

	await expect(
		page.getByRole( 'heading', { name: 'System Manager', level: 1 } )
	).toBeVisible();
	await expect(
		page.getByText( 'Everything looks good', { exact: true } )
	).toBeVisible();
	const suiteDefaults = page
		.locator( '#mds-system-manager-app-root' )
		.getByRole( 'heading', { name: 'Suite Defaults', exact: true } );
	await expect( suiteDefaults ).toBeHidden();

	const advanced = page.getByRole( 'button', {
		name: /Advanced Settings/,
		exact: true,
	} );
	await advanced.click();
	await expect( advanced ).toHaveAttribute( 'aria-expanded', 'true' );
	await expect( suiteDefaults ).toBeVisible();
	await advanced.click();
	await expect( advanced ).toHaveAttribute( 'aria-expanded', 'false' );
	await expect( suiteDefaults ).toBeHidden();
	await expect(
		page.getByText( 'Nothing needs your attention', { exact: true } )
	).toBeVisible();

	await page.getByRole( 'tab', { name: 'Sites', exact: true } ).click();
	await expect(
		page.getByRole( 'heading', { name: 'Manage your sites' } )
	).toBeVisible();
	await expect(
		page
			.locator( '#mds-system-manager-app-root' )
			.getByRole( 'table', { name: 'Connected sites' } )
	).toBeVisible();
	await page.getByRole( 'tab', { name: 'Overview', exact: true } ).click();
	await expect(
		page.getByText( 'Everything looks good', { exact: true } )
	).toBeVisible();
	await page.getByRole( 'tab', { name: 'Sites', exact: true } ).click();
	await expect(
		page.getByRole( 'heading', { name: 'Manage your sites' } )
	).toBeVisible();
	await expect(
		page.getByRole( 'button', { name: '+ Add Site', exact: true } )
	).toBeVisible();
	const [ repairResponse ] = await Promise.all( [
		page.waitForResponse(
			( response ) =>
				response.request().method() === 'POST' &&
				response.url().includes( '/mds-system-manager/v1/gateway/events' ),
			{ timeout: 45_000 }
		),
		page
			.getByRole( 'button', { name: 'Fix Gateway Communication' } )
			.click(),
	] );
	expect( repairResponse.status() ).toBe( 200 );
	await page.getByRole( 'button', { name: '+ Add Site', exact: true } ).click();
	const addDialog = page.getByRole( 'dialog', { name: 'Add Site' } );
	await expect( addDialog ).toBeVisible();
	await addDialog.getByLabel( 'Site name' ).fill( 'E2E Remote Site' );
	await addDialog.getByLabel( 'Site URL' ).fill( 'https://e2e-remote.example' );
	const [ provisionResponse ] = await Promise.all( [
		page.waitForResponse(
			( response ) =>
				response.request().method() === 'POST' &&
				response.url().includes( '/mds-system-manager/v1/gateway/events' ),
			{ timeout: 45_000 }
		),
		addDialog.getByRole( 'button', { name: 'Request Setup Token' } ).click(),
	] );
	expect( provisionResponse.status() ).toBe( 200 );
	await expect( addDialog.getByText( 'Setup token ready' ) ).toBeVisible();
	await expect( addDialog.locator( '.mds-sm-setup-token' ) ).not.toHaveText(
		'Token unavailable'
	);
	await page
		.getByRole( 'dialog', { name: 'Add Site' } )
		.getByRole( 'button', { name: 'Close panel' } )
		.click();
	const remoteRow = page.getByRole( 'row', { name: /E2E Remote Site/ } );
	await expect( remoteRow ).toBeVisible();
	await remoteRow.getByRole( 'button', { name: 'Continue setup' } ).click();
	const remoteDialog = page.getByRole( 'dialog', {
		name: 'Manage E2E Remote Site',
	} );
	await expect( remoteDialog ).toBeVisible();
	page.once( 'dialog', ( dialog ) => dialog.accept() );
	await remoteDialog.getByRole( 'button', { name: 'Remove Site' } ).click();
	await expect( remoteRow ).toBeHidden( { timeout: 45_000 } );
	await expect(
		page.getByRole( 'button', { name: 'Reconcile with Gateway' } )
	).toHaveCount( 0 );
	await expect(
		page.getByRole( 'button', { name: 'Ping / Refresh Telemetry' } )
	).toHaveCount( 0 );
	await page.getByRole( 'button', { name: 'Manage', exact: true } ).nth( 1 ).click();
	const manageDialog = page.getByRole( 'dialog', { name: 'Manage MDS Store' } );
	await expect( manageDialog ).toBeVisible();
	const [ syncResponse ] = await Promise.all( [
		page.waitForResponse(
			( response ) =>
				response.request().method() === 'POST' &&
				response
					.url()
					.includes( '/mds-system-manager/v1/gateway/events' ),
			{ timeout: 45_000 }
		),
		manageDialog.getByRole( 'button', { name: 'Sync Now' } ).click(),
	] );
	expect( syncResponse.status() ).toBe( 200 );
	await expect
		.poll(
			() =>
				page.evaluate( async () => {
					const state = await window.wp.apiFetch( {
						path: '/mds-system-manager/v1/bootstrap',
					} );
					return ( state.gateway.spoke_sync || [] ).filter(
						( row ) => ! row.converged
					).length;
				} ),
			{ timeout: 45_000 }
		)
		.toBe( 0 );
	await page.setViewportSize( { width: 390, height: 844 } );
	const mobileHeaderMetrics = await manageDialog.evaluate( ( dialog ) => {
		const drawer = dialog;
		const close = dialog.querySelector( '.mds-ui-drawer__close' );
		const closeBox = close ? close.getBoundingClientRect() : null;
		return {
			frameWidth: drawer.getBoundingClientRect().width,
			closeWidth: closeBox ? closeBox.width : 0,
			overflow: document.documentElement.scrollWidth > window.innerWidth,
		};
	} );
	expect( mobileHeaderMetrics.frameWidth ).toBeLessThanOrEqual( 390 );
	expect( mobileHeaderMetrics.closeWidth ).toBeGreaterThanOrEqual( 44 );
	expect( mobileHeaderMetrics.overflow ).toBe( false );
	await page.setViewportSize( { width: 1440, height: 1000 } );
	await manageDialog.getByRole( 'button', { name: 'Close panel' } ).click();

	await page.getByRole( 'tab', { name: 'Plugins', exact: true } ).click();
	await expect(
		page.getByRole( 'heading', { name: 'Keep your MDS tools up to date' } )
	).toBeVisible();
	await expect(
		page.getByText( 'Loading plugin status…', { exact: true } )
	).toBeHidden( { timeout: 45_000 } );
	await expect(
		page
			.locator( '#mds-system-manager-app-root' )
			.getByRole( 'table', { name: 'Plugins' } )
	).toBeVisible();
	await expect(
		page
			.locator( '#mds-system-manager-app-root' )
			.getByRole( 'table', { name: 'Plugins' } )
			.locator( 'tbody tr' )
	).not.toHaveCount( 0 );
	await expect(
		page.getByRole( 'button', { name: 'Check for Updates' } )
	).toBeVisible();
	await expect(
		page.getByRole( 'button', { name: /Advanced Settings/ } )
	).toHaveCount( 0 );
	await page
		.getByRole( 'table', { name: 'Plugins' } )
		.getByRole( 'button', { name: /Manage|Details/ } )
		.first()
		.click();
	const pluginDrawer = page.locator( '.mds-ui-drawer' ).filter( {
		has: page.getByRole( 'button', { name: 'Open Diagnostics' } ),
	} );
	await expect( pluginDrawer ).toBeVisible();
	await pluginDrawer.getByRole( 'button', { name: 'Close panel' } ).click();

	const diagnosticsLauncher = page.locator(
		'#wp-admin-bar-mds-diagnostics-tray .ab-item'
	);
	if (
		await diagnosticsLauncher.isVisible( { timeout: 2500 } ).catch( () => false )
	) {
		await diagnosticsLauncher.click();
		const diagnostics = page.locator( '#mds-diagnostics-panel' );
		await expect(
			diagnostics.locator( '#mds-diagnostics-tools-status' )
		).toContainText( 'Select a tool', { timeout: 45_000 } );
		await expect(
			diagnostics.getByRole( 'heading', {
				name: 'Entitlement & Gateway Diagnostics',
				exact: true,
			} )
		).toBeVisible();
		await expect(
			diagnostics.getByText( /Gateway synchronization and parity/ )
		).toBeVisible();
		const [ probeResponse ] = await Promise.all( [
			page.waitForResponse(
				( response ) =>
					response.request().method() === 'POST' &&
					response
						.url()
						.includes( '/mds-system-manager/v1/diagnostics/tools' )
			),
			diagnostics.getByRole( 'button', { name: 'Run Probes' } ).click(),
		] );
		expect( probeResponse.status() ).toBe( 200 );
		await expect(
			diagnostics.locator( '#mds-diagnostics-tools-status' )
		).toContainText( 'Diagnostic tool completed.' );
		page.once( 'dialog', ( dialog ) => dialog.accept() );
		const [ syncResponse ] = await Promise.all( [
			page.waitForResponse(
				( response ) =>
					response.request().method() === 'POST' &&
					response
						.url()
						.includes( '/mds-system-manager/v1/diagnostics/tools' )
			),
			diagnostics.getByRole( 'button', { name: 'Force Sync' } ).click(),
		] );
		expect( syncResponse.status() ).toBe( 200 );
		await diagnostics.getByRole( 'button', { name: 'Copy JSON' } ).click();
		await expect(
			diagnostics.locator( '#mds-diagnostics-tools-status' )
		).toContainText( /copied to clipboard|Could not copy/, {
			timeout: 45_000,
		} );
		const [ download ] = await Promise.all( [
			page.waitForEvent( 'download' ),
			diagnostics
				.getByRole( 'button', { name: 'Download .json' } )
				.click(),
		] );
		expect( download.suggestedFilename() ).toBe(
			'mds-diagnostics-system-manager.json'
		);
	}

	await page.setViewportSize( { width: 390, height: 844 } );
	await expect
		.poll( () =>
			page.evaluate(
				() =>
					document.documentElement.scrollWidth <=
					document.documentElement.clientWidth
			)
		)
		.toBe( true );
	await expect( page.getByRole( 'tab', { name: 'Overview' } ) ).toBeVisible();

	expect( consoleErrors ).toEqual( [] );
	expect( pageErrors ).toEqual( [] );
	expect( failedRest ).toEqual( [] );
} );
