const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );
const {
	attachPageObservers,
	runAdminUiAndWcagCheck,
	loginWordPress,
} = require( './helpers/suite-auditor' );

async function getNonce( page, adminUrl ) {
	await page.goto( adminUrl, { waitUntil: 'domcontentloaded' } );
	return await page.evaluate(
		() => ( window.wpApiSettings && window.wpApiSettings.nonce ) || ''
	);
}

test.describe( 'Multi-Role Permissions, Console Hygiene & WCAG 2.2 AA / UI Rules Audit', () => {
	test.setTimeout( 360000 );
	let seed;

	test.beforeAll( () => {
		seed = JSON.parse( runSuiteHelper( [ 'seed' ] ) );
		runSuiteHelper( [ 'set-tier', 'agency' ] );
	} );

	test.afterAll( () => {
		runSuiteHelper( [ 'cleanup' ] );
	} );

	test( 'REST API Capability Boundaries Across Unauthenticated, Subscriber, Contributor, Editor & Administrator', async ( {
		browser,
	} ) => {
		// 1. Unauthenticated context
		const anonCtx = await browser.newContext( { ignoreHTTPSErrors: true } );
		const publicRes = await anonCtx.request.get(
			'http://bgw-dev.local/wp-json/mds/v1/releases?per_page=1&page=1'
		);
		expect( publicRes.status() ).toBe( 200 );
		const tiersRes = await anonCtx.request.get(
			'http://api.bgw-dev.local/wp-json/mds-gw/v1/tiers'
		);
		expect( tiersRes.status() ).toBe( 200 );

		for ( const protectedEp of [
			{
				method: 'get',
				url: 'http://bgw-dev.local/wp-json/mds/v1/settings',
			},
			{
				method: 'get',
				url: 'http://bgw-dev.local/wp-json/mds-backstage/v1/dashboard',
			},
			{
				method: 'post',
				url: 'http://bgw-dev.local/wp-json/mds-bs/v1/health-doctor/diagnose',
			},
			{
				method: 'post',
				url: 'http://bgw-dev.local/wp-json/mds-bs/v1/ai/launch-autopilot',
				data: { post_id: 92 },
			},
			{
				method: 'post',
				url: 'http://store.bgw-dev.local/wp-json/mds-system-manager/spoke/v1/system/update',
			},
			{
				method: 'get',
				url: 'http://api.bgw-dev.local/wp-json/mds-gw/v1/admin/settings',
			},
		] ) {
			const res = await anonCtx.request[ protectedEp.method ](
				protectedEp.url,
				protectedEp.data ? { data: protectedEp.data } : {}
			);
			const allowed = /\/mds-(?:backstage|system-manager)\//.test(
				protectedEp.url
			)
				? [ 401, 403, 404 ]
				: [ 401, 403 ];
			expect(
				allowed,
				`Unauth ${ protectedEp.url } blocked or removed`
			).toContain( res.status() );
		}
		await anonCtx.close();

		// 2. Role isolation checks
		const roleChecks = [
			{
				roleKey: 'subscriber',
				expectSettings: 403,
				expectHealthDoctor: 403,
				expectAutopilot: 403,
			},
			{
				roleKey: 'contributor',
				expectSettings: 403,
				expectHealthDoctor: 403,
				expectAutopilot: 200,
			},
			{
				roleKey: 'editor',
				expectSettings: 403,
				expectHealthDoctor: 403,
				expectAutopilot: 200,
			},
			{
				roleKey: 'admin',
				expectSettings: 200,
				expectHealthDoctor: 200,
				expectAutopilot: 200,
			},
		];

		for ( const rc of roleChecks ) {
			const u = seed.users[ rc.roleKey ];
			const ctx = await browser.newContext( { ignoreHTTPSErrors: true } );
			const page = await ctx.newPage();
			await loginWordPress(
				page,
				'http://bgw-dev.local',
				u.username,
				u.password
			);
			const nonce = await getNonce(
				page,
				'http://bgw-dev.local/wp-admin/profile.php'
			);
			expect(
				nonce.length,
				`${ rc.roleKey } WP REST nonce`
			).toBeGreaterThan( 0 );

			const headers = { 'X-WP-Nonce': nonce };
			const rSet = await page.request.get(
				'http://bgw-dev.local/wp-json/mds/v1/settings',
				{ headers }
			);
			expect( rSet.status(), `${ rc.roleKey } /mds/v1/settings` ).toBe(
				rc.expectSettings
			);

			const rDoc = await page.request.post(
				'http://bgw-dev.local/wp-json/mds-bs/v1/health-doctor/diagnose',
				{ headers }
			);
			expect(
				rDoc.status(),
				`${ rc.roleKey } /mds-bs/v1/health-doctor/diagnose`
			).toBe( rc.expectHealthDoctor );

			const rAuto = await page.request.post(
				'http://bgw-dev.local/wp-json/mds-bs/v1/ai/launch-autopilot',
				{
					headers,
					data: { post_id: 92 },
				}
			);
			expect(
				rAuto.status(),
				`${ rc.roleKey } /mds-bs/v1/ai/launch-autopilot`
			).toBe( rc.expectAutopilot );

			const rGw = await page.request.get(
				'http://api.bgw-dev.local/wp-json/mds-gw/v1/admin/settings'
			);
			expect(
				[ 401, 403 ],
				`${ rc.roleKey } without Gateway login cannot read Gateway admin settings`
			).toContain( rGw.status() );

			await ctx.close();
		}
	} );

	test( 'Full Admin SPAs, Studio Modals & Frontend Audit (WCAG 2.2 AA, wp-admin-ui.md, Console & Keyboard Focus Trap)', async ( {
		browser,
	} ) => {
		const ctx = await browser.newContext( {
			ignoreHTTPSErrors: true,
			viewport: { width: 1440, height: 920 },
		} );
		const page = await ctx.newPage();
		const obs = attachPageObservers( page );

		await loginWordPress(
			page,
			'http://bgw-dev.local',
			seed.username,
			seed.password
		);
		await loginWordPress(
			page,
			'http://api.bgw-dev.local',
			seed.username,
			seed.password
		);

		const report = [];

		// Helper to audit a route/tab cleanly (uses soft assertions so one pass surfaces EVERY issue across all screens).
		async function auditSurface(
			name,
			selector = '#wpbody-content',
			axeOpts = {}
		) {
			const { axeViolations, domAudit } = await runAdminUiAndWcagCheck(
				page,
				selector,
				axeOpts
			);
			report.push( { name, axeViolations, domAudit } );
			expect
				.soft(
					domAudit.rawSparkle,
					`${ name }: zero raw sparkle emojis`
				)
				.toBe( 0 );
			expect
				.soft(
					domAudit.objectLeak,
					`${ name }: zero [object Object]/NaN`
				)
				.toBe( false );
			expect
				.soft(
					domAudit.blueHeaderButtons,
					`${ name }: zero blue .button on dark header`
				)
				.toBe( 0 );
			expect
				.soft(
					domAudit.badAmberBadges,
					`${ name }: zero #b7791f amber badges`
				)
				.toBe( 0 );
			expect
				.soft(
					domAudit.malformedAiCards,
					`${ name }: all AiActionCards have valid Icon+Title+Inline/Collapsible structure`
				)
				.toBe( 0 );
			expect
				.soft(
					domAudit.unlabeled,
					`${ name }: zero unlabeled MDS inputs`
				)
				.toEqual( [] );
			expect
				.soft( domAudit.tinyTargets, `${ name }: zero <24px targets` )
				.toEqual( [] );
			expect
				.soft(
					axeViolations,
					`${ name }: zero WCAG 2.2 AA Axe violations`
				)
				.toEqual( [] );
		}

		// 1. Release Studio Dashboard + Settings (all tabs)
		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-studio',
			{ waitUntil: 'domcontentloaded' }
		);
		await page
			.locator( '.mds-ui-header' )
			.first()
			.waitFor( { state: 'visible' } );
		await auditSurface( 'RM Dashboard' );

		await page.goto(
			'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings',
			{ waitUntil: 'domcontentloaded' }
		);
		await page
			.locator( '.mds-ui-subtabs .mds-ui-subtab' )
			.first()
			.waitFor( { state: 'visible' } );
		const rmSubtabs = await page
			.locator( '.mds-ui-subtabs .mds-ui-subtab' )
			.allInnerTexts();
		for ( const label of rmSubtabs ) {
			await page
				.locator( '.mds-ui-subtabs .mds-ui-subtab' )
				.filter( { hasText: label.trim() } )
				.first()
				.click();
			await page.waitForTimeout( 350 );
			await auditSurface( `RM Settings -> ${ label.trim() }` );
		}

		// 2. System Manager technical SPA (all currently registered tabs)
		await page.goto(
			'http://bgw-dev.local/wp-admin/options-general.php?page=mds-system-manager',
			{ waitUntil: 'domcontentloaded' }
		);
		await page
			.locator( '.mds-ui-tabs .mds-ui-tab' )
			.first()
			.waitFor( { state: 'visible' } );
		await auditSurface( 'Backstage -> Dashboard' );
		const systemTabs = await page
			.locator( '.mds-ui-tabs .mds-ui-tab' )
			.allInnerTexts();
		for ( const tabLabel of systemTabs ) {
			await page
				.locator( '.mds-ui-tabs .mds-ui-tab' )
				.filter( { hasText: tabLabel.trim() } )
				.first()
				.click();
			await page.waitForTimeout( 450 );
			await auditSurface( `Backstage -> ${ tabLabel.trim() }` );
		}

		// 3. Cloud Gateway SPA (all 5 tabs)
		await page.goto(
			'http://api.bgw-dev.local/wp-admin/admin.php?page=mds-cloud-gateway',
			{ waitUntil: 'domcontentloaded' }
		);
		await page
			.locator( '.mds-cg-spa-tab, .mds-ui-tab' )
			.first()
			.waitFor( { state: 'visible' } );
		const gatewayTabs = await page
			.locator( '.mds-cg-spa-tab, .mds-ui-tab' )
			.allInnerTexts();
		for ( const gwTab of gatewayTabs ) {
			await page
				.locator( '.mds-cg-spa-tab, .mds-ui-tab' )
				.filter( { hasText: gwTab.trim() } )
				.first()
				.click();
			await page.waitForTimeout( 450 );
			await auditSurface( `Cloud Gateway -> ${ gwTab }` );
		}

		// 4. Release 92 CPT Header Alignment & Unified Modals (Catalog, Commerce, Promotion)
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=92&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		await page
			.locator( '#mds-rs-cpt-host-mount .page-title-action' )
			.first()
			.waitFor( { state: 'visible' } );
		await page.evaluate( () => {
			const d = document.getElementById( 'post-lock-dialog' );
			if ( d ) {
				d.remove();
			}
		} );
		const relHeaderCheck = await runAdminUiAndWcagCheck( page, '.wrap' );
		expect(
			relHeaderCheck.domAudit.alignmentSpread,
			'Release 92 header buttons inline (<=4px spread)'
		).toBeLessThanOrEqual( 4 );

		for ( const studio of [
			{ name: 'Catalog Studio', nav: 'Evidence & Decisions' },
			{ name: 'Commerce Studio', nav: 'Product Manager' },
			{ name: 'Promotion Studio', nav: 'Smart Links & Pages' },
		] ) {
			const toolkitBtn = page
				.locator( '.mds-ui-toolkit-trigger' )
				.first();
			await toolkitBtn.click();
			const frame = page.locator( '.mds-ui-app-modal-frame' ).first();
			await frame.waitFor( { state: 'visible' } );
			await frame
				.locator( '.mds-ui-app-modal-nav-btn' )
				.filter( { hasText: studio.nav } )
				.first()
				.click();
			await page.waitForTimeout( 500 );

			// Verify focus stays inside modal on Tab and Escape returns focus cleanly.
			await page.keyboard.press( 'Tab' );
			const activeInModal = await frame.evaluate(
				( modal ) =>
					!! modal.ownerDocument.activeElement?.closest(
						'.mds-ui-app-modal-frame'
					)
			);
			expect(
				activeInModal,
				`${ studio.name } keyboard Tab stays inside StudioModalShell`
			).toBe( true );

			await auditSurface(
				`Release 92 -> ${ studio.name } (Initial)`,
				'.mds-ui-app-modal-frame'
			);
			const navBtns = await frame
				.locator( '.mds-ui-app-modal-nav-btn' )
				.allInnerTexts();
			for ( const navLabel of navBtns.slice( 0, 6 ) ) {
				const cleanLabel = navLabel.split( '\n' )[ 0 ].trim();
				if ( ! cleanLabel ) {
					continue;
				}
				await frame
					.locator( '.mds-ui-app-modal-nav-btn' )
					.filter( { hasText: cleanLabel } )
					.first()
					.click();
				await page.waitForTimeout( 350 );
				await auditSurface(
					`Release 92 -> ${ studio } -> ${ cleanLabel }`,
					'.mds-ui-app-modal-frame'
				);
			}
			await page.keyboard.press( 'Escape' );
			await expect( frame ).toBeHidden();
		}

		// 5. Artist 70 Frontstage Studio Modal
		await page.goto(
			'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit',
			{ waitUntil: 'domcontentloaded' }
		);
		await page
			.locator( '#mds-rs-cpt-host-mount .page-title-action' )
			.first()
			.waitFor( { state: 'visible' } );
		await page.evaluate( () => {
			const d = document.getElementById( 'post-lock-dialog' );
			if ( d ) {
				d.remove();
			}
		} );
		const artHeaderCheck = await runAdminUiAndWcagCheck( page, '.wrap' );
		expect(
			artHeaderCheck.domAudit.alignmentSpread,
			'Artist 70 header buttons inline (<=4px spread)'
		).toBeLessThanOrEqual( 4 );

		await page.locator( '.mds-ui-toolkit-trigger' ).first().click();
		const fsFrame = page.locator( '.mds-ui-app-modal-frame' ).first();
		await fsFrame.waitFor( { state: 'visible' } );
		const fsNavBtns = await fsFrame
			.locator( '.mds-ui-app-modal-nav-btn' )
			.allInnerTexts();
		for ( const navLabel of fsNavBtns ) {
			const cleanLabel = navLabel.split( '\n' )[ 0 ].trim();
			if ( ! cleanLabel ) {
				continue;
			}
			await fsFrame
				.locator( '.mds-ui-app-modal-nav-btn' )
				.filter( { hasText: cleanLabel } )
				.first()
				.click();
			await page.waitForTimeout( 350 );
			await auditSurface(
				`Artist 70 -> Frontstage Studio -> ${ cleanLabel }`,
				'.mds-ui-app-modal-frame'
			);
		}
		await page.keyboard.press( 'Escape' );
		await expect( fsFrame ).toBeHidden();

		// 6. Frontend Release 92 & Store Spoke Product 126
		await page.goto( 'http://store.bgw-dev.local/product/what-the-gold/', {
			waitUntil: 'domcontentloaded',
		} );
		await page.waitForTimeout( 600 );
		await auditSurface(
			'Store Spoke Product 126',
			'main, .wp-site-blocks'
		);

		expect( obs.state.pageErrors, 'Zero uncaught JS page errors' ).toEqual(
			[]
		);
		expect( obs.state.consoleErrors, 'Zero MDS console errors' ).toEqual(
			[]
		);
		expect(
			obs.state.requestFailures,
			'Zero failed local network requests'
		).toEqual( [] );
		expect(
			obs.state.httpErrors,
			'Zero unexpected HTTP 4xx/5xx responses'
		).toEqual( [] );

		obs.detach();
		await ctx.close();
	} );
} );
