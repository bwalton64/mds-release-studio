( function ( wp ) {
	const addFilter = wp.hooks.addFilter;
	const createHigherOrderComponent = wp.compose.createHigherOrderComponent;
	const Fragment = wp.element.Fragment;
	const el = wp.element.createElement;
	const InspectorControls = wp.blockEditor.InspectorControls;
	const PanelBody = wp.components.PanelBody;
	const SelectControl = wp.components.SelectControl;
	const TextControl = wp.components.TextControl;
	// --- 1. Dynamic Text HOC for Core Blocks ---
	const allowedBlocks = [
		'core/paragraph',
		'core/heading',
		'core/button',
		'core/image',
	];
	const metaOptions = [
		{ label: '-- None (Static content) --', value: '' },
		{ label: 'UPC/EAN', value: 'upc_ean' },
		{ label: 'Release Year', value: 'release_year' },
		{ label: 'Record Label', value: 'record_label' },
		{ label: 'Distributor', value: 'distributor' },
		{ label: 'Release Type', value: 'release_type' },
		{ label: 'Media Formats', value: 'release_media_format' },
		{ label: 'Release Tags', value: 'release_tags' },
		{ label: 'Buy Now Link (Primary URL)', value: 'buy_now_link' },
		{ label: 'Spotify Link (URL)', value: 'stream_Spotify' },
		{ label: 'Apple Music Link (URL)', value: 'stream_Apple Music' },
		{ label: 'Amazon Music Link (URL)', value: 'stream_Amazon Music' },
		{ label: 'YouTube Music Link (URL)', value: 'stream_YouTube Music' },
		{ label: 'Soundcloud Link (URL)', value: 'stream_Soundcloud' },
	];

	if ( wp.blocks && typeof wp.blocks.updateCategory === 'function' ) {
		wp.blocks.updateCategory( 'mds-release-studio', {
			icon: el( 'span', {
				className: 'mds-brand-icon',
				'aria-hidden': true,
			} ),
		} );
	}

	const mdsBlockPrefixes = [ 'mds-rs/' ].concat(
		Array.isArray( window.mdsRsBlockPrefixes )
			? window.mdsRsBlockPrefixes
			: []
	);

	addFilter(
		'blocks.registerBlockType',
		'mds-rs/add-attributes',
		function ( settings, name ) {
			if (
				mdsBlockPrefixes.some( function ( prefix ) {
					return name.indexOf( prefix ) === 0;
				} )
			) {
				settings.icon = el( 'span', {
					className: 'mds-brand-icon',
					'aria-hidden': true,
				} );
			}
			if ( allowedBlocks.includes( name ) ) {
				settings.attributes = Object.assign(
					settings.attributes || {},
					{
						mdsMetaField: { type: 'string', default: '' },
						mdsUpcOverride: { type: 'string', default: '' },
					}
				);
			}
			return settings;
		}
	);

	const withMdsControls = createHigherOrderComponent( function ( BlockEdit ) {
		return function ( props ) {
			const postType = wp.data.useSelect( function ( select ) {
				const editor = select( 'core/editor' );
				return editor ? editor.getCurrentPostType() : '';
			}, [] );
			if (
				! allowedBlocks.includes( props.name ) ||
				postType === 'artist'
			) {
				return el( BlockEdit, props );
			}
			const attributes = props.attributes;
			const setAttributes = props.setAttributes;
			return el(
				Fragment,
				null,
				el( BlockEdit, props ),
				el(
					InspectorControls,
					null,
					el(
						PanelBody,
						{
							title: 'MDS Release Data (Dynamic)',
							initialOpen: false,
						},
						el( SelectControl, {
							label: 'Bind to Metadata',
							value: attributes.mdsMetaField,
							options: metaOptions,
							onChange( val ) {
								setAttributes( { mdsMetaField: val } );
							},
						} ),
						attributes.mdsMetaField
							? el( TextControl, {
									label: 'UPC Override (Optional)',
									help: 'Leave blank to automatically inherit from the current post or Query Loop.',
									value: attributes.mdsUpcOverride,
									onChange( val ) {
										setAttributes( {
											mdsUpcOverride: val,
										} );
									},
							  } )
							: null,
						attributes.mdsMetaField
							? el(
									'p',
									{
										style: {
											fontSize: '12px',
											color: '#666',
										},
									},
									'Important for Buttons/Images: You must enter a dummy URL (like "#") in the block settings so WordPress generates the link HTML, which we will dynamically replace.'
							  )
							: null
					)
				)
			);
		};
	}, 'withMdsControls' );
	addFilter( 'editor.BlockEdit', 'mds-rs/add-controls', withMdsControls );

	const withMdsIndicator = createHigherOrderComponent( function (
		BlockListBlock
	) {
		return function ( props ) {
			if (
				allowedBlocks.includes( props.name ) &&
				props.attributes.mdsMetaField
			) {
				const customWrapperProps = props.wrapperProps || {};
				customWrapperProps.className =
					( customWrapperProps.className || '' ) +
					' mds-dynamic-block-active';
				return el(
					BlockListBlock,
					Object.assign( {}, props, {
						wrapperProps: customWrapperProps,
					} )
				);
			}
			return el( BlockListBlock, props );
		};
	}, 'withMdsIndicator' );
	addFilter(
		'editor.BlockListBlock',
		'mds-rs/add-indicator',
		withMdsIndicator
	);
} )( window.wp );
