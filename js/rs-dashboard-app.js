/**
 * MDS Release Studio — Focused, layman-friendly Dashboard SPA.
 *
 * Answers one question cleanly: "What needs my attention right now?"
 * Uses canonical SDK components (PageShell, StandardCard, LinkButton, ActionButton)
 * with zero header bloat, zero KPI tiles, zero empty placeholder cards, and
 * unified entity readiness across Releases, Artists, and Labels.
 *
 * @param {Object} wp WordPress global APIs.
 */
( function ( wp ) {
	'use strict';

	if (
		! wp ||
		! wp.element ||
		! window.MdsAdminUi ||
		! window.mdsRsDashboardConfig
	) {
		return;
	}

	const { createElement: el, Fragment, useState, useEffect, useMemo } =
		wp.element;
	const { __, sprintf } = wp.i18n || {
		__: ( s ) => s,
		sprintf: ( s ) => s,
	};
	const { PageShell, StandardCard, ActionButton, LinkButton, SettingsNotice } =
		window.MdsAdminUi;
	const cfg = window.mdsRsDashboardConfig;
	const ext = window.MdsExtensionRegistry;
	const transport = window.MdsAdminTransport;

	if ( transport ) {
		transport.register( '/mds/v1/dashboard', {
			cacheTtl: 30000,
			tags: [ 'release-studio-dashboard' ],
			resource: 'release-studio-dashboard',
			latestWins: true,
		} );
	}

	// Preserve public extension registry alias for backwards compatibility.
	if ( ext ) {
		window.MdsRsDashboardRegistry = {
			registerWidget: ( widget ) =>
				ext.registerDashboardWidget( 'release-studio', widget ),
			getWidgets: () => ext.getDashboardWidgets( 'release-studio' ),
			registerAction: ( action ) =>
				ext.registerDashboardAction( 'release-studio', action ),
			getActions: () => ext.getDashboardActions( 'release-studio' ),
			subscribe: ( fn ) =>
				ext.subscribe( () =>
					fn( ext.getDashboardWidgets( 'release-studio' ) )
				),
		};
	}

	function badgeTone( pct ) {
		if ( pct >= 100 ) {
			return 'mds-rs-badge--complete';
		}
		if ( pct >= 60 ) {
			return 'mds-rs-badge--progress';
		}
		return 'mds-rs-badge--attention';
	}

	function ReadinessPills( { requiredPct, growthPct } ) {
		return el(
			'div',
			{ className: 'mds-rs-dash-badges' },
			el(
				'span',
				{
					className:
						'mds-rs-badge ' + badgeTone( Number( requiredPct || 0 ) ),
				},
				sprintf(
					/* translators: %d: percentage of required items complete. */
					__( 'Required %d%%', 'mds-release-studio' ),
					Number( requiredPct || 0 )
				)
			),
			el(
				'span',
				{
					className:
						'mds-rs-badge ' + badgeTone( Number( growthPct || 0 ) ),
				},
				sprintf(
					/* translators: %d: percentage of growth items complete. */
					__( 'Growth %d%%', 'mds-release-studio' ),
					Number( growthPct || 0 )
				)
			)
		);
	}

	function EntityThumb( { thumbUrl, title, entityType } ) {
		if ( thumbUrl ) {
			return el( 'img', {
				src: thumbUrl,
				alt: '',
				className: 'mds-rs-dash-thumb',
				loading: 'lazy',
			} );
		}
		const letter = String( title || entityType || '?' )
			.trim()
			.charAt( 0 )
			.toUpperCase();
		return el(
			'span',
			{
				className: 'mds-rs-dash-thumb mds-rs-dash-thumb--empty',
				'aria-hidden': 'true',
			},
			letter
		);
	}

	function JumpSearch( { items } ) {
		const [ query, setQuery ] = useState( '' );
		const [ open, setOpen ] = useState( false );

		const matches = useMemo( () => {
			const q = query.trim().toLowerCase();
			if ( ! q ) {
				return [];
			}
			return ( Array.isArray( items ) ? items : [] )
				.filter(
					( item ) =>
						item.editUrl &&
						( String( item.title || '' )
							.toLowerCase()
							.includes( q ) ||
							String( item.subtitle || '' )
								.toLowerCase()
								.includes( q ) ||
							String( item.entityLabel || '' )
								.toLowerCase()
								.includes( q ) )
				)
				.slice( 0, 8 );
		}, [ items, query ] );

		return el(
			'div',
			{
				className: 'mds-rs-dash-jump',
				onBlur: ( e ) => {
					if ( ! e.currentTarget.contains( e.relatedTarget ) ) {
						setOpen( false );
					}
				},
			},
			el( 'input', {
				type: 'search',
				className: 'mds-rs-dash-jump__input',
				value: query,
				placeholder: __(
					'Jump to a release, artist, or label…',
					'mds-release-studio'
				),
				'aria-label': __(
					'Jump to a release, artist, or label',
					'mds-release-studio'
				),
				onFocus: () => setOpen( true ),
				onChange: ( e ) => {
					setQuery( e.target.value );
					setOpen( true );
				},
				onKeyDown: ( e ) => {
					if ( e.key === 'Enter' && matches.length > 0 ) {
						e.preventDefault();
						window.location.href = matches[ 0 ].editUrl;
					} else if ( e.key === 'Escape' ) {
						setOpen( false );
					}
				},
			} ),
			open &&
				query.trim() !== '' &&
				el(
					'div',
					{
						className: 'mds-rs-dash-jump__results',
						role: 'listbox',
						'aria-label': __(
							'Matching catalog records',
							'mds-release-studio'
						),
					},
					matches.length === 0
						? el(
								'div',
								{ className: 'mds-rs-dash-jump__empty' },
								__( 'No matching records found.', 'mds-release-studio' )
						  )
						: matches.map( ( item ) =>
								el(
									'a',
									{
										key: item.entityType + '-' + item.id,
										href: item.editUrl,
										role: 'option',
										className: 'mds-rs-dash-jump__option',
									},
									el(
										'span',
										{ className: 'mds-rs-dash-entity-tag' },
										item.entityLabel
									),
									el(
										'span',
										{ className: 'mds-rs-dash-jump__title' },
										item.title ||
											__( '(Untitled)', 'mds-release-studio' )
									),
									item.subtitle &&
										el(
											'span',
											{
												className:
													'mds-rs-dash-jump__sub',
											},
											item.subtitle
										)
								)
						  )
				)
		);
	}

	function StarterGuide( { data, canCreate } ) {
		const steps = [
			{
				id: 'artist',
				done: Boolean( data.hasArtists ),
				title: __( '1. Create your Artist profile', 'mds-release-studio' ),
				desc: __(
					'Add your artist name, photo, and bio so every release links back to the right profile.',
					'mds-release-studio'
				),
				href: canCreate.artist ? cfg.adminUrls.addArtist : '',
				cta: __( 'Add Artist', 'mds-release-studio' ),
			},
			{
				id: 'label',
				done: Boolean( data.hasLabels ),
				title: __(
					'2. Add a Record Label (optional)',
					'mds-release-studio'
				),
				desc: __(
					'Set your default imprint name, logo, and ISRC/UPC pools for faster release setup.',
					'mds-release-studio'
				),
				href: canCreate.label ? cfg.adminUrls.addLabel : '',
				cta: __( 'Add Label', 'mds-release-studio' ),
			},
			{
				id: 'release',
				done: Boolean( data.hasReleases ),
				title: __( '3. Create your first Release', 'mds-release-studio' ),
				desc: __(
					'Add cover artwork, tracklist, UPC, and streaming or store links.',
					'mds-release-studio'
				),
				href: canCreate.release ? cfg.adminUrls.addRelease : '',
				cta: __( 'Add Release', 'mds-release-studio' ),
			},
		];

		return el(
			StandardCard,
			{ title: __( 'Get Started', 'mds-release-studio' ) },
			el(
				'div',
				{ className: 'mds-rs-dash-starter' },
				steps.map( ( step ) =>
					el(
						'div',
						{
							key: step.id,
							className:
								'mds-rs-dash-starter__step' +
								( step.done ? ' is-done' : '' ),
						},
						el(
							'div',
							{ className: 'mds-rs-dash-starter__text' },
							el( 'strong', null, step.title ),
							el( 'p', null, step.desc )
						),
						step.done
							? el(
									'span',
									{
										className:
											'mds-rs-badge mds-rs-badge--complete',
									},
									__( 'Done', 'mds-release-studio' )
							  )
							: step.href &&
									el(
										LinkButton,
										{
											href: step.href,
											intent:
												step.id === 'release'
													? 'primary'
													: 'secondary',
											density: 'condensed',
										},
										step.cta
									)
					)
				)
			)
		);
	}

	function UpcomingReleasesCard( { items } ) {
		if ( ! Array.isArray( items ) || items.length === 0 ) {
			return null;
		}
		return el(
			StandardCard,
			{ title: __( 'Upcoming Releases', 'mds-release-studio' ) },
			el(
				'div',
				{ className: 'mds-rs-dash-list' },
				items.map( ( item ) =>
					el(
						'div',
						{ key: 'upcoming-' + item.id, className: 'mds-rs-dash-row' },
						el( EntityThumb, {
							thumbUrl: item.thumbUrl,
							title: item.title,
							entityType: 'release',
						} ),
						el(
							'div',
							{ className: 'mds-rs-dash-row__main' },
							el(
								'div',
								{ className: 'mds-rs-dash-row__title' },
								el(
									'strong',
									null,
									item.title ||
										__( '(Untitled Release)', 'mds-release-studio' )
								),
								item.artistName &&
									el(
										'span',
										{ className: 'mds-rs-dash-row__sub' },
										item.artistName
									)
							),
							el(
								'div',
								{ className: 'mds-rs-dash-row__meta' },
								el(
									'span',
									{ className: 'mds-rs-dash-countdown' },
									item.daysUntil === 1
										? __( 'Releases tomorrow', 'mds-release-studio' )
										: sprintf(
												/* translators: %d: number of days until release. */
												__(
													'Releases in %d days',
													'mds-release-studio'
												),
												item.daysUntil
										  )
								),
								el( 'span', null, item.releaseDate )
							)
						),
						el( ReadinessPills, {
							requiredPct: item.requiredPct,
							growthPct: item.growthPct,
						} ),
						item.editUrl &&
							el(
								LinkButton,
								{
									href: item.editUrl,
									intent: 'secondary',
									density: 'condensed',
								},
								__( 'Open', 'mds-release-studio' )
							)
					)
				)
			)
		);
	}

	function formatMissingSummary( item ) {
		const req = Array.isArray( item.missingRequired )
			? item.missingRequired
			: [];
		const grow = Array.isArray( item.missingGrowth )
			? item.missingGrowth
			: [];
		if ( req.length > 0 ) {
			const top = req.slice( 0, 3 ).join( ', ' );
			const extra = req.length > 3 ? ' +' + ( req.length - 3 ) : '';
			return sprintf(
				/* translators: %s: comma-separated list of missing required fields. */
				__( 'Missing required: %s', 'mds-release-studio' ),
				top + extra
			);
		}
		if ( grow.length > 0 ) {
			const top = grow.slice( 0, 3 ).join( ', ' );
			const extra = grow.length > 3 ? ' +' + ( grow.length - 3 ) : '';
			return sprintf(
				/* translators: %s: comma-separated list of recommended growth fields. */
				__( 'Recommended next: %s', 'mds-release-studio' ),
				top + extra
			);
		}
		return '';
	}

	function ReleaseStudioDashboard() {
		const [ data, setData ] = useState( cfg.initialData || null );
		const [ error, setError ] = useState( '' );
		const [ filter, setFilter ] = useState( 'all' );
		const [ showAll, setShowAll ] = useState( false );
		const [ portalAlerts, setPortalAlerts ] = useState( () =>
			ext && typeof ext.getPortalContributions === 'function'
				? ext
						.getPortalContributions( 'release-studio' )
						.filter( ( item ) => item && ! item.is_healthy )
				: []
		);
		const [ operationalWidgets, setOperationalWidgets ] = useState( () =>
			ext && typeof ext.getDashboardWidgets === 'function'
				? ext.getDashboardWidgets( 'release-studio' )
				: []
		);

		useEffect( () => {
			if ( ! ext || typeof ext.subscribe !== 'function' ) {
				return undefined;
			}
			return ext.subscribe( () => {
				if ( typeof ext.getPortalContributions === 'function' ) {
					setPortalAlerts(
						ext
							.getPortalContributions( 'release-studio' )
							.filter( ( item ) => item && ! item.is_healthy )
					);
				}
				if ( typeof ext.getDashboardWidgets === 'function' ) {
					setOperationalWidgets(
						ext.getDashboardWidgets( 'release-studio' )
					);
				}
			} );
		}, [] );

		useEffect( () => {
			if ( data || ! wp.apiFetch ) {
				return undefined;
			}
			let alive = true;
			wp.apiFetch( { path: '/mds/v1/dashboard' } )
				.then( ( res ) => {
					if ( alive && res ) {
						setData( res );
					}
				} )
				.catch( ( err ) => {
					if ( alive ) {
						setError(
							( err && err.message ) ||
								__(
									'Could not load Release Studio data.',
									'mds-release-studio'
								)
						);
					}
				} );
			return () => {
				alive = false;
			};
		}, [] );

		const canCreate = ( data && data.canCreate ) || {
			release: true,
			artist: true,
			label: true,
		};
		const rawAttention = ( data && data.needsAttention ) || [];
		const upcomingReleases = ( data && data.upcomingReleases ) || [];
		const jumpIndex = ( data && data.jumpIndex ) || [];

		const counts = useMemo( () => {
			const c = {
				all: rawAttention.length + portalAlerts.length,
				release: 0,
				artist: 0,
				label: 0,
				alert: portalAlerts.length,
			};
			rawAttention.forEach( ( item ) => {
				if ( c[ item.entityType ] !== undefined ) {
					c[ item.entityType ]++;
				}
			} );
			return c;
		}, [ rawAttention, portalAlerts ] );

		const filteredItems = useMemo( () => {
			const entityRows =
				filter === 'alert'
					? []
					: rawAttention.filter(
							( item ) =>
								filter === 'all' || item.entityType === filter
					  );
			const alertRows =
				filter === 'all' || filter === 'alert' ? portalAlerts : [];
			return { entityRows, alertRows };
		}, [ rawAttention, portalAlerts, filter ] );

		const visibleEntities = showAll
			? filteredItems.entityRows
			: filteredItems.entityRows.slice( 0, 15 );
		const hiddenCount =
			filteredItems.entityRows.length - visibleEntities.length;

		const filterOptions = [
			{ id: 'all', label: __( 'All', 'mds-release-studio' ), count: counts.all },
			{
				id: 'release',
				label: __( 'Releases', 'mds-release-studio' ),
				count: counts.release,
			},
			{
				id: 'artist',
				label: __( 'Artists', 'mds-release-studio' ),
				count: counts.artist,
			},
			{
				id: 'label',
				label: __( 'Labels', 'mds-release-studio' ),
				count: counts.label,
			},
		];
		if ( counts.alert > 0 ) {
			filterOptions.push( {
				id: 'alert',
				label: __( 'Alerts', 'mds-release-studio' ),
				count: counts.alert,
			} );
		}

		return el(
			PageShell,
			{
				title: __( 'Release Studio', 'mds-release-studio' ),
				version: cfg.version,
				env: cfg.env,
				iconSvg: cfg.iconSvg,
				navigationScope: 'release-studio',
				navigationActiveSlug: 'mds-release-studio',
			},
			el(
				'div',
				{ className: 'mds-rs-dash' },
				error &&
					SettingsNotice &&
					el( SettingsNotice, { status: 'error' }, error ),
				el(
					'div',
					{ className: 'mds-rs-dash-toolbar' },
					el(
						'div',
						{ className: 'mds-rs-dash-toolbar__actions' },
						canCreate.release &&
							cfg.adminUrls.addRelease &&
							el(
								LinkButton,
								{
									href: cfg.adminUrls.addRelease,
									intent: 'primary',
									density: 'compact',
								},
								__( '+ New Release', 'mds-release-studio' )
							),
						canCreate.artist &&
							cfg.adminUrls.addArtist &&
							el(
								LinkButton,
								{
									href: cfg.adminUrls.addArtist,
									intent: 'secondary',
									density: 'compact',
								},
								__( '+ New Artist', 'mds-release-studio' )
							),
						canCreate.label &&
							cfg.adminUrls.addLabel &&
							el(
								LinkButton,
								{
									href: cfg.adminUrls.addLabel,
									intent: 'secondary',
									density: 'compact',
								},
								__( '+ New Label', 'mds-release-studio' )
							)
					),
					jumpIndex.length > 0 &&
						el( JumpSearch, { items: jumpIndex } )
				),
				data &&
					data.isEmptyCatalog &&
					el( StarterGuide, { data, canCreate } ),
				el( UpcomingReleasesCard, { items: upcomingReleases } ),
				el(
					StandardCard,
					{
						title: __( 'Needs Attention', 'mds-release-studio' ),
						actions: el(
							'div',
							{
								className: 'mds-rs-dash-filters',
								role: 'group',
								'aria-label': __(
									'Filter items needing attention',
									'mds-release-studio'
								),
							},
							filterOptions.map( ( opt ) =>
								el(
									ActionButton,
									{
										key: opt.id,
										intent:
											filter === opt.id
												? 'primary'
												: 'tertiary',
										density: 'condensed',
										'aria-pressed':
											filter === opt.id
												? 'true'
												: 'false',
										onClick: () => {
											setFilter( opt.id );
											setShowAll( false );
										},
									},
									opt.label + ' (' + opt.count + ')'
								)
							)
						),
					},
					! data && ! error
						? el(
								'p',
								{ className: 'mds-rs-dash-empty', role: 'status' },
								__( 'Loading catalog…', 'mds-release-studio' )
						  )
						: filteredItems.alertRows.length === 0 &&
								visibleEntities.length === 0
							? el(
									'p',
									{ className: 'mds-rs-dash-empty' },
									counts.all === 0
										? __(
												'Everything in your catalog is ready.',
												'mds-release-studio'
										  )
										: __(
												'No items in this category need attention right now.',
												'mds-release-studio'
										  )
							  )
							: el(
									Fragment,
									null,
									el(
										'div',
										{ className: 'mds-rs-dash-list' },
										filteredItems.alertRows.map( ( alert ) =>
											el(
												'div',
												{
													key: 'alert-' + alert.id,
													className:
														'mds-rs-dash-row mds-rs-dash-row--alert',
												},
												el(
													'div',
													{
														className:
															'mds-rs-dash-row__main',
													},
													el(
														'div',
														{
															className:
																'mds-rs-dash-row__title',
														},
														el(
															'span',
															{
																className:
																	'mds-rs-dash-entity-tag mds-rs-dash-entity-tag--alert',
															},
															__(
																'Alert',
																'mds-release-studio'
															)
														),
														el(
															'strong',
															null,
															alert.title
														)
													),
													alert.description &&
														el(
															'div',
															{
																className:
																	'mds-rs-dash-row__meta',
															},
															alert.description
														)
												),
												alert.primary_action &&
													alert.primary_action.url &&
													el(
														LinkButton,
														{
															href: alert
																.primary_action
																.url,
															intent: 'secondary',
															density:
																'condensed',
														},
														alert.primary_action
															.label ||
															__(
																'Review',
																'mds-release-studio'
															)
													)
											)
										),
										visibleEntities.map( ( item ) => {
											const summary =
												formatMissingSummary( item );
											return el(
												'div',
												{
													key:
														item.entityType +
														'-' +
														item.id,
													className: 'mds-rs-dash-row',
												},
												el( EntityThumb, {
													thumbUrl: item.thumbUrl,
													title: item.title,
													entityType: item.entityType,
												} ),
												el(
													'div',
													{
														className:
															'mds-rs-dash-row__main',
													},
													el(
														'div',
														{
															className:
																'mds-rs-dash-row__title',
														},
														el(
															'span',
															{
																className:
																	'mds-rs-dash-entity-tag',
															},
															item.entityLabel
														),
														el(
															'strong',
															null,
															item.title ||
																__(
																	'(Untitled)',
																	'mds-release-studio'
																)
														),
														item.subtitle &&
															el(
																'span',
																{
																	className:
																		'mds-rs-dash-row__sub',
																},
																item.subtitle
															)
													),
													summary &&
														el(
															'div',
															{
																className:
																	'mds-rs-dash-row__meta',
															},
															summary
														)
												),
												el( ReadinessPills, {
													requiredPct:
														item.requiredPct,
													growthPct: item.growthPct,
												} ),
												item.editUrl &&
													el(
														LinkButton,
														{
															href: item.editUrl,
															intent: 'secondary',
															density:
																'condensed',
														},
														item.requiredPct < 100
															? __(
																	'Fix',
																	'mds-release-studio'
															  )
															: __(
																	'Continue',
																	'mds-release-studio'
															  )
													)
											);
										} )
									),
									hiddenCount > 0 &&
										el(
											'div',
											{ className: 'mds-rs-dash-more' },
											el(
												ActionButton,
												{
													intent: 'tertiary',
													density: 'compact',
													onClick: () =>
														setShowAll( true ),
												},
												sprintf(
													/* translators: %d: count of additional items. */
													__(
														'Show %d more items',
														'mds-release-studio'
													),
													hiddenCount
												)
											)
										)
							  )
				),
				operationalWidgets.length > 0 &&
					operationalWidgets.map( ( widget ) =>
						el(
							StandardCard,
							{
								key: widget.id,
								title: widget.title || '',
							},
							typeof widget.render === 'function'
								? widget.render()
								: null
						)
					)
			)
		);
	}

	function mount() {
		const root = document.getElementById( 'mds-rs-dashboard-root' );
		if ( ! root ) {
			return;
		}
		if ( wp.element.createRoot ) {
			wp.element.createRoot( root ).render( el( ReleaseStudioDashboard ) );
		} else if ( wp.element.render ) {
			wp.element.render( el( ReleaseStudioDashboard ), root );
		}
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', mount );
	} else {
		mount();
	}
} )( window.wp );
