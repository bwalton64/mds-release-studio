const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );

function runHelper( args ) {
	return runSuiteHelper( args );
}

function log( ...parts ) {
	process.stdout.write( `${ parts.join( ' ' ) }\n` );
}

async function verifyCoreSpa( page, label, url, clickSettingsTab = false ) {
	const consoleErrors = [];
	const pageErrors = [];
	const httpErrors = [];

	const onConsole = ( m ) => {
		if ( m.type() === 'error' ) {
			consoleErrors.push( m.text() );
		}
	};
	const onPageError = ( e ) => pageErrors.push( String( e ) );
	const onResp = ( r ) => {
		if ( r.status() >= 400 ) {
			httpErrors.push( `${ r.status() } ${ r.url() }` );
		}
	};

	page.on( 'console', onConsole );
	page.on( 'pageerror', onPageError );
	page.on( 'response', onResp );

	try {
		await page.goto( url, { waitUntil: 'domcontentloaded' } );
		await expect(
			page.locator( '.mds-ui-header' ).first(),
			`${ label } renders unified PageShell header`
		).toBeVisible( { timeout: 10000 } );
		await expect(
			page.locator( '.mds-ui-tabs .mds-ui-tab' ).first(),
			`${ label } renders horizontal PageShell.tabs`
		).toBeVisible();

		const badHeaderBtns = await page
			.locator( '.mds-ui-header .button' )
			.count();
		expect(
			badHeaderBtns,
			`${ label } has zero blue WP .button inside dark header`
		).toBe( 0 );

		if ( clickSettingsTab ) {
			await page
				.locator( '.mds-ui-tabs .mds-ui-tab' )
				.filter( { hasText: 'Settings' } )
				.first()
				.click();
			await page
				.locator( '.mds-ui-settings-shell' )
				.first()
				.waitFor( { state: 'visible', timeout: 8000 } )
				.catch( () => {} );
		}

		const settingsShellCount = await page
			.locator( '.mds-ui-settings-shell' )
			.count();
		if ( 'Release Studio Settings' === label ) {
			await expect(
				page.locator( '.mds-ui-settings-table' ),
				'Release Studio General uses the unified SettingsTable'
			).toBeVisible();
			await expect(
				page.locator( '.mds-ui-settings-table-row' ),
				'Release Studio General exposes seven setting rows'
			).toHaveCount( 7 );
			await expect(
				page.locator( '.mds-ui-settings-deck' ),
				'Release Studio General no longer uses a settings deck'
			).toHaveCount( 0 );
			await expect(
				page.locator( '.mds-ui-settings-content > .mds-ui-save-row' ),
				'Release Studio General owns one parent SaveBar'
			).toHaveCount( 1 );
		}
		const subtabsCount = await page
			.locator( '.mds-ui-subtabs .mds-ui-subtab' )
			.count();
		const topTabCount = await page
			.locator( '.mds-ui-tabs .mds-ui-tab' )
			.count();
		log(
			`[CORE SPA] ${ label }: topTabs=${ topTabCount }, subtabs=${ subtabsCount }, badHeaderBtns=${ badHeaderBtns }, httpErrs=${ httpErrors.length }, consoleErrs=${ consoleErrors.length }`
		);

		if ( clickSettingsTab || label.includes( 'Settings' ) ) {
			expect(
				settingsShellCount,
				`${ label } renders unified SettingsShell`
			).toBeGreaterThanOrEqual( 1 );
			const minimumSubtabs = 'Release Studio Settings' === label ? 1 : 4;
			expect(
				subtabsCount,
				`${ label } renders unified MdsAdminUi.SubTabs`
			).toBeGreaterThanOrEqual( minimumSubtabs );
		}
		expect( pageErrors, `${ label } zero pageErrors` ).toEqual( [] );
		expect( httpErrors, `${ label } zero HTTP 4xx/5xx` ).toEqual( [] );
		expect( consoleErrors, `${ label } zero consoleErrors` ).toEqual( [] );
	} finally {
		page.off( 'console', onConsole );
		page.off( 'pageerror', onPageError );
		page.off( 'response', onResp );
	}
}

test( 'Verify Unified PageShell & SubTabs Parity Across All 3 Core Plugins', async ( {
	browser,
} ) => {
	test.setTimeout( 300000 );
	const creds = JSON.parse( runHelper( [ 'seed' ] ) );
	try {
		const context = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 900 },
		} );

		const page = await context.newPage();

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
				page.waitForURL( /\/wp-admin\//, {
					waitUntil: 'domcontentloaded',
					timeout: 45000,
				} ),
				page.click( '#wp-submit' ),
			] );
		}

		await verifyCoreSpa(
			page,
			'MDS Backstage',
			'http://bgw-dev.local/wp-admin/options-general.php?page=mds-system-manager',
			false
		);
		await verifyCoreSpa(
			page,
			'Release Studio Dashboard',
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-studio',
			false
		);
		await verifyCoreSpa(
			page,
			'Release Studio Settings',
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings',
			false
		);
		await verifyCoreSpa(
			page,
			'MDS Cloud Gateway',
			'http://api.bgw-dev.local/wp-admin/admin.php?page=mds-cloud-gateway',
			true
		);

		await context.close();
	} finally {
		runHelper( [ 'cleanup' ] );
	}
} );

test( 'Release Studio General uses SettingsTable', async ( { browser } ) => {
	test.setTimeout( 300000 );
	const creds = JSON.parse( runHelper( [ 'seed' ] ) );
	try {
		const context = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 900 },
		} );
		const page = await context.newPage();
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
		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings',
			{ waitUntil: 'domcontentloaded' }
		);
		await expect( page.locator( '.mds-ui-settings-table' ) ).toBeVisible();
		await expect(
			page.locator( '.mds-ui-settings-table-row' )
		).toHaveCount( 7 );
		await expect( page.locator( '.mds-ui-settings-deck' ) ).toHaveCount(
			0
		);
		await expect(
			page.locator( '.mds-ui-settings-content > .mds-ui-save-row' )
		).toHaveCount( 1 );
		const settingsSectionTypography = await page
			.locator( '.mds-ui-settings-table-section-head h2' )
			.first()
			.evaluate( ( heading ) => {
				const style = getComputedStyle( heading );
				return {
					fontFamily: style.fontFamily,
					fontSize: style.fontSize,
					fontWeight: style.fontWeight,
					lineHeight: style.lineHeight,
				};
			} );
		const pageShellHeight = await page
			.locator( '.mds-ui-header' )
			.boundingBox()
			.then( ( box ) => box.height );
		await expect(
			page.locator( '.mds-ui-header-navigation__trigger' )
		).toHaveCount( 7 );
		await page
			.locator( '.mds-ui-header-navigation__group' )
			.first()
			.locator( 'summary' )
			.click();
		await page.setViewportSize( { width: 500, height: 900 } );
		const overflow = await page.evaluate(
			() =>
				document.documentElement.scrollWidth -
				document.documentElement.clientWidth
		);
		expect( overflow ).toBe( 0 );
		await page.setViewportSize( { width: 1440, height: 900 } );

		await page.goto(
			'http://bgw-dev.local/wp-admin/edit.php?post_type=artist',
			{ waitUntil: 'domcontentloaded' }
		);
		await expect( page.locator( 'body' ) ).toHaveClass(
			/mds-ui-post-type-frame-host/
		);
		expect(
			await page
				.locator( '#wpbody-content > .wrap' )
				.evaluate(
					( frame ) => getComputedStyle( frame ).backgroundColor
				)
		).not.toBe( 'rgba(0, 0, 0, 0)' );
		await expect(
			page.locator( '.mds-ui-post-type-header' )
		).toBeVisible();
		const classicHeight = await page
			.locator( '.mds-ui-post-type-header' )
			.boundingBox()
			.then( ( box ) => box.height );
		expect( Math.abs( pageShellHeight - classicHeight ) ).toBeLessThanOrEqual(
			2
		);
		const brandLogo = page.locator(
			'.mds-ui-post-type-header__logo svg'
		);
		await expect( brandLogo ).toBeVisible();
		const logoColors = await page.evaluate( () => {
			const title = document.querySelector(
				'.mds-ui-post-type-header__title'
			);
			const path = document.querySelector(
				'.mds-ui-post-type-header__logo path'
			);
			return {
				path: path ? getComputedStyle( path ).fill : '',
				title: title ? getComputedStyle( title ).color : '',
			};
		} );
		expect( logoColors.path ).toBe( logoColors.title );
		const classicRoutes = [
			'/wp-admin/edit.php?post_type=release',
			'/wp-admin/post-new.php?post_type=release',
			'/wp-admin/edit.php?post_type=artist',
			'/wp-admin/post-new.php?post_type=artist',
			'/wp-admin/edit.php?post_type=label',
			'/wp-admin/post-new.php?post_type=label',
			'/wp-admin/edit.php?post_type=mds_campaign',
			'/wp-admin/edit-tags.php?taxonomy=release_type&post_type=release',
			'/wp-admin/edit-tags.php?taxonomy=release_media_format&post_type=release',
			'/wp-admin/edit-tags.php?taxonomy=release_tag&post_type=release',
		];
		for ( const route of classicRoutes ) {
			await page.goto( `http://bgw-dev.local${ route }`, {
				waitUntil: 'domcontentloaded',
			} );
			await expect(
				page.locator( '.mds-ui-post-type-header' )
			).toBeVisible();
			if ( route.includes( 'edit-tags.php' ) ) {
				const termEditorLink = page.locator(
					'#the-list .row-title'
				);
				if ( ( await termEditorLink.count() ) > 0 ) {
					await termEditorLink.first().click();
					await expect(
						page.locator( '.mds-ui-post-type-header' )
					).toBeVisible();
				}
			}
		}
		await page.goto(
			'http://bgw-dev.local/wp-admin/edit.php?post_type=label',
			{ waitUntil: 'domcontentloaded' }
		);
		const labelWorkspace = page.locator(
			'#wpbody-content > .wrap'
		);
		const labelWorkspaceStyle = await labelWorkspace.evaluate( ( frame ) => {
			const style = getComputedStyle( frame );
			return {
				background: style.backgroundColor,
				borderTop: style.borderTopWidth,
				padding: style.padding,
			};
		} );
		expect( labelWorkspaceStyle.background ).not.toBe(
			'rgba(0, 0, 0, 0)'
		);
		expect( parseFloat( labelWorkspaceStyle.borderTop ) ).toBeGreaterThan(
			0
		);
		const nativeAddLabel = page.locator( '.page-title-action' );
		expect(
			await nativeAddLabel.evaluate(
				( button ) => getComputedStyle( button ).backgroundColor
			)
		).toBe( 'rgba(0, 0, 0, 0)' );
		const menuParity = await page.evaluate( () => {
			const header = [
				...document.querySelectorAll(
					'.mds-ui-post-type-header .mds-ui-header-navigation > .mds-ui-post-type-header__link, .mds-ui-post-type-header .mds-ui-header-navigation > .mds-ui-header-navigation__group > summary'
				),
			].map( ( link ) => ( {
				label: link.textContent.trim(),
				href: link.href || '',
			} ) );
			const admin = [
				...document.querySelectorAll(
					'#toplevel_page_mds-release-studio .wp-submenu a'
				),
			].map( ( link ) => ( {
				label: link.textContent.replace( /\\s+/g, ' ' ).trim(),
				href: link.href,
			} ) );
			return { header, admin };
		} );
		expect( menuParity.header.map( ( item ) => item.label ) ).toEqual(
			menuParity.admin.map( ( item ) => item.label )
		);
		expect( menuParity.header.map( ( item ) => item.label ) ).toEqual( [
			'Dashboard',
			'Releases',
			'Artists',
			'Labels',
			'Attributes',
			'Tools',
			'Settings',
		] );
		const manageMenu = page
			.locator( '.mds-ui-header-navigation__group' )
			.filter( { hasText: 'Attributes' } );
		await manageMenu.locator( 'summary' ).click();
		await expect(
			manageMenu.locator( '.mds-ui-header-navigation__item' )
		).toHaveText( [ 'Types', 'Formats', 'Tags' ] );
		await expect(
			page.locator( '.mds-ui-header-navigation__group[open]' )
		).toHaveCount( 1 );
		const toolsMenu = page
			.locator( '.mds-ui-header-navigation__group' )
			.filter( { hasText: 'Tools' } );
		await toolsMenu.locator( 'summary' ).click();
		await expect(
			toolsMenu.locator( '.mds-ui-header-navigation__item' )
		).toContainText( [ 'Campaigns' ] );
		await expect(
			page.locator( '.mds-ui-header-navigation__group[open]' )
		).toHaveCount( 1 );
		await expect( manageMenu ).not.toHaveAttribute( 'open', '' );
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		const artistTakeOver = page.getByRole( 'link', {
			name: 'Take over',
		} );
		if ( await artistTakeOver.isVisible().catch( () => false ) ) {
			await artistTakeOver.click();
		}
		await expect(
			page.locator( '#mds_artist_details .mds-ui-post-type-editor-workspace' )
		).toBeVisible();
		await expect(
			page.locator(
				'#mds_artist_details .mds-ui-post-type-editor-tabs > .mds-ui-subtabs [role="tab"]'
			)
		).toHaveText( [
			'Info',
			/Discography/,
			'Rights & Identity',
			'Commerce',
			'Campaign',
			'Press Kit & Links',
		] );
		await expect( page.locator( '.mds-ui-settings-deck' ) ).toHaveCount( 0 );
		await expect(
			page.locator(
				'#mds_artist_details .mds-ui-standard-card:visible'
			).first()
		).toBeVisible();
		const sideBoxes = await page
			.locator( '#side-sortables > .postbox:visible' )
			.evaluateAll( ( boxes ) => boxes.map( ( box ) => box.id ) );
		expect( sideBoxes.slice( 0, 2 ) ).toEqual( [
			'postimagediv',
			'submitdiv',
		] );
		await page.goto(
			'http://bgw-dev.local/wp-admin/edit.php?post_type=label',
			{ waitUntil: 'domcontentloaded' }
		);
		await page
			.locator( '#the-list .row-title' )
			.filter( { hasText: 'Musty Dungeon Studios' } )
			.click();
		await expect(
			page.locator( '#mds_label_details .mds-ui-post-type-editor-workspace' )
		).toBeVisible();
		await expect(
			page.locator(
				'#mds_label_details .mds-ui-post-type-editor-tabs > .mds-ui-subtabs [role="tab"]'
			)
		).toHaveText( [
			'Info',
			/Roster & Catalog/,
			'Identifier Pools',
			'Campaign',
		] );
		await expect(
			page.locator( '#mds_label_identity, #mds_label_biography' )
		).toHaveCount( 0 );
		await expect(
			page.locator( '#mds-label-editor-root .mds-ui-settings-table' ).first()
		).toBeVisible( { timeout: 15000 } );
		expect(
			await page.locator( '#title' ).evaluate(
				( input ) => getComputedStyle( input ).backgroundColor
			)
		).toBe( 'rgb(255, 255, 255)' );
		const labelSectionTypography = await page
			.locator( '#mds-label-editor-root .mds-ui-settings-table-section-head h2' )
			.first()
			.evaluate( ( heading ) => {
				const style = getComputedStyle( heading );
				return {
					fontFamily: style.fontFamily,
					fontSize: style.fontSize,
					fontWeight: style.fontWeight,
					lineHeight: style.lineHeight,
				};
			} );
		expect( labelSectionTypography ).toEqual( settingsSectionTypography );
		await context.close();
	} finally {
		runHelper( [ 'cleanup' ] );
	}
} );
