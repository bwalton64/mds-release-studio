/**
 * Master Lyric Sheet CPT (`lyric`) React + MDS Admin UI SDK Editor.
 *
 * Keeps Free Core WP.org-pristine while exposing neutral extension hooks
 * (`window.MdsLyricEditorExtensions`) for Backstage ISWC Lookup, Lyrics Lookup,
 * AI Audio-to-LRC Sync / Tap-Sync from associated Track audio, AI Assist,
 * and LRCLIB / TTML / DistroKid submission tools.
 *
 * @package MDS\ReleaseStudio
 * @since   3.8.0
 */
( function ( wp ) {
	'use strict';

	if ( ! wp || ! wp.element ) {
		return;
	}

	const { createElement: h, useState, useEffect } = wp.element;
	const { __ } = wp.i18n || { __: ( s ) => s };
	const FormTokenField = wp.components && wp.components.FormTokenField;

	function getUi() {
		return window.MdsAdminUi || {};
	}

	function TooltipLabel( { text, tip } ) {
		const ui = getUi();
		const HelpTooltip = ui.HelpTooltip;
		return h(
			'span',
			{ style: { display: 'inline-flex', alignItems: 'center', gap: '4px' } },
			text,
			HelpTooltip && tip ? h( HelpTooltip, { text: tip } ) : null
		);
	}

	function ActionBtn( props, label ) {
		const ui = getUi();
		if ( ui.ActionButton ) {
			return h( ui.ActionButton, props, label );
		}
		return h(
			'button',
			{
				type: 'button',
				className: 'button ' + ( props.intent === 'primary' ? 'button-primary' : 'button-secondary' ),
				disabled: !! props.disabled,
				onClick: props.onClick,
			},
			props.loading && props.loadingLabel ? props.loadingLabel : label
		);
	}

	function LyricEditorApp( { boot } ) {
		const ui = getUi();
		const Card = ui.StandardCard || ( ( p ) => h( 'div', { className: 'mds-ui-card', style: { background: '#fff', border: '1px solid #dcdcde', borderRadius: '6px', padding: '16px', marginBottom: '16px' } }, p.title ? h( 'h3', { style: { marginTop: 0 } }, p.title ) : null, p.children ) );
		const SettingsTable = ui.SettingsTable;
		const SettingsNotice = ui.SettingsNotice;

		const [ form, setForm ] = useState( () => Object.assign( {
			variant: 'Original',
			iswc: '',
			ownership: 'owned',
			language: 'en',
			explicit: false,
			instrumental: false,
			plain: '',
			synced_lrc: '',
			external_url: '',
			translations: {},
			track_ids: [],
		}, boot.fields || {} ) );

		const [ saving, setSaving ] = useState( false );
		const [ noticeState, setNoticeState ] = useState( null );
		const [ extTick, setExtTick ] = useState( 0 );

		useEffect( function () {
			const onExtReady = () => setExtTick( ( t ) => t + 1 );
			window.addEventListener( 'mds-lyric-extensions-ready', onExtReady );
			return () => window.removeEventListener( 'mds-lyric-extensions-ready', onExtReady );
		}, [] );

		useEffect( function () {
			const el = document.getElementById( 'mds_lyric_editor_payload' );
			if ( el ) {
				el.value = JSON.stringify( form );
			}
		}, [ form ] );

		function patch( updates ) {
			setForm( ( prev ) => Object.assign( {}, prev, updates ) );
		}

		function showNotice( status, message ) {
			setNoticeState( { status, message } );
		}

		function saveAjax() {
			if ( ! boot.postId || saving ) {
				return;
			}
			setSaving( true );
			wp.apiFetch( {
				url: boot.restUrl + boot.postId,
				method: 'POST',
				headers: { 'X-WP-Nonce': boot.nonce },
				data: form,
			} )
				.then( function ( res ) {
					if ( res && res.data && res.data.fields ) {
						setForm( res.data.fields );
					}
					showNotice( 'success', ( res && res.message ) || __( 'Lyric Sheet saved and synced across linked Tracks & Releases.', 'mds-release-studio' ) );
				} )
				.catch( function ( err ) {
					showNotice( 'error', ( err && err.message ) || __( 'Failed to save Lyric Sheet.', 'mds-release-studio' ) );
				} )
				.finally( function () {
					setSaving( false );
				} );
		}

		const allTracks = Array.isArray( boot.allTracks ) ? boot.allTracks : [];
		const trackLabelById = {};
		const trackIdByLabel = {};
		allTracks.forEach( ( t ) => {
			const lbl = t.title + ( t.isrc ? ' [' + t.isrc + ']' : '' ) + ' #' + t.id;
			trackLabelById[ t.id ] = lbl;
			trackIdByLabel[ lbl ] = t.id;
		} );
		const selectedTrackTokens = ( form.track_ids || [] ).map( ( id ) => trackLabelById[ id ] ).filter( Boolean );
		const linkedTracks = allTracks.filter( ( t ) => ( form.track_ids || [] ).includes( t.id ) );

		const ext = window.MdsLyricEditorExtensions || {};
		const extContext = {
			postId: boot.postId,
			title: ( document.getElementById( 'title' ) && document.getElementById( 'title' ).value ) || boot.title || '',
			artistName: boot.artistName || ( linkedTracks[ 0 ] && linkedTracks[ 0 ].artist_name ) || '',
			albumName: boot.albumName || ( linkedTracks[ 0 ] && linkedTracks[ 0 ].album_name ) || '',
			linkedTracks,
			form,
			patch,
			notice: showNotice,
			saveAjax,
		};

		const renderRows = ( rows, label ) =>
			SettingsTable
				? h( SettingsTable, { label, sections: [ { id: 'main', rows } ] } )
				: h( 'div', null, rows.map( ( r ) => h( 'div', { key: r.id, style: { marginBottom: '12px' } }, h( 'label', { style: { display: 'block', fontWeight: 600, marginBottom: '4px' } }, r.label ), r.control ) ) );

		const presets = Array.isArray( boot.variantPresets ) ? boot.variantPresets : [ 'Original', 'Radio Edit', 'Clean', 'Explicit', 'Acoustic', 'Live', 'Remix', 'Disco Mix' ];

		return h(
			'div',
			{ className: 'mds-rs-lyric-editor-app', style: { display: 'flex', flexDirection: 'column', gap: '16px' }, 'data-ext-tick': extTick },
			noticeState && SettingsNotice
				? h( SettingsNotice, { status: noticeState.status }, noticeState.message )
				: null,

			// 1. Lyrics Tools Card (at top: Lookup, Polish & Translate, AI Audio Sync, Export / Submission).
			typeof ext.renderToolsCard === 'function' ? ext.renderToolsCard( extContext ) : null,

			// 2. Lyrics Details Card (uses native WordPress Publish / Update button — no duplicate Save button).
			h(
				Card,
				{
					title: __( 'Lyrics Details', 'mds-release-studio' ),
				},
				renderRows( [
					{
						id: 'lyric-variant',
						label: h( TooltipLabel, {
							text: __( 'Variation', 'mds-release-studio' ),
							tip: __( 'Distinguishes alternate lyric versions of the same Master Track (e.g. Original, Radio Edit, Clean, Disco Mix, Acoustic, Live).', 'mds-release-studio' ),
						} ),
						control: h(
							'div',
							null,
							h( 'input', {
								type: 'text',
								list: 'mds_lyric_variant_presets_react',
								className: 'regular-text',
								value: form.variant || 'Original',
								placeholder: 'Original, Radio Edit, Clean, Disco Mix',
								onChange: ( e ) => patch( { variant: e.target.value } ),
							} ),
							h(
								'datalist',
								{ id: 'mds_lyric_variant_presets_react' },
								presets.map( ( p ) => h( 'option', { key: p, value: p } ) )
							)
						),
					},
					{
						id: 'lyric-iswc',
						label: h( TooltipLabel, {
							text: __( 'Composition ISWC', 'mds-release-studio' ),
							tip: __( 'International Standard Musical Work Code tying these lyrics to the underlying musical composition at ASCAP, BMI, SOCAN, and The MLC.', 'mds-release-studio' ),
						} ),
						control: h(
							'div',
							{ style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
							h( 'input', {
								type: 'text',
								className: 'regular-text code',
								value: form.iswc || '',
								placeholder: 'T-123.456.789-0',
								onChange: ( e ) => patch( { iswc: e.target.value } ),
							} ),
							typeof ext.renderIswcAction === 'function' ? ext.renderIswcAction( extContext ) : null
						),
					},
					{
						id: 'lyric-ownership',
						label: h( TooltipLabel, {
							text: __( 'Ownership & Rights Mode', 'mds-release-studio' ),
							tip: __( 'Controls copyright guardrails: Original/Owned allows full DSP display & export; Licensed marks cover/co-write print rights; Link Only restricts public display to an external URL.', 'mds-release-studio' ),
						} ),
						control: h(
							'select',
							{
								value: form.ownership || 'owned',
								onChange: ( e ) => patch( { ownership: e.target.value } ),
							},
							h( 'option', { value: 'owned' }, __( 'Original / Owned (Full Export & Display)', 'mds-release-studio' ) ),
							h( 'option', { value: 'licensed' }, __( 'Licensed (Cover / Co-Write Print Rights)', 'mds-release-studio' ) ),
							h( 'option', { value: 'link_only' }, __( 'Link Only (External URL Only)', 'mds-release-studio' ) )
						),
					},
					{
						id: 'lyric-lang-flags',
						label: h( TooltipLabel, {
							text: __( 'Language & Advisory', 'mds-release-studio' ),
							tip: __( 'ISO 639-1 two-letter language code (e.g. en, es, fr) plus Explicit and Instrumental flags required by Apple Music, Spotify, and LRCLIB.', 'mds-release-studio' ),
						} ),
						control: h(
							'div',
							{ style: { display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' } },
							h( 'input', {
								type: 'text',
								className: 'small-text',
								value: form.language || 'en',
								placeholder: 'en',
								onChange: ( e ) => patch( { language: e.target.value } ),
							} ),
							h(
								'label',
								{ style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
								h( 'input', {
									type: 'checkbox',
									checked: !! form.explicit,
									onChange: ( e ) => patch( { explicit: !! e.target.checked } ),
								} ),
								__( 'Explicit', 'mds-release-studio' )
							),
							h(
								'label',
								{ style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
								h( 'input', {
									type: 'checkbox',
									checked: !! form.instrumental,
									onChange: ( e ) => patch( { instrumental: !! e.target.checked } ),
								} ),
								__( 'Instrumental (No Lyrics)', 'mds-release-studio' )
							)
						),
					},
					{
						id: 'lyric-plain',
						label: h( TooltipLabel, {
							text: __( 'Plain Lyrics', 'mds-release-studio' ),
							tip: __( 'Clean, un-timestamped lyrics formatted for DistroKid, Apple Music, Musixmatch, and US Copyright Office deposit. Avoid section headers like [Chorus] for DistroKid.', 'mds-release-studio' ),
						} ),
						control: h( 'textarea', {
							rows: 10,
							className: 'large-text',
							style: { fontFamily: 'monospace' },
							value: form.plain || '',
							placeholder: __( 'Enter plain song lyrics here…', 'mds-release-studio' ),
							onChange: ( e ) => patch( { plain: e.target.value } ),
						} ),
					},
					{
						id: 'lyric-synced',
						label: h( TooltipLabel, {
							text: __( 'Time-Synced Lyrics (LRC)', 'mds-release-studio' ),
							tip: __( 'Line-by-line timestamped lyrics in standard [mm:ss.xx] LRC format used by Spotify, Apple Music, LRCLIB, and live karaoke players. Build automatically from associated Track audio above.', 'mds-release-studio' ),
						} ),
						control: h( 'textarea', {
							rows: 10,
							className: 'large-text',
							style: { fontFamily: 'monospace' },
							value: form.synced_lrc || '',
							placeholder: '[00:12.40] Line one…',
							onChange: ( e ) => patch( { synced_lrc: e.target.value } ),
						} ),
					},
					{
						id: 'lyric-translations',
						label: h( TooltipLabel, {
							text: __( 'Translations', 'mds-release-studio' ),
							tip: __( 'Saved AI or manual translations of this Lyric Sheet keyed by ISO language code (e.g. ES, FR, DE). Generate translations via Lyrics Tools -> Polish & Translate above.', 'mds-release-studio' ),
						} ),
						control: ( () => {
							const trans = ( form.translations && typeof form.translations === 'object' && ! Array.isArray( form.translations ) ) ? form.translations : {};
							const langs = Object.keys( trans );
							if ( langs.length === 0 ) {
								return h( 'span', { className: 'description' }, __( 'No translations saved yet. Use AI Translate in Lyrics Tools above to generate and save translated lyric sheets.', 'mds-release-studio' ) );
							}
							return h(
								'div',
								{ style: { display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' } },
								langs.map( ( lcode ) => h(
									'div',
									{ key: lcode, style: { border: '1px solid #dcdcde', borderRadius: '4px', padding: '10px', background: '#f9f9f9' } },
									h(
										'div',
										{ style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' } },
										h( 'strong', null, lcode.toUpperCase() ),
										h(
											'button',
											{
												type: 'button',
												className: 'button-link button-link-delete',
												onClick: () => {
													const next = Object.assign( {}, trans );
													delete next[ lcode ];
													patch( { translations: next } );
												},
											},
											__( 'Remove', 'mds-release-studio' )
										)
									),
									h( 'textarea', {
										rows: 6,
										className: 'large-text',
										style: { fontFamily: 'monospace' },
										value: trans[ lcode ] || '',
										onChange: ( e ) => {
											const next = Object.assign( {}, trans );
											next[ lcode ] = e.target.value;
											patch( { translations: next } );
										},
									} )
								) )
							);
						} )(),
					},
					{
						id: 'lyric-external-url',
						label: h( TooltipLabel, {
							text: __( 'External Lyrics URL', 'mds-release-studio' ),
							tip: __( 'Optional licensed third-party lyrics page (e.g. Genius, Musixmatch, LyricFind). Required when Ownership Mode is set to Link Only.', 'mds-release-studio' ),
						} ),
						control: h( 'input', {
							type: 'url',
							className: 'large-text',
							value: form.external_url || '',
							placeholder: 'https://genius.com/...',
							onChange: ( e ) => patch( { external_url: e.target.value } ),
						} ),
					},
					{
						id: 'lyric-tracks',
						label: h( TooltipLabel, {
							text: __( 'Linked Master Tracks', 'mds-release-studio' ),
							tip: __( 'Master Tracks associated with this Lyric Sheet. Linking a Track lets AI Sync & Tap-Sync automatically load that Track’s full-length audio (SoundCloud, Local Upload, or Dropbox/Google Drive).', 'mds-release-studio' ),
						} ),
						control: FormTokenField
							? h( FormTokenField, {
								label: '',
								value: selectedTrackTokens,
								suggestions: Object.keys( trackIdByLabel ),
								help: __( 'Type to search and link Master Tracks to this Lyric Sheet.', 'mds-release-studio' ),
								onChange: ( tokens ) => {
									const ids = tokens.map( ( t ) => trackIdByLabel[ t ] ).filter( Boolean );
									patch( { track_ids: ids } );
								},
							} )
							: h( 'em', null, __( 'Tag selector unavailable.', 'mds-release-studio' ) ),
					},
				].filter( Boolean ), __( 'Lyrics Details', 'mds-release-studio' ) )
			)
		);
	}

	function mount() {
		const root = document.getElementById( 'mds-rs-lyric-editor-root' );
		if ( ! root || ! window.mdsLyricEditorData ) {
			return;
		}
		if ( wp.element.createRoot ) {
			wp.element.createRoot( root ).render( h( LyricEditorApp, { boot: window.mdsLyricEditorData } ) );
		} else if ( wp.element.render ) {
			wp.element.render( h( LyricEditorApp, { boot: window.mdsLyricEditorData } ), root );
		}
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', mount );
	} else {
		mount();
	}
} )( window.wp );
