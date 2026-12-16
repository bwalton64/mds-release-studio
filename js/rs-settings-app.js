/**
 * Release Studio Core — 100% AJAX/SPA Settings (`sdk/ui/` v2.0).
 *
 * Organized into clear, layman-friendly sub-tabs with appropriate controls,
 * InfoBoxes, (?) FieldLabel tooltips, and ImpactBoxes:
 *   - General
 *   - A reusable core settings panel for Backstage Toolkit embedding.
 * @param {Object} wp WordPress global APIs.
 */
( function ( wp ) {
	'use strict';

	if (
		! wp ||
		! wp.element ||
		! window.MdsAdminUi ||
		! window.mdsRsSettingsConfig
	) {
		return;
	}

	const { createElement: el, useState, useEffect } = wp.element;
	const {
		PageShell,
		InfoBox,
		ImpactBox,
		FieldLabel,
		SaveBar,
		SettingsShell,
		SettingsDeck,
	} = window.MdsAdminUi;
	const ToggleControl = wp.components && wp.components.ToggleControl;
	const cfg = window.mdsRsSettingsConfig;
	const initialSettings =
		cfg && cfg.initialSettings && 'object' === typeof cfg.initialSettings
			? cfg.initialSettings
			: null;
	if ( window.MdsAdminTransport ) {
		window.MdsAdminTransport.register( '/mds/v1/settings', {
			cacheTtl: 30000,
			tags: [ 'release-studio-settings' ],
			resource: 'release-studio-settings',
		} );
	}

	function ToggleRow( { label, tip, checked, onChange, help } ) {
		return el(
			'div',
			{
				style: {
					display: 'flex',
					justifyContent: 'space-between',
					alignItems: 'flex-start',
					gap: '16px',
					padding: '12px 0',
					borderBottom: '1px solid #f0f0f1',
				},
			},
			el(
				'div',
				null,
				el( FieldLabel, { label, tooltip: tip } ),
				help &&
					el(
						'p',
						{
							className: 'description',
							style: { margin: '4px 0 0' },
						},
						help
					)
			),
			ToggleControl
				? el( ToggleControl, {
						label: '',
						'aria-label': label,
						checked: !! checked,
						onChange: ( v ) => onChange( !! v ),
						__nextHasNoMarginBottom: true,
				  } )
				: el( 'input', {
						type: 'checkbox',
						'aria-label': label,
						checked: !! checked,
						onChange: ( e ) => onChange( e.target.checked ),
						style: {
							width: '18px',
							height: '18px',
							marginTop: '3px',
						},
				  } )
		);
	}

	function SettingsApp( { embedded = false } = {} ) {
		const params = new URLSearchParams( window.location.search );
		const requestedTab = params.get( 'subtab' ) || 'general';
		const [ activeTab, setActiveTab ] = useState(
			[ 'templates', 'tdm', 'plugins' ].includes( requestedTab )
				? 'general'
				: requestedTab
		);
		const [ settings, setSettings ] = useState( initialSettings );
		const [ saving, setSaving ] = useState( false );
		const [ notice, setNotice ] = useState( null );
		const registry = window.MdsExtensionRegistry;
		const [ extensionTabs, setExtensionTabs ] = useState( () =>
			registry ? registry.getSettingsTabs( 'release-studio' ) : []
		);

		useEffect( () => {
			if ( initialSettings ) {
				return undefined;
			}
			let active = true;
			const controller = new AbortController();
			wp.apiFetch( {
				path: '/mds/v1/settings',
				signal: controller.signal,
			} )
				.then( ( res ) => {
					if ( active ) {
						setSettings( res );
					}
				} )
				.catch( () => {
					if ( active ) {
						setNotice( {
							type: 'error',
							text: 'Could not load Release Studio settings.',
						} );
					}
				} );
			return () => {
				active = false;
				controller.abort();
			};
		}, [] );

		useEffect( () => {
			if ( ! registry || ! registry.subscribe ) {
				return undefined;
			}
			return registry.subscribe( () =>
				setExtensionTabs( registry.getSettingsTabs( 'release-studio' ) )
			);
		}, [ registry ] );

		const coreTabs = [ { id: 'general', label: 'General' } ];
		const allTabs = coreTabs.concat( extensionTabs );
		const extensionTab = extensionTabs.find(
			( tab ) => tab.id === activeTab
		);

		const updateSection = ( section, key, value ) => {
			setSettings( ( prev ) => ( {
				...prev,
				[ section ]: {
					...( prev ? prev[ section ] : {} ),
					[ key ]: value,
				},
			} ) );
		};

		const handleSave = () => {
			if ( ! settings ) {
				return;
			}
			setSaving( true );
			setNotice( null );
			wp.apiFetch( {
				path: '/mds/v1/settings',
				method: 'POST',
				data: {
					general: settings.general,
					templates: settings.templates,
					tdm: settings.tdm,
				},
			} )
				.then( ( res ) => {
					if ( res && res.settings ) {
						setSettings( res.settings );
					}
					setNotice( {
						type: 'success',
						text: 'Release Studio settings saved.',
					} );
					if ( wp.a11y && wp.a11y.speak ) {
						wp.a11y.speak( 'Release Studio settings saved.' );
					}
				} )
				.catch( ( e ) => {
					const errMsg = ( e && e.message ) || 'Save failed.';
					setNotice( { type: 'error', text: errMsg } );
					if ( wp.a11y && wp.a11y.speak ) {
						wp.a11y.speak( errMsg, 'assertive' );
					}
				} )
				.finally( () => setSaving( false ) );
		};

		const topTabs = [
			{ id: 'dashboard', label: 'Dashboard' },
			{ id: 'settings', label: 'Settings' },
		];

		const Shell = embedded ? 'div' : PageShell;
		const shellProps = embedded
			? { className: 'mds-rs-settings-embedded' }
			: {
					title: 'Release Studio',
					subtitle: 'Configure your music catalog core',
					version: cfg.version,
					env: cfg.env,
					iconSvg: cfg.iconSvg,
					tabs: topTabs,
					activeTab: 'settings',
					onTabChange: ( id ) => {
						if ( 'dashboard' === id ) {
							window.location.href =
								'admin.php?page=mds-release-studio';
						}
					},
			  };

		return el(
			Shell,
			shellProps,
			notice &&
				el(
					'div',
					{
						className:
							'notice ' +
							( 'error' === notice.type
								? 'notice-error'
								: 'notice-success' ) +
							' is-dismissible',
						role: 'error' === notice.type ? 'alert' : 'status',
					},
					el( 'p', null, notice.text )
				),
			el(
				SettingsShell,
				{
					mode: 'deck',
					tabs: allTabs,
					activeTab,
					onTabChange: setActiveTab,
				},
				! settings &&
					el(
						'p',
						{
							role: 'status',
							'aria-live': 'polite',
							style: { color: '#50575e' },
						},
						'Loading settings…'
					),
				settings &&
					'general' === activeTab &&
					el(
						'div',
						null,
						el( InfoBox, {
							title: 'General Settings',
							text: 'Control catalog behavior, public routing, and AI/content-protection policy.',
						} ),
						el( SettingsDeck, {
							screenId: 'release-settings-general',
							preferencePath: '/mds/v1/settings-layout',
							columns: 2,
							sections: [
								{
									id: 'catalog-behavior',
									title: 'Catalog Behavior',
									render: () =>
										el(
											'div',
											null,
											el( ToggleRow, {
												label: 'Redirect Single Release to Primary Buy/Stream Link',
												tip: "When enabled, visitors opening a release permalink can be redirected directly to the release's configured Buy Now or streaming link.",
												checked:
													settings.general
														.global_redirect,
												onChange: ( v ) =>
													updateSection(
														'general',
														'global_redirect',
														v
													),
												help: 'Leave disabled if you want fans to view your full Release landing page on this site.',
											} ),
											el(
												'div',
												{
													className:
														'mds-ui-settings-field',
												},
												el( FieldLabel, {
													label: 'Default Catalog Sort Order',
													tooltip:
														'Controls how Releases are ordered in archive listings and catalog queries by default.',
												} ),
												el(
													'select',
													{
														'aria-label':
															'Default Catalog Sort Order',
														value: settings.general
															.default_sort,
														onChange: ( e ) =>
															updateSection(
																'general',
																'default_sort',
																e.target.value
															),
													},
													el(
														'option',
														{ value: 'date_desc' },
														'Newest Releases First (Release Date Descending)'
													),
													el(
														'option',
														{ value: 'date_asc' },
														'Oldest Releases First (Release Date Ascending)'
													),
													el(
														'option',
														{ value: 'title_asc' },
														'Alphabetical (A \u2192 Z)'
													),
													el(
														'option',
														{ value: 'title_desc' },
														'Reverse Alphabetical (Z \u2192 A)'
													)
												)
											)
										),
								},
								{
									id: 'archive-routing',
									title: 'Archive & Artist Routing',
									render: () =>
										el(
											'div',
											null,
											el(
												'div',
												{
													className:
														'mds-ui-settings-field',
												},
												el( FieldLabel, {
													label: 'Custom Discography / Archive Page',
													tooltip:
														'Optionally designate a published WordPress page as your primary Releases archive landing page.',
												} ),
												el(
													'select',
													{
														'aria-label':
															'Custom Discography / Archive Page',
														value: String(
															settings.templates
																.archive_page_id ||
																0
														),
														onChange: ( e ) =>
															updateSection(
																'templates',
																'archive_page_id',
																parseInt(
																	e.target
																		.value,
																	10
																) || 0
															),
														style: {
															marginTop: '6px',
															minWidth: '300px',
														},
													},
													(
														settings.templates
															.pages || []
													).map( ( p ) =>
														el(
															'option',
															{
																key: p.value,
																value: String(
																	p.value
																),
															},
															p.label
														)
													)
												)
											),
											el( ToggleRow, {
												label: 'Enable Artist Pretty Permalink Routing',
												tip: 'Automatically routes /artist/{slug}/ pages cleanly to your Artist profile records.',
												checked:
													settings.templates
														.artist_routing,
												onChange: ( v ) =>
													updateSection(
														'templates',
														'artist_routing',
														v
													),
											} )
										),
								},
								{
									id: 'crawler-protection',
									title: 'Crawler Protection',
									render: () =>
										el(
											'div',
											null,
											el( ToggleRow, {
												label: 'Protect Catalog from AI Training Crawlers',
												tip: 'Emits the standardized W3C tdm-reservation: 1 HTTP header (EU DSM Art. 4) and HTML meta tag on catalog pages.',
												checked:
													settings.tdm
														.tdm_reservation,
												onChange: ( v ) =>
													updateSection(
														'tdm',
														'tdm_reservation',
														v
													),
											} ),
											el(
												'div',
												{
													className:
														'mds-ui-settings-field',
												},
												el( FieldLabel, {
													label: 'AI Crawler Policy',
													tooltip:
														'Select how AI indexing and training bots should treat your catalog lyrics, liner notes, and artwork.',
												} ),
												el(
													'select',
													{
														'aria-label':
															'AI Crawler Policy',
														value: settings.tdm
															.ai_crawler_policy,
														onChange: ( e ) =>
															updateSection(
																'tdm',
																'ai_crawler_policy',
																e.target.value
															),
														style: {
															display: 'block',
															marginTop: '6px',
															minWidth: '300px',
														},
													},
													el(
														'option',
														{ value: 'opt_out' },
														'Opt Out of AI Training (Recommended)'
													),
													el(
														'option',
														{ value: 'restricted' },
														'Restricted — Commercial Licensing Required'
													),
													el(
														'option',
														{ value: 'allow' },
														'Allow AI Crawlers'
													)
												)
											)
										),
								},
								{
									id: 'licensing-policy',
									title: 'Machine-Readable Licensing',
									render: () =>
										el(
											'div',
											{
												className:
													'mds-ui-settings-field',
											},
											el( FieldLabel, {
												label: 'Machine-Readable Licensing Policy URL (Optional)',
												tooltip:
													'Optional URL pointing to your JSON/HTML licensing terms for W3C TDM tdm-policy.',
											} ),
											el( 'input', {
												type: 'url',
												'aria-label':
													'Machine-Readable Licensing Policy URL',
												className: 'regular-text',
												value:
													settings.tdm
														.tdm_policy_url || '',
												placeholder:
													'https://mydomain.com/tdm-policy.json',
												onChange: ( e ) =>
													updateSection(
														'tdm',
														'tdm_policy_url',
														e.target.value
													),
												style: {
													display: 'block',
													marginTop: '6px',
													width: '100%',
													maxWidth: '460px',
												},
											} )
										),
								},
							],
						} ),
						el( ImpactBox, {
							ai: true,
							text: 'Changes here control public catalog routing and machine-readable content-protection policy.',
						} ),
						el( SaveBar, {
							saving,
							onSave: handleSave,
							label: 'Save General Settings',
						} )
					),
				extensionTab &&
					extensionTab.render &&
					el( 'div', null, extensionTab.render() )
			)
		);
	}

	window.MdsReleaseStudioSettings = {
		CoreSettings: SettingsApp,
	};

	function mount() {
		const root = document.getElementById( 'mds-rs-settings-root' );
		if ( ! root ) {
			return;
		}
		if ( wp.element.createRoot ) {
			wp.element.createRoot( root ).render( el( SettingsApp ) );
		} else if ( wp.element.render ) {
			wp.element.render( el( SettingsApp ), root );
		}
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', mount );
	} else {
		mount();
	}
} )( window.wp );
