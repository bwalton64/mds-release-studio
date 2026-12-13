const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

test( 'Label Release pipeline is private, filterable, and saves a user view', async ( {
	browser,
} ) => {
	test.setTimeout( 120000 );
	const creds = JSON.parse( runSuiteHelper( [ 'seed' ] ) );
	const context = await browser.newContext( {
		ignoreHTTPSErrors: true,
		viewport: { width: 1440, height: 900 },
	} );
	const page = await context.newPage();
	const errors = [];
	page.on( 'pageerror', ( error ) => errors.push( String( error ) ) );

	try {
		await page.goto( 'http://bgw-dev.local/wp-login.php', {
			waitUntil: 'domcontentloaded',
		} );
		await page.locator( '#user_login' ).fill( creds.username );
		await page.locator( '#user_pass' ).fill( creds.password );
		await Promise.all( [
			page.waitForURL( /\/wp-admin\//, {
				waitUntil: 'domcontentloaded',
			} ),
			page.locator( '#wp-submit' ).click(),
		] );

		const anonymous = await context.request.get(
			'http://bgw-dev.local/wp-json/mds/v1/release-studio/pipeline',
			{
				headers: { cookie: '' },
			}
		);
		expect( [ 401, 403 ] ).toContain( anonymous.status() );

		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-studio',
			{ waitUntil: 'domcontentloaded' }
		);
		await page.getByRole( 'radio', { name: 'Label', exact: true } ).check();
		await expect(
			page.getByRole( 'heading', {
				name: 'Release pipeline',
				exact: true,
			} )
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: 'Screen Options', exact: true } )
		).toBeVisible();
		const pipeline = page.getByRole( 'region', {
			name: 'Release pipeline',
			exact: true,
		} );
		await expect(
			pipeline.getByLabel( 'Status', { exact: true } )
		).toBeVisible();
		await expect(
			pipeline.getByLabel( 'Stage', { exact: true } )
		).toBeVisible();
		await expect(
			pipeline.getByLabel( 'Artist', { exact: true } )
		).toBeVisible();

		await pipeline
			.getByLabel( 'Stage', { exact: true } )
			.selectOption( 'preparation' );
		await pipeline
			.getByLabel( 'New view name', { exact: true } )
			.fill( 'E2E preparation pipeline' );
		const saveResponse = page.waitForResponse(
			( response ) =>
				response
					.url()
					.includes( '/mds/v1/release-studio/pipeline/views' ) &&
				response.request().method() === 'POST'
		);
		await pipeline
			.getByRole( 'button', { name: 'Save private view', exact: true } )
			.click();
		expect( ( await saveResponse ).status() ).toBe( 200 );
		await expect(
			pipeline.getByLabel( 'Private view', { exact: true } )
		).toHaveValue( 'e2e-preparation-pipeline' );

		await page.reload( { waitUntil: 'domcontentloaded' } );
		await expect(
			page.getByRole( 'radio', { name: 'Label', exact: true } )
		).toBeChecked();
		const reloadedPipeline = page.getByRole( 'region', {
			name: 'Release pipeline',
			exact: true,
		} );
		await expect(
			reloadedPipeline.getByLabel( 'Private view', { exact: true } )
		).toHaveValue( 'e2e-preparation-pipeline' );
		await expect(
			reloadedPipeline.getByLabel( 'Stage', { exact: true } )
		).toHaveValue( 'preparation' );
		expect( errors ).toEqual( [] );
	} finally {
		await context.close();
		runSuiteHelper( [ 'cleanup' ] );
	}
} );
