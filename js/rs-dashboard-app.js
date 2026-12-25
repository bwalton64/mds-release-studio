/**
 * MDS Release Studio — 100% AJAX/SPA dashboard.
 *
 * One application serving Artist runway and Label reporting modes from the
 * same catalog payload. Backend identifiers remain mds-release-studio for
 * extension compatibility.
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

	const { createElement: el, useState, useEffect } = wp.element;
	const {
		PageShell,
		GoalsCard,
		DashboardWidgetCard,
		DashboardDeck,
		DashboardFrame,
		InfoBox,
		ArtistHomeView,
	} = window.MdsAdminUi;
	const cfg = window.mdsRsDashboardConfig;
	const transport = window.MdsAdminTransport;
	if ( transport ) {
		transport.register( '/mds/v1/dashboard', {
			cacheTtl: 30000,
			tags: [ 'release-studio-dashboard' ],
			resource: 'release-studio-dashboard',
			latestWins: true,
		} );
		transport.register( '/mds/v1/release-studio/onboarding', {
			cacheTtl: 30000,
			tags: [ 'release-studio-onboarding' ],
			resource: 'release-studio-onboarding',
		} );
		transport.register( '/mds/v1/release-studio/pipeline/views', {
			cacheTtl: 30000,
			tags: [ 'release-studio-pipeline-views' ],
			resource: 'release-studio-pipeline-views',
		} );
		transport.register( '/mds/v1/release-studio/pipeline', {
			resource: 'release-studio-pipeline',
			latestWins: true,
		} );
	}

	function getAriaSort( isActive, order ) {
		if ( ! isActive ) {
			return 'none';
		}
		return order === 'asc' ? 'ascending' : 'descending';
	}

	function getSortIndicator( isActive, order ) {
		if ( ! isActive ) {
			return '';
		}
		return order === 'asc' ? ' ↑' : ' ↓';
	}

	function getKpis( data, mode, counts, completeness, totalReleases ) {
		if ( ! data ) {
			return [];
		}
		if ( mode === 'artist' ) {
			return [
				{
					id: 'released',
					label: 'Released Catalog',
					value: String( counts.releaseCatalog || 0 ),
					tone: 'success',
				},
				{
					id: 'preparing',
					label: 'In Preparation',
					value: String( counts.releasesPreparing || 0 ),
					tone:
						Number( counts.releasesPreparing || 0 ) > 0
							? 'warn'
							: 'default',
				},
				{
					id: 'upcoming',
					label: 'Upcoming',
					value: String( counts.releasesUpcoming || 0 ),
					tone: 'default',
				},
			];
		}
		if ( mode !== 'label' ) {
			return [];
		}
		return [
			{
				label: 'Published Releases',
				value: String( counts.releasesPublished || 0 ),
				sub: ( counts.releasesDraft || 0 ) + ' drafts',
			},
			{
				label: 'Published Artists',
				value: String( counts.artistsPublished || 0 ),
				sub: 'Active catalog roster',
			},
			{
				label: 'Catalog Readiness',
				value: String( completeness.score || 0 ) + '%',
				sub:
					totalReleases === 0
						? 'Add your first release to start'
						: 'Artwork, UPC & Artist checks',
			},
			{
				label: 'Releases In Progress',
				value: String( counts.releasesDraft || 0 ),
				sub: 'WordPress drafts',
			},
		];
	}
	const ext = window.MdsExtensionRegistry;
	const MODE_STORAGE_KEY = 'mds_release_studio_mode';

	// Backwards-compatible alias delegating to canonical window.MdsExtensionRegistry.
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

	function getStoredMode() {
		try {
			const mode =
				window.localStorage &&
				window.localStorage.getItem( MODE_STORAGE_KEY );
			return 'label' === mode ? 'label' : 'artist';
		} catch ( e ) {
			return 'artist';
		}
	}

	function persistMode( mode ) {
		try {
			if ( window.localStorage ) {
				window.localStorage.setItem( MODE_STORAGE_KEY, mode );
			}
		} catch ( e ) {
			// Ignore storage errors; the current view remains usable.
		}
	}

	function ArtistOnboardingWizard( { progress, onChange } ) {
		const [ artistName, setArtistName ] = useState( '' );
		const [ artistBio, setArtistBio ] = useState( '' );
		const [ releaseTitle, setReleaseTitle ] = useState( '' );
		const [ upc, setUpc ] = useState( '' );
		const [ busy, setBusy ] = useState( false );
		const [ actionError, setActionError ] = useState( '' );

		const act = ( data ) => {
			setBusy( true );
			setActionError( '' );
			return wp
				.apiFetch( {
					path: '/mds/v1/release-studio/onboarding',
					method: 'POST',
					data,
				} )
				.then( onChange )
				.catch( ( e ) => {
					setActionError(
						( e && e.message ) ||
							'Could not save Release Studio progress.'
					);
				} )
				.finally( () => setBusy( false ) );
		};

		const choiceButton = ( id, label, detail ) =>
			el(
				'button',
				{
					key: id,
					type: 'button',
					className:
						'button' +
						( progress.releaseMethod === id
							? ' button-primary'
							: '' ),
					disabled:
						busy || ( id === 'import' && ! progress.canImport ),
					onClick: () =>
						act( { action: 'choose_release', release_method: id } ),
				},
				el( 'strong', null, label ),
				el(
					'span',
					{ className: 'mds-rs-onboarding__choice-detail' },
					detail
				)
			);

		let content = null;
		if ( progress.dismissed ) {
			content = el(
				'div',
				{ className: 'mds-rs-onboarding__resume' },
				el(
					'p',
					null,
					'Your Artist runway setup is paused. Resume when you are ready.'
				),
				el(
					'button',
					{
						type: 'button',
						className: 'button button-primary',
						disabled: busy,
						onClick: () => act( { action: 'resume' } ),
					},
					'Resume setup'
				)
			);
		} else if ( progress.completed ) {
			content = el(
				'div',
				{ className: 'mds-rs-onboarding__success', role: 'status' },
				el( 'p', null, 'Your draft Artist and Release are ready.' ),
				progress.releaseEditUrl &&
					el(
						'a',
						{
							className: 'button button-primary',
							href: progress.releaseEditUrl,
						},
						'Continue editing Release'
					),
				progress.artistEditUrl &&
					el(
						'a',
						{ className: 'button', href: progress.artistEditUrl },
						'Open Artist draft'
					)
			);
		} else if ( progress.step === 'artist' ) {
			content = el(
				'form',
				{
					className: 'mds-rs-onboarding__form',
					onSubmit: ( event ) => {
						event.preventDefault();
						act( {
							action: 'create_artist',
							artist_name: artistName,
							artist_bio: artistBio,
						} );
					},
				},
				el(
					'label',
					null,
					'Artist name',
					el( 'input', {
						type: 'text',
						name: 'artist_name',
						required: true,
						value: artistName,
						onChange: ( event ) =>
							setArtistName( event.target.value ),
						autoComplete: 'organization',
					} )
				),
				el(
					'label',
					null,
					'Short bio (optional)',
					el( 'textarea', {
						name: 'artist_bio',
						rows: 4,
						value: artistBio,
						onChange: ( event ) =>
							setArtistBio( event.target.value ),
					} )
				),
				el(
					'button',
					{
						type: 'submit',
						className: 'button button-primary',
						disabled: busy,
					},
					busy ? 'Creating…' : 'Create Artist draft'
				)
			);
		} else if ( progress.step === 'import' ) {
			content = el(
				'div',
				{ className: 'mds-rs-onboarding__handoff' },
				el(
					'p',
					null,
					'Your setup is saved. Continue with Release Studio Import/Export, then return here whenever you need to resume.'
				),
				el(
					'a',
					{
						className: 'button button-primary',
						href: progress.importUrl,
					},
					'Open Import / Export'
				),
				el(
					'button',
					{
						type: 'button',
						className: 'button',
						disabled: busy,
						onClick: () =>
							act( { action: 'reset_release_choice' } ),
					},
					'Choose a different Release method'
				)
			);
		} else {
			content = el(
				'div',
				{ className: 'mds-rs-onboarding__release' },
				el(
					'fieldset',
					{ className: 'mds-rs-onboarding__choices' },
					el(
						'legend',
						null,
						'How would you like to start this Release?'
					),
					choiceButton(
						'manual',
						'Create manually',
						'Start an empty draft.'
					),
					choiceButton(
						'upc',
						'Start with a UPC / EAN',
						'Create a draft identified by its barcode.'
					),
					choiceButton(
						'import',
						'Import a catalog',
						progress.canImport
							? 'Continue to the existing importer.'
							: 'Available to administrators on the Hub site.'
					)
				),
				( progress.releaseMethod === 'manual' ||
					progress.releaseMethod === 'upc' ) &&
					el(
						'form',
						{
							className: 'mds-rs-onboarding__form',
							onSubmit: ( event ) => {
								event.preventDefault();
								act( {
									action: 'create_release',
									release_title: releaseTitle,
									upc_ean: upc,
								} );
							},
						},
						el(
							'label',
							null,
							'Release title',
							el( 'input', {
								type: 'text',
								name: 'release_title',
								required: true,
								value: releaseTitle,
								onChange: ( event ) =>
									setReleaseTitle( event.target.value ),
							} )
						),
						progress.releaseMethod === 'upc' &&
							el(
								'label',
								null,
								'UPC / EAN',
								el( 'input', {
									type: 'text',
									name: 'upc_ean',
									inputMode: 'numeric',
									required: true,
									value: upc,
									onChange: ( event ) =>
										setUpc( event.target.value ),
								} )
							),
						el(
							'button',
							{
								type: 'submit',
								className: 'button button-primary',
								disabled: busy,
							},
							busy ? 'Creating…' : 'Create Release draft'
						)
					)
			);
		}

		return el(
			DashboardWidgetCard,
			{
				title: progress.completed
					? 'Artist setup complete'
					: 'Set up your Artist runway',
				faIcon: 'artist',
				embedded: true,
				actions:
					! progress.completed && ! progress.dismissed
						? [
								{
									label: 'Pause setup',
									onClick: () => act( { action: 'dismiss' } ),
								},
						  ]
						: [],
			},
			el(
				'div',
				{ className: 'mds-rs-onboarding', 'data-step': progress.step },
				! progress.completed &&
					! progress.dismissed &&
					el(
						'p',
						{ className: 'mds-rs-onboarding__intro' },
						progress.step === 'artist'
							? 'Create a draft Artist first. Your profile will not be published by this setup.'
							: 'Add one Release draft or choose the existing catalog import flow.'
					),
				actionError &&
					el(
						'div',
						{ className: 'notice notice-error', role: 'alert' },
						el( 'p', null, actionError )
					),
				content
			)
		);
	}

	function LabelReleasePipeline() {
		const components = wp.components || {};
		const DataViews =
			wp.dataviews && 'function' === typeof wp.dataviews.DataViews
				? wp.dataviews.DataViews
				: null;
		const {
			Button = 'button',
			Notice = 'div',
			SearchControl = 'div',
			SelectControl = 'select',
			TextControl = 'input',
		} = components;
		const [ query, setQuery ] = useState( {
			search: '',
			status: '',
			stage: '',
			artist: '',
			page: 1,
			per_page: 20,
			orderby: 'modified',
			order: 'desc',
		} );
		const [ result, setResult ] = useState( null );
		const [ viewState, setViewState ] = useState( {
			views: [],
			selected: '',
		} );
		const [ viewName, setViewName ] = useState( '' );
		const [ loading, setLoading ] = useState( true );
		const [ saving, setSaving ] = useState( false );
		const [ error, setError ] = useState( '' );

		useEffect( () => {
			let active = true;
			const controller = new AbortController();
			wp.apiFetch( {
				path: '/mds/v1/release-studio/pipeline/views',
				signal: controller.signal,
			} )
				.then( ( saved ) => {
					if ( active ) {
						setViewState( saved );
						const selected =
							saved && saved.views
								? saved.views.find(
										( view ) => view.id === saved.selected
								  )
								: null;
						if ( selected ) {
							setQuery(
								Object.assign( {}, selected.view, { page: 1 } )
							);
						}
					}
				} )
				.catch( ( e ) => {
					if ( active ) {
						setError(
							( e && e.message ) ||
								'Could not load private views.'
						);
					}
				} );
			return () => {
				active = false;
				controller.abort();
			};
		}, [] );

		useEffect( () => {
			let active = true;
			const controller = new AbortController();
			const timer = window.setTimeout(
				() => {
					setLoading( true );
					setError( '' );
					const params = new URLSearchParams();
					Object.keys( query ).forEach( ( key ) => {
						if ( '' !== query[ key ] ) {
							params.set( key, String( query[ key ] ) );
						}
					} );
					wp.apiFetch( {
						path:
							'/mds/v1/release-studio/pipeline?' +
							params.toString(),
						signal: controller.signal,
					} )
						.then( ( next ) => {
							if ( active ) {
								setResult( next );
							}
						} )
						.catch( ( e ) => {
							if ( active ) {
								setError(
									( e && e.message ) ||
										'Could not load the release pipeline.'
								);
							}
						} )
						.finally( () => {
							if ( active ) {
								setLoading( false );
							}
						} );
				},
				query.search ? 250 : 0
			);
			return () => {
				active = false;
				window.clearTimeout( timer );
				controller.abort();
			};
		}, [ query ] );

		const patchQuery = ( values ) =>
			setQuery( ( current ) =>
				Object.assign( {}, current, values, { page: 1 } )
			);
		const facets = ( result && result.facets ) || {};
		const statusOptions = [ { label: 'All statuses', value: '' } ].concat(
			( facets.statuses || [] ).map( ( option ) => ( {
				label: option.label,
				value: option.value,
			} ) )
		);
		const stageOptions = [ { label: 'All stages', value: '' } ].concat(
			( facets.stages || [] ).map( ( option ) => ( {
				label: option.label,
				value: option.value,
			} ) )
		);
		const artistOptions = [ { label: 'All artists', value: '' } ].concat(
			( facets.artists || [] ).map( ( artist ) => ( {
				label: artist.name,
				value: String( artist.id ),
			} ) )
		);
		const selectViewOptions = [
			{ label: 'Select a private view…', value: '' },
		].concat(
			viewState.views.map( ( view ) => ( {
				label: view.name,
				value: view.id,
			} ) )
		);

		const saveView = () => {
			if ( ! viewName.trim() ) {
				return;
			}
			setSaving( true );
			setError( '' );
			wp.apiFetch( {
				path: '/mds/v1/release-studio/pipeline/views',
				method: 'POST',
				data: { name: viewName.trim(), view: query },
			} )
				.then( setViewState )
				.catch( ( e ) =>
					setError(
						( e && e.message ) || 'Could not save the private view.'
					)
				)
				.finally( () => setSaving( false ) );
		};

		const selectView = ( id ) => {
			const selected = viewState.views.find( ( view ) => view.id === id );
			setViewState( ( current ) =>
				Object.assign( {}, current, { selected: id } )
			);
			if ( selected ) {
				setQuery( Object.assign( {}, selected.view, { page: 1 } ) );
			}
			wp.apiFetch( {
				path: '/mds/v1/release-studio/pipeline/views',
				method: 'POST',
				data: { selected: id },
			} ).catch( ( e ) =>
				setError(
					( e && e.message ) || 'Could not select the private view.'
				)
			);
		};

		const readinessText = ( item ) => {
			const checks = [
				[ item.hasArtwork, 'Artwork' ],
				[ item.hasUpc, 'UPC' ],
				[ item.hasArtist, 'Artist' ],
				[ item.hasLinks, 'Links' ],
			];
			const complete = checks.filter( ( check ) => check[ 0 ] ).length;
			return complete + '/4 · ' + item.readinessScore + '%';
		};

		const titleCell = ( item ) =>
			el(
				'div',
				{ className: 'mds-rs-pipeline__title' },
				item.editUrl
					? el(
							'a',
							{ href: item.editUrl },
							item.title || '(Untitled release)'
					  )
					: el( 'span', null, item.title || '(Untitled release)' ),
				el( 'span', null, item.upc || 'No UPC / EAN' )
			);

		const columns = [
			{
				id: 'title',
				label: 'Release',
				getValue: ( item ) => item.title,
				render: titleCell,
			},
			{
				id: 'artist',
				label: 'Artist',
				getValue: ( item ) => item.artist || '—',
			},
			{
				id: 'status',
				label: 'Status',
				getValue: ( item ) => item.statusLabel || item.status,
			},
			{ id: 'stage', label: 'Stage', getValue: ( item ) => item.stage },
			{
				id: 'releaseDate',
				label: 'Release date',
				getValue: ( item ) => item.releaseDate || '—',
			},
			{
				id: 'modified',
				label: 'Modified',
				getValue: ( item ) =>
					item.modified ? item.modified.slice( 0, 10 ) : '—',
			},
			{
				id: 'readinessScore',
				label: 'Readiness',
				getValue: readinessText,
			},
		];

		const sortBy = ( field ) => {
			setQuery( ( current ) => ( {
				...current,
				page: 1,
				orderby: field,
				order:
					current.orderby === field && current.order === 'asc'
						? 'desc'
						: 'asc',
			} ) );
		};

		const items = ( result && result.items ) || [];
		const total = Number( ( result && result.total ) || 0 );
		const totalPages = Number( ( result && result.totalPages ) || 1 );
		const table = DataViews
			? el( DataViews, {
					data: items,
					fields: columns.map( ( column ) =>
						Object.assign( {}, column, {
							render: column.render
								? ( { item } ) => column.render( item )
								: ( { item } ) => column.getValue( item ),
						} )
					),
					view: {
						type: 'table',
						page: query.page,
						perPage: query.per_page,
						fields: columns.map( ( column ) => column.id ),
						sort: { field: query.orderby, direction: query.order },
					},
					onChangeView: ( nextView ) => {
						setQuery( ( current ) => {
							const next = Object.assign( {}, current );
							if ( nextView.sort ) {
								next.orderby = nextView.sort.field;
								next.order = nextView.sort.direction;
								next.page = 1;
							}
							if ( nextView.page ) {
								next.page = nextView.page;
							}
							if ( nextView.perPage ) {
								next.per_page = nextView.perPage;
								next.page = 1;
							}
							return next;
						} );
					},
					paginationInfo: { totalItems: total, totalPages },
					getItemId: ( item ) => String( item.id ),
					isLoading: loading,
			  } )
			: el(
					'div',
					{ className: 'mds-rs-pipeline__table-wrap' },
					el(
						'table',
						{ className: 'widefat striped mds-rs-pipeline__table' },
						el(
							'caption',
							{ className: 'screen-reader-text' },
							'Release pipeline'
						),
						el(
							'thead',
							null,
							el(
								'tr',
								null,
								columns.map( ( column ) =>
									el(
										'th',
										{
											key: column.id,
											scope: 'col',
											'aria-sort': getAriaSort(
												query.orderby === column.id,
												query.order
											),
										},
										el(
											'button',
											{
												type: 'button',
												className:
													'mds-rs-pipeline__sort',
												onClick: () =>
													sortBy( column.id ),
											},
											column.label,
											getSortIndicator(
												query.orderby === column.id,
												query.order
											)
										)
									)
								)
							)
						),
						el(
							'tbody',
							null,
							items.length
								? items.map( ( item ) =>
										el(
											'tr',
											{ key: item.id },
											columns.map( ( column ) =>
												el(
													'td',
													{ key: column.id },
													column.render
														? column.render( item )
														: column.getValue(
																item
														  )
												)
											)
										)
								  )
								: el(
										'tr',
										null,
										el(
											'td',
											{ colSpan: columns.length },
											loading
												? 'Loading releases…'
												: 'No releases match this view.'
										)
								  )
						)
					)
			  );

		return el(
			'section',
			{
				className: 'mds-rs-pipeline mds-ui-card',
				'aria-labelledby': 'mds-rs-pipeline-heading',
			},
			el(
				'header',
				{ className: 'mds-rs-pipeline__header' },
				el(
					'div',
					null,
					el(
						'h2',
						{ id: 'mds-rs-pipeline-heading' },
						'Release pipeline'
					),
					el(
						'p',
						null,
						'Search, filter, and save your private view of every Release status.'
					)
				),
				el(
					'span',
					{ className: 'mds-rs-pipeline__count', role: 'status' },
					total + ' releases'
				)
			),
			error &&
				el(
					Notice,
					{
						status: 'error',
						isDismissible: false,
						className: 'notice notice-error',
					},
					el( 'p', null, error )
				),
			el(
				'div',
				{ className: 'mds-rs-pipeline__filters' },
				el(
					'div',
					{ className: 'mds-rs-pipeline__search' },
					el( SearchControl, {
						label: 'Search releases',
						value: query.search,
						placeholder: 'Search title, artist, or UPC',
						onChange: ( search ) => patchQuery( { search } ),
					} )
				),
				el( SelectControl, {
					label: 'Status',
					value: query.status,
					options: statusOptions,
					onChange: ( status ) => patchQuery( { status } ),
				} ),
				el( SelectControl, {
					label: 'Stage',
					value: query.stage,
					options: stageOptions,
					onChange: ( stage ) => patchQuery( { stage } ),
				} ),
				el( SelectControl, {
					label: 'Artist',
					value: query.artist,
					options: artistOptions,
					onChange: ( artist ) => patchQuery( { artist } ),
				} )
			),
			el(
				'div',
				{
					className: 'mds-rs-pipeline__views',
					'aria-label': 'Private saved views',
				},
				el( SelectControl, {
					label: 'Private view',
					value: viewState.selected,
					options: selectViewOptions,
					onChange: selectView,
				} ),
				el( TextControl, {
					label: 'New view name',
					value: viewName,
					placeholder: 'For example: Upcoming with gaps',
					onChange: setViewName,
				} ),
				el(
					Button,
					{
						variant: 'primary',
						onClick: saveView,
						disabled: saving || ! viewName.trim(),
					},
					saving ? 'Saving…' : 'Save private view'
				)
			),
			el(
				'div',
				{
					'data-renderer': DataViews ? 'dataviews' : 'table',
					'aria-busy': loading,
				},
				table
			),
			! DataViews &&
				el(
					'nav',
					{
						className: 'mds-rs-pipeline__pagination',
						'aria-label': 'Release pipeline pagination',
					},
					el(
						'span',
						null,
						'Page ' + query.page + ' of ' + totalPages
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button',
							disabled: loading || query.page <= 1,
							onClick: () =>
								setQuery( ( current ) =>
									Object.assign( {}, current, {
										page: current.page - 1,
									} )
								),
						},
						'Previous'
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button',
							disabled: loading || query.page >= totalPages,
							onClick: () =>
								setQuery( ( current ) =>
									Object.assign( {}, current, {
										page: current.page + 1,
									} )
								),
						},
						'Next'
					)
				)
		);
	}

	function ReleaseStudioApp() {
		const initialData =
			cfg && cfg.initialData && typeof cfg.initialData === 'object'
				? cfg.initialData
				: null;
		const initialOnboarding =
			cfg &&
			cfg.initialOnboarding &&
			typeof cfg.initialOnboarding === 'object'
				? cfg.initialOnboarding
				: null;
		const [ data, setData ] = useState( initialData );
		const [ onboarding, setOnboarding ] = useState( initialOnboarding );
		const [ artistId, setArtistId ] = useState( 0 );
		const [ mode, setMode ] = useState( () =>
			initialData && initialData.canManage ? getStoredMode() : 'artist'
		);
		const [ addonWidgets, setAddonWidgets ] = useState( () =>
			ext.getDashboardWidgets( 'release-studio' )
		);
		const [ addonActions, setAddonActions ] = useState( () =>
			ext.getDashboardActions( 'release-studio' )
		);
		const [ contributions, setContributions ] = useState( () =>
			ext.getPortalContributions
				? ext.getPortalContributions( 'release-studio' )
				: []
		);
		const [ error, setError ] = useState( '' );

		useEffect(
			() =>
				ext.subscribe( () => {
					setAddonWidgets(
						ext.getDashboardWidgets( 'release-studio' )
					);
					setAddonActions(
						ext.getDashboardActions( 'release-studio' )
					);
					setContributions(
						ext.getPortalContributions
							? ext.getPortalContributions( 'release-studio' )
							: []
					);
				} ),
			[]
		);

		useEffect( () => {
			let active = true;
			const dashboardController = new AbortController();
			const onboardingController = new AbortController();
			if ( ! initialData ) {
				wp.apiFetch( {
					path: '/mds/v1/dashboard',
					signal: dashboardController.signal,
				} )
					.then( ( res ) => {
						if ( active ) {
							setData( res );
							setMode(
								res && res.canManage
									? getStoredMode()
									: 'artist'
							);
						}
					} )
					.catch( ( e ) => {
						if ( active ) {
							setError(
								( e && e.message ) ||
									'Could not load Release Studio.'
							);
						}
					} );
			}
			if ( ! initialOnboarding ) {
				wp.apiFetch( {
					path: '/mds/v1/release-studio/onboarding',
					signal: onboardingController.signal,
				} )
					.then( ( res ) => {
						if ( active ) {
							setOnboarding( res );
						}
					} )
					.catch( () => {
						// The existing dashboard remains usable if onboarding is temporarily unavailable.
					} );
			}
			return () => {
				active = false;
				dashboardController.abort();
				onboardingController.abort();
			};
		}, [ initialData, initialOnboarding ] );

		const counts = ( data && data.counts ) || {};
		const portal = ( data && data.portal ) || {};
		const artists = ( data && data.artists ) || [];
		const selectedArtist = artists.find(
			( artist ) => Number( artist.id ) === artistId
		);
		const artistCounts =
			artistId && data && data.artistCounts
				? data.artistCounts[ artistId ] || {}
				: counts;
		const totalPublished = Number( counts.releasesPublished || 0 );
		const totalArtists = Number( counts.artistsPublished || 0 );
		const canManage = !! ( data && data.canManage );
		const canCreate = ( data && data.canCreate ) || {};
		const isVisible = ( item ) =>
			! artistId || Number( item.artist_id || 0 ) === artistId;
		const coreAttention = Array.isArray( portal.attention )
			? portal.attention.filter( isVisible )
			: [];
		const externalAttention = contributions.filter(
			( item ) =>
				! item.is_healthy &&
				item.audience !== 'administrator' &&
				isVisible( item )
		);
		const attention = coreAttention.concat( externalAttention );
		const nextAction = attention[ 0 ] || null;
		const upcoming = ( portal.upcoming || [] )
			.filter( isVisible )
			.map( ( item ) =>
				item.primary_action && item.primary_action.url
					? Object.assign( {}, item, {
							title: el(
								'a',
								{ href: item.primary_action.url },
								item.title
							),
					  } )
					: item
			);
		const recent = ( portal.recent || [] ).filter(
			( item ) => isVisible( item ) && item.editUrl
		);
		const healthy = ( portal.healthy || [] )
			.filter( isVisible )
			.concat(
				contributions.filter(
					( item ) => item.is_healthy && isVisible( item )
				)
			);
		const active = recent[ 0 ] || null;
		const activeRecord = active
			? {
					id: active.id,
					title: active.title,
					description:
						active.releaseState === 'preparation'
							? 'In preparation · ' +
							  ( active.releaseDate || 'No release date set' )
							: 'Released catalog · ' +
							  ( active.releaseState === 'upcoming'
									? active.releaseDate
									: active.releaseDate || active.year || '' ),
					primary_action: {
						label: 'Continue Release',
						url: active.editUrl,
					},
			  }
			: null;

		const rawComp = ( data && data.completeness ) || {
			score: 0,
			missingCover: 0,
			missingUpc: 0,
			missingArtist: 0,
		};
		const scannedReleases = Number(
			counts.releasesScanned === undefined
				? totalPublished + Number( counts.releasesDraft || 0 )
				: counts.releasesScanned
		);
		const comp =
			scannedReleases === 0
				? { score: 0, missingCover: 0, missingUpc: 0, missingArtist: 0 }
				: rawComp;
		const reportReleases = ( data && data.recentReleases ) || [];
		const goals =
			scannedReleases === 0
				? [
						{
							id: 'first-artist',
							label: 'Step 1: Create your Artist Profile',
							done: totalArtists > 0,
							detail:
								totalArtists > 0
									? 'Artist profile created'
									: 'Add your artist name, bio, and photo',
							href:
								( cfg.adminUrls && cfg.adminUrls.addArtist ) ||
								'post-new.php?post_type=artist',
						},
						{
							id: 'first-release',
							label: 'Step 2: Publish your first Release with cover art & audio',
							done: false,
							detail: 'Upload artwork, tracks, and streaming links',
							href:
								( cfg.adminUrls && cfg.adminUrls.addRelease ) ||
								'post-new.php?post_type=release',
						},
						{
							id: 'share-catalog',
							label: 'Step 3: Add a basic audio preview or streaming links to your site',
							done: false,
							detail: 'Add a preview URL in the Release editor or install Frontstage for enhanced players and shortcodes',
							href:
								( cfg.adminUrls && cfg.adminUrls.settings ) ||
								'admin.php?page=mds-rs-settings',
						},
				  ]
				: [
						{
							id: 'cover-art',
							label: 'Every release has Cover Art',
							done: 0 === ( comp.missingCover || 0 ),
							detail:
								comp.missingCover > 0
									? comp.missingCover +
									  ' release(s) missing cover art'
									: 'All releases have artwork',
							href: 'edit.php?post_type=release',
						},
						{
							id: 'upc-ean',
							label: 'Every release has a UPC / EAN barcode',
							done: 0 === ( comp.missingUpc || 0 ),
							detail:
								comp.missingUpc > 0
									? comp.missingUpc +
									  ' release(s) missing UPC/EAN'
									: 'All releases have UPC/EAN',
							href: 'edit.php?post_type=release',
						},
						{
							id: 'artist-link',
							label: 'Every release is linked to an Artist',
							done: 0 === ( comp.missingArtist || 0 ),
							detail:
								comp.missingArtist > 0
									? comp.missingArtist +
									  ' release(s) missing an Artist'
									: 'All releases have an Artist',
							href: 'edit.php?post_type=release',
						},
				  ];

		const dashboardWidgets = [
			{
				id: 'rs-readiness-goals',
				title: 'Catalog Readiness Goals',
				render: () =>
					el( GoalsCard, {
						title: 'Catalog Readiness Goals',
						goals,
						impactText:
							'Complete artwork, UPC/EAN barcodes, and Artist links power automatic DSP audio preview matching, WooCommerce product syncing, and Google MusicAlbum structured data.',
					} ),
			},
			{
				id: 'rs-recent-releases',
				title: 'Recent Releases',
				render: () =>
					el(
						DashboardWidgetCard,
						{
							title: 'Recent Releases',
							faIcon: 'catalog',
							embedded: true,
							actions: [
								{
									label: 'View All Releases →',
									href:
										( cfg.adminUrls &&
											cfg.adminUrls.releases ) ||
										'edit.php?post_type=release',
								},
							],
						},
						reportReleases.length === 0
							? el(
									'p',
									null,
									'No releases published yet. Click "+ Add Release" above to add your first release.'
							  )
							: el(
									'table',
									{ className: 'widefat striped' },
									el(
										'thead',
										null,
										el(
											'tr',
											null,
											el( 'th', null, 'Release' ),
											el( 'th', null, 'UPC' ),
											el( 'th', null, 'Status' ),
											el( 'th', null, 'Actions' )
										)
									),
									el(
										'tbody',
										null,
										reportReleases.map( ( release ) =>
											el(
												'tr',
												{ key: release.id },
												el(
													'td',
													null,
													el(
														'strong',
														null,
														release.title
													)
												),
												el(
													'td',
													null,
													el(
														'code',
														null,
														release.upc || '—'
													)
												),
												el(
													'td',
													null,
													release.status
												),
												el(
													'td',
													null,
													release.editUrl &&
														el(
															'a',
															{
																href: release.editUrl,
																className:
																	'button button-small',
															},
															'Edit'
														)
												)
											)
										)
									)
							  )
					),
			},
			...addonWidgets.map( ( widget ) => ( {
				id: widget.id,
				title: widget.title || widget.id,
				span: widget.span,
				render: () =>
					el( DashboardWidgetCard, {
						title: widget.title,
						faIcon: widget.faIcon,
						icon: widget.icon,
						tier: widget.tier,
						unlocked: widget.unlocked,
						description: widget.description,
						kpis: widget.kpis,
						actions: widget.actions,
						children:
							typeof widget.render === 'function'
								? widget.render( { dashboard: data } )
								: null,
						embedded: true,
					} ),
			} ) ),
		];

		const selectMode = ( nextMode ) => {
			setMode( nextMode );
			persistMode( nextMode );
			if ( wp.a11y && typeof wp.a11y.speak === 'function' ) {
				wp.a11y.speak(
					nextMode === 'label'
						? 'Label mode selected.'
						: 'Artist mode selected.',
					'polite'
				);
			}
		};

		const modeSwitch =
			canManage &&
			el(
				'fieldset',
				{
					className: 'mds-ui-mode-switch',
					'aria-label': 'Release Studio view mode',
					style: {
						display: 'flex',
						alignItems: 'center',
						gap: '6px',
						border: 0,
						margin: 0,
						padding: 0,
					},
				},
				el(
					'legend',
					{ className: 'screen-reader-text' },
					'View mode'
				),
				[ 'artist', 'label' ].map( ( modeId ) =>
					el(
						'label',
						{
							key: modeId,
							className:
								'mds-ui-ghost-btn' +
								( mode === modeId ? ' is-active' : '' ),
							style: { cursor: 'pointer' },
						},
						el( 'input', {
							type: 'radio',
							name: 'mds-release-studio-mode',
							value: modeId,
							checked: mode === modeId,
							onChange: () => selectMode( modeId ),
						} ),
						modeId === 'artist' ? 'Artist' : 'Label'
					)
				)
			);

		return el(
			PageShell,
			{
				title: 'Release Studio',
				version: cfg.version,
				env: cfg.env,
				iconSvg: cfg.iconSvg,
				navigationScope: 'release-studio',
				navigationActiveSlug: 'mds-release-studio',

				meta: el(
					'div',
					{
						style: {
							display: 'flex',
							gap: '8px',
							alignItems: 'center',
							flexWrap: 'wrap',
						},
					},
					modeSwitch,
					addonActions.map( ( action ) =>
						'function' === typeof action.render
							? el( 'span', { key: action.id }, action.render() )
							: el(
									'a',
									{
										key: action.id,
										href: action.href || '#',
										className:
											action.className ||
											'mds-ui-ghost-btn',
									},
									action.label
							  )
					),
					canCreate.release &&
						el(
							'a',
							{
								href: cfg.adminUrls.addRelease,
								className: 'mds-ui-ghost-btn',
							},
							'+ Add Release'
						),
					canCreate.artist &&
						el(
							'a',
							{
								href: cfg.adminUrls.addArtist,
								className: 'mds-ui-ghost-btn',
							},
							'+ Add Artist'
						),
					cfg.adminUrls.releases &&
						el(
							'a',
							{
								href: cfg.adminUrls.releases,
								className: 'mds-ui-ghost-btn',
							},
							'All Releases'
						),
					mode === 'artist' &&
						cfg.adminUrls.artists &&
						el(
							'a',
							{
								href: cfg.adminUrls.artists,
								className: 'mds-ui-ghost-btn',
							},
							'All Artists'
						),
					mode === 'artist' &&
						selectedArtist &&
						selectedArtist.editUrl &&
						el(
							'a',
							{
								href: selectedArtist.editUrl,
								className: 'mds-ui-ghost-btn',
							},
							'Edit Selected Artist'
						),
					mode === 'label' &&
						canCreate.label &&
						cfg.adminUrls.addLabel &&
						el(
							'a',
							{
								href: cfg.adminUrls.addLabel,
								className: 'mds-ui-ghost-btn',
							},
							'+ Add Label'
						),
					mode === 'label' &&
						cfg.adminUrls.labels &&
						el(
							'a',
							{
								href: cfg.adminUrls.labels,
								className: 'mds-ui-ghost-btn',
							},
							'All Labels'
						)
				),
			},
			el(
				DashboardFrame,
				{
					notices: error
						? [
								{
									id: 'release-studio-load-error',
									status: 'error',
									title: 'Release Studio could not finish loading.',
									message: error,
									dismissible: false,
								},
						  ]
						: [],
					kpis: getKpis(
						data,
						mode,
						mode === 'artist' ? artistCounts : counts,
						comp,
						scannedReleases
					),
					kpiClassName:
						mode === 'artist'
							? 'mds-ui-studio-catalog-summary'
							: '',
				},
				data &&
					rawComp.scanTruncated &&
					el(
						'p',
						{ className: 'description', role: 'status' },
						'Dashboard summaries cover only the scanned portion of the catalog.'
					),
				! data &&
					! error &&
					el(
						'div',
						{ className: 'mds-ui-card' },
						el( 'p', { role: 'status' }, 'Loading Release Studio…' )
					),
				data &&
					mode === 'artist' &&
					el(
						'div',
						{ 'data-mode': 'artist' },
						el( ArtistHomeView, {
							artistOptions: artists,
							artistId,
							onArtistChange: setArtistId,
							nextAction,
							activeRecord,
							upcoming,
							attention: attention.slice( 1 ),
							recent: recent.slice( 1 ).map( ( item ) =>
								Object.assign( {}, item, {
									primary_action: {
										label: item.title,
										url: item.editUrl,
									},
								} )
							),
							healthy,
							deckProps: {
								screenId: 'release-dashboard-artist',
								storageKey: 'release-studio-artist',
								columns: 2,
								maxColumns: 2,
							},
							leadSections: onboarding
								? [
										{
											id: 'artist-onboarding',
											title: onboarding.completed
												? 'Artist setup complete'
												: 'Set up your Artist runway',
											span: 'full',
											render: () =>
												el( ArtistOnboardingWizard, {
													progress: onboarding,
													onChange: ( next ) =>
														setOnboarding( next ),
												} ),
										},
								  ]
								: [],
						} )
					),
				data &&
					mode === 'label' &&
					el(
						'div',
						{ 'data-mode': 'label' },
						el( InfoBox, {
							title: 'Label Catalog Reporting',
							text: 'Monitor catalog completeness and review live metrics from Release Studio and active companion extensions.',
						} ),
						el( DashboardDeck, {
							screenId: 'release-dashboard-label',
							storageKey: 'release-studio-label',
							columns: 2,
							maxColumns: 4,
							sections: [
								{
									id: 'release-pipeline',
									title: 'Release Pipeline',
									span: 'full',
									render: () => el( LabelReleasePipeline ),
								},
							].concat( dashboardWidgets ),
						} )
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
			wp.element.createRoot( root ).render( el( ReleaseStudioApp ) );
		} else if ( wp.element.render ) {
			wp.element.render( el( ReleaseStudioApp ), root );
		}
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', mount );
	} else {
		mount();
	}
} )( window.wp );
