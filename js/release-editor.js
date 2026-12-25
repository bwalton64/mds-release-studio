( function ( wp ) {
	const {
		createElement: el,
		Fragment,
		useEffect,
		useRef,
		useState,
	} = wp.element;
	const {
		Button,
		Card,
		CardBody,
		ComboboxControl,
		Fill,
		FormTokenField,
		Modal,
		Notice,
		SelectControl,
		Slot,
		SlotFillProvider,
		TabPanel,
		TextControl,
	} = wp.components;
	const SettingsDeck = window.MdsAdminUi && window.MdsAdminUi.SettingsDeck;
	const EditorTabs = window.MdsAdminUi && window.MdsAdminUi.EditorTabs;
	const EditorSlot = window.MdsAdminUi && window.MdsAdminUi.EditorSlot;
	const FieldLabel = window.MdsAdminUi && window.MdsAdminUi.FieldLabel;
	const fieldLabel = ( label, tooltip ) =>
		FieldLabel ? el( FieldLabel, { label, tooltip } ) : label;
	const fieldLabelProps = ( label, tooltip ) => ( {
		label: fieldLabel( label, tooltip ),
		'aria-label': label,
	} );

	const BUY_NOW_ACTIONS_SLOT = 'mds-rs/release-editor/buy-now-actions';
	const UPC_ACTIONS_SLOT = 'mds-rs/release-editor/upc-actions';
	if ( Fill && Slot ) {
		window.mdsRsEditorSlots = Object.freeze( {
			BUY_NOW_ACTIONS_SLOT,
			UPC_ACTIONS_SLOT,
			BuyNowActionsFill: function BuyNowActionsFill( props ) {
				return el(
					Fill,
					{ name: BUY_NOW_ACTIONS_SLOT },
					props.children
				);
			},
			UpcActionsFill: function UpcActionsFill( props ) {
				return el( Fill, { name: UPC_ACTIONS_SLOT }, props.children );
			},
		} );
	}

	// Extensible top-bar "Release Tools" registry for companion plugins.
	const releaseToolsList = [];
	window.mdsRsReleaseTools = {
		register( item ) {
			if ( ! item || ! item.id || typeof item.onSelect !== 'function' ) {
				return;
			}
			const existingIdx = releaseToolsList.findIndex(
				( t ) => t.id === item.id
			);
			if ( existingIdx >= 0 ) {
				releaseToolsList[ existingIdx ] = item;
			} else {
				releaseToolsList.push( item );
			}
			window.dispatchEvent(
				new CustomEvent( 'mds-rs:release-tools-changed' )
			);
		},
		getAll() {
			return releaseToolsList.slice();
		},
	};
	const { __, sprintf } = wp.i18n;
	const speak =
		wp.a11y && typeof wp.a11y.speak === 'function'
			? wp.a11y.speak
			: () => {};

	const data = window.mdsReleaseEditorData;
	const mountTarget = document.getElementById( 'mds-release-editor-root' );
	if ( ! data || ! mountTarget ) {
		return;
	}

	const coverBox = document.getElementById( 'postimagediv' );
	const artworkTarget =
		EditorSlot && coverBox ? document.createElement( 'div' ) : null;
	if ( artworkTarget ) {
		artworkTarget.id = 'mds-release-artwork-slot';
		coverBox.insertAdjacentElement( 'afterend', artworkTarget );
	}

	function escapeHtml( str ) {
		return String( str || '' )
			.replace( /&/g, '&amp;' )
			.replace( /</g, '&lt;' )
			.replace( />/g, '&gt;' )
			.replace( /"/g, '&quot;' );
	}

	function buildSrcdoc( res ) {
		const links = ( res.css_urls || [] )
			.map(
				( href ) =>
					`<link rel="stylesheet" href="${ escapeHtml( href ) }" />`
			)
			.join( '\n' );
		const modalScript = res.buy_now_modal_js
			? `<script src="${ escapeHtml(
					res.buy_now_modal_js
			  ) }" defer></script>`
			: '';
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
			) };}h1.mds-preview-page-title{max-width:1200px;margin:0 auto 20px;font-size:28px;line-height:1.25;}</style>` +
			'</head><body>' +
			( res.title
				? `<h1 class="mds-preview-page-title">${ escapeHtml(
						res.title
				  ) }</h1>`
				: '' ) +
			( res.html || '' ) +
			modalScript +
			'</body></html>'
		);
	}

	function EditorSettingsDeck( { screenId, sections, columns = 2 } ) {
		if ( SettingsDeck ) {
			return el( SettingsDeck, {
				screenId,
				preferencePath: '/mds/v1/settings-layout',
				columns,
				sections,
			} );
		}
		return el(
			Fragment,
			null,
			sections.map( ( section ) =>
				el(
					Card,
					{ key: section.id, className: 'mds-editor-card' },
					el(
						CardBody,
						null,
						section.title &&
							el(
								'h3',
								{ className: 'mds-card-subheading' },
								section.title
							),
						section.render()
					)
				)
			)
		);
	}

	function ReleaseContentEditorSlot() {
		const hostRef = useRef( null );
		useEffect( () => {
			const source = document.getElementById(
				'mds-release-content-editor-slot-source'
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

	function ExtensionSlot( { active } ) {
		const hostRef = useRef( null );
		useEffect( () => {
			const source = document.getElementById(
				'mds-woo-buy-now-slot-source'
			);
			const host = hostRef.current;
			if ( ! source || ! host ) {
				return;
			}
			if ( active && source.childNodes.length ) {
				while ( source.firstChild ) {
					host.appendChild( source.firstChild );
				}
			}
			return () => {
				if ( host && source ) {
					while ( host.firstChild ) {
						source.appendChild( host.firstChild );
					}
				}
			};
		}, [ active ] );
		return el( 'span', { ref: hostRef, className: 'mds-woo-slot-host' } );
	}

	function streamingLinkIssue( row, existing ) {
		if ( ! row || typeof row !== 'object' ) {
			return 'invalid';
		}
		const provider = String( row.provider || '' ).toLowerCase().replace( /[\s_-]+/g, '' );
		const url = String( row.url || '' ).trim().toLowerCase();
		if ( ! provider ) {
			return 'invalid';
		}
		try {
			const parsed = new URL( url );
			if ( ! [ 'http:', 'https:' ].includes( parsed.protocol ) || ! parsed.hostname ) {
				return 'invalid';
			}
		} catch ( error ) {
			return 'invalid';
		}
		if ( existing.some( ( item ) => String( item.url || '' ).trim().toLowerCase() === url ) ) {
			return 'existing-url';
		}
		// Older records use compact provider IDs such as "applemusic".
		if ( existing.some( ( item ) => String( item.provider || '' ).toLowerCase().replace( /[\s_-]+/g, '' ) === provider ) ) {
			return 'existing-platform';
		}
		return '';
	}

	function ReleaseWorkspace() {
		const [ upcEan, setUpcEan ] = useState( data.upcEan || '' );
		const upcEanRef = useRef( upcEan );
		function setUpcEanDraft( value ) {
			upcEanRef.current = value;
			setUpcEan( value );
		}
		function applyReservedUpc( value ) {
			if (
				! Number.isSafeInteger( Number( data.postId ) ) ||
				Number( data.postId ) < 1 ||
				String( upcEanRef.current || '' ) !== '' ||
				typeof value !== 'string' ||
				! /^\d{12,13}$/.test( value )
			) {
				return false;
			}
			setUpcEanDraft( value );
			return true;
		}
		const [ releaseType, setReleaseType ] = useState(
			String( data.releaseType || '' )
		);
		const [ artistId, setArtistId ] = useState( data.artistId || '' );
		const [ artistTitle, setArtistTitle ] = useState(
			data.artistTitle || ''
		);
		const [ changingArtist, setChangingArtist ] = useState( false );
		const [ artistOptions, setArtistOptions ] = useState( () =>
			data.artistId && data.artistTitle
				? [ { value: data.artistId, label: data.artistTitle } ]
				: []
		);
		const [ recordLabel, setRecordLabel ] = useState(
			data.recordLabel || ''
		);
		const [ labelOptions, setLabelOptions ] = useState( [] );
		const [ releaseLabelId, setReleaseLabelId ] = useState(
			String( data.releaseLabelId || '' )
		);
		const [ distributor, setDistributor ] = useState(
			data.distributor || ''
		);
		const [ tags, setTags ] = useState(
			Array.isArray( data.tags ) ? data.tags : []
		);
		const [ streamingLinks, setStreamingLinks ] = useState(
			Array.isArray( data.streamingLinks ) ? data.streamingLinks : []
		);
		const [ audioPreviewUrl, setAudioPreviewUrl ] = useState(
			data.audioPreviewUrl || ''
		);
		const [ buyNowLinks, setBuyNowLinks ] = useState( () => {
			const list =
				Array.isArray( data.buyNowLinks ) && data.buyNowLinks.length
					? data.buyNowLinks
					: [ { format: '', store: '', url: '', primary: true } ];
			return list;
		} );
		const [ buyNowMode, setBuyNowMode ] = useState( data.buyNowMode || '' );
		const [ routingMode, setRoutingMode ] = useState(
			data.routingMode || 'inherit'
		);
		const [ routingUrl, setRoutingUrl ] = useState( data.routingUrl || '' );
		const previewFieldsRef = useRef( {
			artistId,
			audioPreviewUrl,
			buyNowLinks,
			buyNowMode,
			distributor,
			recordLabel,
			releaseType,
			routingMode,
			routingUrl,
			streamingLinks,
			upcEan,
		} );
		previewFieldsRef.current = {
			artistId,
			audioPreviewUrl,
			buyNowLinks,
			buyNowMode,
			distributor,
			recordLabel,
			releaseType,
			routingMode,
			routingUrl,
			streamingLinks,
			upcEan,
		};
		const initCopy = data.copyrightMeta || {};
		const [ copyrightMeta, setCopyrightMeta ] = useState( {
			p_line: initCopy.p_line || initCopy.suggested_p_line || '',
			c_line: initCopy.c_line || initCopy.suggested_c_line || '',
			first_pub_country: initCopy.first_pub_country || '',
			language: initCopy.language || 'eng',
		} );
		const [ externalIds, setExternalIds ] = useState(
			data.externalIds && typeof data.externalIds === 'object'
				? Object.assign( {}, data.externalIds )
				: {}
		);

		const REGISTRY_ID_FIELDS = [
			{
				key: 'musicbrainz',
				label: 'MusicBrainz Release ID',
				placeholder: 'UUID (e.g. a1b2c3...)',
			},
			{
				key: 'spotify',
				label: 'Spotify Album ID',
				placeholder: '22-char Spotify ID',
			},
			{
				key: 'apple_music',
				label: 'Apple Music / iTunes ID',
				placeholder: 'Numeric album ID',
			},
			{
				key: 'discogs',
				label: 'Discogs Release ID',
				placeholder: 'Numeric release ID',
			},
			{
				key: 'bandcamp',
				label: 'Bandcamp Album URL',
				placeholder: 'https://artist.bandcamp.com/album/...',
			},
			{
				key: 'deezer',
				label: 'Deezer Album ID',
				placeholder: 'Numeric album ID',
			},
			{
				key: 'wikidata',
				label: 'Wikidata ID (QID)',
				placeholder: 'Q123456',
			},
			{
				key: 'amazon_music',
				label: 'Amazon Music Album ID',
				placeholder: 'ASIN (e.g. B0...)',
			},
			{
				key: 'youtube_music',
				label: 'YouTube Music Album ID',
				placeholder: 'MPREb_... or OLAK5uy_...',
			},
			{
				key: 'tidal',
				label: 'TIDAL Album ID',
				placeholder: 'Numeric album ID',
			},
		];

		// Live Preview Modal state
		const [ previewOpen, setPreviewOpen ] = useState( false );
		const [ previewLoading, setPreviewLoading ] = useState( false );
		const [ previewError, setPreviewError ] = useState( '' );
		const [ previewRes, setPreviewRes ] = useState( null );
		const [ previewTick, setPreviewTick ] = useState( 0 );
		const [ viewport, setViewport ] = useState( 'desktop' );
		const requestedTab = new URLSearchParams(
			( window.location && window.location.search ) || ''
		).get( 'mds_rs_tab' );
		const initialTab = [ 'about', 'streaming', 'commerce' ].includes(
			requestedTab
		)
			? requestedTab
			: data.defaultTab || 'about';
		const [ activeTab, setActiveTab ] = useState( initialTab );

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

		const searchTimerRef = useRef( null );
		const searchControllerRef = useRef( null );
		const audioUploaderRef = useRef( null );

		// Bridge for companion plugins (e.g. MDS Audio Providers "Use Bandcamp URL") to add a Buy Now row into React state.
		useEffect( () => {
			function handleAddBuyNowLink( event ) {
				const detail = event && event.detail ? event.detail : null;
				if ( ! detail || ! detail.url ) {
					return;
				}
				const targetUrl = String( detail.url ).trim();
				if ( ! targetUrl ) {
					return;
				}
				event.preventDefault();
				setBuyNowLinks( ( prev ) => {
					const exists = prev.some(
						( row ) =>
							String( row.url || '' )
								.trim()
								.toLowerCase() === targetUrl.toLowerCase()
					);
					if ( exists ) {
						speak(
							detail.existsMessage ||
								__(
									'This URL is already listed in Buy Now.',
									'mds-release-studio'
								),
							'polite'
						);
						return prev;
					}
					const nextRow = {
						format: String( detail.format || '' ),
						store: String( detail.store || '' ),
						url: targetUrl,
						primary:
							prev.length === 0 ||
							( prev.length === 1 &&
								! prev[ 0 ].url &&
								! prev[ 0 ].format &&
								! prev[ 0 ].store ),
					};
					speak(
						detail.addedMessage ||
							__(
								'Added URL to Buy Now formats.',
								'mds-release-studio'
							),
						'polite'
					);
					if (
						prev.length === 1 &&
						! prev[ 0 ].url &&
						! prev[ 0 ].format &&
						! prev[ 0 ].store
					) {
						return [ nextRow ];
					}
					return [ ...prev, nextRow ];
				} );
			}
			window.addEventListener(
				'mds-rs:add-buy-now-link',
				handleAddBuyNowLink
			);
			return () =>
				window.removeEventListener(
					'mds-rs:add-buy-now-link',
					handleAddBuyNowLink
				);
		}, [] );

		// Expose live React editor state for companion plugins (e.g. MDS Metadata auto-diff).
		useEffect( () => {
			window.mdsRsGetReleaseEditorState = () => ( {
				postId: data.postId,
				upcEan,
				releaseType,
				releaseTypes: Array.isArray( data.releaseTypes )
					? data.releaseTypes
					: [],
				artistId,
				artistTitle,
				recordLabel,
				distributor,
				streamingLinks,
				providers: Array.isArray( data.providers )
					? data.providers
					: [],
				copyrightMeta,
				externalIds,
			} );
			return () => {
				if ( window.mdsRsGetReleaseEditorState ) {
					delete window.mdsRsGetReleaseEditorState;
				}
			};
		}, [
			upcEan,
			releaseType,
			artistId,
			artistTitle,
			recordLabel,
			distributor,
			streamingLinks,
			copyrightMeta,
			externalIds,
		] );

		// Bridge for companion plugins (e.g. MDS Metadata) to apply researched metadata into React state.
		useEffect( () => {
			function handleApplyMetadata( event ) {
				const detail = event && event.detail ? event.detail : null;
				if ( ! detail || typeof detail !== 'object' ) {
					return;
				}
				if ( typeof detail.upc_ean === 'string' ) {
					setUpcEanDraft( detail.upc_ean );
				}
				if (
					typeof detail.release_type === 'string' ||
					typeof detail.release_type === 'number'
				) {
					setReleaseType( String( detail.release_type ) );
				} else if (
					typeof detail.release_type_name === 'string' &&
					detail.release_type_name.trim()
				) {
					const targetName = detail.release_type_name
						.trim()
						.toLowerCase();
					const match = ( data.releaseTypes || [] ).find(
						( t ) =>
							String( t.name || '' )
								.trim()
								.toLowerCase() === targetName
					);
					if ( match ) {
						setReleaseType( String( match.id ) );
					}
				}
				if ( typeof detail.record_label === 'string' ) {
					setRecordLabel( detail.record_label );
				}
				if ( typeof detail.distributor === 'string' ) {
					setDistributor( detail.distributor );
				}
				if (
					typeof detail.audio_preview_url === 'string' &&
					typeof setAudioPreviewUrl === 'function'
				) {
					setAudioPreviewUrl( detail.audio_preview_url );
				}
				if (
					detail.external_ids &&
					typeof detail.external_ids === 'object'
				) {
					setExternalIds( ( prev ) =>
						Object.assign( {}, prev, detail.external_ids )
					);
				}
				if (
					Array.isArray( detail.streaming_links ) &&
					detail.streaming_links.length > 0
				) {
					setStreamingLinks( ( prev ) => {
						const next = prev.slice();
						const existingUrls = new Set(
							next
								.map( ( row ) =>
									String( row.url || '' )
										.trim()
										.toLowerCase()
								)
								.filter( Boolean )
						);
						detail.streaming_links.forEach( ( incoming ) => {
							if ( ! incoming || ! incoming.url ) {
								return;
							}
							const cleanUrl = String( incoming.url ).trim();
							if (
								! cleanUrl ||
								existingUrls.has( cleanUrl.toLowerCase() )
							) {
								return;
							}
							const cleanProvider = String(
								incoming.provider || ''
							).trim();
							existingUrls.add( cleanUrl.toLowerCase() );
							next.push( {
								provider: cleanProvider,
								url: cleanUrl,
							} );
						} );
						return next;
					} );
				}
				if ( detail.announce ) {
					speak( String( detail.announce ), 'polite' );
				}
			}
			window.addEventListener(
				'mds-rs:apply-release-metadata',
				handleApplyMetadata
			);
			return () =>
				window.removeEventListener(
					'mds-rs:apply-release-metadata',
					handleApplyMetadata
				);
		}, [] );

		// Notify companion plugins once the UPC actions host is mounted.
		useEffect( () => {
			window.dispatchEvent(
				new CustomEvent( 'mds-rs:release-editor-ready', {
					detail: { postId: data.postId },
				} )
			);
		}, [] );

		// Inject "Live Release Preview" button and extensible "Release Tools ▾" dropdown next to "Add New Release".
		useEffect( () => {
			const existing = document.getElementById(
				'mds-header-live-preview-btn'
			);
			if ( existing ) {
				existing.remove();
			}
			const existingTools = document.getElementById(
				'mds-header-release-tools-wrap'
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
			const btn = document.createElement( 'button' );
			btn.type = 'button';
			btn.id = 'mds-header-live-preview-btn';
			btn.className = 'page-title-action mds-header-preview-action';
			btn.textContent = __(
				'Live Release Preview',
				'mds-release-studio'
			);
			btn.addEventListener( 'click', ( e ) => {
				e.preventDefault();
				setPreviewOpen( true );
			} );
			addNewBtn.insertAdjacentElement( 'afterend', btn );

			const toolsWrap = document.createElement( 'span' );
			toolsWrap.id = 'mds-header-release-tools-wrap';
			toolsWrap.className = 'mds-header-tools-wrap';
			toolsWrap.hidden = true;

			const toolsBtn = document.createElement( 'button' );
			toolsBtn.type = 'button';
			toolsBtn.className = 'page-title-action mds-header-tools-btn';
			toolsBtn.setAttribute( 'aria-haspopup', 'menu' );
			toolsBtn.setAttribute( 'aria-expanded', 'false' );
			toolsBtn.textContent = __(
				'Release Tools ▾',
				'mds-release-studio'
			);

			const menu = document.createElement( 'div' );
			menu.className = 'mds-header-tools-menu';
			menu.setAttribute( 'role', 'menu' );
			menu.hidden = true;

			toolsWrap.appendChild( toolsBtn );
			toolsWrap.appendChild( menu );
			btn.insertAdjacentElement( 'afterend', toolsWrap );

			function closeMenu() {
				menu.hidden = true;
				toolsBtn.setAttribute( 'aria-expanded', 'false' );
			}

			function renderMenu() {
				const items = window.mdsRsReleaseTools.getAll();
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
				'mds-rs:release-tools-changed',
				renderMenu
			);
			renderMenu();

			return () => {
				document.removeEventListener( 'click', onDocClick );
				document.removeEventListener( 'keydown', onKeyDown );
				window.removeEventListener(
					'mds-rs:release-tools-changed',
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

		// Fetch server-rendered live preview whenever the modal opens.
		useEffect( () => {
			if ( ! previewOpen ) {
				return;
			}
			const controller = new AbortController();
			setPreviewLoading( true );
			setPreviewError( '' );
			setPreviewRes( null );
			speak(
				__( 'Rendering live release preview…', 'mds-release-studio' ),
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
					url: `${ data.restBase }releases/${ postId }/preview`,
					method: 'POST',
					data: {
						title,
						content,
						thumbnail_id: thumbnailId,
						upc_ean: previewFieldsRef.current.upcEan,
						release_type:
							parseInt(
								previewFieldsRef.current.releaseType,
								10
							) || 0,
						artist_id: previewFieldsRef.current.artistId,
						record_label: previewFieldsRef.current.recordLabel,
						distributor: previewFieldsRef.current.distributor,
						audio_preview_url:
							previewFieldsRef.current.audioPreviewUrl,
						buy_now_mode: previewFieldsRef.current.buyNowMode,
						release_routing_mode:
							previewFieldsRef.current.routingMode,
						release_routing_url:
							previewFieldsRef.current.routingUrl,
						streaming_links:
							previewFieldsRef.current.streamingLinks.filter(
								( r ) => r.provider && r.url
							),
						buy_now_links:
							previewFieldsRef.current.buyNowLinks.filter(
								( r ) => r.url
							),
					},
					signal: controller.signal,
				} )
				.then( ( res ) => {
					setPreviewRes( res );
					setPreviewLoading( false );
					speak(
						__(
							'Live Release Preview loaded.',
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

		useEffect(
			() => () => {
				window.clearTimeout( searchTimerRef.current );
				if ( searchControllerRef.current ) {
					searchControllerRef.current.abort();
				}
			},
			[]
		);

		function handleArtistFilter( inputValue ) {
			window.clearTimeout( searchTimerRef.current );
			if ( searchControllerRef.current ) {
				searchControllerRef.current.abort();
			}
			const term = String( inputValue || '' ).trim();
			if ( term.length < 2 ) {
				return;
			}
			searchTimerRef.current = window.setTimeout( () => {
				const controller = new AbortController();
				searchControllerRef.current = controller;
				const url = new URL(
					`${ data.restBase }artists`,
					window.location.origin
				);
				url.searchParams.set( 'search', term );
				url.searchParams.set( 'page', '1' );
				window.wp
					.apiFetch( {
						url: url.toString(),
						signal: controller.signal,
						mdsTransport: {
							resource: 'release-studio-artist-search',
							latestWins: true,
						},
					} )
					.catch( ( error ) => {
						if ( controller.signal.aborted ) {
							throw error;
						}
						return { items: [] };
					} )
					.then( ( payload ) => {
						if ( controller.signal.aborted ) {
							return;
						}
						const opts = ( payload.items || [] ).map(
							( item ) => ( {
								value: item.uuid,
								label: item.title,
							} )
						);
						if (
							artistId &&
							artistTitle &&
							! opts.some( ( o ) => o.value === artistId )
						) {
							opts.unshift( {
								value: artistId,
								label: artistTitle,
							} );
						}
						setArtistOptions( opts );
					} )
					.catch( () => {} );
			}, 250 );
		}

		function openAudioUploader() {
			if ( ! window.wp || ! window.wp.media ) {
				return;
			}
			if ( audioUploaderRef.current ) {
				audioUploaderRef.current.open();
				return;
			}
			audioUploaderRef.current = window.wp.media( {
				title: __( 'Choose Audio Preview', 'mds-release-studio' ),
				library: { type: 'audio' },
				multiple: false,
			} );
			audioUploaderRef.current.on( 'select', () => {
				const att = audioUploaderRef.current
					.state()
					.get( 'selection' )
					.first()
					.toJSON();
				if ( att && att.url ) {
					setAudioPreviewUrl( att.url );
					speak(
						__( 'Audio preview selected.', 'mds-release-studio' ),
						'polite'
					);
				}
			} );
			audioUploaderRef.current.open();
		}

		// UPC digit badge
		const upcDigits = String( upcEan || '' ).replace( /\D+/g, '' );
		let upcBadge = '';
		let upcBadgeClass = 'mds-upc-badge';
		if ( upcDigits.length === 12 ) {
			upcBadge = __( '12 digits (UPC-A)', 'mds-release-studio' );
			upcBadgeClass += ' is-valid';
		} else if ( upcDigits.length === 13 ) {
			upcBadge = __( '13 digits (EAN-13)', 'mds-release-studio' );
			upcBadgeClass += ' is-valid';
		} else if ( upcDigits.length > 0 ) {
			upcBadge = sprintf(
				/* translators: %d: Dynamic value. */
				__( '%d digits', 'mds-release-studio' ),
				upcDigits.length
			);
			upcBadgeClass += ' is-warn';
		}

		const primaryIndex = Math.max(
			0,
			buyNowLinks.findIndex( ( r ) => r.primary )
		);
		const primaryBuyNowUrl =
			( buyNowLinks[ primaryIndex ] &&
				buyNowLinks[ primaryIndex ].url ) ||
			( buyNowLinks[ 0 ] && buyNowLinks[ 0 ].url ) ||
			'';

		function resolvedRoutingText() {
			if ( routingMode === 'fallback' ) {
				return __( 'Release Fallback Page', 'mds-release-studio' );
			}
			if ( routingMode === 'custom_url' ) {
				return routingUrl
					? sprintf(
							/* translators: %s: Dynamic value. */
							__( 'Custom URL (%s)', 'mds-release-studio' ),
							routingUrl
					  )
					: __(
							'Custom URL (enter a URL above)',
							'mds-release-studio'
					  );
			}
			if ( routingMode === 'buy_now' ) {
				return primaryBuyNowUrl
					? sprintf(
							/* translators: %s: Dynamic value. */
							__(
								'Primary Buy Now URL (%s)',
								'mds-release-studio'
							),
							primaryBuyNowUrl
					  )
					: __(
							'Release Fallback Page (no Buy Now URL configured)',
							'mds-release-studio'
					  );
			}
			if ( routingMode === 'artist_website' ) {
				return data.artistHomepage
					? sprintf(
							/* translators: %s: Dynamic value. */
							__( 'Artist Website (%s)', 'mds-release-studio' ),
							data.artistHomepage
					  )
					: __(
							'Release Fallback Page (Artist has no website configured)',
							'mds-release-studio'
					  );
			}
			if ( routingMode === 'inherit' ) {
				return (
					data.routingPreviewLabel ||
					__( 'Inherit Artist Policy', 'mds-release-studio' )
				);
			}
			const found = ( data.routingModes || [] ).find(
				( m ) => m.value === routingMode
			);
			return found ? found.label : routingMode;
		}

		const releaseTypeOptions = [
			{
				value: '',
				label: __( 'Select a release type', 'mds-release-studio' ),
			},
			...( data.releaseTypes || [] ).map( ( t ) => ( {
				value: String( t.id ),
				label: t.name,
			} ) ),
		];

		const providerOptions = [
			{ value: '', label: __( 'Select Provider', 'mds-release-studio' ) },
			...( data.providers || [] ).map( ( p ) => ( {
				value: p,
				label: p,
			} ) ),
		];

		const mediaFormatOptions = [
			{
				value: '',
				label: __( '— Media Format —', 'mds-release-studio' ),
			},
			...( data.mediaFormats || [] ).map( ( m ) => ( {
				value: m.slug,
				label: m.name,
			} ) ),
		];

		const tabs = [
			{
				name: 'about',
				title: __( 'About Release', 'mds-release-studio' ),
			},
			{
				name: 'streaming',
				title: __( 'Streaming & Audio', 'mds-release-studio' ),
			},
			{
				name: 'commerce',
				title: __( 'Store & Buy Links', 'mds-release-studio' ),
			},
		];

		function copyrightSections() {
			return [
				{
					id: 'legal-notices',
					title: __( 'Rights & Ownership', 'mds-release-studio' ),
					span: 'full',
					render: () =>
						el(
							'div',
							{
								className:
									'mds-editor-grid mds-editor-grid--2col',
							},
							el( TextControl, {
								...fieldLabelProps(
									__(
										'℗ Master Recording Notice',
										'mds-release-studio'
									),
									__(
										'Year and owner of the recorded audio master, for example ℗ 2026 My Company.',
										'mds-release-studio'
									)
								),
								value: copyrightMeta.p_line || '',
								placeholder:
									initCopy.suggested_p_line ||
									'℗ 2026 My Company',
								onChange: ( val ) =>
									setCopyrightMeta( {
										...copyrightMeta,
										p_line: val,
									} ),
								__next40pxDefaultSize: true,
								__nextHasNoMarginBottom: true,
							} ),
							el( TextControl, {
								...fieldLabelProps(
									__(
										'© Composition & Artwork Notice',
										'mds-release-studio'
									),
									__(
										'Year and owner of the song, lyrics, and artwork, for example © 2026 My Company.',
										'mds-release-studio'
									)
								),
								value: copyrightMeta.c_line || '',
								placeholder:
									initCopy.suggested_c_line ||
									'© 2026 My Company',
								onChange: ( val ) =>
									setCopyrightMeta( {
										...copyrightMeta,
										c_line: val,
									} ),
								__next40pxDefaultSize: true,
								__nextHasNoMarginBottom: true,
							} ),
							el( TextControl, {
								...fieldLabelProps(
									__(
										'Territory of First Publication (ISO 2-letter)',
										'mds-release-studio'
									),
									__(
										'Optional two-letter ISO country code, such as US, GB, or CA.',
										'mds-release-studio'
									)
								),
								value: copyrightMeta.first_pub_country || '',
								placeholder: 'US',
								onChange: ( val ) =>
									setCopyrightMeta( {
										...copyrightMeta,
										first_pub_country: val
											.toUpperCase()
											.slice( 0, 2 ),
									} ),
								__next40pxDefaultSize: true,
								__nextHasNoMarginBottom: true,
							} ),
							el( TextControl, {
								...fieldLabelProps(
									__(
										'Metadata Language (ISO 639–2)',
										'mds-release-studio'
									),
									__(
										'Three-letter language code used in DDEX and CWR feeds; English defaults to eng.',
										'mds-release-studio'
									)
								),
								value: copyrightMeta.language || 'eng',
								placeholder: 'eng',
								onChange: ( val ) =>
									setCopyrightMeta( {
										...copyrightMeta,
										language: val
											.toLowerCase()
											.slice( 0, 3 ),
									} ),
								__next40pxDefaultSize: true,
								__nextHasNoMarginBottom: true,
							} ),
							EditorSlot &&
								el( EditorSlot, {
									core: 'release-studio',
									slot: 'release.rights-ownership',
									postType: 'release',
									context: 'edit',
									renderContext: { postId: data.postId },
									className: 'mds-editor-field--full',
								} )
						),
				},
			];
		}

		function industryCodeSections() {
			const hasCatalogLookup = Boolean( window.mdsCrCptModal );
			const linkedCount = REGISTRY_ID_FIELDS.filter(
				( f ) =>
					externalIds[ f.key ] &&
					String( externalIds[ f.key ] ).trim() !== ''
			).length;
			const missingLabels = REGISTRY_ID_FIELDS.filter(
				( f ) =>
					! externalIds[ f.key ] ||
					String( externalIds[ f.key ] ).trim() === ''
			).map( ( f ) =>
				f.label.replace( / (Release|Album|ID|URL).*/i, '' )
			);
			return [
				{
					id: 'platfors-registry-ids',
					title: __( 'Industry Codes', 'mds-release-studio' ),
					span: 'full',
					render: () =>
						el(
							Fragment,
							null,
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
									'div',
									null,
									el(
										'strong',
										{ style: { fontSize: '13px' } },
										`${ linkedCount } / ${
											REGISTRY_ID_FIELDS.length
										} ${ __(
											'Linked',
											'mds-release-studio'
										) }`
									),
									missingLabels.length > 0 &&
										el(
											'span',
											{
												style: {
													marginLeft: '10px',
													fontSize: '12px',
													color: '#646970',
												},
											},
											__(
												'Missing:',
												'mds-release-studio'
											) + missingLabels.join( ', ' )
										)
								),
								hasCatalogLookup &&
									el(
										Button,
										{
											variant: 'primary',
											onClick: () =>
												window.dispatchEvent(
													new CustomEvent(
														'mds-cr:open-studio',
														{
															detail: {
																section:
																	'research',
															},
														}
													)
												),
										},
										__( 'Look Up', 'mds-release-studio' )
									)
							),
							el(
								'div',
								{
									className:
										'mds-editor-grid mds-editor-grid--2col',
								},
								REGISTRY_ID_FIELDS.map( ( fld ) => {
									const isMissing =
										! externalIds[ fld.key ] ||
										String(
											externalIds[ fld.key ]
										).trim() === '';
									return el( TextControl, {
										key: fld.key,
										...fieldLabelProps(
											fld.label +
												( isMissing
													? ' (Missing)'
													: '' ),
											__(
												'Enter the verified identifier or URL for this platform.',
												'mds-release-studio'
											)
										),
										placeholder: fld.placeholder,
										value: externalIds[ fld.key ] || '',
										onChange: ( val ) =>
											setExternalIds(
												Object.assign(
													{},
													externalIds,
													{ [ fld.key ]: val }
												)
											),
										__next40pxDefaultSize: true,
										__nextHasNoMarginBottom: true,
									} );
								} )
							),
							EditorSlot &&
								el( EditorSlot, {
									core: 'release-studio',
									slot: 'release.research',
									postType: 'release',
									context: 'edit',
									renderContext: { postId: data.postId },
								} )
						),
				},
			];
		}

		return el(
			Fragment,
			null,
			// Always-mounted hidden POST inputs so every tab's state is saved reliably on Publish/Update.
			el(
				'div',
				{
					className: 'mds-hidden-post-inputs',
					'aria-hidden': true,
					style: { display: 'none' },
				},
				el( 'input', {
					type: 'hidden',
					name: 'upc_ean',
					value: upcEan,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'release_type',
					value: releaseType,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'artist_id',
					value: artistId,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'record_label',
					value: recordLabel,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'release_label_id',
					value: releaseLabelId,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'distributor',
					value: distributor,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'tax_input[release_tag]',
					value: tags.join( ',' ),
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'audio_preview_url',
					value: audioPreviewUrl,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_buy_now_mode',
					value: buyNowMode,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_release_routing_mode',
					value: routingMode,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_release_routing_url',
					value: routingUrl,
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_buy_now_primary',
					value: String( primaryIndex ),
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_copyright_present',
					value: '1',
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_copyright_p_line',
					value: copyrightMeta.p_line || '',
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_copyright_c_line',
					value: copyrightMeta.c_line || '',
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_copyright_first_pub_country',
					value: copyrightMeta.first_pub_country || '',
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_copyright_language',
					value: copyrightMeta.language || 'eng',
				} ),
				el( 'input', {
					type: 'hidden',
					name: 'mds_ext_ids_present',
					value: '1',
				} ),
				REGISTRY_ID_FIELDS.map( ( fld ) =>
					el( 'input', {
						key: `h-ext-${ fld.key }`,
						type: 'hidden',
						name: `mds_ext_id[${ fld.key }]`,
						value: externalIds[ fld.key ] || '',
					} )
				),
				streamingLinks.map( ( row, idx ) =>
					el(
						Fragment,
						{ key: `h-stream-${ idx }` },
						el( 'input', {
							type: 'hidden',
							name: 'mds_streaming_provider[]',
							value: row.provider || '',
						} ),
						el( 'input', {
							type: 'hidden',
							name: 'mds_streaming_url[]',
							value: row.url || '',
						} )
					)
				),
				buyNowLinks.map( ( row, idx ) =>
					el(
						Fragment,
						{ key: `h-buy-${ idx }` },
						el( 'input', {
							type: 'hidden',
							name: 'mds_buy_now_format[]',
							value: row.format || '',
						} ),
						el( 'input', {
							type: 'hidden',
							name: 'mds_buy_now_store[]',
							value: row.store || '',
						} ),
						el( 'input', {
							type: 'hidden',
							name: 'mds_buy_now_url[]',
							value: row.url || '',
						} )
					)
				)
			),

			EditorSlot &&
				el( EditorSlot, {
					core: 'release-studio',
					slot: 'release.context-actions',
					postType: 'release',
					context: 'edit',
					renderContext: { postId: data.postId },
				} ),

			EditorSlot &&
				el( EditorSlot, {
					core: 'release-studio',
					slot: 'release.readiness',
					postType: 'release',
					context: 'edit',
					renderContext: { postId: data.postId },
				} ),

			EditorSlot &&
				el( EditorSlot, {
					core: 'release-studio',
					slot: 'release.tracklist',
					postType: 'release',
					context: 'edit',
					renderContext: { postId: data.postId },
				} ),

			EditorSlot &&
				! artworkTarget &&
				el( EditorSlot, {
					core: 'release-studio',
					slot: 'release.artwork',
					postType: 'release',
					context: 'edit',
					renderContext: { postId: data.postId },
				} ),

			el(
				EditorTabs || TabPanel,
				{
					className: 'mds-release-tabs',
					core: EditorTabs ? 'release-studio' : undefined,
					postType: EditorTabs ? 'release' : undefined,
					coreTabs: EditorTabs ? tabs : undefined,
					renderContext: EditorTabs
						? { postId: data.postId, activeTab, setActiveTab }
						: undefined,
					activeClass: 'is-active',
					initialTabName: initialTab,
					onSelect: ( tabName ) => setActiveTab( tabName ),
					tabs: EditorTabs ? undefined : tabs,
				},
				( tab ) => {
					if ( tab.name === 'about' ) {
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							data.formatConflict &&
								el(
									Notice,
									{ status: 'warning', isDismissible: false },
									__(
										'The existing release type conflicts with legacy data. Select the correct Release Type below to resolve it.',
										'mds-release-studio'
									)
								),
							el( EditorSettingsDeck, {
								screenId: 'release-about',
								columns: 2,
								sections: [
									{
										id: 'release-description',
										title: __(
											'Release Description',
											'mds-release-studio'
										),
										span: 'full',
										render: () =>
											el( ReleaseContentEditorSlot ),
									},
									{
										id: 'release-identity',
										title: __(
											'Release Identity',
											'mds-release-studio'
										),
										render: () =>
											el(
												'div',
												{
													className:
														'mds-editor-grid mds-editor-grid--2col',
												},
												el(
													'div',
													{
														className:
															'mds-editor-field mds-editor-field--full',
													},
													el(
														'div',
														{
															className:
																'mds-upc-header',
														},
														el( TextControl, {
															...fieldLabelProps(
																__(
																	'Barcode (UPC / EAN) *',
																	'mds-release-studio'
																),
																__(
																	'Use the release barcode that uniquely identifies this UPC or EAN.',
																	'mds-release-studio'
																)
															),
															help: __(
																'Unique 12-digit UPC or 13-digit EAN. Leading zeroes are preserved automatically.',
																'mds-release-studio'
															),
															value: upcEan,
															onChange: setUpcEanDraft,
															__next40pxDefaultSize: true,
															__nextHasNoMarginBottom: true,
														} ),
														EditorSlot &&
															el( EditorSlot, {
																core: 'release-studio',
																slot: 'release.identifiers',
																postType: 'release',
																context: 'edit',
																renderContext: {
																	postId: data.postId,
																	upc: upcEan,
																	applyReservedUpc,
																},
															} ),
														el(
															'div',
															{
																className:
																	'mds-upc-header__meta',
															},
															upcBadge &&
																el(
																	'span',
																	{
																		className:
																			upcBadgeClass,
																		'aria-live':
																			'polite',
																	},
																	upcBadge
																),
															el( 'div', {
																id: 'mds-rs-upc-actions-host',
																className:
																	'mds-upc-actions-host',
															} ),
															Slot &&
																el( Slot, {
																	name: UPC_ACTIONS_SLOT,
																	fillProps: {
																		postId: data.postId,
																		upcEan,
																		artistTitle,
																		releaseType,
																		recordLabel,
																		distributor,
																		streamingLinks,
																	},
																} )
														)
													)
												),
												el( SelectControl, {
													...fieldLabelProps(
														__(
															'Release Type *',
															'mds-release-studio'
														),
														__(
															'Primary classification for this UPC: Single, EP, Album, or Digital.',
															'mds-release-studio'
														)
													),
													value: releaseType,
													options: releaseTypeOptions,
													disabled:
														! data.canAssignTypes,
													onChange: setReleaseType,
													__next40pxDefaultSize: true,
													__nextHasNoMarginBottom: true,
												} )
											),
									},
									{
										id: 'primary-artist',
										title: __(
											'Primary Artist',
											'mds-release-studio'
										),
										render: () =>
											artistId &&
											artistTitle &&
											! changingArtist
												? el(
														'div',
														{
															className:
																'mds-artist-selected-card',
														},
														el(
															'div',
															{
																className:
																	'mds-artist-selected-card__info',
															},
															el(
																'span',
																{
																	className:
																		'mds-artist-selected-card__label',
																},
																__(
																	'Primary Artist',
																	'mds-release-studio'
																)
															),
															el(
																'strong',
																{
																	className:
																		'mds-artist-selected-card__name',
																},
																artistTitle
															)
														),
														el(
															'div',
															{
																className:
																	'mds-artist-selected-card__actions',
															},
															data.artistEditUrl &&
																el(
																	'a',
																	{
																		className:
																			'button button-small',
																		href: data.artistEditUrl,
																	},
																	__(
																		'Edit Artist',
																		'mds-release-studio'
																	)
																),
															el(
																Button,
																{
																	variant:
																		'secondary',
																	size: 'small',
																	onClick:
																		() =>
																			setChangingArtist(
																				true
																			),
																},
																__(
																	'Change Artist',
																	'mds-release-studio'
																)
															),
															el(
																Button,
																{
																	variant:
																		'link',
																	isDestructive: true,
																	size: 'small',
																	onClick:
																		() => {
																			setArtistId(
																				''
																			);
																			setArtistTitle(
																				''
																			);
																			setChangingArtist(
																				false
																			);
																			speak(
																				__(
																					'Primary artist cleared.',
																					'mds-release-studio'
																				),
																				'polite'
																			);
																		},
																},
																__(
																	'Remove',
																	'mds-release-studio'
																)
															)
														)
												  )
												: el( ComboboxControl, {
														...fieldLabelProps(
															__(
																'Primary Artist',
																'mds-release-studio'
															),
															__(
																'Connect this release to its canonical Artist profile.',
																'mds-release-studio'
															)
														),
														help: __(
															'Type at least 2 characters to search published Artist profiles.',
															'mds-release-studio'
														),
														value: artistId,
														options: artistOptions,
														onFilterValueChange:
															handleArtistFilter,
														onChange: ( val ) => {
															const nextId =
																val || '';
															setArtistId(
																nextId
															);
															const match =
																artistOptions.find(
																	( o ) =>
																		o.value ===
																		nextId
																);
															setArtistTitle(
																match
																	? match.label
																	: ''
															);
															if ( match ) {
																setChangingArtist(
																	false
																);
																speak(
																	sprintf(
																		/* translators: %s: Dynamic value. */
																		__(
																			'Selected artist: %s',
																			'mds-release-studio'
																		),
																		match.label
																	),
																	'polite'
																);
															}
														},
														__next40pxDefaultSize: true,
														__nextHasNoMarginBottom: true,
												  } ),
									},
									{
										id: 'label-distribution',
										title: __(
											'Label & Distribution',
											'mds-release-studio'
										),
										span: 'full',
										render: () =>
											el(
												'div',
												{
													className:
														'mds-editor-grid mds-editor-grid--2col',
												},
												el( SelectControl, {
													...fieldLabelProps(
														__(
															'Record Label',
															'mds-release-studio'
														),
														__(
															'The label or imprint that owns this release. This historical relationship does not change when an Artist moves Labels.',
															'mds-release-studio'
														)
													),
													value: releaseLabelId,
													options: [
														{
															label: __(
																'No Label selected',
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
													onChange: ( value ) => {
														setReleaseLabelId(
															value
														);
														const match =
															labelOptions.find(
																( label ) =>
																	String(
																		label.id
																	) ===
																	String(
																		value
																	)
															);
														setRecordLabel(
															match
																? match.name
																: ''
														);
													},
													__next40pxDefaultSize: true,
													__nextHasNoMarginBottom: true,
												} ),
												el( TextControl, {
													...fieldLabelProps(
														__(
															'Distributor',
															'mds-release-studio'
														),
														__(
															'The service or company distributing this release to stores and DSPs.',
															'mds-release-studio'
														)
													),
													placeholder: __(
														'e.g. DistroKid, CD Baby, TuneCore',
														'mds-release-studio'
													),
													value: distributor,
													onChange: setDistributor,
													__next40pxDefaultSize: true,
													__nextHasNoMarginBottom: true,
												} )
											),
									},
									{
										id: 'release-tags',
										title: __(
											'Release Tags',
											'mds-release-studio'
										),
										span: 'full',
										render: () =>
											el( FormTokenField, {
												...fieldLabelProps(
													__(
														'Release Tags',
														'mds-release-studio'
													),
													__(
														'Optional catalog tags used for grouping and discovery.',
														'mds-release-studio'
													)
												),
												value: tags,
												suggestions:
													data.tagSuggestions || [],
												onChange: ( next ) =>
													setTags( next ),
												__next40pxDefaultSize: true,
												__nextHasNoMarginBottom: true,
											} ),
									},
									...copyrightSections(),
									...industryCodeSections(),
								],
							} )
						);
					}

					if ( tab.name === 'streaming' ) {
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							el( EditorSettingsDeck, {
								screenId: 'release-streaming',
								columns: 2,
								sections: [
									{
										id: 'streaming-platforms',
										title: __(
											'Streaming Platforms',
											'mds-release-studio'
										),
										span: 'full',
										render: () =>
											el(
												Fragment,
												null,
												streamingLinks.length === 0 &&
													el(
														'p',
														{
															className:
																'description',
														},
														__(
															'No streaming links added yet. Click "+ Add Streaming Link" to link Spotify, Apple Music, YouTube, or other providers.',
															'mds-release-studio'
														)
													),
												streamingLinks.map(
													( row, idx ) => {
														const opts =
															row.provider &&
															! providerOptions.some(
																( o ) =>
																	o.value ===
																	row.provider
															)
																? [
																		...providerOptions,
																		{
																			value: row.provider,
																			label: row.provider,
																		},
																  ]
																: providerOptions;
														return el(
															'div',
															{
																key: `stream-${ idx }`,
																className:
																	'mds-react-repeater-row mds-react-repeater-row--stream',
															},
															el( SelectControl, {
																label: __(
																	'Provider',
																	'mds-release-studio'
																),
																hideLabelFromVision: true,
																'aria-label':
																	__(
																		'Provider',
																		'mds-release-studio'
																	),
																value:
																	row.provider ||
																	'',
																options: opts,
																onChange: (
																	val
																) => {
																	const next =
																		streamingLinks.slice();
																	next[
																		idx
																	] = {
																		...next[
																			idx
																		],
																		provider:
																			val,
																	};
																	setStreamingLinks(
																		next
																	);
																},
																__next40pxDefaultSize: true,
																__nextHasNoMarginBottom: true,
															} ),
															el( TextControl, {
																label: __(
																	'Streaming URL',
																	'mds-release-studio'
																),
																hideLabelFromVision: true,
																'aria-label':
																	__(
																		'Streaming URL',
																		'mds-release-studio'
																	),
																type: 'url',
																placeholder:
																	'https://...',
																value:
																	row.url ||
																	'',
																onChange: (
																	val
																) => {
																	const next =
																		streamingLinks.slice();
																	next[
																		idx
																	] = {
																		...next[
																			idx
																		],
																		url: val,
																	};
																	setStreamingLinks(
																		next
																	);
																},
																__next40pxDefaultSize: true,
																__nextHasNoMarginBottom: true,
															} ),
															row.url &&
																/^https?:\/\//i.test(
																	row.url
																) &&
																el(
																	'a',
																	{
																		className:
																			'button button-secondary mds-test-url-btn',
																		href: row.url,
																		target: '_blank',
																		rel: 'noopener noreferrer',
																		'aria-label':
																			__(
																				'Open streaming URL in a new tab',
																				'mds-release-studio'
																			),
																	},
																	el(
																		'span',
																		{
																			className:
																				'dashicons dashicons-external',
																			'aria-hidden': true,
																		}
																	)
																),
															el(
																Button,
																{
																	variant:
																		'tertiary',
																	isDestructive: true,
																	onClick:
																		() => {
																			setStreamingLinks(
																				streamingLinks.filter(
																					(
																						_,
																						i
																					) =>
																						i !==
																						idx
																				)
																			);
																			speak(
																				__(
																					'Streaming link removed.',
																					'mds-release-studio'
																				),
																				'polite'
																			);
																		},
																},
																__(
																	'Remove',
																	'mds-release-studio'
																)
															)
														);
													}
												),
												el(
													'div',
													{
														className:
															'mds-repeater-actions',
													},
													el(
														Button,
														{
															variant:
																'secondary',
															onClick: () => {
																setStreamingLinks(
																	[
																		...streamingLinks,
																		{
																			provider:
																				'',
																			url: '',
																		},
																	]
																);
																speak(
																	__(
																		'Streaming link row added.',
																		'mds-release-studio'
																	),
																	'polite'
																);
															},
														},
														__(
															'+ Add Streaming Link',
															'mds-release-studio'
														)
													)
												),
												EditorSlot &&
													el( EditorSlot, {
														core: 'release-studio',
														slot: 'release.streaming-platforms',
														postType: 'release',
														context: 'edit',
														renderContext: {
															postId: data.postId,
															upc: upcEan,
															artist: artistTitle,
															streamingLinks,
															getStreamingLinkIssue: ( row ) =>
																streamingLinkIssue( row, streamingLinks ),
															addStreamingLinks: ( links ) => {
																const next = streamingLinks.slice();
																let added = 0;
																links.forEach( ( row ) => {
																	if ( streamingLinkIssue( row, next ) ) {
																		return;
																	}
																	const provider = String( row.provider || '' ).trim();
																	const url = String( row.url || '' ).trim();
																	next.push( { provider, url } );
																	added++;
																} );
																if ( added ) {
																	setStreamingLinks( next );
																}
																return added;
															},
														},
													} )
											),
									},
									{
										id: 'local-audio-preview',
										title: __(
											'Local Audio Preview (.mp3 / .m4a)',
											'mds-release-studio'
										),
										span: 'full',
										render: () =>
											el(
												Fragment,
												null,
												el(
													'div',
													{
														className:
															'mds-audio-bar',
													},
													el(
														'div',
														{
															style: {
																flex: '1 1 auto',
															},
														},
														el( TextControl, {
															...fieldLabelProps(
																__(
																	'Audio Preview URL (.mp3)',
																	'mds-release-studio'
																),
																__(
																	'A local MP3 or M4A preview overrides automatic provider previews.',
																	'mds-release-studio'
																)
															),
															type: 'url',
															placeholder:
																'https://...',
															value: audioPreviewUrl,
															onChange:
																setAudioPreviewUrl,
															__next40pxDefaultSize: true,
															__nextHasNoMarginBottom: true,
														} )
													),
													el(
														Button,
														{
															variant:
																'secondary',
															onClick:
																openAudioUploader,
														},
														__(
															'Select Audio',
															'mds-release-studio'
														)
													),
													audioPreviewUrl &&
														el(
															Button,
															{
																variant:
																	'tertiary',
																isDestructive: true,
																onClick: () => {
																	setAudioPreviewUrl(
																		''
																	);
																	speak(
																		__(
																			'Audio preview cleared.',
																			'mds-release-studio'
																		),
																		'polite'
																	);
																},
															},
															__(
																'Clear',
																'mds-release-studio'
															)
														)
												),
												audioPreviewUrl &&
													/^https?:\/\//i.test(
														audioPreviewUrl
													) &&
													el(
														'div',
														{
															className:
																'mds-audio-player-preview',
														},
														el( 'audio', {
															controls: true,
															preload: 'none',
															src: audioPreviewUrl,
														} )
													)
											),
									},
								],
							} )
						);
					}

					// Commerce & Routing tab
					if ( tab.name === 'commerce' ) {
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							el( EditorSettingsDeck, {
								screenId: 'release-commerce',
								columns: 2,
								sections: [
									{
										id: 'purchase-formats',
										title: __(
											'Purchase Formats',
											'mds-release-studio'
										),
										span: 'full',
										render: () =>
											el(
												Fragment,
												null,
												buyNowLinks.map( ( row, idx ) =>
													el(
														'div',
														{
															key: `buy-${ idx }`,
															className: `mds-buy-now-row${
																row.primary
																	? ' is-primary'
																	: ''
															}`,
														},
														el(
															'div',
															{
																className:
																	'mds-buy-now-primary',
															},
															el( 'input', {
																type: 'radio',
																name: 'mds_react_buy_now_primary',
																'aria-label':
																	__(
																		'Primary',
																		'mds-release-studio'
																	),
																checked:
																	Boolean(
																		row.primary
																	),
																onChange:
																	() => {
																		setBuyNowLinks(
																			buyNowLinks.map(
																				(
																					item,
																					i
																				) => ( {
																					...item,
																					primary:
																						i ===
																						idx,
																				} )
																			)
																		);
																	},
															} ),
															' ',
															__(
																'Primary',
																'mds-release-studio'
															)
														),
														el( SelectControl, {
															label: __(
																'Media Format',
																'mds-release-studio'
															),
															hideLabelFromVision: true,
															'aria-label': __(
																'Media Format',
																'mds-release-studio'
															),
															value:
																row.format ||
																'',
															options:
																mediaFormatOptions,
															onChange: (
																val
															) => {
																const next =
																	buyNowLinks.slice();
																next[ idx ] = {
																	...next[
																		idx
																	],
																	format: val,
																};
																setBuyNowLinks(
																	next
																);
															},
															__next40pxDefaultSize: true,
															__nextHasNoMarginBottom: true,
														} ),
														el( TextControl, {
															label: __(
																'Store / Edition',
																'mds-release-studio'
															),
															hideLabelFromVision: true,
															'aria-label': __(
																'Store / Edition',
																'mds-release-studio'
															),
															placeholder: __(
																'Store / Edition (optional)',
																'mds-release-studio'
															),
															value:
																row.store || '',
															onChange: (
																val
															) => {
																const next =
																	buyNowLinks.slice();
																next[ idx ] = {
																	...next[
																		idx
																	],
																	store: val,
																};
																setBuyNowLinks(
																	next
																);
															},
															__next40pxDefaultSize: true,
															__nextHasNoMarginBottom: true,
														} ),
														el( TextControl, {
															label: __(
																'Buy Now URL',
																'mds-release-studio'
															),
															hideLabelFromVision: true,
															'aria-label': __(
																'Buy Now URL',
																'mds-release-studio'
															),
															type: 'url',
															placeholder:
																'https://...',
															value:
																row.url || '',
															onChange: (
																val
															) => {
																const next =
																	buyNowLinks.slice();
																next[ idx ] = {
																	...next[
																		idx
																	],
																	url: val,
																};
																setBuyNowLinks(
																	next
																);
															},
															__next40pxDefaultSize: true,
															__nextHasNoMarginBottom: true,
														} ),
														row.url &&
															/^https?:\/\//i.test(
																row.url
															) &&
															el(
																'a',
																{
																	className:
																		'button button-secondary mds-test-url-btn',
																	href: row.url,
																	target: '_blank',
																	rel: 'noopener noreferrer',
																	'aria-label':
																		__(
																			'Open Buy Now URL in a new tab',
																			'mds-release-studio'
																		),
																},
																el( 'span', {
																	className:
																		'dashicons dashicons-external',
																	'aria-hidden': true,
																} )
															),
														el(
															Button,
															{
																variant:
																	'tertiary',
																isDestructive: true,
																onClick: () => {
																	const remaining =
																		buyNowLinks.filter(
																			(
																				_,
																				i
																			) =>
																				i !==
																				idx
																		);
																	if (
																		remaining.length &&
																		! remaining.some(
																			(
																				r
																			) =>
																				r.primary
																		)
																	) {
																		remaining[ 0 ] =
																			{
																				...remaining[ 0 ],
																				primary: true,
																			};
																	}
																	setBuyNowLinks(
																		remaining
																	);
																	speak(
																		__(
																			'Purchase format row removed.',
																			'mds-release-studio'
																		),
																		'polite'
																	);
																},
															},
															__(
																'Remove',
																'mds-release-studio'
															)
														)
													)
												),
												el(
													'div',
													{
														className:
															'mds-buy-now-actions',
													},
													el(
														Button,
														{
															variant:
																'secondary',
															onClick: () => {
																setBuyNowLinks(
																	[
																		...buyNowLinks,
																		{
																			format: '',
																			store: '',
																			url: '',
																			primary:
																				buyNowLinks.length ===
																				0,
																		},
																	]
																);
																speak(
																	__(
																		'Purchase format row added.',
																		'mds-release-studio'
																	),
																	'polite'
																);
															},
														},
														__(
															'+ Add Media Format',
															'mds-release-studio'
														)
													),
													el( ExtensionSlot, {
														active:
															tab.name ===
															'commerce',
													} ),
													Slot &&
														el( Slot, {
															name: BUY_NOW_ACTIONS_SLOT,
															fillProps: {
																postId: data.postId,
																buyNowLinks,
																setBuyNowLinks,
															},
														} )
												),
												EditorSlot &&
													el( EditorSlot, {
														core: 'release-studio',
														slot: 'release.store-buy-links',
														postType: 'release',
														context: 'edit',
														renderContext: {
															postId: data.postId,
														},
													} )
											),
									},
									{
										id: 'buy-now-behavior',
										title: __(
											'Buy Now Behavior',
											'mds-release-studio'
										),
										render: () =>
											el(
												'div',
												{
													style: {
														maxWidth: '460px',
													},
												},
												el( SelectControl, {
													...fieldLabelProps(
														__(
															'Buy Now Button Behavior',
															'mds-release-studio'
														),
														__(
															'Choose what happens when a visitor clicks Buy Now for this release.',
															'mds-release-studio'
														)
													),
													value: buyNowMode,
													options: [
														{
															value: '',
															label: __(
																'Use site / block default',
																'mds-release-studio'
															),
														},
														{
															value: 'direct',
															label: __(
																'Use Primary URL Only (direct link)',
																'mds-release-studio'
															),
														},
														{
															value: 'picker',
															label: __(
																'Show Modal Popup (choose format)',
																'mds-release-studio'
															),
														},
													],
													onChange: setBuyNowMode,
													__next40pxDefaultSize: true,
													__nextHasNoMarginBottom: true,
												} )
											),
									},
									{
										id: 'page-routing-override',
										title: __(
											'Advanced: Page Routing Override',
											'mds-release-studio'
										),
										collapsed: true,
										render: () =>
											el(
												Fragment,
												null,
												el(
													'p',
													{
														className:
															'description',
													},
													__(
														'By default, this release inherits its Primary Artist’s routing policy. Choose an override only when this release needs a different destination.',
														'mds-release-studio'
													)
												),
												el(
													'div',
													{
														className:
															'mds-editor-grid mds-editor-grid--2col',
													},
													el( SelectControl, {
														...fieldLabelProps(
															__(
																'Destination Mode',
																'mds-release-studio'
															),
															__(
																'Override where fans are sent from this release.',
																'mds-release-studio'
															)
														),
														value: routingMode,
														options:
															data.routingModes ||
															[],
														onChange:
															setRoutingMode,
														__next40pxDefaultSize: true,
														__nextHasNoMarginBottom: true,
													} ),
													routingMode ===
														'custom_url' &&
														el( TextControl, {
															...fieldLabelProps(
																__(
																	'Custom Redirect URL',
																	'mds-release-studio'
																),
																__(
																	'Enter the exact destination used for a custom redirect.',
																	'mds-release-studio'
																)
															),
															type: 'url',
															placeholder:
																'https://...',
															value: routingUrl,
															onChange:
																setRoutingUrl,
															__next40pxDefaultSize: true,
															__nextHasNoMarginBottom: true,
														} )
												),
												el(
													'p',
													{
														className:
															'mds-routing-resolved',
														'aria-live': 'polite',
													},
													el( 'span', {
														className:
															'dashicons dashicons-randomize',
														'aria-hidden': true,
													} ),
													el(
														'span',
														null,
														__(
															'Resolved destination:',
															'mds-release-studio'
														),
														' ',
														el(
															'strong',
															null,
															resolvedRoutingText()
														)
													),
													data.artistEditUrl &&
														artistTitle &&
														el(
															'a',
															{
																className:
																	'mds-routing-artist-link',
																href: `${ data.artistEditUrl }#mds_artist_release_routing`,
															},
															sprintf(
																/* translators: %s: Dynamic value. */
																__(
																	'Manage all routing for %s →',
																	'mds-release-studio'
																),
																artistTitle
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
				}
			),

			// Native @wordpress/components Live Preview Modal (Overhauled with device icons & utility toolbar)
			previewOpen &&
				el(
					Modal,
					{
						title: __(
							'Live Release Preview',
							'mds-release-studio'
						),
						className: 'mds-wp-preview-modal',
						onRequestClose: () => {
							setPreviewOpen( false );
							speak(
								__(
									'Live Release Preview closed.',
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
							].map( ( vp ) =>
								el(
									Button,
									{
										key: vp.id,
										variant:
											viewport === vp.id
												? 'primary'
												: 'secondary',
										className: 'mds-preview-vp-btn',
										'aria-pressed': viewport === vp.id,
										'aria-label': sprintf(
											'%1$s (%2$s)',
											vp.label,
											vp.size
										),
										onClick: () => {
											setViewport( vp.id );
											speak(
												sprintf(
													/* translators: %s: Dynamic value. */
													__(
														'Preview viewport switched to %s.',
														'mds-release-studio'
													),
													vp.label
												),
												'polite'
											);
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
								)
							)
						),
						el(
							'div',
							{ className: 'mds-preview-modal-actions' },
							el(
								Button,
								{
									variant: 'secondary',
									isBusy: previewLoading,
									disabled: previewLoading,
									onClick: () =>
										setPreviewTick( ( t ) => t + 1 ),
								},
								previewLoading
									? __( 'Refreshing…', 'mds-release-studio' )
									: __( '↻ Refresh', 'mds-release-studio' )
							),
							data.permalink &&
								el(
									'a',
									{
										href: data.permalink,
										target: '_blank',
										rel: 'noopener noreferrer',
										className: 'button button-secondary',
									},
									__(
										'Open Live Page ↗',
										'mds-release-studio'
									)
								)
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
								{
									className: 'mds-preview-dialog__loading',
									role: 'status',
									'aria-live': 'polite',
								},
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
									'Live Release Preview',
									'mds-release-studio'
								),
								sandbox: '',
								srcDoc: buildSrcdoc( previewRes ),
							} )
					)
				)
		);
	}

	const app = SlotFillProvider
		? el( SlotFillProvider, null, el( ReleaseWorkspace ) )
		: el( ReleaseWorkspace );
	if ( wp.element.createRoot ) {
		wp.element.createRoot( mountTarget ).render( app );
	} else {
		wp.element.render( app, mountTarget );
	}
	if ( artworkTarget ) {
		const artworkSlot = el( EditorSlot, {
			core: 'release-studio',
			slot: 'release.artwork',
			postType: 'release',
			context: 'edit',
			renderContext: { postId: data.postId },
		} );
		if ( wp.element.createRoot ) {
			wp.element.createRoot( artworkTarget ).render( artworkSlot );
		} else {
			wp.element.render( artworkSlot, artworkTarget );
		}
	}
} )( window.wp );
