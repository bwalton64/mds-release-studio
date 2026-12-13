( function ( wp ) {
	'use strict';

	const { registerBlockType } = wp.blocks;
	const { createElement: el } = wp.element;
	const { InspectorControls, useBlockProps } = wp.blockEditor;
	const { PanelBody, ToggleControl } = wp.components;
	const ServerSideRender =
		wp.serverSideRender.ServerSideRender || wp.serverSideRender;
	const { __ } = wp.i18n;
	const BLOCK_NAME = 'mds-rs/release-player';

	registerBlockType( BLOCK_NAME, {
		edit: function Edit( { attributes, setAttributes } ) {
			return el(
				'div',
				useBlockProps(),
				el(
					InspectorControls,
					null,
					el(
						PanelBody,
						{
							title: __( 'Player', 'mds-release-studio' ),
							initialOpen: true,
						},
						el( ToggleControl, {
							label: __( 'Show artwork', 'mds-release-studio' ),
							checked: false !== attributes.showArtwork,
							onChange: ( showArtwork ) =>
								setAttributes( { showArtwork } ),
						} ),
						el( ToggleControl, {
							label: __(
								'Show release title',
								'mds-release-studio'
							),
							checked: false !== attributes.showMeta,
							onChange: ( showMeta ) =>
								setAttributes( { showMeta } ),
						} )
					)
				),
				el( ServerSideRender, { block: BLOCK_NAME, attributes } )
			);
		},
		save() {
			return null;
		},
	} );
} )( window.wp );
