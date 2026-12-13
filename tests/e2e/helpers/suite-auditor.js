const path = require( 'node:path' );
const { resolveLocalWpPaths } = require( './localwp-env' );

function loadAxeBuilder() {
	const paths = resolveLocalWpPaths();
	const candidates = [
		'@axe-core/playwright',
		path.join(
			paths.pluginsRoot,
			'mds-cloud-gateway',
			'node_modules',
			'@axe-core',
			'playwright'
		),
	];
	for ( const mod of candidates ) {
		try {
			const loaded = require( mod );
			return loaded.AxeBuilder || loaded.default || loaded;
		} catch ( e ) {
			// try next candidate
		}
	}
	return null;
}

function attachPageObservers( page, opts = {} ) {
	const allow403 = !! opts.allow403;
	const state = {
		consoleErrors: [],
		mdsWarnings: [],
		pageErrors: [],
		httpErrors: [],
		requestFailures: [],
	};

	const onConsole = ( msg ) => {
		const txt = msg.text();
		if ( msg.type() === 'error' ) {
			// Ignore WordPress Core TinyMCE unload Permissions Policy noise unless MDS-triggered.
			if (
				txt.includes( 'Permissions policy violation: unload' ) &&
				! txt.includes( 'mds-' )
			) {
				return;
			}
			state.consoleErrors.push( txt );
		} else if ( msg.type() === 'warning' ) {
			if (
				( txt.includes( 'mds-' ) ||
					txt.includes( 'React' ) ||
					txt.includes( 'key' ) ) &&
				! txt.includes( 'JQMIGRATE' )
			) {
				state.mdsWarnings.push( txt );
			}
		}
	};

	const onPageError = ( err ) => {
		let msg = '';
		try {
			msg =
				err && ( err.stack || err.message )
					? String( err.stack || err.message )
					: JSON.stringify( err );
		} catch ( e ) {
			msg = String( err );
		}
		state.pageErrors.push( `${ msg } @ ${ page.url() }` );
	};

	const onRequestFailed = ( req ) => {
		const errText = req.failure()?.errorText || 'failed';
		// Ignore Chromium net::ERR_ABORTED caused when navigating/switching tabs before background WP heartbeat completes.
		if ( errText === 'net::ERR_ABORTED' ) {
			return;
		}
		const url = req.url();
		if (
			url.includes( 'bgw-dev.local' ) &&
			! url.includes( 'favicon.ico' )
		) {
			state.requestFailures.push(
				`${ req.method() } ${ url } (${ errText })`
			);
		}
	};

	const onResponse = ( res ) => {
		const url = res.url();
		if ( ! url.includes( 'bgw-dev.local' ) ) {
			return;
		}
		const st = res.status();
		if ( st >= 400 ) {
			if ( allow403 && st === 403 ) {
				return;
			}
			if ( url.includes( 'favicon.ico' ) ) {
				return;
			}
			state.httpErrors.push(
				`${ st } ${ res.request().method() } ${ url }`
			);
		}
	};

	page.on( 'console', onConsole );
	page.on( 'pageerror', onPageError );
	page.on( 'requestfailed', onRequestFailed );
	page.on( 'response', onResponse );

	return {
		state,
		detach() {
			page.off( 'console', onConsole );
			page.off( 'pageerror', onPageError );
			page.off( 'requestfailed', onRequestFailed );
			page.off( 'response', onResponse );
		},
	};
}

async function runAdminUiAndWcagCheck(
	page,
	scopeSelector = '#wpbody-content',
	options = {}
) {
	const AxeBuilder = loadAxeBuilder();
	let axeViolations = [];
	if ( AxeBuilder ) {
		const builder = new AxeBuilder( { page } )
			.include( scopeSelector )
			.exclude( '#wpadminbar' )
			.exclude( '#adminmenu' )
			.exclude( '#wpfooter' )
			.exclude( '.wp-block-navigation' )
			.withTags( [
				'wcag2a',
				'wcag2aa',
				'wcag21a',
				'wcag21aa',
				'wcag22aa',
			] )
			.disableRules( [
				// WordPress core post edit meta-boxes outside MDS SPA use core heading/landmark order.
				...( options.disableRules || [] ),
			] );
		const res = await builder.analyze();
		axeViolations = ( res.violations || [] ).map( ( v ) => ( {
			id: v.id,
			impact: v.impact,
			help: v.help,
			nodes: v.nodes.slice( 0, 3 ).map( ( n ) => n.html.slice( 0, 140 ) ),
		} ) );
	}

	const domAudit = await page.evaluate( ( sel ) => {
		const root = document.querySelector( sel ) || document.body;
		const text = root ? root.innerText || '' : '';
		const rawSparkle = ( text.match( /\u2728/g ) || [] ).length;
		const objectLeak =
			text.includes( '[object Object]' ) || /\bNaN\b/.test( text );

		// Check wp-admin-ui.md header rules inside PageShell / StudioModalShell.
		const blueHeaderButtons = Array.from(
			document.querySelectorAll(
				'.mds-ui-header .button, .mds-ui-app-modal-header .button, .mds-cg-header .button'
			)
		).filter( ( el ) => {
			const cs = el.ownerDocument.defaultView.getComputedStyle( el );
			return el.offsetParent !== null && cs.visibility !== 'hidden';
		} ).length;

		// Check forbidden low-contrast amber #b7791f pills.
		const badAmberBadges = Array.from(
			document.querySelectorAll(
				'.mds-ui-badge, .mds-cm-tier-badge, .mds-cr-tier-badge, .mds-ui-env-badge'
			)
		).filter(
			( el ) =>
				el.ownerDocument.defaultView.getComputedStyle( el )
					.backgroundColor === 'rgb(183, 121, 31)'
		).length;

		// Check unlabeled visible MDS inputs inside root.
		const unlabeled = [];
		const inputs = root.querySelectorAll(
			'input:not([type="hidden"]):not([type="submit"]), select, textarea'
		);
		inputs.forEach( ( inp ) => {
			if ( inp.offsetParent === null ) {
				return;
			}
			// Limit strict audit to MDS-owned components & studio modals (skip third-party WP core meta fields if outside MDS containers).
			const inMds = !! inp.closest(
				'[class*="mds-"], #mds-backstage-root, #mds-release-settings-root, #mds-release-studio-root, #mds-cloud-gateway-root, .mds-ui-app-modal-frame'
			);
			if ( ! inMds ) {
				return;
			}
			const id = inp.id;
			const hasForLabel = id
				? !! document.querySelector(
						`label[for="${ inp.ownerDocument.defaultView.CSS.escape(
							id
						) }"]`
				  )
				: false;
			const hasWrapLabel = !! inp.closest( 'label' );
			const ariaLabel = ( inp.getAttribute( 'aria-label' ) || '' ).trim();
			const ariaLabelledby = (
				inp.getAttribute( 'aria-labelledby' ) || ''
			).trim();
			const title = ( inp.getAttribute( 'title' ) || '' ).trim();
			if (
				! hasForLabel &&
				! hasWrapLabel &&
				! ariaLabel &&
				! ariaLabelledby &&
				! title
			) {
				unlabeled.push(
					`${ inp.tagName.toLowerCase() }[class="${ inp.className }"]`
				);
			}
		} );

		// Check AI cards structure (AiIcon + Title + either inline primary button or collapsible aria-expanded toggle).
		const aiCards = Array.from(
			root.querySelectorAll( '.mds-ui-ai-card' )
		);
		const malformedAiCards = aiCards.filter( ( card ) => {
			const hasIcon = !! card.querySelector( '.mds-ui-ai-icon svg' );
			const hasTitle = !! card.querySelector( '.mds-ui-ai-card-title' );
			const isInlineValid =
				card.classList.contains( 'mds-ui-ai-card--inline' ) &&
				!! card.querySelector( '.mds-ui-ai-btn' );
			const isCollapsibleValid =
				card.classList.contains( 'mds-ui-ai-card--collapsible' ) &&
				!! card.querySelector(
					'.mds-ui-ai-card-toggle[aria-expanded]'
				);
			return ! (
				hasIcon &&
				hasTitle &&
				( isInlineValid || isCollapsibleValid )
			);
		} ).length;

		// Check WCAG 2.5.8 target size (>= 24x24px) on visible MDS interactive buttons/tabs.
		const tinyTargets = [];
		root.querySelectorAll(
			'.mds-ui-tab, .mds-ui-subtab, .mds-ui-app-modal-nav-btn, .mds-ui-ai-btn, .page-title-action'
		).forEach( ( btn ) => {
			if ( btn.offsetParent === null ) {
				return;
			}
			const r = btn.getBoundingClientRect();
			if (
				r.width > 0 &&
				r.height > 0 &&
				( r.width < 24 || r.height < 24 )
			) {
				tinyTargets.push(
					`${ btn.textContent.trim().slice( 0, 30 ) }(${ Math.round(
						r.width
					) }x${ Math.round( r.height ) })`
				);
			}
		} );

		// Check CPT studio header .page-title-action alignment when on edit screen.
		let alignmentSpread = 0;
		const cptBtns = Array.from(
			document.querySelectorAll(
				'body.post-type-release .wrap > a.page-title-action, body.post-type-artist .wrap > a.page-title-action, #mds-rs-cpt-host-mount .page-title-action'
			)
		);
		if ( cptBtns.length > 1 ) {
			const tops = cptBtns.map( ( b ) =>
				Math.round( b.getBoundingClientRect().top )
			);
			alignmentSpread = Math.max( ...tops ) - Math.min( ...tops );
		}

		return {
			sdkVersion: window.MdsAdminUi ? window.MdsAdminUi.version : 'none',
			rawSparkle,
			objectLeak,
			blueHeaderButtons,
			badAmberBadges,
			unlabeled,
			aiCardsCount: aiCards.length,
			malformedAiCards,
			tinyTargets,
			alignmentSpread,
		};
	}, scopeSelector );

	return { axeViolations, domAudit };
}

async function loginWordPress( page, baseUrl, username, password ) {
	await page.goto( `${ baseUrl }/wp-login.php`, {
		waitUntil: 'domcontentloaded',
		timeout: 45000,
	} );
	await page.fill( '#user_login', username );
	await page.fill( '#user_pass', password );
	await Promise.all( [
		page.waitForURL( /\/wp-admin\//, {
			waitUntil: 'domcontentloaded',
			timeout: 45000,
		} ),
		page.click( '#wp-submit', { timeout: 45000 } ),
	] );
}

module.exports = {
	attachPageObservers,
	runAdminUiAndWcagCheck,
	loginWordPress,
};
