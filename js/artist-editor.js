( function ( wp ) {
	const {
		createElement: el,
		createPortal,
		Fragment,
		useEffect,
		useMemo,
		useRef,
		useState,
	} = wp.element;
	const {
		Button,
		Modal,
		Notice,
		SearchControl,
		SelectControl,
		TextControl,
		TextareaControl,
		ToggleControl,
	} = wp.components;
	const { __, sprintf } = wp.i18n;
	const StandardCard = window.MdsAdminUi && window.MdsAdminUi.StandardCard;
	const SettingsTable = window.MdsAdminUi && window.MdsAdminUi.SettingsTable;
	const PostTypeEditorWorkspace =
		window.MdsAdminUi && window.MdsAdminUi.PostTypeEditorWorkspace;
	const PostTypeInfoExtensions =
		window.MdsAdminUi && window.MdsAdminUi.PostTypeInfoExtensions;
	const EditorSlot = window.MdsAdminUi && window.MdsAdminUi.EditorSlot;
	const FieldLabel = window.MdsAdminUi && window.MdsAdminUi.FieldLabel;
	const fieldLabel = ( label, tooltip ) =>
		FieldLabel ? el( FieldLabel, { label, tooltip } ) : label;
	const fieldLabelProps = ( label, tooltip ) => ( {
		label: fieldLabel( label, tooltip ),
		'aria-label': label,
	} );
	const decodeEntities = ( value ) =>
		wp.htmlEntities && typeof wp.htmlEntities.decodeEntities === 'function'
			? wp.htmlEntities.decodeEntities( String( value || '' ) )
			: String( value || '' );
	const speak =
		wp.a11y && typeof wp.a11y.speak === 'function'
			? wp.a11y.speak
			: () => {};

	const data = window.mdsArtistEditorData;
	const mountTarget = document.getElementById( 'mds-artist-editor-root' );
	if ( ! data || ! mountTarget ) {
		return;
	}

	const infoExtensionsTarget = document.createElement( 'div' );
	function PersistentInfoExtensionsTarget() {
		const hostRef = useRef( null );
		useEffect( () => {
			const host = hostRef.current;
			if ( ! host ) {
				return undefined;
			}
			host.appendChild( infoExtensionsTarget );
			return () => {
				if ( infoExtensionsTarget.parentNode === host ) {
					host.removeChild( infoExtensionsTarget );
				}
			};
		}, [] );
		return el( 'div', { ref: hostRef } );
	}

	// Extensible top-bar "Artist Tools" registry for companion plugins.
	const artistToolsList = [];
	window.mdsRsArtistTools = {
		register( item ) {
			if ( ! item || ! item.id || typeof item.onSelect !== 'function' ) {
				return;
			}
			const existingIdx = artistToolsList.findIndex(
				( t ) => t.id === item.id
			);
			if ( existingIdx >= 0 ) {
				artistToolsList[ existingIdx ] = item;
			} else {
				artistToolsList.push( item );
			}
			window.dispatchEvent(
				new CustomEvent( 'mds-rs:artist-tools-changed' )
			);
		},
		getAll() {
			return artistToolsList.slice();
		},
	};

	function escapeHtml( str ) {
		return String( str || '' )
			.replace( /&/g, '&amp;' )
			.replace( /</g, '&lt;' )
			.replace( />/g, '&gt;' )
			.replace( /"/g, '&quot;' );
	}

	function isValidExternalUrl( url, permalink ) {
		const trimmed = String( url || '' ).trim();
		if ( ! trimmed || ! /^https?:\/\//i.test( trimmed ) ) {
			return false;
		}
		if ( permalink ) {
			const normA = trimmed.replace( /\/+$/, '' ).toLowerCase();
			const normB = String( permalink )
				.replace( /\/+$/, '' )
				.toLowerCase();
			if ( normA === normB ) {
				return false;
			}
		}
		return true;
	}

	function buildSrcdoc( res ) {
		const links = ( res.css_urls || [] )
			.map(
				( href ) =>
					`<link rel="stylesheet" href="${ escapeHtml( href ) }" />`
			)
			.join( '\n' );
		const safeHtml = String( res.html || '' ).replace(
			/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
			''
		);
		const scheme = data.themeScheme || {};
		const bg = scheme.background || '#fff';
		const fg = scheme.text || '#1e1e1e';
		return (
			'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" />' +
			'<meta name="viewport" content="width=device-width, initial-scale=1" />' +
			links +
			`<style>body{margin:0;padding:24px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,sans-serif;color:${ escapeHtml(
				fg
			) };background:${ escapeHtml(
				bg
			) };}h1.mds-preview-page-title{max-width:900px;margin:0 auto 20px;font-size:28px;line-height:1.25;}</style>` +
			'</head><body>' +
			( res.title
				? `<h1 class="mds-preview-page-title">${ escapeHtml(
						res.title
				  ) }</h1>`
				: '' ) +
			safeHtml +
			'</body></html>'
		);
	}

	function EditorSectionStack( { sections } ) {
		if ( ! StandardCard ) {
			return null;
		}
		return el(
			'div',
			{ className: 'mds-ui-settings-content mds-artist-section-stack' },
			sections.map( ( section ) =>
				el(
					StandardCard,
					{
						key: section.id,
						title: section.title || '',
						subtitle: section.description || '',
						className:
							'mds-artist-section mds-artist-section-' +
							section.id,
					},
					section.render()
				)
			)
		);
	}

	function BioEditorSlot() {
		const hostRef = useRef( null );
		useEffect( () => {
			const source = document.getElementById(
				'mds-artist-content-editor-slot-source'
			);
			const host = hostRef.current;
			if ( ! source || ! host ) {
				return;
			}
			while ( source.firstChild ) {
				host.appendChild( source.firstChild );
			}
			return () => {
				while ( host.firstChild ) {
					source.appendChild( host.firstChild );
				}
			};
		}, [] );
		return el( 'div', {
			ref: hostRef,
			className: 'mds-content-editor-slot',
		} );
	}

	function ArtistWorkspace() {
		const requestedTab = new URLSearchParams(
			window.location.search || ''
		).get( 'mds_rs_tab' );
		const initialTabRaw =
			window.location.hash === '#mds_artist_release_routing'
				? 'routing'
				: [ 'info', 'routing' ].includes( requestedTab )
				? requestedTab
				: data.defaultTab || 'info';
		const initialTab = 'about' === initialTabRaw ? 'info' : initialTabRaw;
		const [ activeTab, setActiveTab ] = useState( initialTab );

		// Profile state
		const [ artistIpi, setArtistIpi ] = useState( data.artistIpi || '' );
		const [ artistPro, setArtistPro ] = useState( data.artistPro || '' );
		const [ homepageUrl, setHomepageUrl ] = useState(
			data.homepageUrl || ''
		);
		const [ defaultStoreUrl, setDefaultStoreUrl ] = useState(
			data.defaultStoreUrl || ''
		);
		const [ bookingEmail, setBookingEmail ] = useState(
			data.bookingEmail || ''
		);
		const [ managementContact, setManagementContact ] = useState(
			data.managementContact || ''
		);
		const [ contactNotes, setContactNotes ] = useState(
			data.contactNotes || ''
		);
		const [ labelOptions, setLabelOptions ] = useState( [] );
		const [ artistLabelId, setArtistLabelId ] = useState(
			String( data.artistLabelId || '' )
		);
		const [ homepageRouting, setHomepageRouting ] = useState(
			Boolean( data.homepageRouting )
		);
		const previewFieldsRef = useRef( {
			homepageRouting,
			homepageUrl,
		} );
		previewFieldsRef.current = { homepageRouting, homepageUrl };

		// Release Routing state
		const [ artistPolicy, setArtistPolicy ] = useState(
			data.artistReleasesRoutingMode || 'fallback'
		);
		const [ releases, setReleases ] = useState( () =>
			( Array.isArray( data.releases ) ? data.releases : [] ).map(
				( r ) => ( {
					...r,
					title: decodeEntities( r.title ),
					dirty: false,
				} )
			)
		);
		const [ selectedIds, setSelectedIds ] = useState( {} );
		const [ bulkMode, setBulkMode ] = useState( '' );
		const [ searchQuery, setSearchQuery ] = useState( '' );
		const [ routingSaving, setRoutingSaving ] = useState( false );
		const [ routingNotice, setRoutingNotice ] = useState( null );

		// Live Preview Modal state
		const [ previewOpen, setPreviewOpen ] = useState( false );
		const [ previewLoading, setPreviewLoading ] = useState( false );
		const [ previewError, setPreviewError ] = useState( '' );
		const [ previewRes, setPreviewRes ] = useState( null );
		const [ previewTick, setPreviewTick ] = useState( 0 );
		const [ viewport, setViewport ] = useState( 'desktop' );

		useEffect( () => {
			wp.apiFetch( {
				path: '/mds/v1/labels',
				mdsTransport: { cache: 'boot', tag: 'mds-labels' },
			} )
				.then( ( response ) =>
					setLabelOptions(
						Array.isArray( response && response.labels )
							? response.labels
							: []
					)
				)
				.catch( () => setLabelOptions( [] ) );
		}, [] );

		// Bridge for companion plugins (e.g. MDS Metadata) to update Artist profile fields.
		useEffect( () => {
			function handleApplyArtistMeta( event ) {
				const detail = event && event.detail ? event.detail : null;
				if ( ! detail || typeof detail !== 'object' ) {
					return;
				}
				if (
					typeof detail.artist_website === 'string' &&
					detail.artist_website.trim()
				) {
					setHomepageUrl( detail.artist_website.trim() );
				}
			}
			window.addEventListener(
				'mds-rs:apply-artist-metadata',
				handleApplyArtistMeta
			);
			return () =>
				window.removeEventListener(
					'mds-rs:apply-artist-metadata',
					handleApplyArtistMeta
				);
		}, [] );

		// Inject "Live Artist Preview" button and extensible "Artist Tools ▾" dropdown next to "Add New Artist".
		useEffect( () => {
			const existing = document.getElementById(
				'mds-header-live-preview-btn'
			);
			if ( existing ) {
				existing.remove();
			}
			const existingTools = document.getElementById(
				'mds-header-artist-tools-wrap'
			);
			if ( existingTools ) {
				existingTools.remove();
			}
			const addNewBtn = document.querySelector(
				'.wrap .page-title-action'
			);
			if ( ! addNewBtn ) {
				return;
			}
			const toolsWrap = document.createElement( 'span' );
			toolsWrap.id = 'mds-header-artist-tools-wrap';
			toolsWrap.className = 'mds-header-tools-wrap';
			toolsWrap.hidden = true;

			const toolsBtn = document.createElement( 'a' );
			toolsBtn.href = '#';
			toolsBtn.setAttribute( 'role', 'button' );
			toolsBtn.className = 'page-title-action mds-header-tools-btn';
			toolsBtn.setAttribute( 'aria-haspopup', 'menu' );
			toolsBtn.setAttribute( 'aria-expanded', 'false' );
			toolsBtn.textContent = __( 'Artist Tools ▾', 'mds-release-studio' );

			const menu = document.createElement( 'div' );
			menu.className = 'mds-header-tools-menu';
			menu.setAttribute( 'role', 'menu' );
			menu.hidden = true;

			toolsWrap.appendChild( toolsBtn );
			toolsWrap.appendChild( menu );
			addNewBtn.insertAdjacentElement( 'afterend', toolsWrap );

			function closeMenu() {
				menu.hidden = true;
				toolsBtn.setAttribute( 'aria-expanded', 'false' );
			}

			function renderMenu() {
				const items = window.mdsRsArtistTools.getAll();
				toolsWrap.hidden = items.length === 0;
				menu.innerHTML = '';
				if ( ! items.length ) {
					closeMenu();
					return;
				}
				const grouped = new Map();
				items.forEach( ( item ) => {
					const cat =
						item.category || __( 'Tools', 'mds-release-studio' );
					if ( ! grouped.has( cat ) ) {
						grouped.set( cat, [] );
					}
					grouped.get( cat ).push( item );
				} );
				grouped.forEach( ( catItems, catLabel ) => {
					const groupEl = document.createElement( 'div' );
					groupEl.className = 'mds-header-tools-group';
					groupEl.setAttribute( 'role', 'group' );

					const heading = document.createElement( 'div' );
					heading.className = 'mds-header-tools-group__label';
					heading.textContent = catLabel;
					groupEl.appendChild( heading );

					catItems.forEach( ( item ) => {
						const itemBtn = document.createElement( 'button' );
						itemBtn.type = 'button';
						itemBtn.className = 'mds-header-tools-item';
						itemBtn.setAttribute( 'role', 'menuitem' );

						const titleRow = document.createElement( 'span' );
						titleRow.className = 'mds-header-tools-item__title';
						if ( item.icon ) {
							const iconSpan = document.createElement( 'span' );
							iconSpan.className = `${ item.icon } mds-header-tools-item__icon`;
							iconSpan.setAttribute( 'aria-hidden', 'true' );
							titleRow.appendChild( iconSpan );
						}
						const labelSpan = document.createElement( 'span' );
						labelSpan.textContent = item.label || item.id;
						titleRow.appendChild( labelSpan );
						if ( item.badge ) {
							const badgeSpan = document.createElement( 'span' );
							badgeSpan.className =
								'mds-header-tools-item__badge';
							badgeSpan.textContent = item.badge;
							titleRow.appendChild( badgeSpan );
						}
						itemBtn.appendChild( titleRow );

						if ( item.description ) {
							const desc = document.createElement( 'span' );
							desc.className = 'mds-header-tools-item__desc';
							desc.textContent = item.description;
							itemBtn.appendChild( desc );
						}

						itemBtn.addEventListener( 'click', ( e ) => {
							e.preventDefault();
							closeMenu();
							item.onSelect();
						} );
						groupEl.appendChild( itemBtn );
					} );
					menu.appendChild( groupEl );
				} );
			}

			toolsBtn.addEventListener( 'click', ( e ) => {
				e.preventDefault();
				e.stopPropagation();
				const nextOpen = menu.hidden;
				menu.hidden = ! nextOpen;
				toolsBtn.setAttribute(
					'aria-expanded',
					nextOpen ? 'true' : 'false'
				);
			} );

			function onDocClick( e ) {
				if ( ! toolsWrap.contains( e.target ) ) {
					closeMenu();
				}
			}
			function onKeyDown( e ) {
				if ( e.key === 'Escape' && ! menu.hidden ) {
					closeMenu();
					toolsBtn.focus();
				}
			}

			document.addEventListener( 'click', onDocClick );
			document.addEventListener( 'keydown', onKeyDown );
			window.addEventListener(
				'mds-rs:artist-tools-changed',
				renderMenu
			);
			renderMenu();

			return () => {
				document.removeEventListener( 'click', onDocClick );
				document.removeEventListener( 'keydown', onKeyDown );
				window.removeEventListener(
					'mds-rs:artist-tools-changed',
					renderMenu
				);
				if ( btn.parentNode ) {
					btn.parentNode.removeChild( btn );
				}
				if ( toolsWrap.parentNode ) {
					toolsWrap.parentNode.removeChild( toolsWrap );
				}
			};
		}, [] );

		// Fetch server-rendered Live Artist Preview when modal opens.
		useEffect( () => {
			if ( ! previewOpen ) {
				return;
			}
			const controller = new AbortController();
			setPreviewLoading( true );
			setPreviewError( '' );
			setPreviewRes( null );
			speak(
				__( 'Rendering live artist preview…', 'mds-release-studio' ),
				'polite'
			);

			const titleEl = document.getElementById( 'title' );
			const title = titleEl ? titleEl.value : '';
			let content = '';
			if (
				window.tinymce &&
				window.tinymce.get( 'content' ) &&
				! window.tinymce.get( 'content' ).isHidden()
			) {
				content = window.tinymce.get( 'content' ).getContent();
			} else {
				const textarea = document.getElementById( 'content' );
				content = textarea ? textarea.value : '';
			}
			let contactHtml = '';
			if (
				window.tinymce &&
				window.tinymce.get( 'artist_contact' ) &&
				! window.tinymce.get( 'artist_contact' ).isHidden()
			) {
				contactHtml = window.tinymce
					.get( 'artist_contact' )
					.getContent();
			} else {
				const contactTextarea =
					document.getElementById( 'artist_contact' );
				contactHtml = contactTextarea ? contactTextarea.value : '';
			}
			const thumbEl = document.getElementById( '_thumbnail_id' );
			const thumbnailId = thumbEl
				? parseInt( thumbEl.value, 10 ) || 0
				: 0;
			const postIdEl = document.getElementById( 'post_ID' );
			const postId = postIdEl
				? parseInt( postIdEl.value, 10 ) || data.postId
				: data.postId;

			window.wp
				.apiFetch( {
					url: `${ data.restBase }artists/${ postId }/preview`,
					method: 'POST',
					data: {
						title,
						content,
						thumbnail_id: thumbnailId,
						artist_contact: contactHtml,
						artist_homepage_url:
							previewFieldsRef.current.homepageUrl,
						artist_homepage_routing:
							previewFieldsRef.current.homepageRouting,
					},
					signal: controller.signal,
				} )
				.then( ( res ) => {
					setPreviewRes( res );
					setPreviewLoading( false );
					speak(
						__(
							'Live Artist Preview loaded.',
							'mds-release-studio'
						),
						'polite'
					);
				} )
				.catch( () => {
					if ( controller.signal.aborted ) {
						return;
					}
					setPreviewError(
						__(
							'Could not render preview. Please save draft once or try again.',
							'mds-release-studio'
						)
					);
					setPreviewLoading( false );
				} );
			return () => controller.abort();
		}, [ previewOpen, previewTick ] );

		const filteredReleases = useMemo( () => {
			const q = searchQuery.trim().toLowerCase();
			if ( ! q ) {
				return releases;
			}
			return releases.filter(
				( r ) =>
					String( r.title || '' )
						.toLowerCase()
						.includes( q ) ||
					String( r.upc || '' )
						.toLowerCase()
						.includes( q )
			);
		}, [ releases, searchQuery ] );

		const allVisibleSelected =
			filteredReleases.length > 0 &&
			filteredReleases.every( ( r ) => Boolean( selectedIds[ r.id ] ) );

		function toggleSelectAll( checked ) {
			const next = { ...selectedIds };
			filteredReleases.forEach( ( r ) => {
				if ( checked ) {
					next[ r.id ] = true;
				} else {
					delete next[ r.id ];
				}
			} );
			setSelectedIds( next );
		}

		function updateReleaseRow( id, patch ) {
			setReleases( ( prev ) =>
				prev.map( ( r ) =>
					r.id === id ? { ...r, ...patch, dirty: true } : r
				)
			);
		}

		function applyBulkMode() {
			if ( ! bulkMode ) {
				return;
			}
			const ids = Object.keys( selectedIds )
				.filter( ( k ) => selectedIds[ k ] )
				.map( Number );
			if ( ! ids.length ) {
				setRoutingNotice( {
					status: 'warning',
					message: __(
						'Select at least one release to apply a bulk action.',
						'mds-release-studio'
					),
				} );
				return;
			}
			const idSet = new Set( ids );
			setReleases( ( prev ) =>
				prev.map( ( r ) =>
					idSet.has( r.id )
						? { ...r, ownMode: bulkMode, dirty: true }
						: r
				)
			);
			setRoutingNotice( null );
			speak(
				__(
					'Bulk routing mode applied. Click Save Routing Changes to persist.',
					'mds-release-studio'
				),
				'polite'
			);
		}

		function resetAllToInherit() {
			setReleases( ( prev ) =>
				prev.map( ( r ) => ( {
					...r,
					ownMode: 'inherit',
					customUrl: '',
					dirty: true,
				} ) )
			);
			setRoutingNotice( null );
			speak(
				__(
					'All releases reset to Inherit Artist Default. Click Save Routing Changes to persist.',
					'mds-release-studio'
				),
				'polite'
			);
		}

		function saveRoutingChanges() {
			setRoutingSaving( true );
			setRoutingNotice( null );
			const postIdEl = document.getElementById( 'post_ID' );
			const postId = postIdEl
				? parseInt( postIdEl.value, 10 ) || data.postId
				: data.postId;

			window.wp
				.apiFetch( {
					url: `${ data.restBase }artists/${ postId }/release-routing`,
					method: 'POST',
					data: {
						artist_releases_routing_mode: artistPolicy,
						releases: releases.map( ( r ) => ( {
							id: r.id,
							mode: r.ownMode,
							custom_url: r.customUrl,
						} ) ),
					},
				} )
				.then( ( body ) => {
					setRoutingSaving( false );
					if ( ! body.success ) {
						const errMsg =
							( body && body.message ) ||
							__(
								'Could not save routing changes.',
								'mds-release-studio'
							);
						setRoutingNotice( {
							status: 'error',
							message: errMsg,
						} );
						speak( errMsg, 'assertive' );
						return;
					}
					const previews = body.previews || {};
					setReleases( ( prev ) =>
						prev.map( ( r ) => ( {
							...r,
							dirty: false,
							preview: previews[ r.id ] || r.preview,
						} ) )
					);
					const msg =
						body.message ||
						__( 'Routing saved and synced.', 'mds-release-studio' );
					setRoutingNotice( { status: 'success', message: msg } );
					speak( msg, 'polite' );
				} )
				.catch( () => {
					setRoutingSaving( false );
					const msg = __(
						'Could not save routing changes.',
						'mds-release-studio'
					);
					setRoutingNotice( { status: 'error', message: msg } );
					speak( msg, 'assertive' );
				} );
		}

		const bulkOptions = [
			{ value: '', label: __( 'Bulk Actions…', 'mds-release-studio' ) },
			...( data.releaseModes || [] )
				.filter( ( m ) => m.value !== 'custom_url' )
				.map( ( m ) => ( {
					value: m.value,
					label: sprintf(
						/* translators: %s: Dynamic value. */
						__( 'Set selected to: %s', 'mds-release-studio' ),
						m.label
					),
				} ) ),
		];

		const showInvalidRedirectWarning =
			homepageRouting &&
			! isValidExternalUrl( homepageUrl, data.permalink );

		const tabs = [
			{ name: 'info', title: __( 'Info', 'mds-release-studio' ) },
			{
				name: 'routing',
				title: sprintf(
					/* translators: %d: Number of releases linked to this artist. */
					__( 'Discography (%d)', 'mds-release-studio' ),
					releases.length
				),
			},
		];

		return el(
			Fragment,
			null,
			// Always-mounted hidden POST inputs so standard WordPress Update/Publish persists every field cleanly.
			el(
				'div',
				{
					className: 'mds-hidden-post-inputs',
					'aria-hidden': true,
					style: { display: 'none' },
				},
				el( 'input', {
					type: 'hidden',
					name: 'artist_ipi',
					value: artistIpi,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_pro',
					value: artistPro,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_homepage_url',
					value: homepageUrl,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_default_store_url',
					value: defaultStoreUrl,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_booking_email',
					value: bookingEmail,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_management_contact',
					value: managementContact,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_contact',
					value: contactNotes,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_label_id',
					value: artistLabelId,
				} ),
				homepageRouting &&
					el( 'input', {
						type: 'hidden',
						name: 'artist_homepage_routing',
						value: '1',
					} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_releases_routing_mode',
					value: artistPolicy,
				} )
			),

			PostTypeInfoExtensions &&
				createPortal &&
				createPortal(
					el( PostTypeInfoExtensions, {
						postType: 'artist',
						renderContext: { postId: data.postId },
					} ),
					infoExtensionsTarget
				),
			el(
				PostTypeEditorWorkspace,
				{
					core: 'release-studio',
					postType: 'artist',
					renderContext: {
						postId: data.postId,
						activeTab,
						setActiveTab,
					},
					coreTabs: tabs,
					initialTabName: initialTab,
					previewAction: {
						label: __( 'Live Preview', 'mds-release-studio' ),
						onClick: () => setPreviewOpen( true ),
					},
					onSelect: ( tabName ) => setActiveTab( tabName ),
					renderTab: ( tab ) => {
					const currentTab = tab && tab.name ? tab.name : activeTab;
					if ( currentTab === 'info' ) {
						const LinkButton =
							window.MdsAdminUi && window.MdsAdminUi.LinkButton;
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							el( EditorSectionStack, {
								sections: [
									{
										id: 'artist-biography',
										title: __(
											'About',
											'mds-release-studio'
										),
										render: () => el( BioEditorSlot ),
									},
									{
										id: 'artist-details',
										title: __(
											'Artist Details',
											'mds-release-studio'
										),
										render: () =>
											SettingsTable
												? el( SettingsTable, {
														label: __(
															'Artist Details',
															'mds-release-studio'
														),
														sections: [
															{
																id: 'active-label',
																title: __(
																	'Identity & Label',
																	'mds-release-studio'
																),
																rows: [
																	{
																		id: 'artist-ipi-number',
																		label: __(
																			'IPI Number',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'Unique 9- to 11-digit Interested Party Information (IPI/CAE) number assigned by your Performing Rights Organization. Automatically linked across Rights, Splits, and CWR exports.',
																			'mds-release-studio'
																		),
																		control: el( TextControl, {
																			label: __(
																				'IPI Number',
																				'mds-release-studio'
																			),
																			hideLabelFromVision: true,
																			placeholder: '00123456789',
																			value: artistIpi,
																			onChange: ( val ) =>
																				setArtistIpi(
																					String( val || '' ).replace( /[^0-9]/g, '' )
																				),
																			__next40pxDefaultSize: true,
																			__nextHasNoMarginBottom: true,
																		} ),
																	},
																	{
																		id: 'artist-royalty-society',
																		label: __(
																			'Royalty Society (PRO / CMO)',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'The Performing Rights Organization or CMO this artist is affiliated with (e.g. ASCAP, BMI, SOCAN, PRS). Inherited automatically by Release Splits. Manage options under Attributes → Royalty Societies.',
																			'mds-release-studio'
																		),
																		control: el( SelectControl, {
																			label: __(
																				'Royalty Society (PRO / CMO)',
																				'mds-release-studio'
																			),
																			hideLabelFromVision: true,
																			value: artistPro,
																			options: ( () => {
																				const opts = [
																					{
																						label: __( '— Select Royalty Society —', 'mds-release-studio' ),
																						value: '',
																					},
																				];
																				const list = Array.isArray( data.royaltySocietyOptions ) ? data.royaltySocietyOptions : [];
																				const seen = new Set();
																				list.forEach( ( s ) => {
																					if ( s && s.code ) {
																						seen.add( s.code );
																						opts.push( { label: s.name || s.code, value: s.code } );
																					}
																				} );
																				if ( artistPro && ! seen.has( artistPro ) ) {
																					opts.push( { label: artistPro, value: artistPro } );
																				}
																				return opts;
																			} )(),
																			onChange: setArtistPro,
																			__next40pxDefaultSize: true,
																			__nextHasNoMarginBottom: true,
																		} ),
																	},
																	{
																		id: 'active-label-select',
																		label: __(
																			'Active Label',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'Changing this Label updates the Artist roster only. Existing Releases keep their original Label ownership.',
																			'mds-release-studio'
																		),
																		control: el( SelectControl, {
																			label: __(
																				'Active Label',
																				'mds-release-studio'
																			),
																			hideLabelFromVision: true,
																			value: artistLabelId,
																			options: [
																				{
																					label: __(
																						'No active Label',
																						'mds-release-studio'
																					),
																					value: '',
																				},
																				...labelOptions.map(
																					( label ) => ( {
																						label: label.name,
																						value: String(
																							label.id
																						),
																					} )
																				),
																			],
																			onChange: setArtistLabelId,
																			__next40pxDefaultSize: true,
																			__nextHasNoMarginBottom: true,
																		} ),
																	},
																],
															},
															{
																id: 'official-website-store',
																title: __(
																	'Official Website & Store',
																	'mds-release-studio'
																),
																rows: [
																	{
																		id: 'homepage-url',
																		label: __(
																			'Official Website URL',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'The official website shown on this Artist profile.',
																			'mds-release-studio'
																		),
																		control: el(
																			Fragment,
																			null,
																			el(
																				'div',
																				{
																					style: {
																						display: 'flex',
																						gap: '8px',
																						alignItems: 'center',
																						flexWrap: 'nowrap',
																					},
																				},
																				el(
																					'div',
																					{ style: { flex: 1, minWidth: 0 } },
																					el( TextControl, {
																						label: __(
																							'Official Website URL',
																							'mds-release-studio'
																						),
																						hideLabelFromVision: true,
																						type: 'url',
																						placeholder:
																							'https://...',
																						value: homepageUrl,
																						onChange:
																							setHomepageUrl,
																						__next40pxDefaultSize: true,
																						__nextHasNoMarginBottom: true,
																					} )
																				),
																				homepageUrl &&
																					/^https?:\/\//i.test(
																						homepageUrl
																					) &&
																					( LinkButton
																						? el(
																								LinkButton,
																								{
																									intent: 'secondary',
																									density: 'compact',
																									href: homepageUrl,
																									target: '_blank',
																								},
																								__( 'Open ↗', 'mds-release-studio' )
																						  )
																						: null )
																			),
																			showInvalidRedirectWarning &&
																				el(
																					'div',
																					{
																						style: {
																							marginTop:
																								'8px',
																						},
																					},
																					el(
																						Notice,
																						{
																							status: 'warning',
																							isDismissible: false,
																						},
																						__(
																							'Website redirect is enabled, but the URL above is missing or invalid. Visitors will see your built-in Artist Page until a valid external URL is entered.',
																							'mds-release-studio'
																						)
																					)
																				)
																		),
																	},
																	{
																		id: 'homepage-routing',
																		label: __(
																			'Send visitors straight to my official website',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'Redirect visitors from this Artist page to the valid official website above.',
																			'mds-release-studio'
																		),
																		control: el( ToggleControl, {
																			label: __(
																				'Redirect visitors to official website',
																				'mds-release-studio'
																			),
																			checked: homepageRouting,
																			onChange:
																				setHomepageRouting,
																			__nextHasNoMarginBottom: true,
																		} ),
																	},
																	{
																		id: 'default-store-url',
																		label: __(
																			'Default Store / Buy Now URL',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'Fallback purchase link for this Artist’s releases that do not define their own Buy Now URL.',
																			'mds-release-studio'
																		),
																		control: el( TextControl, {
																			label: __(
																				'Default Store / Buy Now URL',
																				'mds-release-studio'
																			),
																			hideLabelFromVision: true,
																			type: 'url',
																			placeholder: 'https://...',
																			value: defaultStoreUrl,
																			onChange:
																				setDefaultStoreUrl,
																			__next40pxDefaultSize: true,
																			__nextHasNoMarginBottom: true,
																		} ),
																	},
																],
															},
															{
																id: 'contact-booking',
																title: __(
																	'Contact & Booking',
																	'mds-release-studio'
																),
																rows: [
																	{
																		id: 'booking-email',
																		label: __(
																			'Booking / Press Email',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'Direct email for booking inquiries, press, or licensing.',
																			'mds-release-studio'
																		),
																		control: el( TextControl, {
																			label: __(
																				'Booking / Press Email',
																				'mds-release-studio'
																			),
																			hideLabelFromVision: true,
																			type: 'email',
																			placeholder:
																				'booking@mydomain.com',
																			value: bookingEmail,
																			onChange: setBookingEmail,
																			__next40pxDefaultSize: true,
																			__nextHasNoMarginBottom: true,
																		} ),
																	},
																	{
																		id: 'management-contact',
																		label: __(
																			'Management / Label Contact',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'Optional management company, agent, or record label name.',
																			'mds-release-studio'
																		),
																		control: el( TextControl, {
																			label: __(
																				'Management / Label Contact',
																				'mds-release-studio'
																			),
																			hideLabelFromVision: true,
																			placeholder: __(
																				'e.g. Agency or Label Name',
																				'mds-release-studio'
																			),
																			value: managementContact,
																			onChange:
																				setManagementContact,
																			__next40pxDefaultSize: true,
																			__nextHasNoMarginBottom: true,
																		} ),
																	},
																	{
																		id: 'contact-notes',
																		label: __(
																			'Additional Contact & Booking Notes',
																			'mds-release-studio'
																		),
																		tooltip: __(
																			'Optional contact details, territory representation, or press instructions shown on the Artist page.',
																			'mds-release-studio'
																		),
																		control: el( TextareaControl, {
																			label: __(
																				'Additional Contact & Booking Notes',
																				'mds-release-studio'
																			),
																			hideLabelFromVision: true,
																			rows: 3,
																			value: contactNotes,
																			onChange: setContactNotes,
																			__nextHasNoMarginBottom: true,
																		} ),
																	},
																],
															},
														],
												  } )
												: null,
									},
								],
							} ),
							PostTypeInfoExtensions &&
								( createPortal
									? el( PersistentInfoExtensionsTarget )
									: el(
											Notice,
											{ status: 'error', isDismissible: false },
											__( 'Additional details could not be loaded. Reload the editor.', 'mds-release-studio' )
									  ) )
						);
					}
					if ( currentTab === 'routing' ) {
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							el( EditorSectionStack, {
								sections: [
									{
										id: 'default-routing-policy',
										title: __(
											'Default Routing Policy',
											'mds-release-studio'
										),
										render: () =>
											el(
												'div',
												{
													style: {
														maxWidth: '520px',
													},
												},
												el( SelectControl, {
													...fieldLabelProps(
														__(
															'Default Routing Policy for All Releases',
															'mds-release-studio'
														),
														__(
															'Applies to each linked release set to Inherit Artist Default.',
															'mds-release-studio'
														)
													),
													value: artistPolicy,
													options:
														data.artistModes || [],
													onChange: setArtistPolicy,
													__next40pxDefaultSize: true,
													__nextHasNoMarginBottom: true,
												} )
											),
									},
									{
										id: 'release-routing-table',
										title: __(
											'Bulk Routing Action',
											'mds-release-studio'
										),
										render: () =>
											releases.length === 0
												? el(
														'p',
														{
															className:
																'description',
														},
														__(
															'No releases are currently linked to this Artist. Once releases are assigned to this Artist, you can manage their individual and bulk routing rules here.',
															'mds-release-studio'
														)
												  )
												: el(
														Fragment,
														null,
														el(
															'div',
															{
																className:
																	'mds-routing-toolbar',
															},
															el(
																'div',
																{
																	className:
																		'mds-routing-bulk-controls',
																},
																el(
																	SelectControl,
																	{
																		...fieldLabelProps(
																			__(
																				'Bulk routing action',
																				'mds-release-studio'
																			),
																			__(
																				'Choose the routing mode to apply to all selected releases.',
																				'mds-release-studio'
																			)
																		),
																		value: bulkMode,
																		options:
																			bulkOptions,
																		onChange:
																			setBulkMode,
																		__next40pxDefaultSize: true,
																		__nextHasNoMarginBottom: true,
																	}
																),
																el(
																	Button,
																	{
																		variant:
																			'secondary',
																		onClick:
																			applyBulkMode,
																	},
																	__(
																		'Apply',
																		'mds-release-studio'
																	)
																),
																el(
																	Button,
																	{
																		variant:
																			'tertiary',
																		onClick:
																			resetAllToInherit,
																	},
																	__(
																		'Reset All to Inherit',
																		'mds-release-studio'
																	)
																)
															),
															el(
																'div',
																{
																	className:
																		'mds-routing-search-wrap',
																},
																el(
																	SearchControl,
																	{
																		...fieldLabelProps(
																			__(
																				'Filter releases',
																				'mds-release-studio'
																			),
																			__(
																				'Filter the table by release title or UPC/EAN.',
																				'mds-release-studio'
																			)
																		),
																		placeholder:
																			__(
																				'Filter releases by title or UPC…',
																				'mds-release-studio'
																			),
																		value: searchQuery,
																		onChange:
																			setSearchQuery,
																		__nextHasNoMarginBottom: true,
																	}
																)
															)
														),
														el(
															'div',
															{
																className:
																	'mds-routing-table-wrap',
															},
															el(
																'table',
																{
																	className:
																		'wp-list-table widefat fixed striped mds-routing-table',
																},
																el(
																	'thead',
																	null,
																	el(
																		'tr',
																		null,
																		el(
																			'td',
																			{
																				className:
																					'manage-column column-cb check-column',
																			},
																			el(
																				'input',
																				{
																					type: 'checkbox',
																					checked:
																						allVisibleSelected,
																					'aria-label':
																						__(
																							'Select all visible releases',
																							'mds-release-studio'
																						),
																					onChange:
																						(
																							e
																						) =>
																							toggleSelectAll(
																								e
																									.target
																									.checked
																							),
																				}
																			)
																		),
																		el(
																			'th',
																			{
																				style: {
																					width: '56px',
																				},
																			},
																			__(
																				'Cover',
																				'mds-release-studio'
																			)
																		),
																		el(
																			'th',
																			null,
																			__(
																				'Release',
																				'mds-release-studio'
																			)
																		),
																		el(
																			'th',
																			{
																				style: {
																					width: '140px',
																				},
																			},
																			__(
																				'UPC / EAN',
																				'mds-release-studio'
																			)
																		),
																		el(
																			'th',
																			{
																				style: {
																					width: '220px',
																				},
																			},
																			__(
																				'Routing Mode',
																				'mds-release-studio'
																			)
																		),
																		el(
																			'th',
																			null,
																			__(
																				'Custom URL / Resolved Destination',
																				'mds-release-studio'
																			)
																		)
																	)
																),
																el(
																	'tbody',
																	null,
																	filteredReleases.map(
																		(
																			row
																		) => {
																			const isCustom =
																				row.ownMode ===
																				'custom_url';
																			return el(
																				'tr',
																				{
																					key: row.id,
																					className: `mds-routing-row${
																						row.dirty
																							? ' is-dirty'
																							: ''
																					}`,
																				},
																				el(
																					'th',
																					{
																						scope: 'row',
																						className:
																							'check-column',
																					},
																					el(
																						'input',
																						{
																							type: 'checkbox',
																							checked:
																								Boolean(
																									selectedIds[
																										row
																											.id
																									]
																								),
																							'aria-label':
																								sprintf(
																									/* translators: %s: Dynamic value. */
																									__(
																										'Select %s',
																										'mds-release-studio'
																									),
																									row.title
																								),
																							onChange:
																								(
																									e
																								) => {
																									const next =
																										{
																											...selectedIds,
																										};
																									if (
																										e
																											.target
																											.checked
																									) {
																										next[
																											row.id
																										] = true;
																									} else {
																										delete next[
																											row
																												.id
																										];
																									}
																									setSelectedIds(
																										next
																									);
																								},
																						}
																					)
																				),
																				el(
																					'td',
																					null,
																					row.thumbUrl
																						? el(
																								'img',
																								{
																									src: row.thumbUrl,
																									alt: '',
																									width: 40,
																									height: 40,
																									style: {
																										borderRadius:
																											'3px',
																										objectFit:
																											'cover',
																									},
																								}
																						  )
																						: el(
																								'span',
																								{
																									className:
																										'mds-brand-icon mds-routing-thumb-placeholder',
																									'aria-hidden': true,
																								}
																						  )
																				),
																				el(
																					'td',
																					null,
																					el(
																						'strong',
																						null,
																						el(
																							'a',
																							{
																								href: row.editUrl,
																							},
																							row.title
																						)
																					)
																				),
																				el(
																					'td',
																					null,
																					el(
																						'code',
																						null,
																						row.upc ||
																							'—'
																					)
																				),
																				el(
																					'td',
																					null,
																					el(
																						SelectControl,
																						{
																							...fieldLabelProps(
																								sprintf(
																									/* translators: %s: Dynamic value. */
																									__(
																										'Routing mode for %s',
																										'mds-release-studio'
																									),
																									row.title
																								),
																								__(
																									'Set how visitors are routed from this release.',
																									'mds-release-studio'
																								)
																							),
																							value: row.ownMode,
																							options:
																								data.releaseModes ||
																								[],
																							onChange:
																								(
																									val
																								) =>
																									updateReleaseRow(
																										row.id,
																										{
																											ownMode:
																												val,
																										}
																									),
																							__next40pxDefaultSize: true,
																							__nextHasNoMarginBottom: true,
																						}
																					)
																				),
																				el(
																					'td',
																					null,
																					isCustom
																						? el(
																								TextControl,
																								{
																									...fieldLabelProps(
																										sprintf(
																											/* translators: %s: Dynamic value. */
																											__(
																												'Custom redirect URL for %s',
																												'mds-release-studio'
																											),
																											row.title
																										),
																										__(
																											'The exact destination used for this release’s custom redirect.',
																											'mds-release-studio'
																										)
																									),
																									type: 'url',
																									placeholder:
																										'https://...',
																									value:
																										row.customUrl ||
																										'',
																									onChange:
																										(
																											val
																										) =>
																											updateReleaseRow(
																												row.id,
																												{
																													customUrl:
																														val,
																												}
																											),
																									__next40pxDefaultSize: true,
																									__nextHasNoMarginBottom: true,
																								}
																						  )
																						: el(
																								'span',
																								{
																									className: `mds-routing-preview${
																										row.preview &&
																										row
																											.preview
																											.is_warning
																											? ' is-warning'
																											: ''
																									}`,
																								},
																								( row.preview &&
																									row
																										.preview
																										.label ) ||
																									''
																						  )
																				)
																			);
																		}
																	)
																)
															)
														),
														routingNotice &&
															el(
																'div',
																{
																	style: {
																		marginTop:
																			'12px',
																	},
																},
																el(
																	Notice,
																	{
																		status: routingNotice.status,
																		isDismissible: true,
																		onRemove:
																			() =>
																				setRoutingNotice(
																					null
																				),
																	},
																	routingNotice.message
																)
															),
														el(
															'div',
															{
																className:
																	'mds-routing-footer',
															},
															el(
																Button,
																{
																	variant:
																		'primary',
																	isBusy: routingSaving,
																	disabled:
																		routingSaving,
																	onClick:
																		saveRoutingChanges,
																},
																routingSaving
																	? __(
																			'Saving & syncing…',
																			'mds-release-studio'
																	  )
																	: __(
																			'Save Routing Changes',
																			'mds-release-studio'
																	  )
															)
														)
												  ),
									},
								],
							} )
						);
					}
					return null;
					},
				}
			),

			// Native @wordpress/components Live Artist Preview Modal (Overhauled with device icons & utility toolbar)
			previewOpen &&
				el(
					Modal,
					{
						title: __(
							'Live Artist Preview',
							'mds-release-studio'
						),
						className: 'mds-wp-preview-modal',
						onRequestClose: () => {
							setPreviewOpen( false );
							speak(
								__(
									'Live Artist Preview closed.',
									'mds-release-studio'
								),
								'polite'
							);
						},
					},
					el(
						'div',
						{ className: 'mds-preview-modal-bar' },
						el(
							'div',
							{
								className: 'mds-preview-dialog__viewports',
								role: 'group',
								'aria-label': __(
									'Preview device resolution',
									'mds-release-studio'
								),
							},
							[
								{
									id: 'desktop',
									icon: 'dashicons-desktop',
									label: __(
										'Desktop',
										'mds-release-studio'
									),
									size: '100%',
								},
								{
									id: 'tablet',
									icon: 'dashicons-tablet',
									label: __( 'Tablet', 'mds-release-studio' ),
									size: '768px',
								},
								{
									id: 'mobile',
									icon: 'dashicons-smartphone',
									label: __( 'Mobile', 'mds-release-studio' ),
									size: '390px',
								},
							].map( ( vp ) => {
								const ActionBtn = window.MdsAdminUi && window.MdsAdminUi.ActionButton;
								return el(
									ActionBtn || Button,
									ActionBtn
										? {
											key: vp.id,
											intent: viewport === vp.id ? 'primary' : 'secondary',
											density: 'compact',
											className: 'mds-preview-vp-btn',
											'aria-pressed': viewport === vp.id,
											'aria-label': sprintf( '%1$s (%2$s)', vp.label, vp.size ),
											onClick: () => {
												setViewport( vp.id );
												speak( sprintf( __( 'Preview viewport switched to %s.', 'mds-release-studio' ), vp.label ), 'polite' );
											},
										}
										: {
											key: vp.id,
											variant: viewport === vp.id ? 'primary' : 'secondary',
											className: 'mds-preview-vp-btn',
											'aria-pressed': viewport === vp.id,
											'aria-label': sprintf( '%1$s (%2$s)', vp.label, vp.size ),
											onClick: () => {
												setViewport( vp.id );
												speak( sprintf( __( 'Preview viewport switched to %s.', 'mds-release-studio' ), vp.label ), 'polite' );
											},
										},
									el( 'span', {
										className: 'dashicons ' + vp.icon,
										'aria-hidden': true,
									} ),
									el(
										'span',
										{
											className:
												'mds-preview-vp-btn__label',
										},
										vp.label
									),
									el(
										'span',
										{
											className:
												'mds-preview-vp-btn__size',
										},
										vp.size
									)
								);
							} )
						),
						el(
							'div',
							{ className: 'mds-preview-modal-actions' },
							( () => {
								const ActionBtn = window.MdsAdminUi && window.MdsAdminUi.ActionButton;
								return el(
									ActionBtn || Button,
									ActionBtn
										? {
											intent: 'secondary',
											density: 'compact',
											loading: previewLoading,
											loadingLabel: __( 'Refreshing…', 'mds-release-studio' ),
											disabled: previewLoading,
											onClick: () => setPreviewTick( ( t ) => t + 1 ),
										}
										: {
											variant: 'secondary',
											isBusy: previewLoading,
											disabled: previewLoading,
											onClick: () => setPreviewTick( ( t ) => t + 1 ),
										},
									previewLoading
										? __( 'Refreshing…', 'mds-release-studio' )
										: __( '↻ Refresh', 'mds-release-studio' )
								);
							} )(),
							data.permalink &&
								( window.MdsAdminUi && window.MdsAdminUi.LinkButton
									? el(
										window.MdsAdminUi.LinkButton,
										{
											intent: 'secondary',
											density: 'compact',
											href: data.permalink,
											target: '_blank',
										},
										__( 'Open Live Page ↗', 'mds-release-studio' )
									)
									: el(
										'a',
										{
											href: data.permalink,
											target: '_blank',
											rel: 'noopener noreferrer',
											className: 'button button-secondary',
										},
										__( 'Open Live Page ↗', 'mds-release-studio' )
									) )
						)
					),
					previewRes &&
						previewRes.routing_notice &&
						el(
							Notice,
							{ status: 'warning', isDismissible: false },
							previewRes.routing_notice
						),
					previewError &&
						el(
							Notice,
							{ status: 'error', isDismissible: false },
							previewError
						),
					el(
						'div',
						{ className: 'mds-preview-dialog__stage' },
						previewLoading &&
							el(
								'div',
								{ className: 'mds-preview-dialog__loading' },
								__(
									'Rendering live preview…',
									'mds-release-studio'
								)
							),
						! previewLoading &&
							previewRes &&
							el( 'iframe', {
								className: 'mds-preview-dialog__frame',
								'data-viewport': viewport,
								title: __(
									'Live Artist Preview',
									'mds-release-studio'
								),
								sandbox: '',
								srcDoc: buildSrcdoc( previewRes ),
							} )
					)
				)
		);
	}

	const app = el( ArtistWorkspace );
	if ( wp.element.createRoot ) {
		wp.element.createRoot( mountTarget ).render( app );
	} else {
		wp.element.render( app, mountTarget );
	}
} )( window.wp );
