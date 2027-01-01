( function ( wp ) {
	const {
		createElement: el,
		createPortal,
		Fragment,
		useEffect,
		useRef,
		useState,
	} = wp.element;
	const {
		Button,
		ComboboxControl,
		Fill,
		FormTokenField,
		Modal,
		Notice,
		SelectControl,
		Slot,
		SlotFillProvider,
		TextControl,
	} = wp.components;
	const StandardCard = window.MdsAdminUi && window.MdsAdminUi.StandardCard;
	const SettingsTable = window.MdsAdminUi && window.MdsAdminUi.SettingsTable;
	const SubmenuToolbar =
		window.MdsAdminUi && window.MdsAdminUi.SubmenuToolbar;
	const ActionButton =
		( window.MdsAdminUi && window.MdsAdminUi.ActionButton ) || Button;
	const LinkButton = window.MdsAdminUi && window.MdsAdminUi.LinkButton;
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

	const persistentSlotTargets = {
		'release.tracklist': document.createElement( 'div' ),
		'release.artwork': document.createElement( 'div' ),
	};
	const infoExtensionsTarget = document.createElement( 'div' );
	const postForm = mountTarget.closest( 'form' );
	const infoExtensionsParking = postForm ? document.createElement( 'div' ) : null;
	if ( infoExtensionsParking ) {
		infoExtensionsParking.hidden = true;
		infoExtensionsParking.appendChild( infoExtensionsTarget );
		postForm.appendChild( infoExtensionsParking );
	}
	const slotRegistry = window.MdsAdminUi && window.MdsAdminUi.ExtensionRegistry;
	const slotFilters = { postType: 'release', context: 'edit' };

	function PersistentTarget( { target, parking } ) {
		const hostRef = useRef( null );
		useEffect( () => {
			const host = hostRef.current;
			if ( ! host ) {
				return undefined;
			}
			host.appendChild( target );
			return () => {
				if ( target.parentNode === host ) {
					if ( parking ) {
						parking.appendChild( target );
					} else {
						host.removeChild( target );
					}
				}
			};
		}, [ target, parking ] );
		return el( 'div', { ref: hostRef } );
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
			) };}h1.mds-preview-page-title{max-width:1200px;margin:0 auto 20px;font-size:28px;line-height:1.25;}</style>` +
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

	function EditorDetailStack( { sections } ) {
		if ( ! StandardCard ) {
			return null;
		}
		return el(
			'div',
			{ className: 'mds-ui-detail-card-stack mds-release-detail-stack' },
			sections.map( ( section ) =>
				el(
					StandardCard,
					{
						key: section.id,
						title: section.title || '',
						className:
							'mds-release-detail-card mds-release-detail-' +
							section.id,
					},
					section.render()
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

		const TRACKED_SERVICE_CATALOG = [
			{ key: 'spotify', label: 'Spotify', placeholder: '22-char Album ID or URL', urlPrefix: 'https://open.spotify.com/album/' },
			{ key: 'apple_music', label: 'Apple Music', placeholder: 'Numeric Album ID or URL', urlPrefix: 'https://music.apple.com/album/' },
			{ key: 'musicbrainz', label: 'MusicBrainz', placeholder: 'Release MBID (UUID)', urlPrefix: 'https://musicbrainz.org/release/' },
			{ key: 'discogs', label: 'Discogs', placeholder: 'Release ID or URL', urlPrefix: 'https://www.discogs.com/release/' },
			{ key: 'allmusic', label: 'AllMusic', placeholder: 'mw000... ID or URL', urlPrefix: 'https://www.allmusic.com/album/' },
			{ key: 'wikidata', label: 'Wikidata', placeholder: 'Q123456', urlPrefix: 'https://www.wikidata.org/wiki/' },
			{ key: 'amazon_music', label: 'Amazon Music', placeholder: 'ASIN (e.g. B0...)', urlPrefix: 'https://music.amazon.com/albums/' },
			{ key: 'youtube_music', label: 'YouTube Music', placeholder: 'MPREb_... or OLAK5uy_...', urlPrefix: 'https://music.youtube.com/browse/' },
			{ key: 'tidal', label: 'TIDAL', placeholder: 'Numeric Album ID', urlPrefix: 'https://listen.tidal.com/album/' },
			{ key: 'deezer', label: 'Deezer', placeholder: 'Numeric Album ID', urlPrefix: 'https://www.deezer.com/album/' },
			{ key: 'bandcamp', label: 'Bandcamp', placeholder: 'https://artist.bandcamp.com/album/...', urlPrefix: '' },
			{ key: 'qobuz', label: 'Qobuz', placeholder: 'Album ID or URL', urlPrefix: 'https://open.qobuz.com/album/' },
			{ key: 'soundcloud', label: 'SoundCloud', placeholder: 'Playlist / Track URL', urlPrefix: '' },
			{ key: 'genius', label: 'Genius', placeholder: 'Album URL or ID', urlPrefix: '' },
			{ key: 'beatport', label: 'Beatport', placeholder: 'Release ID or URL', urlPrefix: '' },
			{ key: 'pandora', label: 'Pandora', placeholder: 'Album ID or URL', urlPrefix: '' },
			{ key: 'jaxsta', label: 'Jaxsta', placeholder: 'Release URL or ID', urlPrefix: '' },
			{ key: 'distrokid', label: 'DistroKid', placeholder: 'DistroKid Release ID / HyperFollow', urlPrefix: '' },
			{ key: 'cd_baby', label: 'CD Baby', placeholder: 'Release ID or URL', urlPrefix: '' },
			{ key: 'tunecore', label: 'TuneCore', placeholder: 'Release ID or URL', urlPrefix: '' },
		];
		const [ newServiceKey, setNewServiceKey ] = useState( '' );
		const [ customServiceName, setCustomServiceName ] = useState( '' );

		function getServiceMeta( key ) {
			const found = TRACKED_SERVICE_CATALOG.find( ( s ) => s.key === key );
			if ( found ) {
				return found;
			}
			const pretty = String( key || '' )
				.replace( /[_-]+/g, ' ' )
				.replace( /\b\w/g, ( c ) => c.toUpperCase() );
			return { key, label: pretty || key, placeholder: __( 'Service ID or URL', 'mds-release-studio' ), urlPrefix: '' };
		}

		function buildServicePublicUrl( key, rawVal ) {
			const val = String( rawVal || '' ).trim();
			if ( ! val ) {
				return '';
			}
			if ( /^https?:\/\//i.test( val ) ) {
				return val;
			}
			const meta = getServiceMeta( key );
			return meta.urlPrefix ? meta.urlPrefix + encodeURIComponent( val ) : '';
		}

		function addTrackedService() {
			let key = newServiceKey;
			if ( '__custom__' === key ) {
				key = String( customServiceName || '' )
					.toLowerCase()
					.trim()
					.replace( /[^a-z0-9]+/g, '_' )
					.replace( /^_+|_+$/g, '' );
			}
			if ( ! key ) {
				return;
			}
			setExternalIds( ( prev ) =>
				Object.prototype.hasOwnProperty.call( prev, key )
					? prev
					: Object.assign( {}, prev, { [ key ]: '' } )
			);
			setNewServiceKey( '' );
			setCustomServiceName( '' );
		}

		function removeTrackedService( key ) {
			setExternalIds( ( prev ) => {
				const next = Object.assign( {}, prev );
				delete next[ key ];
				return next;
			} );
		}

		const REGISTRY_ID_FIELDS = TRACKED_SERVICE_CATALOG;

		// Native Core Tracklist state (`_mds_rs_tracklist`).
		const [ tracklist, setTracklist ] = useState( () =>
			Array.isArray( data.tracklist )
				? data.tracklist.map( ( row, idx ) => ( {
						...row,
						disc: Math.max( 1, parseInt( row.disc, 10 ) || 1 ),
						number: Math.max(
							1,
							parseInt( row.number, 10 ) || idx + 1
						),
						title: String( row.title || '' ),
						duration: Math.max(
							0,
							parseInt( row.duration, 10 ) || 0
						),
						isrc: String( row.isrc || '' ),
						iswc: String( row.iswc || '' ),
						explicit: Boolean( row.explicit ),
				  } ) )
				: []
		);

		// Sync tracklist updates saved by companion panels (e.g. Rights & Licensing splits).
		const tracklistDirtyRef = useRef( false );
		const [ trackLookupBusy, setTrackLookupBusy ] = useState( null );
		const [ trackLookupNotice, setTrackLookupNotice ] = useState( null );
		const [ trackLinksModal, setTrackLinksModal ] = useState( null );
		const [ trackLinksBusy, setTrackLinksBusy ] = useState( false );

		const TRACK_PLATFORMS = [
			{ key: 'spotify', label: 'Spotify' },
			{ key: 'apple_music', label: 'Apple Music' },
			{ key: 'soundcloud', label: 'SoundCloud' },
			{ key: 'youtube_music', label: 'YouTube Music' },
			{ key: 'deezer', label: 'Deezer' },
			{ key: 'tidal', label: 'Tidal' },
			{ key: 'bandcamp', label: 'Bandcamp' },
			{ key: 'amazon_music', label: 'Amazon Music' },
		];

		const isSingleRelease = ( () => {
			const match = ( data.releaseTypes || [] ).find(
				( t ) => String( t.id ) === String( releaseType )
			);
			return Boolean( match && String( match.name || '' ).trim().toLowerCase() === 'single' );
		} )();

		const lookupTrackCodes = ( onlyIndex ) => {
			if ( trackLookupBusy !== null || ! data.postId || ! wp.apiFetch ) {
				return;
			}
			const isSingle = Number.isInteger( onlyIndex ) && onlyIndex >= 0;
			setTrackLookupBusy( isSingle ? onlyIndex : 'all' );
			setTrackLookupNotice( null );
			wp.apiFetch( {
				path: '/mds-md/v1/releases/' + data.postId + '/lookup-iswcs',
				method: 'POST',
				data: {
					tracks: tracklist,
					track_index: isSingle ? onlyIndex : undefined,
				},
			} )
				.then( ( res ) => {
					const returned = Array.isArray( res && res.tracks ) ? res.tracks : [];
					let filledIsrc = 0;
					let filledIswc = 0;
					if ( returned.length > 0 ) {
						setTracklist( ( prev ) =>
							prev.map( ( row, i ) => {
								if ( isSingle && i !== onlyIndex ) {
									return row;
								}
								const match = returned[ i ];
								if ( ! match ) {
									return row;
								}
								const next = { ...row };
								const curIsrc = String( row.isrc || '' ).trim().toUpperCase();
								const newIsrc = String( match.isrc || '' ).trim().toUpperCase();
								if ( newIsrc && newIsrc !== curIsrc ) {
									next.isrc = newIsrc;
									filledIsrc++;
								}
								const curIswc = String( row.iswc || '' ).trim().toUpperCase();
								const newIswc = String( match.iswc || '' ).trim().toUpperCase();
								if ( newIswc && newIswc !== curIswc ) {
									next.iswc = newIswc;
									filledIswc++;
								}
								return next;
							} )
						);
						if ( filledIsrc > 0 || filledIswc > 0 ) {
							tracklistDirtyRef.current = true;
						}
					}
					const portalLinks = Array.isArray( res && res.portal_links ) ? res.portal_links : [];
					if ( filledIsrc > 0 || filledIswc > 0 ) {
						setTrackLookupNotice( {
							status: 'success',
							message:
								__( 'Matched ', 'mds-release-studio' ) +
								filledIsrc +
								' ISRC(s), ' +
								filledIswc +
								' ISWC(s). ' +
								__( 'Click Update to save changes.', 'mds-release-studio' ),
							portalLinks,
						} );
					} else {
						setTrackLookupNotice( {
							status: 'info',
							message: __(
								'No new ISRCs or ISWCs were found automatically for the missing fields. You can verify directly in the registries below or enter codes manually.',
								'mds-release-studio'
							),
							portalLinks,
						} );
					}
				} )
				.catch( ( err ) => {
					setTrackLookupNotice( {
						status: 'error',
						message:
							( err && err.message ) ||
							__( 'ISRC / ISWC lookup failed.', 'mds-release-studio' ),
						portalLinks: [],
					} );
				} )
				.finally( () => setTrackLookupBusy( null ) );
		};
		useEffect( () => {
			const onSyncTracklist = ( event ) => {
				const incoming = event && event.detail && event.detail.tracklist;
				if ( Array.isArray( incoming ) ) {
					tracklistDirtyRef.current = false;
					setTracklist( incoming );
				}
			};
			window.addEventListener( 'mds-rs:sync-tracklist', onSyncTracklist );
			return () =>
				window.removeEventListener(
					'mds-rs:sync-tracklist',
					onSyncTracklist
				);
		}, [] );

		async function openTrackModal( eventName, idx, track ) {
			if (
				tracklistDirtyRef.current &&
				data.postId > 0 &&
				window.wp &&
				typeof window.wp.apiFetch === 'function'
			) {
				try {
					await window.wp.apiFetch( {
						path: `/mds-md/v1/releases/${ data.postId }/catalog-meta`,
						method: 'POST',
						data: { tracklist },
					} );
					tracklistDirtyRef.current = false;
				} catch ( _err ) {
					// Proceed to open modal even if auto-save fails.
				}
			}
			window.dispatchEvent(
				new CustomEvent( eventName, {
					detail: { trackIndex: idx, track },
				} )
			);
		}

		function formatTrackDuration( seconds ) {
			const total = Math.max( 0, parseInt( seconds, 10 ) || 0 );
			if ( ! total ) {
				return '';
			}
			const mins = Math.floor( total / 60 );
			const secs = total % 60;
			return `${ mins }:${ secs < 10 ? '0' : '' }${ secs }`;
		}

		function parseTrackDuration( raw ) {
			const str = String( raw || '' ).trim();
			if ( ! str ) {
				return 0;
			}
			if ( str.includes( ':' ) ) {
				const parts = str.split( ':' );
				const mins = parseInt( parts[ 0 ], 10 ) || 0;
				const secs = parseInt( parts[ 1 ], 10 ) || 0;
				return Math.max( 0, mins * 60 + secs );
			}
			return Math.max( 0, parseInt( str, 10 ) || 0 );
		}

		function updateTrack( idx, patch ) {
			tracklistDirtyRef.current = true;
			setTracklist( ( prev ) =>
				prev.map( ( row, i ) =>
					i === idx ? { ...row, ...patch } : row
				)
			);
		}

		function addTrack() {
			tracklistDirtyRef.current = true;
			setTracklist( ( prev ) => [
				...prev,
				{
					disc:
						prev.length > 0
							? prev[ prev.length - 1 ].disc || 1
							: 1,
					number: prev.length + 1,
					title: '',
					version_title: '',
					duration: 0,
					isrc: '',
					iswc: '',
					explicit: false,
					featured_artists: '',
					remixer: '',
					preview_start_sec: 0,
					language: '',
				},
			] );
		}

		function moveTrack( idx, delta ) {
			setTracklist( ( prev ) => {
				const nextIdx = idx + delta;
				if ( nextIdx < 0 || nextIdx >= prev.length ) {
					return prev;
				}
				const copy = prev.slice();
				const [ moved ] = copy.splice( idx, 1 );
				copy.splice( nextIdx, 0, moved );
				return copy.map( ( row, i ) => ( { ...row, number: i + 1 } ) );
			} );
		}

		function removeTrack( idx ) {
			setTracklist( ( prev ) =>
				prev
					.filter( ( _, i ) => i !== idx )
					.map( ( row, i ) => ( { ...row, number: i + 1 } ) )
			);
		}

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
		const initialTabRaw = [
			'info',
			'tracklist',
			'tracker',
			'streaming',
			'commerce',
		].includes( requestedTab )
			? requestedTab
			: data.defaultTab || 'info';
		const initialTab = 'about' === initialTabRaw ? 'info' : initialTabRaw;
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
			const toolsWrap = document.createElement( 'span' );
			toolsWrap.id = 'mds-header-release-tools-wrap';
			toolsWrap.className = 'mds-header-tools-wrap';
			toolsWrap.hidden = true;

			const toolsBtn = document.createElement( 'a' );
			toolsBtn.href = '#';
			toolsBtn.setAttribute( 'role', 'button' );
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
			addNewBtn.insertAdjacentElement( 'afterend', toolsWrap );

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
				name: 'info',
				title: __( 'Info', 'mds-release-studio' ),
				order: 10,
			},
			{
				name: 'tracklist',
				title: __( 'Tracks', 'mds-release-studio' ),
				order: 20,
			},
			{
				name: 'streaming',
				title: __( 'Streaming & Audio', 'mds-release-studio' ),
				order: 30,
			},
			{
				name: 'commerce',
				title: __( 'Commerce', 'mds-release-studio' ),
				order: 50,
			},
			{
				name: 'tracker',
				title: __( 'Release Tracker', 'mds-release-studio' ),
				order: 70,
			},
		];

		function renderSettingsTable( id, label, rows ) {
			if ( ! SettingsTable ) {
				return el(
					'div',
					null,
					rows.map( ( row ) => row.control )
				);
			}
			return el( SettingsTable, {
				label,
				sections: [ { id, rows } ],
			} );
		}

		function copyrightRows() {
			return [
				{
					id: 'p-line',
					label: __(
						'℗ Master Recording Notice',
						'mds-release-studio'
					),
					tooltip: __(
						'Year and owner of the recorded audio master, for example ℗ 2026 My Company.',
						'mds-release-studio'
					),
					control: el( TextControl, {
						label: __(
							'℗ Master Recording Notice',
							'mds-release-studio'
						),
						hideLabelFromVision: true,
						value: copyrightMeta.p_line || '',
						placeholder:
							initCopy.suggested_p_line || '℗ 2026 My Company',
						onChange: ( val ) =>
							setCopyrightMeta( {
								...copyrightMeta,
								p_line: val,
							} ),
						__next40pxDefaultSize: true,
						__nextHasNoMarginBottom: true,
					} ),
				},
				{
					id: 'c-line',
					label: __(
						'© Composition & Artwork Notice',
						'mds-release-studio'
					),
					tooltip: __(
						'Year and owner of the song, lyrics, and artwork, for example © 2026 My Company.',
						'mds-release-studio'
					),
					control: el( TextControl, {
						label: __(
							'© Composition & Artwork Notice',
							'mds-release-studio'
						),
						hideLabelFromVision: true,
						value: copyrightMeta.c_line || '',
						placeholder:
							initCopy.suggested_c_line || '© 2026 My Company',
						onChange: ( val ) =>
							setCopyrightMeta( {
								...copyrightMeta,
								c_line: val,
							} ),
						__next40pxDefaultSize: true,
						__nextHasNoMarginBottom: true,
					} ),
				},
				{
					id: 'first-pub-country',
					label: __(
						'Territory of First Publication',
						'mds-release-studio'
					),
					tooltip: __(
						'Country where this release was first published (ISO 2-letter code).',
						'mds-release-studio'
					),
					control: ( () => {
						const cur = (
							copyrightMeta.first_pub_country || ''
						).toUpperCase();
						const baseOpts = [
							{ label: __( 'Select country…', 'mds-release-studio' ), value: '' },
							{ label: 'United States (US)', value: 'US' },
							{ label: 'United Kingdom (GB)', value: 'GB' },
							{ label: 'Canada (CA)', value: 'CA' },
							{ label: 'Australia (AU)', value: 'AU' },
							{ label: 'Germany (DE)', value: 'DE' },
							{ label: 'France (FR)', value: 'FR' },
							{ label: 'Japan (JP)', value: 'JP' },
							{ label: 'Brazil (BR)', value: 'BR' },
							{ label: 'Mexico (MX)', value: 'MX' },
							{ label: 'Sweden (SE)', value: 'SE' },
							{ label: 'Netherlands (NL)', value: 'NL' },
							{ label: 'Ireland (IE)', value: 'IE' },
							{ label: 'New Zealand (NZ)', value: 'NZ' },
							{ label: 'Spain (ES)', value: 'ES' },
							{ label: 'Italy (IT)', value: 'IT' },
							{ label: 'South Korea (KR)', value: 'KR' },
						];
						if ( cur && ! baseOpts.some( ( o ) => o.value === cur ) ) {
							baseOpts.push( { label: cur, value: cur } );
						}
						return el( SelectControl, {
							label: __(
								'Territory of First Publication',
								'mds-release-studio'
							),
							hideLabelFromVision: true,
							value: cur,
							options: baseOpts,
							onChange: ( val ) =>
								setCopyrightMeta( {
									...copyrightMeta,
									first_pub_country: val,
								} ),
							__next40pxDefaultSize: true,
							__nextHasNoMarginBottom: true,
						} );
					} )(),
				},
				{
					id: 'metadata-language',
					label: __(
						'Metadata Language',
						'mds-release-studio'
					),
					tooltip: __(
						'Language of the release titles and credits (ISO 639-2 code; defaults to English).',
						'mds-release-studio'
					),
					control: ( () => {
						const cur = (
							copyrightMeta.language || 'eng'
						).toLowerCase();
						const langOpts = [
							{ label: 'English (eng)', value: 'eng' },
							{ label: 'Spanish (spa)', value: 'spa' },
							{ label: 'French (fre)', value: 'fre' },
							{ label: 'German (ger)', value: 'ger' },
							{ label: 'Portuguese (por)', value: 'por' },
							{ label: 'Italian (ita)', value: 'ita' },
							{ label: 'Japanese (jpn)', value: 'jpn' },
							{ label: 'Korean (kor)', value: 'kor' },
							{ label: 'Dutch (dut)', value: 'dut' },
							{ label: 'Swedish (swe)', value: 'swe' },
							{ label: 'Instrumental / No Lyrics (zxx)', value: 'zxx' },
						];
						if ( cur && ! langOpts.some( ( o ) => o.value === cur ) ) {
							langOpts.push( { label: cur, value: cur } );
						}
						return el( SelectControl, {
							label: __(
								'Metadata Language',
								'mds-release-studio'
							),
							hideLabelFromVision: true,
							value: cur,
							options: langOpts,
							onChange: ( val ) =>
								setCopyrightMeta( {
									...copyrightMeta,
									language: val,
								} ),
							__next40pxDefaultSize: true,
							__nextHasNoMarginBottom: true,
						} );
					} )(),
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
				Object.keys( externalIds ).map( ( key ) =>
					el( 'input', {
						key: `h-ext-${ key }`,
						type: 'hidden',
						name: `mds_ext_id[${ key }]`,
						value: externalIds[ key ] || '',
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
				),
				el( 'input', {
					type: 'hidden',
					name: 'mds_rs_tracklist_json',
					value: JSON.stringify( tracklist ),
				} )
			),

			EditorSlot &&
				createPortal &&
				Object.keys( persistentSlotTargets ).map( ( slot ) =>
					createPortal(
						el( EditorSlot, {
							core: 'release-studio',
							slot,
							postType: 'release',
							context: 'edit',
							renderContext: { postId: data.postId },
						} ),
						persistentSlotTargets[ slot ],
						slot
					)
				),
			PostTypeInfoExtensions &&
				createPortal &&
				createPortal(
					el( PostTypeInfoExtensions, {
						postType: 'release',
						renderContext: { postId: data.postId },
					} ),
					infoExtensionsTarget
				),

			el(
				PostTypeEditorWorkspace,
				{
					core: 'release-studio',
					postType: 'release',
					coreTabs: tabs,
					renderContext: {
						postId: data.postId,
						activeTab,
						setActiveTab,
					},
					initialTabName: initialTab,
					previewAction: {
						label: __( 'Live Preview', 'mds-release-studio' ),
						onClick: () => setPreviewOpen( true ),
					},
					onSelect: ( tabName ) => setActiveTab( tabName ),
					renderTab: ( tab ) => {
					if ( tab.name === 'info' ) {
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
							el( EditorDetailStack, {
								screenId: 'release-about',
								columns: 2,
								sections: [
									{
										id: 'release-description',
										title: __( 'About', 'mds-release-studio' ),
										span: 'full',
										render: () =>
											el( ReleaseContentEditorSlot ),
									},
									{
										id: 'release-settings',
										title: __(
											'Release Details',
											'mds-release-studio'
										),
										span: 'full',
										render: () =>
											el( SettingsTable, {
												label: __(
													'Release Details',
													'mds-release-studio'
												),
												sections: [
													{
														id: 'release-identity',
														title: __(
															'Release Identity',
															'mds-release-studio'
														),
														rows: [
															{
																id: 'upc-ean',
																label: __(
																	'Barcode (UPC / EAN) *',
																	'mds-release-studio'
																),
																tooltip: __(
																	'Use the release barcode that uniquely identifies this UPC or EAN.',
																	'mds-release-studio'
																),
																control: el(
																	'div',
																	{
																		className:
																			'mds-upc-header',
																	},
																	el(
																		TextControl,
																		{
																			label: __(
																				'Barcode (UPC / EAN) *',
																				'mds-release-studio'
																			),
																			hideLabelFromVision: true,
																			value: upcEan,
																			onChange:
																				setUpcEanDraft,
																			__next40pxDefaultSize: true,
																			__nextHasNoMarginBottom: true,
																		}
																	),
																	EditorSlot &&
																		el(
																			EditorSlot,
																			{
																				core: 'release-studio',
																				slot: 'release.identifiers',
																				postType:
																					'release',
																				context:
																					'edit',
																				renderContext: {
																					postId: data.postId,
																					upc: upcEan,
																					applyReservedUpc,
																				},
																			}
																		),
																	el(
																		'div',
																		{
																			className:
																				'mds-upc-header__meta',
																		},
																		el( 'div', {
																			id: 'mds-rs-upc-actions-host',
																			className:
																				'mds-upc-actions-host',
																		} ),
																		Slot &&
																			el(
																				Slot,
																				{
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
																				}
																			)
																	)
																),
															},
															{
																id: 'release-type',
																label: __(
																	'Release Type *',
																	'mds-release-studio'
																),
																tooltip: __(
																	'Primary classification for this UPC: Single, EP, Album, or Digital.',
																	'mds-release-studio'
																),
																control: el(
																	SelectControl,
																	{
																		label: __(
																			'Release Type *',
																			'mds-release-studio'
																		),
																		hideLabelFromVision: true,
																		value: releaseType,
																		options:
																			releaseTypeOptions,
																		disabled:
																			! data.canAssignTypes,
																		onChange:
																			setReleaseType,
																		__next40pxDefaultSize: true,
																		__nextHasNoMarginBottom: true,
																	}
																),
															},
														],
													},
													{
														id: 'primary-artist',
														title: __(
															'Primary Artist',
															'mds-release-studio'
														),
														rows: [
															{
																id: 'primary-artist-field',
																label: __(
																	'Primary Artist',
																	'mds-release-studio'
																),
																tooltip: __(
																	'Connect this release to its canonical Artist profile.',
																	'mds-release-studio'
																),
																control:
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
																					el(
																						ActionButton,
																						{
																							intent: 'secondary',
																							density: 'condensed',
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
																						ActionButton,
																						{
																							intent: 'destructive',
																							density: 'condensed',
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
																		: el(
																				ComboboxControl,
																				{
																					label: __(
																						'Primary Artist',
																						'mds-release-studio'
																					),
																					hideLabelFromVision: true,
																					help: __(
																						'Type at least 2 characters to search published Artist profiles.',
																						'mds-release-studio'
																					),
																					value: artistId,
																					options:
																						artistOptions,
																					onFilterValueChange:
																						handleArtistFilter,
																					onChange:
																						(
																							val
																						) => {
																							const nextId =
																								val ||
																								'';
																							setArtistId(
																								nextId
																							);
																							const match =
																								artistOptions.find(
																									(
																										o
																									) =>
																										o.value ===
																										nextId
																								);
																							setArtistTitle(
																								match
																									? match.label
																									: ''
																							);
																							if (
																								match
																							) {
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
																				}
																		  ),
															},
														],
													},
													{
														id: 'label-distribution',
														title: __(
															'Label & Distribution',
															'mds-release-studio'
														),
														rows: [
															{
																id: 'record-label',
																label: __(
																	'Record Label',
																	'mds-release-studio'
																),
																tooltip: __(
																	'The label or imprint that owns this release. This historical relationship does not change when an Artist moves Labels.',
																	'mds-release-studio'
																),
																control: el(
																	SelectControl,
																	{
																		label: __(
																			'Record Label',
																			'mds-release-studio'
																		),
																		hideLabelFromVision: true,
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
																				(
																					label
																				) => ( {
																					label: label.name,
																					value: String(
																						label.id
																					),
																				} )
																			),
																		],
																		onChange: (
																			value
																		) => {
																			setReleaseLabelId(
																				value
																			);
																			const match =
																				labelOptions.find(
																					(
																						label
																					) =>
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
																	}
																),
															},
															{
																id: 'distributor',
																label: __(
																	'Distributor',
																	'mds-release-studio'
																),
																tooltip: __(
																	'The service or company distributing this release to stores and DSPs. Manage options under Attributes → Distributors.',
																	'mds-release-studio'
																),
																control: el(
																	SelectControl,
																	{
																		label: __(
																			'Distributor',
																			'mds-release-studio'
																		),
																		hideLabelFromVision: true,
																		value: distributor,
																		options: ( () => {
																			const opts = [
																				{
																					label: __(
																						'— Select Distributor —',
																						'mds-release-studio'
																					),
																					value: '',
																				},
																			];
																			const list = Array.isArray( data.distributorOptions ) ? data.distributorOptions : [];
																			const seen = new Set();
																			list.forEach( ( d ) => {
																				if ( d && d.name ) {
																					seen.add( d.name );
																					opts.push( { label: d.name, value: d.name } );
																				}
																			} );
																			if ( distributor && ! seen.has( distributor ) ) {
																				opts.push( { label: distributor, value: distributor } );
																			}
																			return opts;
																		} )(),
																		onChange:
																			setDistributor,
																		__next40pxDefaultSize: true,
																		__nextHasNoMarginBottom: true,
																	}
																),
															},
														],
													},
													{
														id: 'release-tags',
														title: __(
															'Release Tags',
															'mds-release-studio'
														),
														rows: [
															{
																id: 'release-tags-field',
																label: __(
																	'Release Tags',
																	'mds-release-studio'
																),
																tooltip: __(
																	'Optional catalog tags used for grouping and discovery.',
																	'mds-release-studio'
																),
																control: el(
																	FormTokenField,
																	{
																		label: __(
																			'Release Tags',
																			'mds-release-studio'
																		),
																		value: tags,
																		suggestions:
																			data.tagSuggestions ||
																			[],
																		onChange: (
																			next
																		) =>
																			setTags(
																				next
																			),
																		__next40pxDefaultSize: true,
																		__nextHasNoMarginBottom: true,
																	}
																),
															},
														],
													},
													{
														id: 'legal-notices',
														title: __(
															'Rights & Ownership',
															'mds-release-studio'
														),
														rows: copyrightRows(),
													},
													{
														id: 'page-routing-override',
														title: __(
															'Page Routing Override',
															'mds-release-studio'
														),
														rows: [
															{
																id: 'routing-mode',
																label: __(
																	'Destination Mode',
																	'mds-release-studio'
																),
																tooltip: __(
																	'By default, this release inherits its Primary Artist’s routing policy. Choose an override only when this release needs a different destination.',
																	'mds-release-studio'
																),
																control: el(
																	SelectControl,
																	{
																		label: __(
																			'Destination Mode',
																			'mds-release-studio'
																		),
																		hideLabelFromVision: true,
																		value: routingMode,
																		options:
																			data.routingModes ||
																			[],
																		onChange:
																			setRoutingMode,
																		__next40pxDefaultSize: true,
																		__nextHasNoMarginBottom: true,
																	}
																),
															},
															routingMode ===
																'custom_url' && {
																id: 'routing-custom-url',
																label: __(
																	'Custom Redirect URL',
																	'mds-release-studio'
																),
																tooltip: __(
																	'Enter the exact destination used for a custom redirect.',
																	'mds-release-studio'
																),
																control: el(
																	TextControl,
																	{
																		label: __(
																			'Custom Redirect URL',
																			'mds-release-studio'
																		),
																		hideLabelFromVision: true,
																		type: 'url',
																		placeholder:
																			'https://...',
																		value: routingUrl,
																		onChange:
																			setRoutingUrl,
																		__next40pxDefaultSize: true,
																		__nextHasNoMarginBottom: true,
																	}
																),
															},
														].filter( Boolean ),
													},
												],
											} ),
									},
								],
							} ),
							EditorSlot &&
								el( EditorSlot, {
									core: 'release-studio',
									slot: 'release.research',
									postType: 'release',
									context: 'edit',
									renderContext: { postId: data.postId },
								} ),
							PostTypeInfoExtensions &&
								( createPortal
									? el( PersistentTarget, {
											target: infoExtensionsTarget,
											parking: infoExtensionsParking,
									  } )
									: el(
											Notice,
											{ status: 'error', isDismissible: false },
											__( 'Additional details could not be loaded. Reload the editor.', 'mds-release-studio' )
									  ) )
						);
					}

					if ( tab.name === 'tracklist' ) {
						const hasBackstage = Boolean( window.mdsCrCptModal );
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							StandardCard &&
								el(
									StandardCard,
									{
										title: __(
											'Tracks',
											'mds-release-studio'
										),
										actions: el(
											'div',
											{
												style: {
													display: 'flex',
													gap: '8px',
													flexWrap: 'wrap',
												},
											},
											hasBackstage &&
												tracklist.length > 0 &&
												el(
													ActionButton,
													{
														intent: 'secondary',
														density: 'compact',
														loading:
															trackLookupBusy ===
															'all',
														disabled:
															trackLookupBusy !==
															null,
														onClick: () =>
															lookupTrackCodes(
																-1
															),
													},
													trackLookupBusy === 'all'
														? __(
																'Looking Up…',
																'mds-release-studio'
														  )
														: __(
																'Look Up ISRCs & ISWCs',
																'mds-release-studio'
														  )
												),
											el(
												ActionButton,
												{
													intent: 'secondary',
													density: 'compact',
													onClick: addTrack,
												},
												__(
													'+ Add Track',
													'mds-release-studio'
												)
											)
										),
									},
									trackLookupNotice &&
										el(
											'div',
											{
												className:
													'notice inline notice-' +
													( trackLookupNotice.status ===
													'error'
														? 'error'
														: trackLookupNotice.status ===
															  'success'
															? 'success'
															: 'info' ),
												style: {
													margin: '0 0 12px',
													padding: '8px 12px',
												},
											},
											el(
												'p',
												{ style: { margin: 0 } },
												trackLookupNotice.message
											),
											Array.isArray(
												trackLookupNotice.portalLinks
											) &&
												trackLookupNotice.portalLinks
													.length > 0 &&
												el(
													'p',
													{
														style: {
															margin: '6px 0 0',
															display: 'flex',
															gap: '12px',
															flexWrap: 'wrap',
															fontSize: '12px',
														},
													},
													trackLookupNotice.portalLinks.map(
														( pl ) =>
															el(
																'a',
																{
																	key: pl.url,
																	href: pl.url,
																	target: '_blank',
																	rel: 'noopener noreferrer',
																},
																pl.label + ' ↗'
															)
													)
												)
										),
									tracklist.length === 0
										? el(
												'p',
												{ className: 'description' },
												__(
													'No tracks added yet. Click "+ Add Track" to add tracks to this release.',
													'mds-release-studio'
												)
										  )
										: el(
												'div',
												{
													style: {
														overflowX: 'auto',
													},
												},
												el(
													'table',
													{
														className:
															'widefat striped mds-rs-tracklist-table',
														style: {
															width: '100%',
															tableLayout: 'auto',
														},
													},
												el(
													'thead',
													null,
													el(
														'tr',
														null,
														el(
															'th',
															{
																style: {
																	width: '54px',
																	paddingLeft: '8px',
																	paddingRight: '4px',
																},
															},
															__(
																'#',
																'mds-release-studio'
															)
														),
														el(
															'th',
															{
																style: {
																	width: '48px',
																	paddingLeft: '4px',
																	paddingRight: '4px',
																},
															},
															__(
																'Disc',
																'mds-release-studio'
															)
														),
														el(
															'th',
															{
																style: {
																	minWidth:
																		'140px',
																},
															},
															__(
																'Track Title',
																'mds-release-studio'
															)
														),
														el(
															'th',
															{
																style: {
																	width: '66px',
																},
															},
															__(
																'Time',
																'mds-release-studio'
															)
														),
														el(
															'th',
															{
																style: {
																	width: '124px',
																	minWidth: '124px',
																},
																title: __(
																	'12-character International Standard Recording Code from your distributor (e.g. USRC17607839).',
																	'mds-release-studio'
																),
															},
															__(
																'ISRC',
																'mds-release-studio'
															)
														),
														el(
															'th',
															{
																style: {
																	width: '132px',
																	minWidth: '132px',
																},
																title: __(
																	'Optional International Standard Musical Work Code from a society like ASCAP, BMI, or SOCAN. Not required to publish.',
																	'mds-release-studio'
																),
															},
															__(
																'ISWC',
																'mds-release-studio'
															)
														),
														el(
															'th',
															{
																style: {
																	width: '48px',
																	textAlign: 'center',
																},
																title: __(
																	'Explicit lyrics / parental advisory',
																	'mds-release-studio'
																),
															},
															__(
																'Exp.',
																'mds-release-studio'
															)
														),
														el(
															'th',
															{
																style: {
																	whiteSpace: 'nowrap',
																},
															},
															__(
																'Actions',
																'mds-release-studio'
															)
														)
													)
												),
												el(
													'tbody',
													null,
													tracklist.map(
														( track, idx ) =>
															el(
																'tr',
																{
																	key: `track-${ idx }`,
																},
																el(
																	'td',
																	{
																		style: {
																			whiteSpace: 'nowrap',
																		},
																	},
																	el(
																		'span',
																		{
																			style: {
																				display: 'inline-flex',
																				alignItems: 'center',
																				gap: '4px',
																			},
																		},
																		el( 'strong', { style: { minWidth: '18px' } }, idx + 1 ),
																		el(
																			'button',
																			{
																				type: 'button',
																				className: 'button-link',
																				disabled: idx === 0,
																				'aria-label': __( 'Move track up', 'mds-release-studio' ),
																				title: __( 'Move track up', 'mds-release-studio' ),
																				style: {
																					textDecoration: 'none',
																					padding: '0 2px',
																					opacity: idx === 0 ? 0.35 : 1,
																				},
																				onClick: () => moveTrack( idx, -1 ),
																			},
																			'↑'
																		),
																		el(
																			'button',
																			{
																				type: 'button',
																				className: 'button-link',
																				disabled: idx === tracklist.length - 1,
																				'aria-label': __( 'Move track down', 'mds-release-studio' ),
																				title: __( 'Move track down', 'mds-release-studio' ),
																				style: {
																					textDecoration: 'none',
																					padding: '0 2px',
																					opacity: idx === tracklist.length - 1 ? 0.35 : 1,
																				},
																				onClick: () => moveTrack( idx, 1 ),
																			},
																			'↓'
																		)
																	)
																),
																el(
																	'td',
																	null,
																	el(
																		'input',
																		{
																			type: 'number',
																			min: 1,
																			className:
																				'small-text',
																			'aria-label':
																				__(
																					'Disc number',
																					'mds-release-studio'
																				),
																			value:
																				track.disc ||
																				1,
																			onChange:
																				(
																					e
																				) =>
																					updateTrack(
																						idx,
																						{
																							disc:
																								Math.max(
																									1,
																									parseInt(
																										e
																											.target
																											.value,
																										10
																									) ||
																										1
																								),
																						}
																					),
																		}
																	)
																),
																el(
																	'td',
																	null,
																	el(
																		'input',
																		{
																			type: 'text',
																			className:
																				'widefat',
																			placeholder:
																				__(
																					'Track title',
																					'mds-release-studio'
																				),
																			'aria-label':
																				__(
																					'Track title',
																					'mds-release-studio'
																				),
																			value:
																				track.title ||
																				'',
																			onChange:
																				(
																					e
																				) =>
																					updateTrack(
																						idx,
																						{
																							title: e
																								.target
																								.value,
																						}
																					),
																		}
																	)
																),
																el(
																	'td',
																	null,
																	el(
																		'input',
																		{
																			type: 'text',
																			className:
																				'widefat',
																			placeholder:
																				'3:45',
																			'aria-label':
																				__(
																					'Duration (mm:ss)',
																					'mds-release-studio'
																				),
																			defaultValue:
																				formatTrackDuration(
																					track.duration
																				),
																			onBlur: (
																				e
																			) =>
																				updateTrack(
																					idx,
																					{
																						duration:
																							parseTrackDuration(
																								e
																									.target
																									.value
																							),
																					}
																				),
																		}
																	)
																),
																el(
																	'td',
																	null,
																	el(
																		'input',
																		{
																			type: 'text',
																			className:
																				'widefat',
																			placeholder:
																				'USRC17607839',
																			'aria-label':
																				__(
																					'ISRC',
																					'mds-release-studio'
																				),
																			value:
																				track.isrc ||
																				'',
																			onChange:
																				(
																					e
																				) =>
																					updateTrack(
																						idx,
																						{
																							isrc: e.target.value
																								.toUpperCase()
																								.replace(
																									/[^A-Z0-9]/g,
																									''
																								),
																						}
																					),
																		}
																	)
																),
																el(
																	'td',
																	null,
																	el(
																		'input',
																		{
																			type: 'text',
																			className:
																				'widefat',
																			placeholder:
																				'T-123.456.789-0',
																			'aria-label':
																				__(
																					'ISWC',
																					'mds-release-studio'
																				),
																			value:
																				track.iswc ||
																				'',
																			onChange:
																				(
																					e
																				) =>
																					updateTrack(
																						idx,
																						{
																							iswc: e.target.value
																								.toUpperCase()
																								.replace(
																									/[^T0-9.\-]/g,
																									''
																								),
																						}
																					),
																		}
																	)
																),
																el(
																	'td',
																	{
																		style: {
																			textAlign:
																				'center',
																		},
																	},
																	el(
																		'input',
																		{
																			type: 'checkbox',
																			'aria-label':
																				__(
																					'Explicit',
																					'mds-release-studio'
																				),
																			checked:
																				Boolean(
																					track.explicit
																				),
																			onChange:
																				(
																					e
																				) =>
																					updateTrack(
																						idx,
																						{
																							explicit:
																								e
																									.target
																									.checked,
																						}
																					),
																		}
																	)
																),
																el(
																	'td',
																	{
																		style: {
																			whiteSpace: 'nowrap',
																		},
																	},
																	( () => {
																		const rowActions = [];
																		if ( hasBackstage ) {
																			rowActions.push( {
																				key: 'lookup',
																				label: __( 'Lookup', 'mds-release-studio' ),
																				onClick: () => {
																					const titleEl = document.getElementById( 'title' );
																					window.dispatchEvent(
																						new CustomEvent( 'mds-backstage:open-track-lookup', {
																							detail: {
																								postId: data.postId,
																								trackIndex: idx,
																								track,
																								artistName: artistTitle || '',
																								releaseTitle: ( titleEl && titleEl.value ) || '',
																								isSingleRelease,
																							},
																						} )
																					);
																				},
																			} );
																		}
																		if ( ! isSingleRelease ) {
																			const linkCount = track.streaming_links && typeof track.streaming_links === 'object'
																				? Object.values( track.streaming_links ).filter( Boolean ).length
																				: 0;
																			rowActions.push( {
																				key: 'links',
																				label: linkCount > 0 ? __( 'Links', 'mds-release-studio' ) + ' (' + linkCount + ')' : __( 'Links', 'mds-release-studio' ),
																				onClick: () =>
																					setTrackLinksModal( {
																						index: idx,
																						title: track.title || __( 'Untitled Track', 'mds-release-studio' ),
																						isrc: track.isrc || '',
																						links: Object.assign( {}, track.streaming_links || {} ),
																					} ),
																			} );
																		}
																		if ( track.track_edit_url ) {
																			rowActions.push( {
																				key: 'edit-track',
																				label: __( 'Edit Track', 'mds-release-studio' ),
																				onClick: () => {
																					window.location.href = track.track_edit_url;
																				},
																			} );
																		}
																		if ( hasBackstage ) {
																			const lyricCount = parseInt( track.lyric_count, 10 ) || ( Array.isArray( track.lyric_ids ) ? track.lyric_ids.length : 0 );
																			rowActions.push( {
																				key: 'lyrics',
																				label: lyricCount > 0
																					? __( 'Lyrics', 'mds-release-studio' ) + ' (' + lyricCount + ')'
																					: __( 'Lyrics', 'mds-release-studio' ),
																				onClick: () =>
																					openTrackModal( 'mds-backstage:open-track-lyrics', idx, track ),
																			} );
																			rowActions.push( {
																				key: 'splits',
																				label: ( ( Array.isArray( track.splits ) && track.splits.length > 0 ) ||
																					( Array.isArray( track.master_splits ) && track.master_splits.length > 0 ) )
																					? __( 'Splits ✓', 'mds-release-studio' )
																					: __( 'Splits', 'mds-release-studio' ),
																				onClick: () =>
																					openTrackModal( 'mds-backstage:open-track-splits', idx, track ),
																			} );
																			rowActions.push( {
																				key: 'sync',
																				label: track.sync &&
																					( track.sync.bpm ||
																						track.sync.key ||
																						track.sync.musical_key ||
																						( track.sync.deliverables &&
																							Object.keys( track.sync.deliverables ).length > 0 ) )
																					? __( 'Sync ✓', 'mds-release-studio' )
																					: __( 'Sync', 'mds-release-studio' ),
																				onClick: () =>
																					openTrackModal( 'mds-backstage:open-track-sync', idx, track ),
																			} );
																		}
																		rowActions.push( {
																			key: 'remove',
																			label: __( 'Remove', 'mds-release-studio' ),
																			destructive: true,
																			onClick: () => removeTrack( idx ),
																		} );

																		return el(
																			'span',
																			{
																				style: {
																					display: 'inline-flex',
																					alignItems: 'center',
																					gap: '6px',
																					whiteSpace: 'nowrap',
																				},
																			},
																			rowActions.map( ( act, aIdx ) =>
																				el(
																					Fragment,
																					{ key: act.key },
																					aIdx > 0 &&
																						el( 'span', { 'aria-hidden': 'true', style: { color: '#c3c4c7' } }, '|' ),
																					el(
																						'button',
																						{
																							type: 'button',
																							className: 'button-link' + ( act.destructive ? ' button-link-delete' : '' ),
																							style: {
																								textDecoration: 'none',
																								padding: 0,
																								color: act.destructive ? '#b32d2e' : undefined,
																							},
																							onClick: act.onClick,
																						},
																						act.label
																					)
																				)
																			)
																		);
																	} )()
																)
															)
													)
												)
												)
										  ),
									el(
										'p',
										{
											className: 'description',
											style: { marginTop: '10px' },
										},
										isSingleRelease
											? __(
													'Track changes save automatically when you click Update / Publish. Single releases use the main Streaming & Audio platform links.',
													'mds-release-studio'
											  )
											: __(
													'Track changes save automatically when you click Update / Publish. Use "Links" on each track to manage per-track streaming links for this EP/Album.',
													'mds-release-studio'
											  )
									)
								),
							trackLinksModal &&
								Modal &&
								el(
									Modal,
									{
										title:
											__( 'Track Streaming Links — ', 'mds-release-studio' ) +
											trackLinksModal.title,
										onRequestClose: () => setTrackLinksModal( null ),
										style: { maxWidth: '640px', width: '100%' },
									},
									el(
										'div',
										{ style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
										el(
											'p',
											{ style: { margin: 0, color: '#50575e', fontSize: '13px' } },
											__(
												'Store individual streaming URLs for this track on EPs and Albums. Click "Save Track Links" then Update the release to persist.',
												'mds-release-studio'
											)
										),
										TRACK_PLATFORMS.map( ( plat ) =>
											el(
												'div',
												{
													key: plat.key,
													style: {
														display: 'grid',
														gridTemplateColumns: '130px 1fr',
														gap: '10px',
														alignItems: 'center',
													},
												},
												el( 'label', { style: { fontWeight: 600, fontSize: '12px' } }, plat.label ),
												el( 'input', {
													type: 'url',
													className: 'regular-text',
													style: { width: '100%' },
													placeholder: 'https://...',
													value: ( trackLinksModal.links && trackLinksModal.links[ plat.key ] ) || '',
													onChange: ( ev ) =>
														setTrackLinksModal( ( prev ) =>
															prev
																? {
																		...prev,
																		links: {
																			...( prev.links || {} ),
																			[ plat.key ]: ev.target.value,
																		},
																  }
																: prev
														),
												} )
											)
										),
										el(
											'div',
											{
												style: {
													display: 'flex',
													justifyContent: 'flex-end',
													gap: '8px',
													marginTop: '10px',
												},
											},
											el(
												ActionButton,
												{
													intent: 'secondary',
													density: 'compact',
													onClick: () => setTrackLinksModal( null ),
												},
												__( 'Cancel', 'mds-release-studio' )
											),
											el(
												ActionButton,
												{
													intent: 'primary',
													density: 'compact',
													disabled: trackLinksBusy,
													onClick: () => {
														const cleaned = {};
														Object.entries( trackLinksModal.links || {} ).forEach( ( [ k, v ] ) => {
															const trimmed = String( v || '' ).trim();
															if ( trimmed ) {
																cleaned[ k ] = trimmed;
															}
														} );
														updateTrack( trackLinksModal.index, {
															streaming_links: cleaned,
														} );
														setTrackLinksModal( null );
													},
												},
												__( 'Save Track Links', 'mds-release-studio' )
											)
										)
									)
								),
							EditorSlot &&
								el( EditorSlot, {
									core: 'release-studio',
									slot: 'release.tracklist-modals',
									postType: 'release',
									context: 'edit',
									renderContext: { postId: data.postId },
								} )
						);
					}

					if ( tab.name === 'tracker' ) {
						const trackedKeys = Object.keys( externalIds );
						const availableToAdd = TRACKED_SERVICE_CATALOG.filter(
							( s ) => ! Object.prototype.hasOwnProperty.call( externalIds, s.key )
						);
						const hasResearch = Boolean( window.mdsCrCptModal );
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							StandardCard &&
								el(
									StandardCard,
									{
										title: __(
											'Tracked Services & IDs',
											'mds-release-studio'
										),
										actions:
											hasResearch &&
											el(
												ActionButton,
												{
													intent: 'secondary',
													density: 'compact',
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
												__(
													'Lookup Release',
													'mds-release-studio'
												)
											),
									},
									trackedKeys.length === 0
										? el(
												'p',
												{ className: 'description' },
												__(
													'No services tracked yet. Add a service below or run Research to discover IDs automatically.',
													'mds-release-studio'
												)
										  )
										: el(
												'table',
												{
													className:
														'widefat striped mds-rs-tracker-ids-table',
												},
												el(
													'thead',
													null,
													el(
														'tr',
														null,
														el(
															'th',
															{ style: { width: '180px' } },
															__( 'Service', 'mds-release-studio' )
														),
														el(
															'th',
															null,
															__( 'Service ID / URL', 'mds-release-studio' )
														),
														el(
															'th',
															{ style: { width: '130px' } },
															__( 'Actions', 'mds-release-studio' )
														)
													)
												),
												el(
													'tbody',
													null,
													trackedKeys.map( ( key ) => {
														const meta = getServiceMeta( key );
														const val = externalIds[ key ] || '';
														const publicUrl = buildServicePublicUrl( key, val );
														return el(
															'tr',
															{ key: `svc-${ key }` },
															el(
																'td',
																null,
																el( 'strong', null, meta.label ),
																el(
																	'div',
																	{ style: { fontSize: '11px', color: '#646970' } },
																	key
																)
															),
															el(
																'td',
																null,
																el( 'input', {
																	type: 'text',
																	className: 'widefat',
																	placeholder: meta.placeholder,
																	'aria-label': meta.label + ' ID',
																	value: val,
																	onChange: ( e ) =>
																		setExternalIds(
																			Object.assign( {}, externalIds, {
																				[ key ]: e.target.value,
																			} )
																		),
																} )
															),
															el(
																'td',
																null,
																el(
																	'div',
																	{ style: { display: 'flex', gap: '6px', alignItems: 'center' } },
																	publicUrl &&
																		( LinkButton
																			? el(
																				LinkButton,
																				{
																					href: publicUrl,
																					target: '_blank',
																					intent: 'secondary',
																					density: 'condensed',
																				},
																				__( 'Open ↗', 'mds-release-studio' )
																			)
																			: el(
																				'a',
																				{
																					href: publicUrl,
																					target: '_blank',
																					rel: 'noopener noreferrer',
																					className: 'button button-small',
																				},
																				__( 'Open ↗', 'mds-release-studio' )
																			) ),
																	el(
																		ActionButton,
																		{
																			intent: 'destructive',
																			density: 'condensed',
																			ariaLabel: __( 'Remove service', 'mds-release-studio' ),
																			onClick: () => removeTrackedService( key ),
																		},
																		'×'
																	)
																)
															)
														);
													} )
												)
										  ),
									el(
										'div',
										{
											style: {
												display: 'flex',
												flexWrap: 'wrap',
												gap: '8px',
												alignItems: 'center',
												marginTop: '12px',
											},
										},
										el(
											'select',
											{
												'aria-label': __( 'Choose service to track', 'mds-release-studio' ),
												value: newServiceKey,
												onChange: ( e ) => setNewServiceKey( e.target.value ),
											},
											el(
												'option',
												{ value: '' },
												__( 'Select a service to add…', 'mds-release-studio' )
											),
											availableToAdd.map( ( svc ) =>
												el(
													'option',
													{ key: svc.key, value: svc.key },
													svc.label
												)
											),
											el(
												'option',
												{ value: '__custom__' },
												__( '+ Custom service…', 'mds-release-studio' )
											)
										),
										'__custom__' === newServiceKey &&
											el( 'input', {
												type: 'text',
												className: 'regular-text',
												placeholder: __( 'e.g. Audiomack, Anghami', 'mds-release-studio' ),
												'aria-label': __( 'Custom service name', 'mds-release-studio' ),
												value: customServiceName,
												onChange: ( e ) => setCustomServiceName( e.target.value ),
											} ),
										el(
											ActionButton,
											{
												intent: 'secondary',
												density: 'compact',
												disabled:
													! newServiceKey ||
													( '__custom__' === newServiceKey && ! customServiceName.trim() ),
												onClick: addTrackedService,
											},
											__( '+ Add Service', 'mds-release-studio' )
										)
									),
									el(
										'p',
										{ className: 'description', style: { marginTop: '8px' } },
										__(
											'Tracked service IDs save automatically when you click Update / Publish.',
											'mds-release-studio'
										)
									)
								),
							EditorSlot &&
								el( EditorSlot, {
									core: 'release-studio',
									slot: 'release.tracker',
									postType: 'release',
									context: 'edit',
									renderContext: {
										postId: data.postId,
										externalIds,
										upc: upcEan,
										artistTitle,
										recordLabel,
										distributor,
									},
								} )
						);
					}

					if ( tab.name === 'streaming' ) {
						const hasResearch = Boolean( window.mdsCrCptModal );
						const validAudioUrl =
							audioPreviewUrl &&
							/^https?:\/\//i.test( audioPreviewUrl );
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							StandardCard &&
								el(
									StandardCard,
									{
										title: __(
											'Streaming Platforms',
											'mds-release-studio'
										),
										actions:
											hasResearch &&
											el(
												ActionButton,
												{
													intent: 'secondary',
													density: 'compact',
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
												__(
													'Lookup Release',
													'mds-release-studio'
												)
											),
									},
									streamingLinks.length === 0
										? el(
												'p',
												{ className: 'description' },
												__(
													'No streaming links added yet. Click "+ Add Streaming Link" or use Lookup Release to populate them automatically.',
													'mds-release-studio'
												)
										  )
										: el(
												'table',
												{
													className:
														'widefat striped mds-rs-streaming-table',
												},
												el(
													'thead',
													null,
													el(
														'tr',
														null,
														el(
															'th',
															{
																style: {
																	width: '210px',
																},
															},
															__(
																'Platform',
																'mds-release-studio'
															)
														),
														el(
															'th',
															null,
															__(
																'Streaming URL',
																'mds-release-studio'
															)
														),
														el(
															'th',
															{
																style: {
																	width: '130px',
																},
															},
															__(
																'Actions',
																'mds-release-studio'
															)
														)
													)
												),
												el(
													'tbody',
													null,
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
																'tr',
																{
																	key: `stream-${ idx }`,
																},
																el(
																	'td',
																	null,
																	el(
																		'select',
																		{
																			className:
																				'widefat',
																			'aria-label':
																				__(
																					'Platform',
																					'mds-release-studio'
																				),
																			value:
																				row.provider ||
																				'',
																			onChange:
																				(
																					e
																				) => {
																					const picked =
																						e
																							.target
																							.value;
																					const next =
																						streamingLinks.slice();
																					const currentUrl =
																						String(
																							( next[ idx ] &&
																								next[ idx ].url ) ||
																								''
																						).trim();
																					const defaultSearch =
																						picked &&
																						data.providerSearchUrls &&
																						data.providerSearchUrls[
																							picked
																						]
																							? data.providerSearchUrls[
																									picked
																							  ]
																							: '';
																					next[
																						idx
																					] = {
																						...next[
																							idx
																						],
																						provider:
																							picked,
																						url:
																							currentUrl !==
																							''
																								? currentUrl
																								: defaultSearch,
																					};
																					setStreamingLinks(
																						next
																					);
																				},
																		},
																		opts.map(
																			(
																				opt
																			) =>
																				el(
																					'option',
																					{
																						key: opt.value,
																						value: opt.value,
																					},
																					opt.label
																				)
																		)
																	)
																),
																el(
																	'td',
																	null,
																	el( 'input', {
																		type: 'url',
																		className:
																			'widefat',
																		placeholder:
																			'https://...',
																		'aria-label':
																			__(
																				'Streaming URL',
																				'mds-release-studio'
																			),
																		value:
																			row.url ||
																			'',
																		onChange:
																			(
																				e
																			) => {
																				const next =
																					streamingLinks.slice();
																				next[
																					idx
																				] = {
																					...next[
																						idx
																					],
																					url: e
																						.target
																						.value,
																				};
																				setStreamingLinks(
																					next
																				);
																			},
																	} )
																),
																el(
																	'td',
																	null,
																	el(
																		'div',
																		{
																			style: {
																				display:
																					'flex',
																				gap: '6px',
																				alignItems:
																					'center',
																			},
																		},
																		row.url &&
																			/^https?:\/\//i.test(
																				row.url
																			) &&
																			( LinkButton
																				? el(
																					LinkButton,
																					{
																						intent: 'secondary',
																						density: 'condensed',
																						href: row.url,
																						target: '_blank',
																					},
																					__(
																						'Open ↗',
																						'mds-release-studio'
																					)
																				)
																				: el(
																					'a',
																					{
																						className:
																							'button button-small',
																						href: row.url,
																						target: '_blank',
																						rel: 'noopener noreferrer',
																					},
																					__(
																						'Open ↗',
																						'mds-release-studio'
																					)
																				) ),
																		el(
																			ActionButton,
																			{
																				intent: 'destructive',
																				density: 'condensed',
																				ariaLabel:
																					__(
																						'Remove streaming link',
																						'mds-release-studio'
																					),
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
																			'×'
																		)
																	)
																)
															);
														}
													)
												)
										  ),
									el(
										'div',
										{ style: { marginTop: '12px' } },
										el(
											ActionButton,
											{
												intent: 'secondary',
												density: 'compact',
												onClick: () => {
													setStreamingLinks( [
														...streamingLinks,
														{
															provider: '',
															url: '',
														},
													] );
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
													streamingLinkIssue(
														row,
														streamingLinks
													),
												addStreamingLinks: ( links ) => {
													const next =
														streamingLinks.slice();
													let added = 0;
													links.forEach( ( row ) => {
														if (
															streamingLinkIssue(
																row,
																next
															)
														) {
															return;
														}
														const provider = String(
															row.provider || ''
														).trim();
														const url = String(
															row.url || ''
														).trim();
														next.push( {
															provider,
															url,
														} );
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
							StandardCard &&
								el(
									StandardCard,
									{
										title: __(
											'Audio Preview',
											'mds-release-studio'
										),
									},
									renderSettingsTable(
										'audio-preview',
										__(
											'Audio Preview',
											'mds-release-studio'
										),
										[
											{
												id: 'audio-preview-url',
												label: __(
													'Preview Audio File',
													'mds-release-studio'
												),
												tooltip: __(
													'Select or paste an MP3/M4A file URL to use as the primary audio preview for this release.',
													'mds-release-studio'
												),
												control: el(
													'div',
													{
														style: {
															display: 'flex',
															gap: '8px',
															alignItems:
																'center',
															flexWrap: 'nowrap',
															width: '100%',
														},
													},
													el(
														'div',
														{
															style: {
																flex: '1 1 0',
																minWidth: 0,
															},
														},
														el( TextControl, {
															label: __(
																'Preview Audio File',
																'mds-release-studio'
															),
															hideLabelFromVision: true,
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
														ActionButton,
														{
															intent: 'secondary',
															density: 'compact',
															style: {
																flexShrink: 0,
															},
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
															ActionButton,
															{
																intent: 'destructive',
																density: 'compact',
																style: {
																	flexShrink: 0,
																},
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
											},
										]
									),
									validAudioUrl &&
										el(
											'div',
											{
												className:
													'mds-audio-player-preview',
												style: { marginTop: '12px' },
											},
											el( 'audio', {
												controls: true,
												preload: 'none',
												src: audioPreviewUrl,
												style: {
													width: '100%',
													maxWidth: '480px',
													display: 'block',
												},
											} )
										)
								)
						);
					}

					// Commerce tab (Store & Buy Links + optional MDS Commerce sub-tabs).
					if ( tab.name === 'commerce' ) {
						const hasCommerceExtension =
							slotRegistry &&
							typeof slotRegistry.getEditorContributions ===
								'function' &&
							slotRegistry.getEditorContributions(
								'release-studio',
								'release.commerce',
								slotFilters
							).length > 0;
						const buyLinksContent = el( EditorDetailStack, {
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
															( LinkButton
																? el(
																	LinkButton,
																	{
																		intent: 'secondary',
																		density: 'condensed',
																		href: row.url,
																		target: '_blank',
																		ariaLabel:
																			__(
																				'Open Buy Now URL in a new tab',
																				'mds-release-studio'
																			),
																	},
																	__( 'Open ↗', 'mds-release-studio' )
																)
																: el(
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
																) ),
														el(
															ActionButton,
															{
																intent: 'destructive',
																density: 'condensed',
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
														ActionButton,
														{
															intent: 'secondary',
															density: 'compact',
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
								],
							} );
						if ( hasCommerceExtension && EditorSlot ) {
							return el(
								'div',
								{ className: 'mds-release-tab-body' },
								el( EditorSlot, {
									core: 'release-studio',
									slot: 'release.commerce',
									postType: 'release',
									context: 'edit',
									renderContext: {
										postId: data.postId,
										buyLinksContent,
									},
								} )
							);
						}
						return el(
							'div',
							{ className: 'mds-release-tab-body' },
							buyLinksContent
						);
					}
					return null;
					},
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
									ActionButton,
									{
										key: vp.id,
										intent:
											viewport === vp.id
												? 'primary'
												: 'secondary',
										density: 'compact',
										className: 'mds-preview-vp-btn',
										'aria-pressed': viewport === vp.id,
										ariaLabel: sprintf(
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
								ActionButton,
								{
									intent: 'secondary',
									density: 'compact',
									loading: previewLoading,
									loadingLabel: __(
										'Refreshing…',
										'mds-release-studio'
									),
									onClick: () =>
										setPreviewTick( ( t ) => t + 1 ),
								},
								__( '↻ Refresh', 'mds-release-studio' )
							),
							data.permalink &&
								( LinkButton
									? el(
										LinkButton,
										{
											href: data.permalink,
											target: '_blank',
											intent: 'secondary',
											density: 'compact',
										},
										__(
											'Open Live Page ↗',
											'mds-release-studio'
										)
									)
									: el(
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
} )( window.wp );
