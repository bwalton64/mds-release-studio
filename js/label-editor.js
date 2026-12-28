( function ( wp ) {
	const { createElement: el, Fragment, useEffect, useRef, useState } = wp.element;
	const { TextControl, ToggleControl, SelectControl, Modal, Spinner, Notice } = wp.components;
	const { __ } = wp.i18n;
	const ui = window.MdsAdminUi || {};
	const {
		StandardCard,
		PostTypeEditorWorkspace,
		PostTypeInfoExtensions,
		SettingsTable,
		SettingsNotice,
		ActionButton,
		LinkButton,
	} = ui;
	const data = window.mdsLabelEditorData || {};
	const mount = document.getElementById( 'mds-label-editor-root' );

	const VIEWPORTS = [
		{ id: 'desktop', label: __( 'Desktop', 'mds-release-studio' ), width: '100%', icon: 'dashicons-desktop' },
		{ id: 'tablet', label: __( 'Tablet', 'mds-release-studio' ), width: '768px', icon: 'dashicons-tablet' },
		{ id: 'mobile', label: __( 'Mobile', 'mds-release-studio' ), width: '390px', icon: 'dashicons-smartphone' },
	];

	const PRO_OPTIONS = [
		{ label: __( '— Select Royalty Society —', 'mds-release-studio' ), value: '' },
		{ label: 'ASCAP (US)', value: 'ASCAP' },
		{ label: 'BMI (US)', value: 'BMI' },
		{ label: 'SESAC (US)', value: 'SESAC' },
		{ label: 'GMR (US)', value: 'GMR' },
		{ label: 'SOCAN (Canada)', value: 'SOCAN' },
		{ label: 'PRS for Music (UK)', value: 'PRS' },
		{ label: 'GEMA (Germany)', value: 'GEMA' },
		{ label: 'SACEM (France)', value: 'SACEM' },
		{ label: 'APRA AMCOS (Australia / NZ)', value: 'APRA' },
		{ label: 'JASRAC (Japan)', value: 'JASRAC' },
	];

	const COUNTRY_OPTIONS = [
		{ label: __( '— Select Country or Region —', 'mds-release-studio' ), value: '' },
		{ label: 'United States', value: 'United States' },
		{ label: 'United Kingdom', value: 'United Kingdom' },
		{ label: 'Canada', value: 'Canada' },
		{ label: 'Australia', value: 'Australia' },
		{ label: 'Germany', value: 'Germany' },
		{ label: 'France', value: 'France' },
		{ label: 'Japan', value: 'Japan' },
		{ label: 'Netherlands', value: 'Netherlands' },
		{ label: 'Sweden', value: 'Sweden' },
		{ label: 'Norway', value: 'Norway' },
		{ label: 'Denmark', value: 'Denmark' },
		{ label: 'Finland', value: 'Finland' },
		{ label: 'Ireland', value: 'Ireland' },
		{ label: 'New Zealand', value: 'New Zealand' },
		{ label: 'Spain', value: 'Spain' },
		{ label: 'Italy', value: 'Italy' },
		{ label: 'Portugal', value: 'Portugal' },
		{ label: 'Belgium', value: 'Belgium' },
		{ label: 'Switzerland', value: 'Switzerland' },
		{ label: 'Austria', value: 'Austria' },
		{ label: 'Poland', value: 'Poland' },
		{ label: 'Brazil', value: 'Brazil' },
		{ label: 'Mexico', value: 'Mexico' },
		{ label: 'Argentina', value: 'Argentina' },
		{ label: 'Colombia', value: 'Colombia' },
		{ label: 'Chile', value: 'Chile' },
		{ label: 'South Korea', value: 'South Korea' },
		{ label: 'India', value: 'India' },
		{ label: 'Singapore', value: 'Singapore' },
		{ label: 'South Africa', value: 'South Africa' },
		{ label: 'Nigeria', value: 'Nigeria' },
		{ label: 'Jamaica', value: 'Jamaica' },
		{ label: 'Worldwide / International', value: 'Worldwide' },
	];

	function escapeHtml( str ) {
		return String( str || '' )
			.replace( /&/g, '&amp;' )
			.replace( /</g, '&lt;' )
			.replace( />/g, '&gt;' )
			.replace( /"/g, '&quot;' );
	}

	function buildLabelPreviewSrcdoc( res ) {
		const links = ( res.css_urls || [] )
			.map( ( href ) => `<link rel="stylesheet" href="${ escapeHtml( href ) }" />` )
			.join( '\n' );
		const safeHtml = String( res.html || '' ).replace(
			/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
			''
		);
		return (
			'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8" />' +
			'<meta name="viewport" content="width=device-width, initial-scale=1" />' +
			links +
			'<style>body{margin:0;padding:24px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Oxygen-Sans,Ubuntu,Cantarell,sans-serif;color:#1e1e1e;background:#fff;}h1.mds-preview-page-title{max-width:900px;margin:0 auto 20px;font-size:28px;line-height:1.25;}</style>' +
			'</head><body>' +
			( res.title ? `<h1 class="mds-preview-page-title">${ escapeHtml( res.title ) }</h1>` : '' ) +
			safeHtml +
			'</body></html>'
		);
	}

	if ( ! mount || ! StandardCard || ! PostTypeEditorWorkspace || ! SettingsTable ) {
		return;
	}

	function BioEditorSlot() {
		const hostRef = useRef( null );
		useEffect( () => {
			const source = document.getElementById( 'mds-label-content-editor-slot-source' );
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

	function LabelEditor() {
		const [ identity, setIdentity ] = useState( null );
		const [ saving, setSaving ] = useState( false );
		const [ notice, setNotice ] = useState( null );
		const [ previewOpen, setPreviewOpen ] = useState( false );
		const [ previewLoading, setPreviewLoading ] = useState( false );
		const [ previewError, setPreviewError ] = useState( '' );
		const [ previewSrcdoc, setPreviewSrcdoc ] = useState( '' );
		const [ previewViewport, setPreviewViewport ] = useState( 'desktop' );
		const [ previewNonce, setPreviewNonce ] = useState( 0 );
		const [ importOpen, setImportOpen ] = useState( false );
		const [ importQuery, setImportQuery ] = useState( '' );
		const [ importBusy, setImportBusy ] = useState( false );
		const [ importSaving, setImportSaving ] = useState( false );
		const [ importError, setImportError ] = useState( '' );
		const [ importResults, setImportResults ] = useState( [] );
		const [ importSelected, setImportSelected ] = useState( {} );

		function openImportModal() {
			const titleEl = document.getElementById( 'title' );
			const defaultQuery = ( titleEl && titleEl.value ) || ( identity && identity.title ) || '';
			setImportQuery( defaultQuery );
			setImportError( '' );
			setImportResults( [] );
			setImportSelected( {} );
			setImportOpen( true );
		}

		function searchLabelDiscography() {
			if ( ! importQuery.trim() || importBusy ) {
				return;
			}
			setImportBusy( true );
			setImportError( '' );
			wp.apiFetch( {
				path: '/mds-md/v1/sonovault/label-discography',
				method: 'POST',
				data: { label_query: importQuery.trim(), limit: 50 },
			} )
				.then( ( res ) => {
					const list = Array.isArray( res && res.releases ) ? res.releases : [];
					setImportResults( list );
					const nextSel = {};
					list.forEach( ( r, idx ) => {
						nextSel[ idx ] = true;
					} );
					setImportSelected( nextSel );
					if ( ! list.length ) {
						setImportError( __( 'No releases were found for this Label on Sonovault.', 'mds-release-studio' ) );
					}
				} )
				.catch( ( err ) => {
					setImportError( ( err && err.message ) || __( 'Could not query Sonovault label discography.', 'mds-release-studio' ) );
				} )
				.finally( () => setImportBusy( false ) );
		}

		function importSelectedReleases() {
			const chosen = importResults.filter( ( _r, idx ) => !! importSelected[ idx ] );
			if ( ! chosen.length || importSaving || ! data.postId ) {
				return;
			}
			setImportSaving( true );
			setImportError( '' );
			wp.apiFetch( {
				path: '/mds-md/v1/sonovault/label-import',
				method: 'POST',
				data: { label_post_id: data.postId, releases: chosen },
			} )
				.then( ( res ) => {
					setImportOpen( false );
					setNotice( {
						ok: true,
						text: ( res && res.imported_count ? res.imported_count : chosen.length ) + ' ' + __( 'draft release(s) imported and linked to this Label.', 'mds-release-studio' ),
					} );
					return wp.apiFetch( { path: '/mds/v1/labels/' + data.postId } );
				} )
				.then( ( refreshed ) => {
					if ( refreshed ) {
						setIdentity( refreshed );
					}
				} )
				.catch( ( err ) => {
					setImportError( ( err && err.message ) || __( 'Could not import selected releases.', 'mds-release-studio' ) );
				} )
				.finally( () => setImportSaving( false ) );
		}

		useEffect( () => {
			if ( ! previewOpen || ! data.postId ) {
				return undefined;
			}
			let cancelled = false;
			setPreviewLoading( true );
			setPreviewError( '' );
			const titleEl = document.getElementById( 'title' );
			const thumbEl = document.getElementById( '_thumbnail_id' );
			let content = '';
			if ( window.tinymce && window.tinymce.get( 'content' ) ) {
				content = window.tinymce.get( 'content' ).getContent();
			} else {
				const ta = document.getElementById( 'content' );
				content = ta ? ta.value : '';
			}
			wp.apiFetch( {
				path: '/mds/v1/labels/' + data.postId + '/preview',
				method: 'POST',
				data: {
					title: titleEl ? titleEl.value : '',
					content,
					thumbnail_id: thumbEl ? parseInt( thumbEl.value, 10 ) || 0 : 0,
					identity: identity || {},
				},
			} )
				.then( ( res ) => {
					if ( ! cancelled ) {
						setPreviewSrcdoc( buildLabelPreviewSrcdoc( res ) );
					}
				} )
				.catch( ( err ) => {
					if ( ! cancelled ) {
						setPreviewError(
							( err && err.message ) ||
								__( 'Could not render live label preview.', 'mds-release-studio' )
						);
					}
				} )
				.finally( () => {
					if ( ! cancelled ) {
						setPreviewLoading( false );
					}
				} );
			return () => {
				cancelled = true;
			};
		}, [ previewOpen, previewNonce ] );

		useEffect( () => {
			if ( ! data.postId ) {
				setNotice( {
					ok: false,
					text: __( 'Save the Label once before editing identity fields.', 'mds-release-studio' ),
				} );
				return;
			}
			wp.apiFetch( {
				path: '/mds/v1/labels/' + data.postId,
				mdsTransport: {
					cache: 'boot',
					tag: 'mds-label-' + data.postId,
				},
			} )
				.then( setIdentity )
				.catch( ( error ) =>
					setNotice( {
						ok: false,
						text:
							( error && error.message ) ||
							__( 'Could not load Label identity.', 'mds-release-studio' ),
					} )
				);
		}, [] );

		function update( key, value ) {
			setIdentity( ( current ) => ( {
				...( current || {} ),
				[ key ]: value,
			} ) );
		}

		function save() {
			if ( ! data.postId || ! identity ) {
				return;
			}
			setSaving( true );
			setNotice( null );
			wp.apiFetch( {
				path: '/mds/v1/labels/' + data.postId,
				method: 'POST',
				data: identity,
				mdsTransport: {
					invalidateTags: [ 'mds-label-' + data.postId, 'mds-catalog' ],
				},
			} )
				.then( ( saved ) => {
					setIdentity( saved );
					setNotice( {
						ok: true,
						text: __( 'Label details saved.', 'mds-release-studio' ),
					} );
				} )
				.catch( ( error ) =>
					setNotice( {
						ok: false,
						text:
							( error && error.message ) ||
							__( 'Could not save Label details.', 'mds-release-studio' ),
					} )
				)
				.finally( () => setSaving( false ) );
		}

		if ( ! identity && ! notice ) {
			return el( 'p', { style: { color: '#646970', fontSize: '13px' } }, __( 'Loading Label details…', 'mds-release-studio' ) );
		}

		const textControl = ( key, label, options = {} ) =>
			el( TextControl, {
				label,
				hideLabelFromVision: true,
				value: identity ? String( identity[ key ] || '' ) : '',
				onChange: ( value ) => update( key, value ),
				__next40pxDefaultSize: true,
				__nextHasNoMarginBottom: true,
				...options,
			} );

		const homepageVal = identity ? String( identity.homepage || '' ) : '';
		const areaVal = identity ? String( identity.area || '' ) : '';
		const areaOptions = areaVal && ! COUNTRY_OPTIONS.some( ( o ) => o.value === areaVal )
			? COUNTRY_OPTIONS.concat( [ { label: areaVal, value: areaVal } ] )
			: COUNTRY_OPTIONS;
		const proVal = identity ? String( identity.default_pro || '' ) : '';
		const proOptions = proVal && ! PRO_OPTIONS.some( ( o ) => o.value === proVal )
			? PRO_OPTIONS.concat( [ { label: proVal, value: proVal } ] )
			: PRO_OPTIONS;

		const infoContent = el(
			'div',
			{ style: { display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' } },
			identity &&
				el( 'input', {
					type: 'hidden',
					name: 'mds_label_identity_json',
					value: JSON.stringify( identity ),
				} ),
			notice &&
				( SettingsNotice
					? el(
						SettingsNotice,
						{ status: notice.ok ? 'success' : 'error', dismissible: true, onRemove: () => setNotice( null ) },
						notice.text
					)
					: el( 'p', { role: 'status' }, notice.text ) ),
			el(
				StandardCard,
				{ title: __( 'About', 'mds-release-studio' ), className: 'mds-label-content-card' },
				el( BioEditorSlot )
			),
			el(
				StandardCard,
				{
					title: __( 'Label Details', 'mds-release-studio' ),
					actions: ActionButton
						? el( ActionButton, {
							intent: 'primary',
							density: 'compact',
							loading: saving,
							loadingLabel: __( 'Saving…', 'mds-release-studio' ),
							disabled: ! data.postId || saving,
							onClick: save,
						}, __( 'Save Label Details', 'mds-release-studio' ) )
						: null,
				},
				el( SettingsTable, {
					label: __( 'Label Details', 'mds-release-studio' ),
					sections: [
						{
							id: 'identity',
							title: __( 'Identity & Dates', 'mds-release-studio' ),
							rows: [
								{
									id: 'sort-name',
									label: __( 'Sort Name', 'mds-release-studio' ),
									tooltip: __( 'Name used for alphabetical sorting.', 'mds-release-studio' ),
									control: textControl( 'sort_name', __( 'Sort Name', 'mds-release-studio' ) ),
								},
								{
									id: 'disambiguation',
									label: __( 'Disambiguation', 'mds-release-studio' ),
									tooltip: __( 'Distinguishes this Label from another Label with the same name.', 'mds-release-studio' ),
									control: textControl( 'disambiguation', __( 'Disambiguation', 'mds-release-studio' ) ),
								},
								{
									id: 'type',
									label: __( 'Label Type', 'mds-release-studio' ),
									tooltip: __( 'Select whether this record represents a record label / imprint, a parent record company, or a distributor.', 'mds-release-studio' ),
									control: el( SelectControl, {
										label: __( 'Label Type', 'mds-release-studio' ),
										hideLabelFromVision: true,
										value: identity ? identity.type || 'imprint' : 'imprint',
										options: [
											{ label: __( 'Record label / imprint', 'mds-release-studio' ), value: 'imprint' },
											{ label: __( 'Record company', 'mds-release-studio' ), value: 'record_company' },
											{ label: __( 'Distributor', 'mds-release-studio' ), value: 'distributor' },
										],
										onChange: ( value ) => update( 'type', value ),
										__next40pxDefaultSize: true,
										__nextHasNoMarginBottom: true,
									} ),
								},
								{
									id: 'area',
									label: __( 'Country or Region', 'mds-release-studio' ),
									tooltip: __( 'Primary country or territory where this Label operates, used for regional metadata and rights reporting.', 'mds-release-studio' ),
									control: el( SelectControl, {
										label: __( 'Country or Region', 'mds-release-studio' ),
										hideLabelFromVision: true,
										value: areaVal,
										options: areaOptions,
										onChange: ( value ) => update( 'area', value ),
										__next40pxDefaultSize: true,
										__nextHasNoMarginBottom: true,
									} ),
								},
								{
									id: 'homepage',
									label: __( 'Official Website', 'mds-release-studio' ),
									tooltip: __( 'Public website URL for this Label, linked on public label and release pages.', 'mds-release-studio' ),
									control: el(
										'div',
										{ style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'nowrap' } },
										el( 'div', { style: { flex: 1, minWidth: 0 } }, textControl( 'homepage', __( 'Official Website', 'mds-release-studio' ), { type: 'url', placeholder: 'https://...' } ) ),
										homepageVal && /^https?:\/\//i.test( homepageVal ) && LinkButton
											? el( LinkButton, { intent: 'secondary', density: 'compact', href: homepageVal, target: '_blank' }, __( 'Open ↗', 'mds-release-studio' ) )
											: null
									),
								},
								{
									id: 'contact-email',
									label: __( 'Licensing / A&R Contact Email', 'mds-release-studio' ),
									tooltip: __( 'Contact email for sync licensing, A&R submissions, and business inquiries.', 'mds-release-studio' ),
									control: textControl( 'contact_email', __( 'Licensing / A&R Contact Email', 'mds-release-studio' ), { type: 'email', placeholder: 'licensing@label.com' } ),
								},
								{
									id: 'founded',
									label: __( 'Founded', 'mds-release-studio' ),
									tooltip: __( 'Date this Label was established (optional).', 'mds-release-studio' ),
									control: textControl( 'founded', __( 'Founded', 'mds-release-studio' ), { type: 'date' } ),
								},
								{
									id: 'ended',
									label: __( 'Ended (Optional)', 'mds-release-studio' ),
									tooltip: __( 'Leave blank if the Label is still active; enter a date only if the imprint has ceased operations.', 'mds-release-studio' ),
									control: textControl( 'ended', __( 'Ended', 'mds-release-studio' ), { type: 'date' } ),
								},
								{
									id: 'is-label',
									label: __( 'Public Label / Imprint', 'mds-release-studio' ),
									tooltip: __( 'Identifies this record as a public catalog identity.', 'mds-release-studio' ),
									control: el( ToggleControl, {
										label: __( 'Show as a public label or imprint', 'mds-release-studio' ),
										checked: !! ( identity && identity.is_label ),
										onChange: ( value ) => update( 'is_label', !! value ),
										__nextHasNoMarginBottom: true,
									} ),
								},
								{
									id: 'is-agency',
									label: __( 'Administrative Agency', 'mds-release-studio' ),
									tooltip: __( 'Identifies this record as an administrative grouping.', 'mds-release-studio' ),
									control: el( ToggleControl, {
										label: __( 'Use as an administrative agency grouping', 'mds-release-studio' ),
										checked: !! ( identity && identity.is_agency ),
										onChange: ( value ) => update( 'is_agency', !! value ),
										__nextHasNoMarginBottom: true,
									} ),
								},
							],
						},
						{
							id: 'industry',
							title: __( 'Industry & Delivery Codes', 'mds-release-studio' ),
							rows: [
								{
									id: 'catalog-prefix',
									label: __( 'Catalog Prefix', 'mds-release-studio' ),
									tooltip: __( 'Prefix for this Label’s catalog numbers, for example MDS-.', 'mds-release-studio' ),
									control: textControl( 'catalog_prefix', __( 'Catalog Prefix', 'mds-release-studio' ), { placeholder: 'MDS-' } ),
								},
								{
									id: 'isrc-country',
									label: __( 'ISRC Country Code', 'mds-release-studio' ),
									tooltip: __( 'Two-letter ISO country prefix for ISRCs issued by this Label, for example US, GB, or CA.', 'mds-release-studio' ),
									control: textControl( 'isrc_country', __( 'ISRC Country Code', 'mds-release-studio' ), { maxLength: 2, placeholder: 'US' } ),
								},
								{
									id: 'isrc-registrant',
									label: __( 'ISRC Registrant Code', 'mds-release-studio' ),
									tooltip: __( 'Three-character registrant code assigned to this Label, for example ABC.', 'mds-release-studio' ),
									control: textControl( 'isrc_registrant', __( 'ISRC Registrant Code', 'mds-release-studio' ), { maxLength: 3, placeholder: 'ABC' } ),
								},
								{
									id: 'lc',
									label: __( 'Label Code (LC)', 'mds-release-studio' ),
									tooltip: __( 'Four- or five-digit European Label Code (for example, LC 12345) assigned by GVL or a neighboring rights society.', 'mds-release-studio' ),
									control: textControl( 'label_code', __( 'Label Code', 'mds-release-studio' ) ),
								},
								{
									id: 'dpid',
									label: __( 'DDEX Party ID (DPID)', 'mds-release-studio' ),
									tooltip: __( 'DDEX Party ID assigned to this Label for enterprise distributor delivery.', 'mds-release-studio' ),
									control: textControl( 'dpid', __( 'DDEX Party ID', 'mds-release-studio' ) ),
								},
								{
									id: 'isni',
									label: __( 'ISNI', 'mds-release-studio' ),
									tooltip: __( '16-digit International Standard Name Identifier uniquely identifying this Label across global music databases.', 'mds-release-studio' ),
									control: textControl( 'isni', __( 'ISNI', 'mds-release-studio' ) ),
								},
								{
									id: 'ipi',
									label: __( 'IPI Number', 'mds-release-studio' ),
									tooltip: __( 'Unique 9- to 11-digit Interested Party Information (IPI/CAE) number for this Label / Publisher. Automatically linked across Releases, Splits, and CWR exports.', 'mds-release-studio' ),
									control: el( TextControl, {
										label: __( 'IPI Number', 'mds-release-studio' ),
										hideLabelFromVision: true,
										placeholder: '00123456789',
										value: ( identity && identity.ipi ) || '',
										onChange: ( value ) => update( 'ipi', String( value || '' ).replace( /[^0-9]/g, '' ) ),
										__next40pxDefaultSize: true,
										__nextHasNoMarginBottom: true,
									} ),
								},
								{
									id: 'mbid',
									label: __( 'MusicBrainz Label ID', 'mds-release-studio' ),
									tooltip: __( 'UUID from MusicBrainz used to link this Label with public discography and metadata services.', 'mds-release-studio' ),
									control: textControl( 'mbid', __( 'MusicBrainz Label ID', 'mds-release-studio' ) ),
								},
							],
						},
						{
							id: 'defaults',
							title: __( 'Rights & Publishing Defaults', 'mds-release-studio' ),
							rows: [
								{
									id: 'default-distributor',
									label: __( 'Default Distributor', 'mds-release-studio' ),
									tooltip: __( 'Primary digital distributor (such as DistroKid, TuneCore, or Symphonic) pre-filled for new Releases under this Label.', 'mds-release-studio' ),
									control: textControl( 'default_distributor', __( 'Default Distributor', 'mds-release-studio' ), { placeholder: 'DistroKid, TuneCore, Symphonic…' } ),
								},
								{
									id: 'default-pro',
									label: __( 'Default Royalty Society (PRO)', 'mds-release-studio' ),
									tooltip: __( 'Default Performing Rights Organization (ASCAP, BMI, PRS, etc.) used for publishing splits on this Label’s Releases.', 'mds-release-studio' ),
									control: el( SelectControl, {
										label: __( 'Default Royalty Society (PRO)', 'mds-release-studio' ),
										hideLabelFromVision: true,
										value: proVal,
										options: proOptions,
										onChange: ( value ) => update( 'default_pro', value ),
										__next40pxDefaultSize: true,
										__nextHasNoMarginBottom: true,
									} ),
								},
								{
									id: 'publisher-name',
									label: __( 'Default Publisher Name', 'mds-release-studio' ),
									tooltip: __( 'Publishing entity name pre-filled on new Releases and CWR/royalty split sheets for this Label.', 'mds-release-studio' ),
									control: textControl( 'publisher_name', __( 'Default Publisher Name', 'mds-release-studio' ) ),
								},
							],
						},
					],
				} )
			),
			PostTypeInfoExtensions &&
				el( PostTypeInfoExtensions, {
					postType: 'label',
					renderContext: { postId: data.postId },
				} )
		);

		const artists = Array.isArray( identity && identity.artists ) ? identity.artists : [];
		const releases = Array.isArray( identity && identity.releases ) ? identity.releases : [];

		const rosterContent = el(
			'div',
			{ style: { display: 'flex', flexDirection: 'column', gap: '16px', width: '100%' } },
			el(
				StandardCard,
				{
					title: __( 'Signed Artists', 'mds-release-studio' ) + ' (' + artists.length + ')',
					actions: LinkButton
						? el( LinkButton, { intent: 'secondary', density: 'compact', href: 'post-new.php?post_type=artist' }, __( '+ Add Artist', 'mds-release-studio' ) )
						: null,
				},
				artists.length === 0
					? el( 'p', { style: { margin: 0, color: '#646970', fontSize: '13px' } }, __( 'No artists are assigned to this Label yet. Assign an artist from Edit Artist → Info → Active Label.', 'mds-release-studio' ) )
					: el(
						'table',
						{ className: 'widefat striped', style: { border: '1px solid #dcdcde' } },
						el( 'thead', null, el( 'tr', null, el( 'th', null, __( 'Artist', 'mds-release-studio' ) ), el( 'th', { style: { width: '120px' } }, __( 'Status', 'mds-release-studio' ) ), el( 'th', { style: { width: '140px', textAlign: 'right' } }, __( 'Actions', 'mds-release-studio' ) ) ) ),
						el(
							'tbody',
							null,
							artists.map( ( artist ) =>
								el(
									'tr',
									{ key: artist.id },
									el( 'td', null, el( 'strong', null, artist.title || __( '(Untitled Artist)', 'mds-release-studio' ) ) ),
									el( 'td', null, artist.status ),
									el(
										'td',
										{ style: { textAlign: 'right' } },
										LinkButton
											? el( LinkButton, { intent: 'secondary', density: 'condensed', href: artist.edit_url }, __( 'Edit Artist ↗', 'mds-release-studio' ) )
											: el( 'a', { href: artist.edit_url }, __( 'Edit', 'mds-release-studio' ) )
									)
								)
							)
						)
					)
			),
			el(
				StandardCard,
				{
					title: __( 'Label Releases', 'mds-release-studio' ) + ' (' + releases.length + ')',
					actions: el(
						'div',
						{ style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
						ActionButton
							? el( ActionButton, { intent: 'secondary', density: 'compact', disabled: ! data.postId, onClick: openImportModal }, __( 'Import Label Discography', 'mds-release-studio' ) )
							: null,
						LinkButton
							? el( LinkButton, { intent: 'secondary', density: 'compact', href: 'post-new.php?post_type=release' }, __( '+ Add Release', 'mds-release-studio' ) )
							: null
					),
				},
				releases.length === 0
					? el( 'p', { style: { margin: 0, color: '#646970', fontSize: '13px' } }, __( 'No releases are assigned to this Label yet.', 'mds-release-studio' ) )
					: el(
						'table',
						{ className: 'widefat striped', style: { border: '1px solid #dcdcde' } },
						el(
							'thead',
							null,
							el(
								'tr',
								null,
								el( 'th', null, __( 'Release', 'mds-release-studio' ) ),
								el( 'th', { style: { width: '150px' } }, __( 'Barcode (UPC / EAN)', 'mds-release-studio' ) ),
								el( 'th', { style: { width: '120px' } }, __( 'Release Date', 'mds-release-studio' ) ),
								el( 'th', { style: { width: '100px' } }, __( 'Status', 'mds-release-studio' ) ),
								el( 'th', { style: { width: '140px', textAlign: 'right' } }, __( 'Actions', 'mds-release-studio' ) )
							)
						),
						el(
							'tbody',
							null,
							releases.map( ( rel ) =>
								el(
									'tr',
									{ key: rel.id },
									el( 'td', null, el( 'strong', null, rel.title || __( '(Untitled Release)', 'mds-release-studio' ) ) ),
									el( 'td', null, rel.upc ? el( 'code', null, rel.upc ) : el( 'span', { style: { color: '#646970' } }, '—' ) ),
									el( 'td', null, rel.release_date || '—' ),
									el( 'td', null, rel.status ),
									el(
										'td',
										{ style: { textAlign: 'right' } },
										LinkButton
											? el( LinkButton, { intent: 'secondary', density: 'condensed', href: rel.edit_url }, __( 'Edit Release ↗', 'mds-release-studio' ) )
											: el( 'a', { href: rel.edit_url }, __( 'Edit', 'mds-release-studio' ) )
									)
								)
							)
						)
					)
			)
		);

		const activeVp = VIEWPORTS.find( ( vp ) => vp.id === previewViewport ) || VIEWPORTS[ 0 ];

		const importModal =
			importOpen && Modal
				? el(
					Modal,
					{
						title: __( 'Import Label Discography (Sonovault)', 'mds-release-studio' ),
						onRequestClose: () => setImportOpen( false ),
					},
					el(
						'div',
						{ style: { display: 'flex', gap: '8px', alignItems: 'flex-end', marginBottom: '12px' } },
						el(
							'div',
							{ style: { flex: 1 } },
							el( TextControl, {
								label: __( 'Label Name', 'mds-release-studio' ),
								value: importQuery,
								onChange: setImportQuery,
								__next40pxDefaultSize: true,
								__nextHasNoMarginBottom: true,
							} )
						),
						ActionButton
							? el( ActionButton, { intent: 'primary', density: 'compact', loading: importBusy, disabled: importBusy || ! importQuery.trim(), onClick: searchLabelDiscography }, __( 'Search Catalog', 'mds-release-studio' ) )
							: el( 'button', { type: 'button', className: 'button button-primary', disabled: importBusy, onClick: searchLabelDiscography }, __( 'Search Catalog', 'mds-release-studio' ) )
					),
					importError && el( Notice, { status: 'error', isDismissible: false }, importError ),
					importResults.length > 0 &&
						el(
							'div',
							{ style: { maxHeight: '300px', overflowY: 'auto', border: '1px solid #dcdcde', marginTop: '12px' } },
							el(
								'table',
								{ className: 'widefat striped' },
								el(
									'tbody',
									null,
									importResults.map( ( rel, idx ) =>
										el(
											'tr',
											{ key: rel.id || idx },
											el(
												'td',
												{ style: { width: '28px' } },
												el( 'input', {
													type: 'checkbox',
													checked: !! importSelected[ idx ],
													onChange: ( ev ) => setImportSelected( ( cur ) => Object.assign( {}, cur, { [ idx ]: ev.target.checked } ) ),
												} )
											),
											el( 'td', null, el( 'strong', null, rel.title || rel.name || __( '(Untitled)', 'mds-release-studio' ) ) ),
											el( 'td', null, rel.upc || rel.ean || '—' ),
											el( 'td', null, rel.release_date || '—' )
										)
									)
								)
							)
						),
					importResults.length > 0 &&
						el(
							'div',
							{ style: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' } },
							ActionButton
								? el( ActionButton, { intent: 'primary', density: 'compact', loading: importSaving, disabled: importSaving, onClick: importSelectedReleases }, __( 'Import Selected Releases', 'mds-release-studio' ) )
								: el( 'button', { type: 'button', className: 'button button-primary', disabled: importSaving, onClick: importSelectedReleases }, __( 'Import Selected Releases', 'mds-release-studio' ) )
						)
				)
				: null;

		return el(
			Fragment,
			null,
			el( PostTypeEditorWorkspace, {
				core: 'release-studio',
				postType: 'label',
				coreTabs: [
					{ id: 'info', label: __( 'Info', 'mds-release-studio' ) },
					{
						id: 'roster',
						label:
							__( 'Roster & Catalog', 'mds-release-studio' ) +
							( releases.length > 0 ? ' (' + releases.length + ')' : '' ),
					},
				],
				initialTabName: 'info',
				renderContext: { postId: data.postId },
				previewAction: {
					label: __( 'Live Preview', 'mds-release-studio' ),
					onClick: () => setPreviewOpen( true ),
					disabled: ! data.postId,
				},
				renderTab: ( tab ) => {
					const name = tab && tab.name ? tab.name : 'info';
					if ( name === 'roster' ) {
						return rosterContent;
					}
					return infoContent;
				},
			} ),
			previewOpen &&
				Modal &&
				el(
					Modal,
					{
						title: __( 'Live Label Preview', 'mds-release-studio' ),
						className: 'mds-wp-preview-modal',
						onRequestClose: () => setPreviewOpen( false ),
						isFullScreen: true,
					},
					el(
						'div',
						{ className: 'mds-preview-modal-bar' },
						el(
							'div',
							{
								className: 'mds-preview-dialog__viewports',
								role: 'group',
								'aria-label': __( 'Preview viewport size', 'mds-release-studio' ),
							},
							VIEWPORTS.map( ( vp ) =>
								ActionButton
									? el(
										ActionButton,
										{
											key: vp.id,
											intent: previewViewport === vp.id ? 'primary' : 'secondary',
											density: 'compact',
											className: 'mds-preview-vp-btn',
											'aria-pressed': previewViewport === vp.id,
											onClick: () => setPreviewViewport( vp.id ),
										},
										el( 'span', { className: 'dashicons ' + vp.icon, 'aria-hidden': true } ),
										el( 'span', null, vp.label )
									)
									: el( 'button', { key: vp.id, type: 'button', onClick: () => setPreviewViewport( vp.id ) }, vp.label )
							)
						),
						el(
							'div',
							{ className: 'mds-preview-modal-actions' },
							ActionButton &&
								el( ActionButton, {
									intent: 'secondary',
									density: 'compact',
									loading: previewLoading,
									loadingLabel: __( 'Refreshing…', 'mds-release-studio' ),
									disabled: previewLoading,
									onClick: () => setPreviewNonce( ( n ) => n + 1 ),
								}, __( '↻ Refresh', 'mds-release-studio' ) ),
							identity && identity.permalink && LinkButton &&
								el( LinkButton, {
									intent: 'secondary',
									density: 'compact',
									href: identity.permalink,
									target: '_blank',
								}, __( 'Open Live Page ↗', 'mds-release-studio' ) )
						)
					),
					previewError &&
						Notice &&
						el( Notice, { status: 'error', isDismissible: false }, previewError ),
					el(
						'div',
						{ className: 'mds-preview-dialog__stage' },
						previewLoading
							? el(
								'div',
								{ className: 'mds-preview-dialog__loading' },
								Spinner && el( Spinner ),
								el( 'p', null, __( 'Rendering live label preview…', 'mds-release-studio' ) )
							)
							: el( 'iframe', {
								title: __( 'Live Label Preview', 'mds-release-studio' ),
								className: 'mds-preview-dialog__frame',
								style: { width: activeVp.width },
								srcDoc: previewSrcdoc,
							} )
					)
				),
			importModal
		);
	}

	wp.element.render( el( LabelEditor ), mount );
} )( window.wp );
