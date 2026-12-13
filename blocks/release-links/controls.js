( function ( wp ) {
	const { createElement: el, Fragment } = wp.element;
	const { InspectorControls } = wp.blockEditor;
	const { PanelBody, RangeControl } = wp.components;
	const { __ } = wp.i18n;
	const choices = ( values ) =>
		values.map( ( [ value, label ] ) => ( { value, label } ) );

	window.mdsRsReleaseLinksControls = function ( props ) {
		const {
			value,
			update,
			select,
			range,
			size,
			box,
			color,
			border,
			widthChoices,
			responsive,
			siteDefault,
		} = window.mdsRsUseNativeReleaseStyles( {
			...props,
			styleKey: 'linkStyles',
		} );
		const { SectionInfo, ControlGroup } = window.mdsRsStylePrimitives;

		return el(
			props.standalone ? Fragment : InspectorControls,
			null,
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
						'Controls the outer wrapper around the streaming and Buy Now button group. To adjust spacing between individual link buttons, use the Button Styling panel.',
						'mds-release-studio'
					),
					inheritance: props.standalone
						? __(
								'Applies site-wide to all Release Links blocks and automatic fallback templates unless overridden on an individual block.',
								'mds-release-studio'
						  )
						: __(
								'Overrides the site-wide Release Links defaults for this block only. Leave controls unset to inherit.',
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
							'Arrange link buttons horizontally or vertically and set how the group aligns inside its container.',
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
					title: __( 'Button Styling', 'mds-release-studio' ),
					initialOpen: false,
					...props.stylePanelProps?.( 'buttons' ),
				},
				el( SectionInfo, {
					title: __( 'About Button Styling', 'mds-release-studio' ),
					summary: __(
						'Styles each individual streaming or Buy Now button, including button dimensions, icon size, colors, borders, and hover feedback.',
						'mds-release-studio'
					),
					inheritance:
						! props.standalone &&
						Object.prototype.hasOwnProperty.call(
							props.defaults || {},
							'button_background'
						)
							? __(
									'A site-wide Shared Button Background is active. Click "Ignore site default" under Shared Button Background to restore individual provider brand colors on this block.',
									'mds-release-studio'
							  )
							: __(
									'Leave Shared Button Background unset to preserve each provider’s configured brand color.',
									'mds-release-studio'
							  ),
				} ),
				el(
					ControlGroup,
					{
						title: __( 'Sizing & Spacing', 'mds-release-studio' ),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Button Size (px)',
								'mds-release-studio'
							),
							help: __(
								'Minimum width and height for each square/pill link button (44px minimum for touch accessibility).',
								'mds-release-studio'
							),
							min: 44,
							max: 120,
							allowReset: true,
							value:
								value.button_size === null ||
								value.button_size === undefined
									? undefined
									: parseFloat( value.button_size ),
							onChange: ( setting ) =>
								update(
									'button_size',
									setting === undefined
										? undefined
										: `${ setting }px`
								),
						} ),
						siteDefault( 'button_size' )
					),
					size(
						'button_font_size',
						__( 'Link Label Font Size', 'mds-release-studio' ),
						32
					),
					range(
						'icon_size',
						__( 'Icon Size (px)', 'mds-release-studio' ),
						80
					),
					size(
						'link_gap',
						__( 'Gap Between Buttons', 'mds-release-studio' ),
						100
					)
				),
				el(
					ControlGroup,
					{
						title: __( 'Colors & Hover', 'mds-release-studio' ),
						twoCol: true,
					},
					color(
						'button_color',
						__( 'Button Icon Color', 'mds-release-studio' )
					),
					color(
						'button_background',
						__( 'Shared Button Background', 'mds-release-studio' ),
						__(
							'Overrides individual provider brand colors with a uniform button fill.',
							'mds-release-studio'
						)
					),
					range(
						'hover_opacity',
						__( 'Hover Opacity', 'mds-release-studio' ),
						1,
						'',
						0.05,
						0,
						true,
						__(
							'Controls button transparency when a visitor hovers or focuses on a link.',
							'mds-release-studio'
						)
					)
				),
				border( 'button_' )
			),
			responsive
		);
	};
} )( window.wp );
