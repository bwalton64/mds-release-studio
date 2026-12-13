( function ( wp ) {
	const { createElement: el, Fragment } = wp.element;
	const { InspectorControls, useSettings } = wp.blockEditor;
	const { PanelBody } = wp.components;
	const { __ } = wp.i18n;
	const choices = ( values ) =>
		values.map( ( [ value, label ] ) => ( { value, label } ) );

	window.mdsRsReleaseMetaControls = function ( props ) {
		const {
			select,
			range,
			size,
			box,
			color,
			border,
			widthChoices,
			responsive,
			presets,
		} = window.mdsRsUseNativeReleaseStyles( {
			...props,
			styleKey: 'metaStyles',
		} );
		const { SectionInfo, ControlGroup } = window.mdsRsStylePrimitives;
		const [
			families,
			sizes,
			customSize,
			lineHeight,
			appearance,
			letterSpacing,
		] = useSettings(
			'typography.fontFamilies',
			'typography.fontSizes',
			'typography.customFontSize',
			'typography.lineHeight',
			'typography.fontStyle',
			'typography.letterSpacing'
		);

		return el(
			props.standalone ? Fragment : InspectorControls,
			props.standalone ? null : { group: 'styles' },
			el(
				PanelBody,
				{
					title: __( 'Container & Layout', 'mds-release-studio' ),
					initialOpen: false,
					...props.stylePanelProps?.( 'container' ),
				},
				el( SectionInfo, {
					title: __(
						'About Container & Layout',
						'mds-release-studio'
					),
					summary: __(
						'Controls the outer box surrounding all metadata fields (Release Year, Format, Label, Distributor, UPC/EAN, and Tags). Use Inner Padding for room inside the box, Outer Margin for space around it, and Gap Between Fields to separate individual metadata entries.',
						'mds-release-studio'
					),
					inheritance: props.standalone
						? __(
								'Applies site-wide to all Release Meta blocks and automatic fallback templates unless overridden on an individual block.',
								'mds-release-studio'
						  )
						: __(
								'Overrides the site-wide Release Meta defaults for this block only. Leave controls unset to inherit.',
								'mds-release-studio'
						  ),
				} ),
				el(
					ControlGroup,
					{ title: __( 'Surface & Colors', 'mds-release-studio' ) },
					color(
						'background',
						__( 'Container Background Color', 'mds-release-studio' )
					)
				),
				el(
					ControlGroup,
					{
						title: __(
							'Dimensions & Spacing',
							'mds-release-studio'
						),
						twoCol: true,
					},
					size(
						'width',
						__( 'Container Width', 'mds-release-studio' ),
						1200,
						widthChoices
					),
					size(
						'gap',
						__( 'Gap Between Fields', 'mds-release-studio' ),
						100,
						[],
						__(
							'Space between separate metadata entries. To adjust space between an icon and its text, use the Icons panel.',
							'mds-release-studio'
						)
					),
					box( 'margin', __( 'Outer Margin', 'mds-release-studio' ) ),
					box(
						'padding',
						__( 'Inner Padding', 'mds-release-studio' )
					)
				),
				el(
					ControlGroup,
					{
						title: __( 'Layout & Alignment', 'mds-release-studio' ),
						description: __(
							'Arrange metadata fields horizontally in a row or vertically in a column, and control how items justify and align.',
							'mds-release-studio'
						),
						twoCol: true,
					},
					select(
						'direction',
						__( 'Layout Direction', 'mds-release-studio' ),
						choices( [
							[
								'row',
								__( 'Horizontal (Row)', 'mds-release-studio' ),
							],
							[
								'column',
								__( 'Vertical (Column)', 'mds-release-studio' ),
							],
						] )
					),
					select(
						'wrap',
						__( 'Line Wrapping', 'mds-release-studio' ),
						choices( [
							[
								'wrap',
								__(
									'Wrap to Multiple Lines',
									'mds-release-studio'
								),
							],
							[
								'nowrap',
								__(
									'Single Line (No Wrap)',
									'mds-release-studio'
								),
							],
						] )
					),
					select(
						'align',
						__( 'Horizontal Alignment', 'mds-release-studio' ),
						choices( [
							[
								'flex-start',
								__( 'Left / Start', 'mds-release-studio' ),
							],
							[ 'center', __( 'Center', 'mds-release-studio' ) ],
							[
								'flex-end',
								__( 'Right / End', 'mds-release-studio' ),
							],
							[
								'space-between',
								__( 'Spread Evenly', 'mds-release-studio' ),
							],
						] )
					),
					select(
						'vertical_align',
						__( 'Vertical Alignment', 'mds-release-studio' ),
						choices( [
							[ 'flex-start', __( 'Top', 'mds-release-studio' ) ],
							[ 'center', __( 'Middle', 'mds-release-studio' ) ],
							[
								'flex-end',
								__( 'Bottom', 'mds-release-studio' ),
							],
							[
								'stretch',
								__( 'Stretch to Fill', 'mds-release-studio' ),
							],
						] )
					)
				),
				border( '' )
			),
			el(
				PanelBody,
				{
					title: __( 'Typography & Text', 'mds-release-studio' ),
					initialOpen: false,
					...props.stylePanelProps?.( 'typography' ),
				},
				el( SectionInfo, {
					title: __(
						'About Typography & Text',
						'mds-release-studio'
					),
					summary: __(
						'Styles the displayed metadata values such as the record label, format, and release year. Icons automatically inherit this text color unless a separate Icon Color is set in the Icons panel.',
						'mds-release-studio'
					),
					inheritance: __(
						'Does not affect the page title or body text controlled by your active theme.',
						'mds-release-studio'
					),
				} ),
				el(
					ControlGroup,
					{ title: __( 'Text Color', 'mds-release-studio' ) },
					color(
						'color',
						__( 'Field Text Color', 'mds-release-studio' )
					)
				),
				el(
					ControlGroup,
					{
						title: __( 'Font & Sizing', 'mds-release-studio' ),
						twoCol: true,
					},
					select(
						'font_family',
						__( 'Font Family', 'mds-release-studio' ),
						presets( families, 'font-family' )
					),
					select(
						'font_size',
						__( 'Font Size (Theme Preset)', 'mds-release-studio' ),
						presets( sizes, 'font-size' )
					),
					customSize !== false &&
						range(
							'font_size',
							__( 'Custom Font Size (px)', 'mds-release-studio' ),
							96,
							'px',
							1,
							8
						),
					select(
						'font_weight',
						__( 'Font Weight', 'mds-release-studio' ),
						choices( [
							[
								'400',
								__( 'Normal (400)', 'mds-release-studio' ),
							],
							[
								'500',
								__( 'Medium (500)', 'mds-release-studio' ),
							],
							[
								'600',
								__( 'Semibold (600)', 'mds-release-studio' ),
							],
							[ '700', __( 'Bold (700)', 'mds-release-studio' ) ],
						] )
					),
					appearance !== false &&
						select(
							'font_style',
							__( 'Font Style', 'mds-release-studio' ),
							choices( [
								[
									'normal',
									__( 'Normal', 'mds-release-studio' ),
								],
								[
									'italic',
									__( 'Italic', 'mds-release-studio' ),
								],
							] )
						),
					lineHeight !== false &&
						range(
							'line_height',
							__( 'Line Height', 'mds-release-studio' ),
							3,
							'',
							0.1,
							0.8
						),
					letterSpacing !== false &&
						range(
							'letter_spacing',
							__( 'Letter Spacing (px)', 'mds-release-studio' ),
							10,
							'px',
							0.1,
							-2
						),
					select(
						'text_align',
						__( 'Text Alignment', 'mds-release-studio' ),
						choices( [
							[
								'start',
								__( 'Left / Start', 'mds-release-studio' ),
							],
							[ 'center', __( 'Center', 'mds-release-studio' ) ],
							[
								'end',
								__( 'Right / End', 'mds-release-studio' ),
							],
						] )
					)
				)
			),
			el(
				PanelBody,
				{
					title: __( 'Icons', 'mds-release-studio' ),
					initialOpen: false,
					...props.stylePanelProps?.( 'icons' ),
				},
				el( SectionInfo, {
					title: __( 'About Metadata Icons', 'mds-release-studio' ),
					summary: __(
						'Controls the color, size, opacity, and spacing of the icon displayed beside each metadata value.',
						'mds-release-studio'
					),
					inheritance: props.standalone
						? __(
								'To choose which icon appears for each individual field, expand that field under Fields & Ordering above.',
								'mds-release-studio'
						  )
						: __(
								'To choose a different icon for a specific field, open that field’s panel in the block’s Settings tab.',
								'mds-release-studio'
						  ),
				} ),
				el(
					ControlGroup,
					{
						title: __( 'Icon Appearance', 'mds-release-studio' ),
						twoCol: true,
					},
					color(
						'icon_color',
						__( 'Icon Color', 'mds-release-studio' ),
						__(
							'Leave empty to inherit the Field Text Color.',
							'mds-release-studio'
						)
					),
					range(
						'icon_size',
						__( 'Icon Size (px)', 'mds-release-studio' ),
						80,
						'px',
						1,
						8
					),
					range(
						'icon_opacity',
						__( 'Icon Opacity', 'mds-release-studio' ),
						1,
						'',
						0.05
					),
					size(
						'icon_gap',
						__( 'Gap Between Icon & Text', 'mds-release-studio' ),
						100,
						[],
						__(
							'Space between the icon and its label inside a single metadata field.',
							'mds-release-studio'
						)
					)
				)
			),
			responsive
		);
	};
} )( window.wp );
