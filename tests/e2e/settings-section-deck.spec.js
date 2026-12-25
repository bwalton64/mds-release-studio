const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

test( 'About Release uses the persisted settings section deck', async ( {
	browser,
} ) => {
	test.setTimeout( 240000 );
	const creds = JSON.parse( runSuiteHelper( [ 'seed' ] ) );
	const context = await browser.newContext( {
		ignoreHTTPSErrors: true,
		viewport: { width: 1440, height: 900 },
	} );
	const page = await context.newPage();
	page.setDefaultTimeout( 15000 );
	page.setDefaultNavigationTimeout( 45000 );

	try {
		await page.goto( 'http://bgw-dev.local/wp-login.php', {
			waitUntil: 'domcontentloaded',
		} );
		await page.fill( '#user_login', creds.username );
		await page.fill( '#user_pass', creds.password );
		await Promise.all( [
			page.waitForURL( /\/wp-admin\//, { timeout: 45000 } ),
			page.click( '#wp-submit' ),
		] );

		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=92&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		await page.getByRole( 'tab', { name: 'About Release' } ).click();
		await expect(
			page
				.locator( 'iframe#content_ifr' )
				.contentFrame()
				.locator( 'body' )
		).toBeVisible();
		await expect(
			page.locator( '.mds-release-tab-body .mds-section-info' )
		).toHaveCount( 0 );
		await expect( page.locator( '.mds-ui-tip-btn' ) ).not.toHaveCount( 0 );

		const deck = page.locator( '.mds-ui-settings-deck' ).first();
		const section = page
			.locator( '.mds-ui-settings-section-card' )
			.filter( { hasText: 'Label & Distribution' } );
		await expect( deck ).toBeVisible();
		await expect( page.locator( '.mds-ui-settings-deck' ) ).toHaveCount(
			1
		);
		await expect( section ).toBeVisible();
		await expect(
			page.getByRole( 'tab', { name: 'Copyright' } )
		).toHaveCount( 0 );
		await expect(
			page.getByRole( 'tab', { name: 'Industry Codes' } )
		).toHaveCount( 0 );
		await expect(
			page.getByRole( 'heading', { name: 'Rights & Ownership' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'heading', { name: 'Industry Codes' } )
		).toBeVisible();
		await page.evaluate( () => {
			[
				'release.rights-ownership',
				'release.research',
				'release.store-buy-links',
			].forEach( ( slot ) => {
				window.MdsAdminUi.ExtensionRegistry.registerEditorContribution(
					'release-studio',
					{
						id: 'slot-contract-test',
						owner: 'slot-contract-test',
						slot,
						postTypes: [ 'release' ],
						contexts: [ 'edit' ],
						render: ( props ) =>
							window.wp.element.createElement(
								'span',
								{ 'data-testid': slot },
								`${ props.core }:${ props.postType }:${ props.context }:${ props.renderContext.postId }`
							),
					}
				);
			} );
		} );
		await expect(
			deck
				.locator( '.mds-ui-settings-section-card' )
				.filter( { hasText: 'Rights & Ownership' } )
				.getByTestId( 'release.rights-ownership' )
		).toHaveText( 'release-studio:release:edit:92' );
		await expect(
			deck
				.locator( '.mds-ui-settings-section-card' )
				.filter( { hasText: 'Industry Codes' } )
				.getByTestId( 'release.research' )
		).toHaveText( 'release-studio:release:edit:92' );
		await page.getByRole( 'tab', { name: 'Store & Buy Links' } ).click();
		await expect(
			page
				.locator( '.mds-ui-settings-section-card' )
				.filter( { hasText: 'Purchase Formats' } )
				.getByTestId( 'release.store-buy-links' )
		).toHaveText( 'release-studio:release:edit:92' );
		await page.getByRole( 'tab', { name: 'About Release' } ).click();
		await expect(
			deck.locator( '.mds-ui-settings-section-card' )
		).toHaveCount( 7 );
		await expect( deck.locator( '#content' ) ).toBeHidden();
		await expect(
			deck.locator( '[aria-label^="Reorder Release Description"]' )
		).toBeVisible();

		await page.getByRole( 'button', { name: 'Screen Options' } ).click();
		await expect(
			page.locator( '.mds-ui-settings-visible-sections' )
		).toHaveCount( 0 );
		await expect(
			page.getByText( 'Section Order', { exact: true } )
		).toHaveCount( 0 );
		await expect(
			page.getByRole( 'button', { name: 'Collapse All' } )
		).toHaveCount( 0 );
		await expect(
			section.getByRole( 'button', {
				name: /Reorder Label & Distribution/,
			} )
		).toBeVisible();
		await expect(
			page.getByRole( 'heading', {
				name: 'Label & Distribution',
				exact: true,
			} )
		).toHaveCSS( 'font-weight', '700' );
		await page.locator( 'input[name="screen_columns"][value="1"]' ).check();
		await expect(
			deck.locator( '.mds-ui-settings-deck-grid' )
		).toHaveAttribute( 'aria-busy', 'false' );
		await expect(
			deck.locator( '.mds-ui-settings-deck-grid' )
		).toHaveClass( /cols-1/ );

		await page.reload( { waitUntil: 'domcontentloaded' } );
		await page.getByRole( 'tab', { name: 'About Release' } ).click();
		await expect(
			deck.locator( '.mds-ui-settings-deck-grid' )
		).toHaveClass( /cols-1/ );

		await page.getByRole( 'button', { name: 'Screen Options' } ).click();
		await page.getByRole( 'button', { name: 'Reset Layout' } ).click();
		await expect(
			deck.locator( '.mds-ui-settings-deck-grid' )
		).toHaveClass( /cols-2/ );

		const identityCard = deck
			.locator( '.mds-ui-settings-section-card' )
			.first();
		const identityHandle = identityCard.locator(
			'.mds-ui-settings-section-grip'
		);
		const handles = deck.locator( '.mds-ui-settings-section-grip' );
		const initialOrder = await handles.evaluateAll( ( items ) =>
			items.map( ( item ) => item.getAttribute( 'aria-label' ) )
		);
		await identityHandle.focus();
		await identityHandle.press( 'ArrowDown' );
		await expect
			.poll( () =>
				handles.evaluateAll( ( items ) =>
					items.map( ( item ) => item.getAttribute( 'aria-label' ) )
				)
			)
			.not.toEqual( initialOrder );
		await page.getByRole( 'button', { name: 'Reset Layout' } ).click();

		await page.setViewportSize( { width: 782, height: 900 } );
		await expect(
			section.locator( '.mds-ui-settings-section-grip' )
		).toHaveCount( 0 );
		await expect( section ).not.toHaveAttribute( 'draggable', 'true' );
		const overflow = await page.evaluate(
			() =>
				document.querySelector( '.mds-ui-settings-deck' ).scrollWidth >
				document.querySelector( '.mds-ui-settings-deck' ).clientWidth
		);
		expect( overflow ).toBe( false );

		await page.setViewportSize( { width: 1440, height: 900 } );
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		await expect(
			page.getByRole( 'tab', { name: 'About Me' } )
		).toHaveAttribute( 'aria-selected', 'true' );
		await expect(
			page
				.locator( 'iframe#content_ifr' )
				.contentFrame()
				.locator( 'body' )
		).toBeVisible();
		await expect(
			page.getByRole( 'tab', { name: /^Discography/ } )
		).toBeVisible();
		await expect(
			page.getByRole( 'tab', { name: 'Biography' } )
		).toHaveCount( 0 );
		await expect(
			page.getByRole( 'tab', { name: 'Profile & Contact' } )
		).toHaveCount( 0 );
		await expect(
			page.locator( '.mds-release-tab-body .mds-section-info' )
		).toHaveCount( 0 );
		await expect( page.locator( '.mds-ui-tip-btn' ) ).not.toHaveCount( 0 );
		await expect( page.locator( '.mds-ui-settings-deck' ) ).toHaveCount(
			0
		);
		const artistStack = page.locator( '.mds-artist-section-stack:visible' );
		await expect(
			artistStack.locator( '> .mds-ui-settings-section' )
		).toHaveCount( 4 );
		await expect(
			artistStack.locator( '.mds-ui-settings-section-head h2' )
		).toHaveText( [
			'Biography',
			'Label',
			'Official Website & Store',
			'Contact & Booking',
			'Identifiers & Royalties',
		] );
		await expect( page.locator( '.mds-editor-about-divider' ) ).toHaveCount(
			0
		);

		await page.goto( 'http://bgw-dev.local/release/what-the-gold/', {
			waitUntil: 'domcontentloaded',
		} );
		await expect(
			page.locator( '.mds-release-links__label' ).first()
		).toBeVisible();
		await expect(
			page
				.getByRole( 'link', { name: /Buy Now|Digital Download/i } )
				.first()
		).toBeVisible();
		await expect(
			page.getByRole( 'button', { name: /Play preview/i } )
		).toBeVisible();
		await expect(
			page.locator( 'script[type="application/ld+json"]' )
		).toHaveCount( 1 );
		await expect(
			page.locator( '.mds-release-meta__item--artist' )
		).toContainText( 'Brian Walton' );

		await page.goto( 'http://bgw-dev.local/artist/brian-walton/', {
			waitUntil: 'domcontentloaded',
		} );
		await expect( page.locator( '.mds-discography__card' ) ).toHaveCount(
			10
		);
		await expect( page.locator( '.mds-discography__cards' ) ).toBeVisible();
		await page.getByRole( 'button', { name: 'List' } ).click();
		await expect(
			page.locator( '.mds-discography__scroll' )
		).toBeVisible();
		await expect( page.locator( '.mds-discography__cards' ) ).toBeHidden();
		await expect(
			page.locator( '[data-mds-artist-bio-toggle]' )
		).toBeVisible();
		await expect(
			page.locator( 'main .mds-artist-fallback__image' )
		).toHaveAttribute( 'alt', 'Brian Walton' );

		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		const takeOver = page.getByRole( 'link', { name: 'Take over' } );
		if ( await takeOver.isVisible().catch( () => false ) ) {
			await takeOver.click();
		}
		await page.getByRole( 'tab', { name: /^Discography/ } ).click();
		const bulkRouting = page
			.locator( '.mds-ui-settings-section' )
			.filter( { hasText: 'Bulk Routing Action' } );
		await expect( bulkRouting ).toBeVisible();
		await expect(
			bulkRouting.locator( '.mds-routing-table' )
		).toBeVisible();
		const decodedTitles = await page
			.locator( '.mds-routing-table tbody a' )
			.allTextContents();
		expect(
			decodedTitles.some( ( title ) => /&#|&[a-z]+;/i.test( title ) )
		).toBe( false );
		expect( decodedTitles ).toContain( 'What the …. (Gold)' );

		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings',
			{ waitUntil: 'domcontentloaded' }
		);
		await expect( page.locator( '.mds-ui-settings-deck' ) ).toBeVisible();
		await expect(
			page.getByRole( 'tab', { name: 'General' } )
		).toBeVisible();
		await expect(
			page.getByRole( 'tab', { name: 'Fallback Templates & Routing' } )
		).toHaveCount( 0 );
		await expect(
			page.getByRole( 'tab', { name: 'AI & Content Protection' } )
		).toHaveCount( 0 );
		await expect(
			page.getByRole( 'tab', { name: 'Installed Plugins' } )
		).toHaveCount( 0 );
		await expect(
			page.locator( '.mds-ui-settings-section-card' )
		).toHaveCount( 4 );
		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings&subtab=templates',
			{ waitUntil: 'domcontentloaded' }
		);
		await expect(
			page.getByRole( 'tab', { name: 'General' } )
		).toHaveAttribute( 'aria-selected', 'true' );
		await expect(
			page.locator( '.mds-ui-settings-section-card' )
		).toHaveCount( 4 );
		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings&subtab=plugins',
			{ waitUntil: 'domcontentloaded' }
		);
		await expect(
			page.getByRole( 'tab', { name: 'General' } )
		).toHaveAttribute( 'aria-selected', 'true' );
	} finally {
		await context.close();
		runSuiteHelper( [ 'cleanup' ] );
	}
} );
