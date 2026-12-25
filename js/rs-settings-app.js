/**
 * Release Studio Core — 100% AJAX/SPA Settings (`sdk/ui/` v2.0).
 *
 * Organized into clear, layman-friendly sub-tabs with a unified SettingsTable:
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

	const { createElement: el, Fragment, useState, useEffect } = wp.element;
	const { PageShell, SaveBar, SettingsShell, SettingsTable } =
		window.MdsAdminUi;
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

		const Shell = embedded ? 'div' : PageShell;
		const shellProps = embedded
			? { className: 'mds-rs-settings-embedded' }
			: {
					title: 'Release Studio',
					version: cfg.version,
					env: cfg.env,
					iconSvg: cfg.iconSvg,
					navigationScope: 'release-studio',
					navigationActiveSlug: 'mds-release-settings',
			  };

		return el(
			Shell,
			shellProps,
			el(
				SettingsShell,
				{
					mode: 'form',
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
						Fragment,
						null,
						el( SettingsTable, {
							label: 'Release Studio General Settings',
							sections: [
								{
									id: 'catalog-behavior',
									title: 'Catalog Behavior',
									rows: [
										{
											id: 'global-redirect',
											label: 'Redirect Single Release to Primary Buy/Stream Link',
											tooltip:
												"When enabled, visitors opening a release permalink can be redirected directly to the release's configured Buy Now or streaming link.",
											description:
												'Leave disabled if you want fans to view your full Release landing page on this site.',
											control: ToggleControl
												? el( ToggleControl, {
														label: '',
														'aria-label':
															'Redirect Single Release to Primary Buy/Stream Link',
														checked:
															!! settings.general
																.global_redirect,
														onChange: ( v ) =>
															updateSection(
																'general',
																'global_redirect',
																!! v
															),
														__nextHasNoMarginBottom: true,
												  } )
												: el( 'input', {
														type: 'checkbox',
														checked:
															!! settings.general
																.global_redirect,
														'aria-label':
															'Redirect Single Release to Primary Buy/Stream Link',
														onChange: ( event ) =>
															updateSection(
																'general',
																'global_redirect',
																event.target
																	.checked
															),
												  } ),
										},
										{
											id: 'default-sort',
											label: 'Default Catalog Sort Order',
											tooltip:
												'Controls how Releases are ordered in archive listings and catalog queries by default.',
											control: el(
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
											),
										},
									],
								},
								{
									id: 'archive-routing',
									title: 'Archive & Artist Routing',
									rows: [
										{
											id: 'archive-page',
											label: 'Custom Discography / Archive Page',
											tooltip:
												'Optionally designate a published WordPress page as your primary Releases archive landing page.',
											control: el(
												'select',
												{
													'aria-label':
														'Custom Discography / Archive Page',
													value: String(
														settings.templates
															.archive_page_id ||
															0
													),
													onChange: ( event ) =>
														updateSection(
															'templates',
															'archive_page_id',
															parseInt(
																event.target
																	.value,
																10
															) || 0
														),
												},
												(
													settings.templates.pages ||
													[]
												).map( ( page ) =>
													el(
														'option',
														{
															key: page.value,
															value: String(
																page.value
															),
														},
														page.label
													)
												)
											),
										},
										{
											id: 'artist-routing',
											label: 'Enable Artist Pretty Permalink Routing',
											tooltip:
												'Automatically routes /artist/{slug}/ pages cleanly to your Artist profile records.',
											control: ToggleControl
												? el( ToggleControl, {
														label: '',
														'aria-label':
															'Enable Artist Pretty Permalink Routing',
														checked:
															!! settings
																.templates
																.artist_routing,
														onChange: ( value ) =>
															updateSection(
																'templates',
																'artist_routing',
																!! value
															),
														__nextHasNoMarginBottom: true,
												  } )
												: el( 'input', {
														type: 'checkbox',
														'aria-label':
															'Enable Artist Pretty Permalink Routing',
														checked:
															!! settings
																.templates
																.artist_routing,
														onChange: ( event ) =>
															updateSection(
																'templates',
																'artist_routing',
																event.target
																	.checked
															),
												  } ),
										},
									],
								},
								{
									id: 'crawler-protection',
									title: 'Crawler Protection',
									rows: [
										{
											id: 'tdm-reservation',
											label: 'Protect Catalog from AI Training Crawlers',
											tooltip:
												'Emits the standardized W3C tdm-reservation: 1 HTTP header and HTML meta tag on catalog pages.',
											control: ToggleControl
												? el( ToggleControl, {
														label: '',
														'aria-label':
															'Protect Catalog from AI Training Crawlers',
														checked:
															!! settings.tdm
																.tdm_reservation,
														onChange: ( value ) =>
															updateSection(
																'tdm',
																'tdm_reservation',
																!! value
															),
														__nextHasNoMarginBottom: true,
												  } )
												: el( 'input', {
														type: 'checkbox',
														'aria-label':
															'Protect Catalog from AI Training Crawlers',
														checked:
															!! settings.tdm
																.tdm_reservation,
														onChange: ( event ) =>
															updateSection(
																'tdm',
																'tdm_reservation',
																event.target
																	.checked
															),
												  } ),
										},
										{
											id: 'ai-crawler-policy',
											label: 'AI Crawler Policy',
											tooltip:
												'Select how AI indexing and training bots should treat your catalog lyrics, liner notes, and artwork.',
											control: el(
												'select',
												{
													'aria-label':
														'AI Crawler Policy',
													value: settings.tdm
														.ai_crawler_policy,
													onChange: ( event ) =>
														updateSection(
															'tdm',
															'ai_crawler_policy',
															event.target.value
														),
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
											),
										},
									],
								},
								{
									id: 'licensing-policy',
									title: 'Machine-Readable Licensing',
									rows: [
										{
											id: 'tdm-policy-url',
											label: 'Machine-Readable Licensing Policy URL (Optional)',
											tooltip:
												'Optional URL pointing to your JSON/HTML licensing terms for W3C TDM tdm-policy.',
											control: el( 'input', {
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
											} ),
										},
									],
								},
							],
						} ),
						el( SaveBar, {
							saving,
							status: notice
								? {
										ok: 'success' === notice.type,
										text: notice.text,
								  }
								: null,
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
