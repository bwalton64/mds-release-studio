( function ( wp ) {
	const { createElement: el, useEffect, useState } = wp.element;
	const { TextControl, ToggleControl, SelectControl } = wp.components;
	const { __ } = wp.i18n;
	const { SettingsTable, SaveBar, EditorSlot } = window.MdsAdminUi || {};
	const data = window.mdsLabelEditorData || {};
	const mount = document.getElementById( 'mds-label-editor-root' );

	if ( ! mount || ! SettingsTable || ! SaveBar ) {
		return;
	}

	function LabelEditor() {
		const [ identity, setIdentity ] = useState( null );
		const [ saving, setSaving ] = useState( false );
		const [ notice, setNotice ] = useState( null );

		useEffect( () => {
			if ( ! data.postId ) {
				setNotice( {
					ok: false,
					text: __(
						'Save the Label once before editing identity fields.',
						'mds-release-studio'
					),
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
							error && error.message
								? error.message
								: __(
										'Could not load Label identity.',
										'mds-release-studio'
								  ),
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
					invalidateTags: [
						'mds-label-' + data.postId,
						'mds-catalog',
					],
				},
			} )
				.then( ( saved ) => {
					setIdentity( saved );
					setNotice( {
						ok: true,
						text: __(
							'Label identity saved.',
							'mds-release-studio'
						),
					} );
				} )
				.catch( ( error ) =>
					setNotice( {
						ok: false,
						text:
							error && error.message
								? error.message
								: __(
										'Could not save Label identity.',
										'mds-release-studio'
								  ),
					} )
				)
				.finally( () => setSaving( false ) );
		}

		if ( ! identity && ! notice ) {
			return el(
				'p',
				{ className: 'description' },
				__( 'Loading Label identity…', 'mds-release-studio' )
			);
		}

		const textControl = ( key, label, options = {} ) =>
			el( TextControl, {
				label,
				value: identity ? String( identity[ key ] || '' ) : '',
				onChange: ( value ) => update( key, value ),
				__nextHasNoMarginBottom: true,
				...options,
			} );

		return el(
			'div',
			null,
			el( SettingsTable, {
				label: __( 'Label identity', 'mds-release-studio' ),
				sections: [
					{
						id: 'identity',
						title: __( 'Identity', 'mds-release-studio' ),
						rows: [
							{
								id: 'sort-name',
								label: __( 'Sort name', 'mds-release-studio' ),
								tooltip: __(
									'Name used for alphabetical sorting.',
									'mds-release-studio'
								),
								control: textControl(
									'sort_name',
									__( 'Sort name', 'mds-release-studio' )
								),
							},
							{
								id: 'disambiguation',
								label: __(
									'Disambiguation',
									'mds-release-studio'
								),
								tooltip: __(
									'Distinguishes this Label from another Label with the same name.',
									'mds-release-studio'
								),
								control: textControl(
									'disambiguation',
									__( 'Disambiguation', 'mds-release-studio' )
								),
							},
							{
								id: 'type',
								label: __( 'Label type', 'mds-release-studio' ),
								control: el( SelectControl, {
									label: __(
										'Label type',
										'mds-release-studio'
									),
									value: identity ? identity.type || '' : '',
									options: [
										{
											label: __(
												'Record label / imprint',
												'mds-release-studio'
											),
											value: 'imprint',
										},
										{
											label: __(
												'Record company',
												'mds-release-studio'
											),
											value: 'record_company',
										},
										{
											label: __(
												'Distributor',
												'mds-release-studio'
											),
											value: 'distributor',
										},
									],
									onChange: ( value ) =>
										update( 'type', value ),
									__nextHasNoMarginBottom: true,
								} ),
							},
							{
								id: 'area',
								label: __(
									'Country or region',
									'mds-release-studio'
								),
								control: textControl(
									'area',
									__(
										'Country or region',
										'mds-release-studio'
									)
								),
							},
							{
								id: 'homepage',
								label: __( 'Website', 'mds-release-studio' ),
								control: textControl(
									'homepage',
									__( 'Website', 'mds-release-studio' ),
									{ type: 'url' }
								),
							},
							{
								id: 'is-agency',
								label: __(
									'Administrative agency',
									'mds-release-studio'
								),
								tooltip: __(
									'Identifies this record as an administrative grouping.',
									'mds-release-studio'
								),
								control: el( ToggleControl, {
									label: '',
									checked: !! (
										identity && identity.is_agency
									),
									onChange: ( value ) =>
										update( 'is_agency', !! value ),
									__nextHasNoMarginBottom: true,
								} ),
							},
							{
								id: 'is-label',
								label: __(
									'Label or imprint',
									'mds-release-studio'
								),
								tooltip: __(
									'Identifies this record as a public catalog identity.',
									'mds-release-studio'
								),
								control: el( ToggleControl, {
									label: '',
									checked: !! (
										identity && identity.is_label
									),
									onChange: ( value ) =>
										update( 'is_label', !! value ),
									__nextHasNoMarginBottom: true,
								} ),
							},
						],
					},
					{
						id: 'industry',
						title: __( 'Industry Identity', 'mds-release-studio' ),
						rows: [
							{
								id: 'lc',
								label: __(
									'Label Code (LC)',
									'mds-release-studio'
								),
								control: textControl(
									'label_code',
									__( 'Label Code', 'mds-release-studio' )
								),
							},
							{
								id: 'isni',
								label: __( 'ISNI', 'mds-release-studio' ),
								control: textControl(
									'isni',
									__( 'ISNI', 'mds-release-studio' )
								),
							},
							{
								id: 'ipi',
								label: __( 'IPI', 'mds-release-studio' ),
								control: textControl(
									'ipi',
									__( 'IPI', 'mds-release-studio' )
								),
							},
							{
								id: 'mbid',
								label: __(
									'MusicBrainz ID',
									'mds-release-studio'
								),
								control: textControl(
									'mbid',
									__( 'MusicBrainz ID', 'mds-release-studio' )
								),
							},
							{
								id: 'dpid',
								label: __(
									'DDEX Party ID',
									'mds-release-studio'
								),
								tooltip: __(
									'Use the DDEX Party ID assigned to this Label for delivery.',
									'mds-release-studio'
								),
								control: textControl(
									'dpid',
									__( 'DDEX Party ID', 'mds-release-studio' )
								),
							},
							{
								id: 'catalog-prefix',
								label: __(
									'Catalog prefix',
									'mds-release-studio'
								),
								tooltip: __(
									'Prefix for this Label’s catalog numbers, for example MDS-.',
									'mds-release-studio'
								),
								control: textControl(
									'catalog_prefix',
									__( 'Catalog prefix', 'mds-release-studio' )
								),
							},
							{
								id: 'isrc-country',
								label: __(
									'ISRC country',
									'mds-release-studio'
								),
								control: textControl(
									'isrc_country',
									__( 'ISRC country', 'mds-release-studio' ),
									{ maxLength: 2, placeholder: 'US' }
								),
							},
							{
								id: 'isrc-registrant',
								label: __(
									'ISRC registrant',
									'mds-release-studio'
								),
								tooltip: __(
									'The three-character registrant code assigned to this Label, for example ABC.',
									'mds-release-studio'
								),
								control: textControl(
									'isrc_registrant',
									__(
										'ISRC registrant',
										'mds-release-studio'
									),
									{ maxLength: 3 }
								),
							},
						],
					},
					{
						id: 'dates',
						title: __( 'Dates', 'mds-release-studio' ),
						rows: [
							{
								id: 'founded',
								label: __( 'Founded', 'mds-release-studio' ),
								control: textControl(
									'founded',
									__( 'Founded', 'mds-release-studio' ),
									{ type: 'date' }
								),
							},
							{
								id: 'ended',
								label: __( 'Ended', 'mds-release-studio' ),
								control: textControl(
									'ended',
									__( 'Ended', 'mds-release-studio' ),
									{ type: 'date' }
								),
							},
						],
					},
				],
			} ),
			el( SaveBar, {
				saving,
				status: notice,
				onSave: save,
				label: __( 'Save Label Identity', 'mds-release-studio' ),
				disabled: ! data.postId,
			} )
		);
	}

	wp.element.render(
		el(
			wp.element.Fragment,
			null,
			EditorSlot &&
				el( EditorSlot, {
					core: 'release-studio',
					slot: 'label.context-actions',
					postType: 'label',
					context: 'edit',
					renderContext: { postId: data.postId },
				} ),
			el( LabelEditor )
		),
		mount
	);
} )( window.wp );
