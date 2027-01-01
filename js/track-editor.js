/**
 * Master Track CPT (`track`) React + MDS Admin UI SDK Editor.
 *
 * Keeps Free Core WP.org-pristine while exposing neutral extension hooks
 * (`window.MdsTrackEditorExtensions`) for Backstage ISRC/ISWC Lookup,
 * SoundCloud Picker, Splits & Ownership, and Sync & AI Metadata tabs.
 *
 * @package MDS\ReleaseStudio
 * @since   3.8.0
 */
( function ( wp ) {
	'use strict';

	if ( ! wp || ! wp.element ) {
		return;
	}

	const { createElement: h, useState, useEffect, Fragment } = wp.element;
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

	function TrackEditorApp( { boot } ) {
		const ui = getUi();
		const Card = ui.StandardCard || ( ( p ) => h( 'div', { className: 'mds-ui-card', style: { background: '#fff', border: '1px solid #dcdcde', borderRadius: '6px', padding: '16px', marginBottom: '16px' } }, p.title ? h( 'h3', { style: { marginTop: 0 } }, p.title ) : null, p.children ) );
		const SettingsTable = ui.SettingsTable;
		const SettingsNotice = ui.SettingsNotice;
		const TabNav = ui.TabNav;

		const [ form, setForm ] = useState( () => Object.assign( {
			isrc: '',
			iswc: '',
			pro_work_ids: {},
			duration_seconds: 0,
			explicit: false,
			soundcloud_urn: '',
			audio_attachment_id: 0,
			audio_attachment_url: '',
			audio_filename: '',
			audio_external_url: '',
			audio_primary_url: '',
			lyric_ids: [],
			release_ids: [],
			composition_splits: [],
			master_splits: [],
			sync: {},
		}, boot.fields || {} ) );

		const [ activeTab, setActiveTab ] = useState( 'details' );
		const [ saving, setSaving ] = useState( false );
		const [ noticeState, setNoticeState ] = useState( null );
		const [ extTick, setExtTick ] = useState( 0 );

		// Re-render if Backstage registers extensions after mount.
		useEffect( function () {
			const onExtReady = () => setExtTick( ( t ) => t + 1 );
			window.addEventListener( 'mds-track-extensions-ready', onExtReady );
			return () => window.removeEventListener( 'mds-track-extensions-ready', onExtReady );
		}, [] );

		// Keep hidden payload synced for WordPress "Update" / "Publish" button.
		useEffect( function () {
			const el = document.getElementById( 'mds_track_editor_payload' );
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
					showNotice( 'success', ( res && res.message ) || __( 'Track saved and synced across linked Releases.', 'mds-release-studio' ) );
				} )
				.catch( function ( err ) {
					showNotice( 'error', ( err && err.message ) || __( 'Failed to save Track.', 'mds-release-studio' ) );
				} )
				.finally( function () {
					setSaving( false );
				} );
		}

		function openLocalAudioPicker() {
			if ( ! wp.media ) {
				showNotice( 'error', __( 'WordPress Media Library is unavailable on this screen.', 'mds-release-studio' ) );
				return;
			}
			const frame = wp.media( {
				title: __( 'Select Full-Length Track Audio', 'mds-release-studio' ),
				library: { type: 'audio' },
				button: { text: __( 'Use This Audio File', 'mds-release-studio' ) },
				multiple: false,
			} );
			frame.on( 'select', function () {
				const att = frame.state().get( 'selection' ).first().toJSON();
				if ( att && att.id ) {
					patch( {
						audio_attachment_id: att.id,
						audio_attachment_url: att.url || '',
						audio_filename: att.filename || att.title || '',
						audio_primary_url: att.url || form.audio_primary_url,
					} );
					showNotice( 'success', __( 'Full-length audio file attached. Ready for Sync AI & Lyric Transcription.', 'mds-release-studio' ) );
				}
			} );
			frame.open();
		}

		// Extension registry hooks (populated by mds-backstage when active).
		const ext = window.MdsTrackEditorExtensions || {};
		const extContext = {
			postId: boot.postId,
			title: ( document.getElementById( 'title' ) && document.getElementById( 'title' ).value ) || boot.title || '',
			artistName: boot.artistName || '',
			form,
			patch,
			notice: showNotice,
			saveAjax,
		};

		// Tag-cloud token helpers for Linked Lyric Sheets (1:N).
		const allLyrics = Array.isArray( boot.allLyrics ) ? boot.allLyrics : [];
		const lyricLabelById = {};
		const lyricIdByLabel = {};
		allLyrics.forEach( ( l ) => {
			const lbl = l.title + ' (' + ( l.variant || 'Original' ) + ') #' + l.id;
			lyricLabelById[ l.id ] = lbl;
			lyricIdByLabel[ lbl ] = l.id;
		} );
		const selectedLyricTokens = ( form.lyric_ids || [] ).map( ( id ) => lyricLabelById[ id ] ).filter( Boolean );

		// Tag-cloud token helpers for Used On Releases.
		const allReleases = Array.isArray( boot.allReleases ) ? boot.allReleases : [];
		const releaseLabelById = {};
		const releaseIdByLabel = {};
		allReleases.forEach( ( r ) => {
			const lbl = r.title + ' #' + r.id;
			releaseLabelById[ r.id ] = lbl;
			releaseIdByLabel[ lbl ] = r.id;
		} );
		const selectedReleaseTokens = ( form.release_ids || [] ).map( ( id ) => releaseLabelById[ id ] ).filter( Boolean );

		const tabs = [
			{ id: 'details', label: __( 'Track Details & Audio', 'mds-release-studio' ) },
		];
		if ( typeof ext.renderSplitsTab === 'function' ) {
			tabs.push( { id: 'splits', label: __( 'Splits & Ownership', 'mds-release-studio' ) } );
		}
		if ( typeof ext.renderSyncTab === 'function' ) {
			tabs.push( { id: 'sync', label: __( 'Sync & AI Metadata', 'mds-release-studio' ) } );
		}

		const renderRows = ( rows, label ) =>
			SettingsTable
				? h( SettingsTable, { label, sections: [ { id: 'main', rows } ] } )
				: h( 'div', null, rows.map( ( r ) => h( 'div', { key: r.id, style: { marginBottom: '12px' } }, h( 'label', { style: { display: 'block', fontWeight: 600, marginBottom: '4px' } }, r.label ), r.control ) ) );

		const ascapId = ( form.pro_work_ids && form.pro_work_ids.ASCAP ) || '';
		const bmiId = ( form.pro_work_ids && form.pro_work_ids.BMI ) || '';
		const socanId = ( form.pro_work_ids && form.pro_work_ids.SOCAN ) || '';

		function updateProWorkId( society, val ) {
			const next = Object.assign( {}, form.pro_work_ids || {} );
			if ( String( val || '' ).trim() ) {
				next[ society ] = String( val ).trim();
			} else {
				delete next[ society ];
			}
			patch( { pro_work_ids: next } );
		}

		const detailsTabContent = h(
			'div',
			{ style: { display: 'flex', flexDirection: 'column', gap: '16px' } },
			// 1. Core Identifiers Card.
			h(
				Card,
				{
					title: __( 'Master Recording Identifiers', 'mds-release-studio' ),
					actions: ActionBtn( {
						intent: 'primary',
						density: 'compact',
						loading: saving,
						loadingLabel: __( 'Saving…', 'mds-release-studio' ),
						disabled: saving || ! boot.postId,
						onClick: saveAjax,
					}, __( 'Save Track', 'mds-release-studio' ) ),
				},
				renderRows( [
					{
						id: 'track-isrc',
						label: h( TooltipLabel, {
							text: __( 'ISRC (Master Recording)', 'mds-release-studio' ),
							tip: __( '12-character International Standard Recording Code uniquely identifying this sound recording across DSPs, SoundExchange, and royalty reports (e.g. USRC17607839).', 'mds-release-studio' ),
						} ),
						control: h(
							'div',
							{ style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
							h( 'input', {
								type: 'text',
								className: 'regular-text code',
								value: form.isrc || '',
								placeholder: 'USRC17607839',
								onChange: ( e ) => patch( { isrc: e.target.value } ),
							} ),
							typeof ext.renderIsrcAction === 'function' ? ext.renderIsrcAction( extContext ) : null
						),
					},
					{
						id: 'track-iswc',
						label: h( TooltipLabel, {
							text: __( 'ISWC (Composition)', 'mds-release-studio' ),
							tip: __( 'International Standard Musical Work Code identifying the underlying musical composition/lyrics across ASCAP, BMI, SOCAN, and The MLC (e.g. T-123.456.789-0).', 'mds-release-studio' ),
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
						id: 'track-pro-work-ids',
						label: h( TooltipLabel, {
							text: __( 'PRO Work IDs', 'mds-release-studio' ),
							tip: __( 'Work registration IDs assigned by Performing Rights Organizations (ASCAP, BMI, SOCAN) to link this recording to your publishing royalty account.', 'mds-release-studio' ),
						} ),
						control: h(
							'div',
							{ style: { display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' } },
							SettingsNotice
								? h(
									SettingsNotice,
									{ status: 'info' },
									h( 'strong', null, __( 'Tip — Auto-Ingest PRO Work IDs & ISWCs via MDS Portal Autofill Extension:', 'mds-release-studio' ) ),
									' ',
									__( '1. Open ASCAP Member Access (Works), BMI Repertoire, or SOCAN in Chrome/Edge. 2. Click the MDS Portal Autofill extension icon and choose "Pull PRO Works". 3. Click "Sync to WordPress" to automatically populate Work IDs and ISWCs across matching Master Tracks.', 'mds-release-studio' )
								)
								: null,
							h(
								'div',
								{ style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
								h( 'input', {
									type: 'text',
									className: 'regular-text code',
									style: { width: '180px' },
									value: ascapId,
									placeholder: __( 'ASCAP Work ID', 'mds-release-studio' ),
									'aria-label': __( 'ASCAP Work ID', 'mds-release-studio' ),
									onChange: ( e ) => updateProWorkId( 'ASCAP', e.target.value ),
								} ),
								h( 'input', {
									type: 'text',
									className: 'regular-text code',
									style: { width: '180px' },
									value: bmiId,
									placeholder: __( 'BMI Work ID', 'mds-release-studio' ),
									'aria-label': __( 'BMI Work ID', 'mds-release-studio' ),
									onChange: ( e ) => updateProWorkId( 'BMI', e.target.value ),
								} ),
								h( 'input', {
									type: 'text',
									className: 'regular-text code',
									style: { width: '180px' },
									value: socanId,
									placeholder: __( 'SOCAN Work ID', 'mds-release-studio' ),
									'aria-label': __( 'SOCAN Work ID', 'mds-release-studio' ),
									onChange: ( e ) => updateProWorkId( 'SOCAN', e.target.value ),
								} )
							)
						),
					},
					{
						id: 'track-duration',
						label: h( TooltipLabel, {
							text: __( 'Duration (seconds)', 'mds-release-studio' ),
							tip: __( 'Exact length of the master recording in whole seconds (e.g. 214 for 3:34). Used for DDEX, LRCLIB lyric matching, and schema duration.', 'mds-release-studio' ),
						} ),
						control: h(
							'div',
							{ style: { display: 'flex', gap: '12px', alignItems: 'center' } },
							h( 'input', {
								type: 'number',
								min: 0,
								className: 'small-text',
								value: form.duration_seconds || 0,
								onChange: ( e ) => patch( { duration_seconds: Math.max( 0, parseInt( e.target.value, 10 ) || 0 ) } ),
							} ),
							h(
								'label',
								{ style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
								h( 'input', {
									type: 'checkbox',
									checked: !! form.explicit,
									onChange: ( e ) => patch( { explicit: !! e.target.checked } ),
								} ),
								__( 'Explicit Content', 'mds-release-studio' )
							)
						),
					},
				], __( 'Master Recording Identifiers', 'mds-release-studio' ) )
			),

			// 2. Full-Length Audio Sources Card (powers AI BPM/Moods/Style & Synced Lyrics).
			h(
				Card,
				{
					title: __( 'Full-Length Audio Sources (For AI Sync, BPM, Moods & Lyrics)', 'mds-release-studio' ),
				},
				renderRows( [
					{
						id: 'track-sc-urn',
						label: h( TooltipLabel, {
							text: __( 'SoundCloud Track URN', 'mds-release-studio' ),
							tip: __( 'SoundCloud Artist Pro track identifier (e.g. soundcloud:tracks:123456789). Streams full-length audio for AI BPM/Moods analysis and Time-Synced Lyrics without uploading files.', 'mds-release-studio' ),
						} ),
						control: h(
							'div',
							{ style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
							h( 'input', {
								type: 'text',
								className: 'regular-text code',
								value: form.soundcloud_urn || '',
								placeholder: 'soundcloud:tracks:123456789',
								onChange: ( e ) => patch( { soundcloud_urn: e.target.value } ),
							} ),
							typeof ext.renderSoundCloudAction === 'function' ? ext.renderSoundCloudAction( extContext ) : null
						),
					},
					{
						id: 'track-local-audio',
						label: h( TooltipLabel, {
							text: __( 'Local Audio File (Upload)', 'mds-release-studio' ),
							tip: __( 'Upload or select a full-length MP3, WAV, M4A, or FLAC master file in your WordPress Media Library. Used directly by AI Sync analysis and Lyric Tap-Sync / AI Transcription.', 'mds-release-studio' ),
						} ),
						control: h(
							'div',
							{ style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
							ActionBtn( { intent: 'secondary', density: 'compact', onClick: openLocalAudioPicker }, form.audio_attachment_id ? __( 'Replace Audio File', 'mds-release-studio' ) : __( 'Upload / Select Audio', 'mds-release-studio' ) ),
							form.audio_attachment_id
								? h(
									Fragment,
									null,
									h( 'code', null, form.audio_filename || ( '#' + form.audio_attachment_id ) ),
									ActionBtn( {
										intent: 'tertiary',
										density: 'compact',
										onClick: () => patch( { audio_attachment_id: 0, audio_attachment_url: '', audio_filename: '' } ),
									}, __( 'Remove', 'mds-release-studio' ) )
								)
								: h( 'span', { className: 'description' }, __( 'No local file attached.', 'mds-release-studio' ) )
						),
					},
					{
						id: 'track-cloud-audio',
						label: h( TooltipLabel, {
							text: __( 'Cloud Audio URL (Dropbox / Google Drive / Direct)', 'mds-release-studio' ),
							tip: __( 'Paste a Dropbox share link, Google Drive share link, or direct MP3/WAV URL. Dropbox (?dl=0) and Google Drive view links are automatically normalized for playback and AI analysis.', 'mds-release-studio' ),
						} ),
						control: h( 'input', {
							type: 'url',
							className: 'large-text',
							value: form.audio_external_url || '',
							placeholder: 'https://www.dropbox.com/s/.../master.mp3?dl=0  or  https://drive.google.com/file/d/.../view',
							onChange: ( e ) => patch( { audio_external_url: e.target.value } ),
						} ),
					},
				], __( 'Full-Length Audio Sources', 'mds-release-studio' ) )
			),

			// 3. Relationships Card (Tag-Cloud Selectors for 1:N Lyrics & Used On Releases).
			h(
				Card,
				{
					title: __( 'Linked Lyric Variations & Releases', 'mds-release-studio' ),
					actions: boot.newLyricUrl
						? h( 'a', { href: boot.newLyricUrl, className: 'button button-secondary button-small' }, __( 'Add New Lyric Sheet', 'mds-release-studio' ) )
						: null,
				},
				renderRows( [
					{
						id: 'track-lyrics',
						label: h( TooltipLabel, {
							text: __( 'Linked Lyric Sheets (1:N)', 'mds-release-studio' ),
							tip: __( 'A single Master Track can have multiple Lyric Sheet variations (e.g. Original, Radio Edit, Clean, Acoustic, Translation). Type to search and attach Lyric Sheets.', 'mds-release-studio' ),
						} ),
						control: FormTokenField
							? h( FormTokenField, {
								label: '',
								value: selectedLyricTokens,
								suggestions: Object.keys( lyricIdByLabel ),
								help: __( 'Select one or more Lyric Sheet variations for this track.', 'mds-release-studio' ),
								onChange: ( tokens ) => {
									const ids = tokens.map( ( t ) => lyricIdByLabel[ t ] ).filter( Boolean );
									patch( { lyric_ids: ids } );
								},
							} )
							: h( 'em', null, __( 'Tag selector unavailable.', 'mds-release-studio' ) ),
					},
					{
						id: 'track-releases',
						label: h( TooltipLabel, {
							text: __( 'Used On Releases', 'mds-release-studio' ),
							tip: __( 'Releases that include this Master Track. Changes saved to this Master Track automatically propagate to every linked Release.', 'mds-release-studio' ),
						} ),
						control: FormTokenField
							? h( FormTokenField, {
								label: '',
								value: selectedReleaseTokens,
								suggestions: Object.keys( releaseIdByLabel ),
								help: __( 'Type to link or unlink Releases using this Master Track.', 'mds-release-studio' ),
								onChange: ( tokens ) => {
									const ids = tokens.map( ( t ) => releaseIdByLabel[ t ] ).filter( Boolean );
									patch( { release_ids: ids } );
								},
							} )
							: h( 'em', null, __( 'Tag selector unavailable.', 'mds-release-studio' ) ),
					},
				], __( 'Linked Lyric Variations & Releases', 'mds-release-studio' ) )
			)
		);

		return h(
			'div',
			{ className: 'mds-rs-track-editor-app', 'data-ext-tick': extTick },
			noticeState && SettingsNotice
				? h( 'div', { style: { marginBottom: '12px' } }, h( SettingsNotice, { status: noticeState.status }, noticeState.message ) )
				: null,
			tabs.length > 1 && TabNav
				? h( 'div', { style: { marginBottom: '16px' } }, h( TabNav, {
					tabs: tabs.map( ( t ) => ( { id: t.id, label: t.label } ) ),
					activeTab,
					onSelect: setActiveTab,
				} ) )
				: ( tabs.length > 1
					? h( 'div', { style: { display: 'flex', gap: '8px', marginBottom: '16px', borderBottom: '1px solid #dcdcde', paddingBottom: '8px' } },
						tabs.map( ( t ) => ActionBtn( {
							key: t.id,
							intent: activeTab === t.id ? 'primary' : 'secondary',
							density: 'compact',
							onClick: () => setActiveTab( t.id ),
						}, t.label ) )
					)
					: null ),
			activeTab === 'details' ? detailsTabContent : null,
			activeTab === 'splits' && typeof ext.renderSplitsTab === 'function' ? ext.renderSplitsTab( extContext ) : null,
			activeTab === 'sync' && typeof ext.renderSyncTab === 'function' ? ext.renderSyncTab( extContext ) : null
		);
	}

	function mount() {
		const root = document.getElementById( 'mds-rs-track-editor-root' );
		if ( ! root || ! window.mdsTrackEditorData ) {
			return;
		}
		if ( wp.element.createRoot ) {
			wp.element.createRoot( root ).render( h( TrackEditorApp, { boot: window.mdsTrackEditorData } ) );
		} else if ( wp.element.render ) {
			wp.element.render( h( TrackEditorApp, { boot: window.mdsTrackEditorData } ), root );
		}
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', mount );
	} else {
		mount();
	}
} )( window.wp );
