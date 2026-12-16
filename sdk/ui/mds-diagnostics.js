/* eslint-disable no-nested-ternary */
/**
 * MDS Shared Diagnostics Panel Primitive (`sdk/ui/mds-diagnostics.js`).
 *
 * 100% WordPress.org-pristine UI component exposing `window.MdsAdminUi.DiagnosticsPanel`.
 * Renders live connection probes, 4-column Gateway/PHP/JS feature parity matrix,
 * force-sync button, redacted JSON export/download, and optional Gateway support relay.
 *
 * @param {Object} wp
 * @package
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     2.6.0
 */
( function ( wp ) {
	'use strict';

	if ( ! wp || ! wp.element || ! wp.apiFetch ) {
		return;
	}

	const { createElement: el, useState, useEffect, useCallback } = wp.element;
	const apiFetch = wp.apiFetch;

	function StatusPill( { status } ) {
		const map = {
			pass: { bg: '#006b24', label: 'PASS' },
			warn: { bg: '#8a5300', label: 'WARN' },
			fail: { bg: '#b32d2e', label: 'FAIL' },
			info: { bg: '#2271b1', label: 'INFO' },
		};
		const meta = map[ status ] || map.info;
		return el(
			'span',
			{
				className: 'mds-ui-badge',
				style: {
					background: meta.bg,
					color: '#fff',
					letterSpacing: '0.03em',
				},
			},
			meta.label
		);
	}

	function DiagnosticsPanel( {
		pluginSlug,
		restPath,
		syncPath,
		relayPath,
		title,
		autoRun = false,
	} ) {
		const slug = pluginSlug || 'mds-backstage';
		const probeEndpoint =
			restPath ||
			'/mds-backstage/v1/diagnostics?plugin=' +
				encodeURIComponent( slug );
		const [ data, setData ] = useState( null );
		const [ loading, setLoading ] = useState( false );
		const [ notice, setNotice ] = useState( '' );

		const runProbes = useCallback( () => {
			setLoading( true );
			setNotice( '' );
			const controller = new AbortController();
			const timer = window.setTimeout( () => controller.abort(), 15000 );
			apiFetch( { path: probeEndpoint, signal: controller.signal } )
				.then( ( res ) => setData( res ) )
				.catch( ( err ) =>
					setNotice(
						'AbortError' === ( err && err.name )
							? 'Diagnostics timed out after 15 seconds. Cached and local status remains available.'
							: ( err && err.message ) ||
									'Diagnostics probe failed.'
					)
				)
				.finally( () => {
					window.clearTimeout( timer );
					setLoading( false );
				} );
		}, [ probeEndpoint ] );

		useEffect( () => {
			if ( autoRun ) {
				runProbes();
			}
		}, [ autoRun, runProbes ] );

		const forceSync = () => {
			setLoading( true );
			setNotice( '' );
			const controller = new AbortController();
			const timer = window.setTimeout( () => controller.abort(), 15000 );
			apiFetch( {
				path: syncPath || '/mds-backstage/v1/diagnostics/sync',
				method: 'POST',
				data: { plugin: slug },
				signal: controller.signal,
			} )
				.then( ( res ) => {
					setData( res );
					setNotice( 'Forced fresh Gateway sync completed.' );
				} )
				.catch( ( err ) =>
					setNotice(
						'AbortError' === ( err && err.name )
							? 'Gateway sync timed out after 15 seconds.'
							: ( err && err.message ) || 'Sync failed.'
					)
				)
				.finally( () => {
					window.clearTimeout( timer );
					setLoading( false );
				} );
		};

		const copyJson = () => {
			if ( ! data || ! window.navigator.clipboard ) {
				return;
			}
			window.navigator.clipboard
				.writeText( JSON.stringify( data, null, 2 ) )
				.then( () =>
					setNotice(
						'Redacted diagnostics JSON copied to clipboard.'
					)
				)
				.catch( () => setNotice( 'Could not copy to clipboard.' ) );
		};

		const downloadJson = () => {
			if ( ! data ) {
				return;
			}
			const blob = new Blob( [ JSON.stringify( data, null, 2 ) ], {
				type: 'application/json',
			} );
			const href = URL.createObjectURL( blob );
			const a = document.createElement( 'a' );
			a.href = href;
			a.download = 'mds-diagnostics-' + slug + '.json';
			document.body.appendChild( a );
			a.click();
			document.body.removeChild( a );
			URL.revokeObjectURL( href );
		};

		const sendToGateway = () => {
			if ( ! data ) {
				return;
			}
			setLoading( true );
			apiFetch( {
				path: relayPath || '/mds-backstage/v1/diagnostics/report',
				method: 'POST',
				data: { plugin: slug },
			} )
				.then( ( res ) =>
					setNotice(
						res && res.report_id
							? 'Redacted report submitted to Gateway (ID: ' +
									res.report_id +
									').'
							: 'Report submitted.'
					)
				)
				.catch( ( err ) =>
					setNotice(
						( err && err.message ) || 'Report submission failed.'
					)
				)
				.finally( () => setLoading( false ) );
		};

		const probes = data && Array.isArray( data.probes ) ? data.probes : [];
		const parity = data && Array.isArray( data.parity ) ? data.parity : [];
		const health = ( data && data.health ) || {};

		return el(
			'div',
			{
				className: 'mds-ui-card',
				style: { marginTop: '16px', borderLeft: '4px solid #2271b1' },
			},
			el(
				'div',
				{
					style: {
						display: 'flex',
						justifyContent: 'space-between',
						alignItems: 'center',
						flexWrap: 'wrap',
						gap: '8px',
						marginBottom: '12px',
					},
				},
				el(
					'h3',
					{ style: { margin: 0 } },
					title || 'Suite Diagnostics — ' + slug
				),
				el(
					'div',
					{
						style: {
							display: 'flex',
							gap: '8px',
							flexWrap: 'wrap',
						},
					},
					el(
						'button',
						{
							type: 'button',
							className: 'button button-primary',
							disabled: loading,
							onClick: runProbes,
						},
						loading ? 'Running…' : 'Run Probes'
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button',
							disabled: loading,
							onClick: forceSync,
						},
						'Force Sync'
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button',
							disabled: ! data,
							onClick: copyJson,
						},
						'Copy JSON'
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button',
							disabled: ! data,
							onClick: downloadJson,
						},
						'Download .json'
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button',
							disabled: loading || ! data,
							onClick: sendToGateway,
						},
						'Send to Gateway Support'
					)
				)
			),
			notice &&
				el(
					'div',
					{
						className: 'notice notice-info inline',
						style: { margin: '0 0 12px' },
					},
					el( 'p', null, notice )
				),
			data &&
				el(
					'div',
					{
						style: {
							display: 'flex',
							gap: '16px',
							flexWrap: 'wrap',
							fontSize: '12px',
							color: '#50575e',
							marginBottom: '12px',
						},
					},
					el(
						'span',
						null,
						'Mode: ',
						el( 'strong', null, health.state || 'unknown' )
					),
					el(
						'span',
						null,
						'Tiers Version: ',
						el( 'code', null, String( health.tiers_version || 0 ) )
					),
					el(
						'span',
						null,
						'Gateway: ',
						el( 'code', null, data.gateway_url || 'unconfigured' )
					),
					el(
						'span',
						null,
						'Debug Source: ',
						el(
							'code',
							null,
							( data.debug_status && data.debug_status.source ) ||
								'off'
						)
					)
				),
			probes.length > 0 &&
				el(
					'table',
					{
						className: 'widefat striped',
						style: { marginBottom: '14px' },
					},
					el(
						'thead',
						null,
						el(
							'tr',
							null,
							el( 'th', null, 'Probe' ),
							el( 'th', { style: { width: '80px' } }, 'Status' ),
							el( 'th', null, 'Result' ),
							el( 'th', { style: { width: '75px' } }, 'Latency' )
						)
					),
					el(
						'tbody',
						null,
						probes.map( ( p ) =>
							el(
								'tr',
								{ key: p.id },
								el( 'td', null, el( 'strong', null, p.label ) ),
								el(
									'td',
									null,
									el( StatusPill, { status: p.status } )
								),
								el( 'td', null, p.summary ),
								el( 'td', null, ( p.latency_ms || 0 ) + ' ms' )
							)
						)
					)
				),
			parity.length > 0 &&
				el(
					'details',
					{ open: true },
					el(
						'summary',
						{
							style: {
								cursor: 'pointer',
								fontWeight: 600,
								marginBottom: '8px',
							},
						},
						'Feature Parity Matrix (' + parity.length + ' flags)'
					),
					el(
						'table',
						{ className: 'widefat striped' },
						el(
							'thead',
							null,
							el(
								'tr',
								null,
								el( 'th', null, 'Feature Flag' ),
								el( 'th', null, 'Min Tier' ),
								el( 'th', null, 'Gateway SSOT' ),
								el( 'th', null, 'PHP Broker' ),
								el( 'th', null, 'JS Store' ),
								el( 'th', null, 'Parity' )
							)
						),
						el(
							'tbody',
							null,
							parity.map( ( row ) => {
								const jsEntry = window.MdsEntitlements
									? window.MdsEntitlements.getFeature(
											slug,
											row.flag
									  )
									: null;
								const jsEnabled = jsEntry
									? Boolean( jsEntry.enabled )
									: null;
								const jsDrift =
									jsEnabled !== null &&
									jsEnabled !== Boolean( row.gw_enabled );
								const hasDrift =
									Boolean( row.drift ) || jsDrift;
								return el(
									'tr',
									{ key: row.flag },
									el(
										'td',
										null,
										el( 'code', null, row.flag )
									),
									el(
										'td',
										null,
										String(
											row.tier || 'pro'
										).toUpperCase()
									),
									el(
										'td',
										null,
										row.gw_enabled ? 'Unlocked' : 'Locked'
									),
									el(
										'td',
										null,
										row.php_enabled ? 'Unlocked' : 'Locked'
									),
									el(
										'td',
										null,
										jsEnabled === null
											? '—'
											: jsEnabled
											? 'Unlocked'
											: 'Locked'
									),
									el(
										'td',
										null,
										el( StatusPill, {
											status: hasDrift ? 'fail' : 'pass',
										} )
									)
								);
							} )
						)
					)
				)
		);
	}

	window.MdsAdminUi = window.MdsAdminUi || {};
	window.MdsAdminUi.DiagnosticsPanel = DiagnosticsPanel;
} )( window.wp );
