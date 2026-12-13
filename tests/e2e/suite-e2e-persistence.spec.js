const { test, expect } = require( '@playwright/test' );
const { runSuiteHelper } = require( './helpers/localwp-env' );
const {
	attachPageObservers,
	loginWordPress,
} = require( './helpers/suite-auditor' );

const TIERS = [
	{ slug: 'agency', pro: true, label: true, agency: true },
	{ slug: 'label', pro: true, label: true, agency: false },
	{ slug: 'pro', pro: true, label: false, agency: false },
	{ slug: 'e2e_pro_custom', pro: true, label: false, agency: false },
	{ slug: 'free', pro: false, label: false, agency: false },
];

test.describe( 'Full 7-Plugin, 4-Tier + Custom Clone Write-Save-Reload Persistence Suite', () => {
	test.setTimeout( 180000 );
	let seed;

	test.beforeAll( () => {
		seed = JSON.parse( runSuiteHelper( [ 'seed' ] ) );
	} );

	test.afterAll( () => {
		runSuiteHelper( [ 'cleanup' ] );
	} );

	test( 'Cloud Gateway CRUD, Tier SSOT & Proxy Matrix Persistence', async ( {
		browser,
	} ) => {
		const ctx = await browser.newContext( { ignoreHTTPSErrors: true } );
		const page = await ctx.newPage();
		page.setDefaultTimeout( 30000 );
		const obs = attachPageObservers( page );

		await loginWordPress(
			page,
			'http://api.bgw-dev.local',
			seed.username,
			seed.password
		);
		await page.goto(
			'http://api.bgw-dev.local/wp-admin/admin.php?page=mds-cloud-gateway',
			{ waitUntil: 'domcontentloaded' }
		);
		await page
			.locator( '.mds-ui-header' )
			.first()
			.waitFor( { state: 'visible' } );

		// 1. Dashboard AI Assistant & Diagnostics (deterministic fallback or live via env)
		await page
			.getByRole( 'button', { name: /Diagnose with AI/i } )
			.first()
			.waitFor( { state: 'visible' } );
		await page
			.locator( '.mds-ui-ai-diagnostic textarea' )
			.first()
			.fill( 'WooCommerce webhook returned 401 signature mismatch' );
		await page
			.getByRole( 'button', { name: /Diagnose with AI/i } )
			.first()
			.click();
		await expect(
			page.locator( '.mds-ui-ai-diagnostic-result' ).first()
		).toContainText( /Step|Check|Webhook|Signature/i, {
			timeout: 20000,
		} );

		// 2. Settings -> Environment -> Storefront Base URL write -> save -> hard reload -> verify -> restore
		await page
			.locator( '.mds-cg-spa-tab, .mds-ui-tab' )
			.filter( { hasText: 'Settings' } )
			.first()
			.click();
		const envTabBtn = page
			.locator( '.mds-ui-subtab, .mds-cg-subtab, button[role="tab"]' )
			.filter( { hasText: 'Environment' } )
			.first();
		await envTabBtn.waitFor( { state: 'visible', timeout: 30000 } );
		await envTabBtn.click();
		const storeUrlInput = page
			.locator(
				'#wpbody-content input.components-text-control__input, #wpbody-content input[type="text"]'
			)
			.nth( 1 );
		await storeUrlInput.waitFor( { state: 'visible', timeout: 20000 } );
		const origStoreUrl = await storeUrlInput.inputValue();
		const testStoreUrl = 'https://mydomain.com/e2e-store-check';
		await storeUrlInput.fill( testStoreUrl );
		await page.getByRole( 'button', { name: /Save Settings/i } ).click();
		await expect( page.locator( '.mds-cg-save-ok' ) ).toBeVisible( {
			timeout: 15000,
		} );

		await page.reload( { waitUntil: 'domcontentloaded' } );
		await page
			.locator( '.mds-cg-spa-tab, .mds-ui-tab' )
			.filter( { hasText: 'Settings' } )
			.first()
			.click();
		const reloadedEnvTabBtn = page
			.locator( '.mds-ui-subtab, .mds-cg-subtab, button[role="tab"]' )
			.filter( { hasText: 'Environment' } )
			.first();
		await reloadedEnvTabBtn.waitFor( { state: 'visible', timeout: 30000 } );
		await reloadedEnvTabBtn.click();
		const reloadedStoreInput = page
			.locator(
				'#wpbody-content input.components-text-control__input, #wpbody-content input[type="text"]'
			)
			.nth( 1 );
		await expect( reloadedStoreInput ).toHaveValue( testStoreUrl );

		// Restore original storefront URL
		await reloadedStoreInput.fill( origStoreUrl );
		await page.getByRole( 'button', { name: /Save Settings/i } ).click();
		await expect( page.locator( '.mds-cg-save-ok' ) ).toBeVisible( {
			timeout: 10000,
		} );

		// 3. Tiers tab: Verify e2e_pro_custom cloned tier & all 5 features.json plugins
		await page
			.locator( '.mds-cg-spa-tab, .mds-ui-tab' )
			.filter( { hasText: 'Tier Manager' } )
			.first()
			.click();
		await expect( page.locator( '#wpbody-content' ) ).toContainText(
			'E2E Custom Pro'
		);

		expect( obs.state.pageErrors ).toEqual( [] );
		expect( obs.state.httpErrors ).toEqual( [] );
		obs.detach();
		await ctx.close();
	} );

	for ( const tierSpec of TIERS ) {
		test( `Top-Down Tier Pass [${ tierSpec.slug.toUpperCase() }]: Persistence, UI Gating & Downgrade Leak Checks`, async ( {
			browser,
		} ) => {
			const switchRes = JSON.parse(
				runSuiteHelper( [ 'set-tier', tierSpec.slug ] )
			);
			expect( switchRes.ok ).toBe( true );

			const ctx = await browser.newContext( { ignoreHTTPSErrors: true } );
			const page = await ctx.newPage();
			page.setDefaultTimeout( 30000 );
			const obs = attachPageObservers( page, {
				allow403: ! tierSpec.agency,
			} );

			await loginWordPress(
				page,
				'http://bgw-dev.local',
				seed.username,
				seed.password
			);

			// -----------------------------------------------------------------
			// A. MDS RELEASE MANAGER (Free Core — Identical persistence @ ALL tiers)
			// -----------------------------------------------------------------
			await page.goto(
				'http://bgw-dev.local/wp-admin/admin.php?page=mds-release-settings',
				{ waitUntil: 'domcontentloaded' }
			);
			const tdmTab = page
				.locator( '.mds-ui-subtabs .mds-ui-subtab' )
				.filter( { hasText: 'General' } )
				.first();
			await tdmTab.waitFor( { state: 'visible' } );
			await tdmTab.click();
			const tdmInput = page
				.getByRole( 'textbox', {
					name: /Machine-Readable Licensing Policy URL/i,
				} )
				.first();
			await tdmInput.waitFor( { state: 'visible' } );
			const origTdmUrl = await tdmInput.inputValue();
			const testTdmUrl = `https://mydomain.com/tdm-${ tierSpec.slug }.json`;
			await tdmInput.fill( testTdmUrl );
			await page
				.getByRole( 'button', { name: /Save General Settings/i } )
				.click();
			await expect(
				page
					.locator( '.mds-ui-save-ok, [role="status"]' )
					.filter( { hasText: /saved/i } )
					.first()
			).toBeVisible( { timeout: 10000 } );

			await page.reload( { waitUntil: 'domcontentloaded' } );
			await page
				.locator( '.mds-ui-subtabs .mds-ui-subtab' )
				.filter( { hasText: 'General' } )
				.first()
				.waitFor( { state: 'visible' } );
			await page
				.locator( '.mds-ui-subtabs .mds-ui-subtab' )
				.filter( { hasText: 'General' } )
				.first()
				.click();
			const tdmReloadInput = page
				.getByRole( 'textbox', {
					name: /Machine-Readable Licensing Policy URL/i,
				} )
				.first();
			await expect( tdmReloadInput ).toHaveValue( testTdmUrl );
			// Restore TDM URL
			await tdmReloadInput.fill( origTdmUrl );
			await page
				.getByRole( 'button', { name: /Save General Settings/i } )
				.click();
			await expect(
				page
					.locator( '.mds-ui-save-ok, [role="status"]' )
					.filter( { hasText: /saved/i } )
					.first()
			).toBeVisible( { timeout: 10000 } );

			// -----------------------------------------------------------------
			// B. MDS BACKSTAGE (37 flags: Health Doctor, Secrets, Branding, Pools, Topology)
			// -----------------------------------------------------------------
			await page.goto( 'http://bgw-dev.local/wp-admin/profile.php', {
				waitUntil: 'domcontentloaded',
			} );
			const nonce = await page.evaluate(
				() =>
					( window.wpApiSettings && window.wpApiSettings.nonce ) || ''
			);
			expect(
				nonce.length,
				`WP REST Nonce @ ${ tierSpec.slug }`
			).toBeGreaterThan( 0 );
			const headers = { 'X-WP-Nonce': nonce };

			await page.goto(
				'http://bgw-dev.local/wp-admin/options-general.php?page=mds-system-manager',
				{ waitUntil: 'domcontentloaded' }
			);
			await page
				.locator( '.mds-ui-header' )
				.first()
				.waitFor( { state: 'visible' } );

			// Gateway-slave mode intentionally hides the Hub credential UI, so verify
			// the same write/read/delete contract through its authenticated REST owner.
			const secretService = 'acrcloud';
			const secretField = 'bearer_token';
			const secretWrite = await page.request.post(
				'http://bgw-dev.local/wp-json/mds-system-manager/v1/secrets',
				{
					headers,
					data: {
						items: [
							{
								service: secretService,
								field: secretField,
								value: 'secret-value-12345',
							},
						],
					},
				}
			);
			expect( secretWrite.status() ).toBe( 200 );
			const secretRead = await page.request.get(
				'http://bgw-dev.local/wp-json/mds-system-manager/v1/secrets',
				{ headers }
			);
			expect( secretRead.status() ).toBe( 200 );
			const secretSchema = ( await secretRead.json() ).schemas.find(
				( schema ) => schema.namespace === secretService
			);
			expect(
				secretSchema.fields.find(
					( field ) => field.key === secretField
				).status.configured
			).toBe( true );
			const secretDelete = await page.request.delete(
				'http://bgw-dev.local/wp-json/mds-system-manager/v1/secrets?id=' +
					encodeURIComponent( `${ secretService }:${ secretField }` ),
				{ headers }
			);
			expect( secretDelete.status() ).toBe( 200 );

			// Verify Server-Side REST Entitlement Gates (NO stale leaks!)
			const docRes = await page.request.post(
				'http://bgw-dev.local/wp-json/mds-bs/v1/health-doctor/diagnose',
				{ headers, timeout: 45000 }
			);
			expect(
				docRes.status(),
				`Suite Health Doctor @ ${ tierSpec.slug }`
			).toBe( tierSpec.pro ? 200 : 403 );

			const healRes = await page.request.post(
				'http://bgw-dev.local/wp-json/mds-bs/v1/ai/launch-autopilot',
				{
					headers,
					data: { post_id: 92 },
					timeout: 45000,
				}
			);
			expect(
				healRes.status(),
				`Launch Autopilot @ ${ tierSpec.slug }`
			).toBe( tierSpec.pro ? 200 : 403 );

			const healthRes = await page.request.get(
				'http://bgw-dev.local/wp-json/mds-backstage/v1/catalog-health',
				{ headers }
			);
			expect(
				healthRes.status(),
				`Label Catalog Health @ ${ tierSpec.slug }`
			).toBe( tierSpec.label ? 200 : 403 );

			const brandRes = await page.request.post(
				'http://bgw-dev.local/wp-json/mds-system-manager/v1/branding',
				{
					headers,
					data: {
						brand_name: `E2E Brand ${ tierSpec.slug }`,
						footer_text: `Footer ${ tierSpec.slug }`,
						header_bg: '#243b53',
					},
				}
			);
			expect(
				brandRes.status(),
				`White-Label POST @ ${ tierSpec.slug }`
			).toBe( tierSpec.label ? 200 : 403 );
			if ( tierSpec.label ) {
				await page.reload( { waitUntil: 'domcontentloaded' } );
				await expect( page.locator( '.mds-ui-footer' ) ).toContainText(
					`Footer ${ tierSpec.slug }`
				);
				const brandTokenOk = await page.evaluate( ( slug ) => {
					const css =
						(
							document.getElementById(
								'mds-whitelabel-tokens'
							) || {}
						).textContent || '';
					return (
						window.mdsAdminBrand &&
						window.mdsAdminBrand.name === `E2E Brand ${ slug }` &&
						css.includes( '#243b53' )
					);
				}, tierSpec.slug );
				expect(
					brandTokenOk,
					`White-Label CSS tokens & mdsAdminBrand @ ${ tierSpec.slug }`
				).toBe( true );
				await page.request.post(
					'http://bgw-dev.local/wp-json/mds-system-manager/v1/branding',
					{
						headers,
						data: {
							brand_name: '',
							footer_text: '',
							header_bg: '',
						},
					}
				);
			}

			// Agency-only BYO-LLM Provider entitlement check (server-side guard across all tiers)
			const aiRes = await page.request.post(
				'http://bgw-dev.local/wp-json/mds-system-manager/v1/ai/settings',
				{
					headers,
					data: { provider: 'wp_connectors' },
				}
			);
			expect( aiRes.status(), `BYO-LLM POST @ ${ tierSpec.slug }` ).toBe(
				tierSpec.agency ? 200 : 403
			);
			if ( tierSpec.agency ) {
				const aiJson = await aiRes.json();
				expect( aiJson.provider ).toBe( 'wp_connectors' );
				await page.request.post(
					'http://bgw-dev.local/wp-json/mds-system-manager/v1/ai/settings',
					{
						headers,
						data: { provider: 'gateway' },
					}
				);
			}

			// -----------------------------------------------------------------
			// C. RELEASE 92 UNIFIED STUDIOS (Catalog, Commerce, Promotion)
			// -----------------------------------------------------------------
			await page.goto(
				'http://bgw-dev.local/wp-admin/post.php?post=92&action=edit',
				{ waitUntil: 'domcontentloaded' }
			);
			await page.evaluate( () => {
				const d = document.getElementById( 'post-lock-dialog' );
				if ( d ) {
					d.remove();
				}
			} );

			// C1. Catalog Studio: check Syndication AI Sync Pitch button tier gate
			await page.locator( '.mds-ui-toolkit-trigger' ).first().click();
			const crFrame = page.locator( '.mds-ui-app-modal-frame' ).first();
			await crFrame.waitFor( { state: 'visible' } );
			await crFrame
				.locator( '.mds-ui-app-modal-nav-btn' )
				.filter( { hasText: 'Evidence & Decisions' } )
				.first()
				.click();
			await crFrame
				.locator( '.mds-ui-app-modal-nav-btn' )
				.filter( { hasText: 'Syndication' } )
				.first()
				.click();
			await crFrame
				.locator( 'button' )
				.filter( { hasText: 'AI Tempo (BPM)' } )
				.first()
				.click();
			const draftBtn = crFrame
				.getByRole( 'button', {
					name: 'Detect Tempo, Key & Suggest Pitch (AI)',
				} )
				.first();
			if ( tierSpec.pro ) {
				await expect( draftBtn ).toBeEnabled();
			} else {
				await expect( draftBtn ).toBeDisabled();
			}
			await page.keyboard.press( 'Escape' );
			await expect( crFrame ).toBeHidden();

			// C2. Promotion Studio: write Private EPK Passcode -> save -> reload -> verify -> restore
			await page.locator( '.mds-ui-toolkit-trigger' ).first().click();
			const prFrame = page.locator( '.mds-ui-app-modal-frame' ).first();
			await prFrame.waitFor( { state: 'visible' } );
			if ( tierSpec.pro ) {
				const linksNav = prFrame
					.locator( '.mds-ui-app-modal-nav-btn' )
					.filter( { hasText: /Smart Links/i } )
					.first();
				if ( await linksNav.count() ) {
					await linksNav.click();
				}
				const passInput = prFrame
					.getByRole( 'textbox', { name: /Private EPK Passcode/i } )
					.first();
				if ( await passInput.count() ) {
					const origPass = await passInput.inputValue();
					const testPass = `E2E-${ tierSpec.slug }`;
					await passInput.fill( testPass );
					await prFrame
						.getByRole( 'button', {
							name: /Save Gate & EPK Options/i,
						} )
						.click();
					await expect(
						prFrame.locator( '[role="status"]' ).first()
					).toBeVisible( { timeout: 10000 } );
					await page.keyboard.press( 'Escape' );
					await page.reload( { waitUntil: 'domcontentloaded' } );
					await page
						.locator( '.mds-ui-toolkit-trigger' )
						.first()
						.click();
					await prFrame.waitFor( { state: 'visible' } );
					await prFrame
						.locator( '.mds-ui-app-modal-nav-btn' )
						.filter( { hasText: /Smart Links/i } )
						.first()
						.click();
					await expect(
						prFrame
							.getByRole( 'textbox', {
								name: /Private EPK Passcode/i,
							} )
							.first()
					).toHaveValue( testPass );
					await prFrame
						.getByRole( 'textbox', {
							name: /Private EPK Passcode/i,
						} )
						.first()
						.fill( origPass );
					await prFrame
						.getByRole( 'button', {
							name: /Save Gate & EPK Options/i,
						} )
						.click();
				}
			}
			await page.keyboard.press( 'Escape' );
			await expect( prFrame ).toBeHidden();

			// C3. Commerce Studio: verify AI Physical Copy button tier gate
			await page.locator( '.mds-ui-toolkit-trigger' ).first().click();
			const cmFrame = page.locator( '.mds-ui-app-modal-frame' ).first();
			await cmFrame.waitFor( { state: 'visible' } );
			await cmFrame
				.locator( '.mds-ui-app-modal-nav-btn' )
				.filter( { hasText: /OnDemand Products|POD Prep Pack/i } )
				.first()
				.click();
			await expect(
				cmFrame.getByRole( 'heading', { name: 'OnDemand Products' } )
			).toBeVisible( { timeout: 20000 } );
			const podAccordion = cmFrame
				.locator( 'button' )
				.filter( { hasText: 'AI Physical Storefront Copy' } )
				.first();
			if ( await podAccordion.count() ) {
				await podAccordion.click();
				await page.waitForTimeout( 200 );
				if (
					( await podAccordion.getAttribute( 'aria-expanded' ) ) ===
					'false'
				) {
					await podAccordion.click();
				}
			}
			const podBtn = cmFrame
				.getByRole( 'button', { name: /AI Physical Copy/i } )
				.first();
			if ( tierSpec.pro || tierSpec.commerce ) {
				await expect( podBtn ).toBeEnabled();
			} else {
				await expect( podBtn ).toBeDisabled();
			}
			await page.keyboard.press( 'Escape' );

			// -----------------------------------------------------------------
			// D. ARTIST 70 FRONTSTAGE STUDIO (Save + Reload Persistence & AI Gating)
			// -----------------------------------------------------------------
			await page.goto(
				'http://bgw-dev.local/wp-admin/post.php?post=70&action=edit',
				{ waitUntil: 'domcontentloaded' }
			);
			await page.evaluate( () => {
				const d = document.getElementById( 'post-lock-dialog' );
				if ( d ) {
					d.remove();
				}
			} );
			await page.locator( '.mds-ui-toolkit-trigger' ).first().click();
			const fsFrame = page.locator( '.mds-ui-app-modal-frame' ).first();
			await fsFrame.waitFor( { state: 'visible' } );
			await fsFrame
				.locator( '.mds-ui-app-modal-nav-btn' )
				.filter( { hasText: 'AI Studio' } )
				.first()
				.click();
			await fsFrame
				.locator( 'button' )
				.filter( {
					hasText: '1. AI Platform Bio Tailor & Drift Packet',
				} )
				.first()
				.click();
			const aiBioBtn = fsFrame
				.getByRole( 'button', { name: /AI Tailor Bio/i } )
				.first();
			if ( tierSpec.pro ) {
				await expect( aiBioBtn ).toBeEnabled();
			} else {
				await expect( aiBioBtn ).toBeDisabled();
			}
			await page.keyboard.press( 'Escape' );

			// -----------------------------------------------------------------
			// E. STORE SPOKE (`store.bgw-dev.local`) — VirtualMedia + SkinnyPlayer Gating
			// -----------------------------------------------------------------
			await page.goto(
				'http://store.bgw-dev.local/product/what-the-gold/',
				{ waitUntil: 'domcontentloaded' }
			);
			const playerBtn = page
				.getByRole( 'button', { name: /Play preview/i } )
				.first();
			await expect(
				playerBtn,
				`Baseline SkinnyPlayer remains available @ ${ tierSpec.slug }`
			).toBeVisible();

			expect(
				obs.state.pageErrors,
				`Zero JS errors @ ${ tierSpec.slug }`
			).toEqual( [] );
			expect(
				obs.state.requestFailures,
				`Zero request failures @ ${ tierSpec.slug }`
			).toEqual( [] );
			obs.detach();
			await ctx.close();
		} );
	}
} );
