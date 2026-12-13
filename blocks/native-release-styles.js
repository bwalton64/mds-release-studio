( function ( wp ) {
	const { createElement: el, useState } = wp.element;
	const { useSettings } = wp.blockEditor;
	const {
		BoxControl,
		Button,
		Notice,
		PanelBody,
		RangeControl,
		SelectControl,
		ToggleControl,
	} = wp.components;
	const { __, sprintf } = wp.i18n;
	const sides = [ 'top', 'right', 'bottom', 'left' ];

	const ICON_PRESETS = [
		{
			label: __( 'Choose a common icon…', 'mds-release-studio' ),
			value: '',
		},
		{ label: __( 'No icon', 'mds-release-studio' ), value: '__none' },
		{
			label: __( 'MDS Official Logo', 'mds-release-studio' ),
			value: 'mds-brand-icon',
		},
		{
			label: __( 'Calendar (Dashicons)', 'mds-release-studio' ),
			value: 'dashicons dashicons-calendar-alt',
		},
		{
			label: __( 'Artist (Dashicons)', 'mds-release-studio' ),
			value: 'dashicons dashicons-groups',
		},
		{
			label: __( 'Tag (Dashicons)', 'mds-release-studio' ),
			value: 'dashicons dashicons-tag',
		},
		{
			label: __( 'Star (Dashicons)', 'mds-release-studio' ),
			value: 'dashicons dashicons-star-filled',
		},
		{
			label: __( 'External Link (Dashicons)', 'mds-release-studio' ),
			value: 'dashicons dashicons-external',
		},
		{
			label: __( 'Cart (Dashicons)', 'mds-release-studio' ),
			value: 'dashicons dashicons-cart',
		},
		{
			label: __( 'Calendar (Font Awesome)', 'mds-release-studio' ),
			value: 'fas fa-calendar',
		},
		{
			label: __( 'Disc (Font Awesome)', 'mds-release-studio' ),
			value: 'fas fa-compact-disc',
		},
		{
			label: __( 'Distributor (Font Awesome)', 'mds-release-studio' ),
			value: 'fas fa-tower-broadcast',
		},
		{
			label: __( 'Barcode (Font Awesome)', 'mds-release-studio' ),
			value: 'fas fa-barcode',
		},
		{
			label: __( 'Music (Font Awesome)', 'mds-release-studio' ),
			value: 'fas fa-music',
		},
		{
			label: __( 'Link (Font Awesome)', 'mds-release-studio' ),
			value: 'fas fa-link',
		},
		{
			label: __( 'Shopping Bag (Font Awesome)', 'mds-release-studio' ),
			value: 'fas fa-shopping-bag',
		},
		{
			label: __( 'Spotify (Font Awesome)', 'mds-release-studio' ),
			value: 'fab fa-spotify',
		},
		{
			label: __( 'Apple (Font Awesome)', 'mds-release-studio' ),
			value: 'fab fa-apple',
		},
		{
			label: __( 'Bandcamp (Font Awesome)', 'mds-release-studio' ),
			value: 'fab fa-bandcamp',
		},
		{
			label: __( 'YouTube (Font Awesome)', 'mds-release-studio' ),
			value: 'fab fa-youtube',
		},
		{
			label: __( 'Amazon (Font Awesome)', 'mds-release-studio' ),
			value: 'fab fa-amazon',
		},
		{
			label: __( 'SoundCloud (Font Awesome)', 'mds-release-studio' ),
			value: 'fab fa-soundcloud',
		},
	];

	function SectionInfo( { title, summary, inheritance } ) {
		return el(
			'div',
			{ className: 'mds-section-info', role: 'note' },
			el( 'span', {
				className:
					'dashicons dashicons-info-outline mds-section-info__icon',
				'aria-hidden': true,
			} ),
			el(
				'div',
				{ className: 'mds-section-info__body' },
				title &&
					el(
						'strong',
						{ className: 'mds-section-info__title' },
						title
					),
				summary &&
					el(
						'p',
						{ className: 'mds-section-info__summary' },
						summary
					),
				inheritance &&
					el(
						'p',
						{ className: 'mds-section-info__inheritance' },
						inheritance
					)
			)
		);
	}

	function ControlGroup( { title, description, twoCol = false, children } ) {
		return el(
			'div',
			{ className: 'mds-control-group' },
			title &&
				el( 'h4', { className: 'mds-control-group__title' }, title ),
			description &&
				el(
					'p',
					{ className: 'mds-control-group__description' },
					description
				),
			el(
				'div',
				{
					className: twoCol
						? 'mds-control-group__fields mds-style-grid-2col'
						: 'mds-control-group__fields',
				},
				children
			)
		);
	}

	function AccordionToolbar( {
		openCount,
		totalCount,
		onExpandAll,
		onCollapseAll,
	} ) {
		return el(
			'div',
			{ className: 'mds-accordion-toolbar' },
			el(
				'span',
				{ className: 'mds-accordion-toolbar__status' },
				sprintf(
					// translators: %1$d: Number of open sections. %2$d: Total number of sections.
					__( '%1$d of %2$d sections open', 'mds-release-studio' ),
					openCount,
					totalCount
				)
			),
			el(
				'div',
				{ className: 'mds-accordion-toolbar__actions' },
				el(
					Button,
					{
						variant: 'secondary',
						size: 'small',
						disabled: openCount === totalCount,
						onClick: onExpandAll,
					},
					__( 'Expand all', 'mds-release-studio' )
				),
				el(
					Button,
					{
						variant: 'secondary',
						size: 'small',
						disabled: openCount === 0,
						onClick: onCollapseAll,
					},
					__( 'Collapse all', 'mds-release-studio' )
				)
			)
		);
	}

	function RepeaterCard( {
		icon,
		title,
		swatchColor,
		badge,
		enabled = true,
		onToggleEnabled,
		canMoveUp = false,
		canMoveDown = false,
		onMoveUp,
		onMoveDown,
		defaultOpen = false,
		children,
	} ) {
		const [ isOpen, setIsOpen ] = useState( defaultOpen );
		const iconClasses = typeof icon === 'string' ? icon.trim() : '';
		return el(
			'div',
			{
				className: `mds-repeater-card${ isOpen ? ' is-open' : '' }${
					! enabled ? ' is-disabled' : ''
				}`,
			},
			el(
				'div',
				{ className: 'mds-repeater-card__header' },
				el(
					'div',
					{ className: 'mds-repeater-card__identity' },
					swatchColor &&
						el( 'span', {
							className: 'mds-repeater-card__swatch',
							'aria-hidden': true,
							style: { backgroundColor: swatchColor },
						} ),
					iconClasses &&
						el( 'span', {
							className: `mds-repeater-card__icon ${ iconClasses }`,
							'aria-hidden': true,
						} ),
					el(
						'span',
						{ className: 'mds-repeater-card__title' },
						title
					),
					badge &&
						el(
							'span',
							{ className: 'mds-repeater-card__badge' },
							badge
						)
				),
				el(
					'div',
					{ className: 'mds-repeater-card__actions' },
					onToggleEnabled &&
						el(
							'div',
							{ className: 'mds-repeater-card__toggle' },
							el( ToggleControl, {
								label: __( 'Show', 'mds-release-studio' ),
								'aria-label': sprintf(
									// translators: %s: Item name.
									__( 'Show %s', 'mds-release-studio' ),
									title
								),
								checked: Boolean( enabled ),
								onChange: onToggleEnabled,
								__nextHasNoMarginBottom: true,
							} )
						),
					onMoveUp &&
						el(
							Button,
							{
								variant: 'tertiary',
								size: 'small',
								disabled: ! canMoveUp,
								onClick: onMoveUp,
								'aria-label': sprintf(
									// translators: %s: Item name.
									__( 'Move %s up', 'mds-release-studio' ),
									title
								),
								title: __( 'Move up', 'mds-release-studio' ),
							},
							'↑'
						),
					onMoveDown &&
						el(
							Button,
							{
								variant: 'tertiary',
								size: 'small',
								disabled: ! canMoveDown,
								onClick: onMoveDown,
								'aria-label': sprintf(
									// translators: %s: Item name.
									__( 'Move %s down', 'mds-release-studio' ),
									title
								),
								title: __( 'Move down', 'mds-release-studio' ),
							},
							'↓'
						),
					el(
						Button,
						{
							variant: 'secondary',
							size: 'small',
							onClick: () => setIsOpen( ( prev ) => ! prev ),
							'aria-expanded': isOpen,
						},
						isOpen
							? __( 'Done', 'mds-release-studio' )
							: __( 'Customize', 'mds-release-studio' )
					)
				)
			),
			isOpen &&
				el( 'div', { className: 'mds-repeater-card__body' }, children )
		);
	}

	function ThemeSchemeBar( { scheme, onResetColors } ) {
		if ( ! scheme || typeof scheme !== 'object' ) {
			return null;
		}
		const modeLabel = scheme.isDark
			? __( 'Dark', 'mds-release-studio' )
			: __( 'Light', 'mds-release-studio' );
		const sourceLabel =
			scheme.sourceLabel || __( 'Active Theme', 'mds-release-studio' );
		const themeLabel =
			scheme.themeName || __( 'Active Theme', 'mds-release-studio' );
		return el(
			'div',
			{ className: 'mds-theme-preset-bar' },
			el(
				'div',
				{ className: 'mds-theme-preset-bar__status' },
				el(
					'span',
					{
						className: 'mds-theme-preset-bar__swatches',
						'aria-hidden': true,
					},
					scheme.background &&
						el( 'span', {
							className: 'mds-theme-preset-bar__dot',
							style: { backgroundColor: scheme.background },
							title: __( 'Background', 'mds-release-studio' ),
						} ),
					scheme.surface &&
						el( 'span', {
							className: 'mds-theme-preset-bar__dot',
							style: { backgroundColor: scheme.surface },
							title: __( 'Surface', 'mds-release-studio' ),
						} ),
					scheme.text &&
						el( 'span', {
							className: 'mds-theme-preset-bar__dot',
							style: { backgroundColor: scheme.text },
							title: __( 'Text', 'mds-release-studio' ),
						} ),
					scheme.border &&
						el( 'span', {
							className: 'mds-theme-preset-bar__dot',
							style: { backgroundColor: scheme.border },
							title: __( 'Border', 'mds-release-studio' ),
						} ),
					scheme.accent &&
						el( 'span', {
							className: 'mds-theme-preset-bar__dot',
							style: { backgroundColor: scheme.accent },
							title: __( 'Accent', 'mds-release-studio' ),
						} )
				),
				el(
					'div',
					null,
					el(
						'span',
						{ className: 'mds-theme-preset-bar__title' },
						sprintf(
							// translators: 1: Active theme name. 2: Detection source (e.g. Elementor Kit or WordPress Global Styles). 3: Light or Dark.
							__(
								'Detected Theme Scheme: %1$s · %2$s (%3$s)',
								'mds-release-studio'
							),
							themeLabel,
							sourceLabel,
							modeLabel
						)
					),
					el(
						'span',
						{ className: 'mds-theme-preset-bar__sub' },
						__(
							'Auto-applied as your baseline across Default Templates and Block Defaults. Switching themes or color schemes automatically resets color overrides to match.',
							'mds-release-studio'
						)
					)
				)
			),
			typeof onResetColors === 'function' &&
				el(
					'div',
					{ className: 'mds-theme-preset-bar__actions' },
					el(
						Button,
						{
							variant: 'secondary',
							size: 'compact',
							onClick: onResetColors,
						},
						__(
							'Reset Color Overrides to Baseline',
							'mds-release-studio'
						)
					)
				)
		);
	}

	window.mdsRsStylePrimitives = {
		ICON_PRESETS,
		SectionInfo,
		ControlGroup,
		AccordionToolbar,
		RepeaterCard,
		ThemeSchemeBar,
	};

	function presets( list, type ) {
		const entries = Array.isArray( list )
			? list
			: [ 'default', 'theme', 'custom' ].flatMap(
					( origin ) => list?.[ origin ] || []
			  );
		return Array.from(
			new Map(
				entries.map( ( { slug, name } ) => [
					slug,
					{
						label: name,
						value: `var(--wp--preset--${ type }--${ slug })`,
					},
				] )
			).values()
		);
	}

	window.mdsRsUseNativeReleaseStyles = function useNativeReleaseStyles( {
		attributes,
		setAttributes,
		styleKey,
		defaults = {},
		stylePanelProps,
	} ) {
		const [ palette, customColor, spacing, customSpacing ] = useSettings(
			'color.palette',
			'color.custom',
			'spacing.spacingSizes',
			'spacing.customSpacingSize'
		);
		const own = attributes[ styleKey ] || {};
		const legacy = attributes.styles || {};
		const legacyDesktop = legacy.desktop || {};
		const inheritedDefaults = { ...defaults };
		Object.keys( legacyDesktop ).forEach( ( key ) => {
			if ( ! Object.prototype.hasOwnProperty.call( own, key ) ) {
				delete inheritedDefaults[ key ];
			}
		} );
		const value = { ...inheritedDefaults, ...legacyDesktop, ...own };
		Object.keys( own ).forEach( ( key ) => {
			if (
				own[ key ] &&
				typeof own[ key ] === 'object' &&
				inheritedDefaults[ key ]
			) {
				const inherited =
					typeof inheritedDefaults[ key ] === 'object'
						? inheritedDefaults[ key ]
						: Object.fromEntries(
								sides.map( ( side ) => [
									side,
									inheritedDefaults[ key ],
								] )
						  );
				value[ key ] = { ...inherited, ...own[ key ] };
			}
		} );
		const inherited = __( 'Theme / default', 'mds-release-studio' );
		const spacePresets = presets( spacing, 'spacing' );
		function update( key, setting ) {
			const next = { ...own };
			const patch = {};
			if ( setting === '' || setting === undefined ) {
				delete next[ key ];
			} else {
				next[ key ] = setting;
			}
			if (
				legacy.desktop &&
				Object.prototype.hasOwnProperty.call( legacy.desktop, key )
			) {
				const nextDesktop = { ...legacy.desktop };
				delete nextDesktop[ key ];
				const nextLegacy = { ...legacy };
				if ( Object.keys( nextDesktop ).length ) {
					nextLegacy.desktop = nextDesktop;
				} else {
					delete nextLegacy.desktop;
				}
				patch.styles = Object.keys( nextLegacy ).length
					? nextLegacy
					: {};
			}
			patch[ styleKey ] = Object.keys( next ).length ? next : undefined;
			setAttributes( patch );
		}
		function siteDefault( key ) {
			if (
				! Object.prototype.hasOwnProperty.call( inheritedDefaults, key )
			) {
				return null;
			}
			return el(
				Button,
				{
					variant: 'link',
					className: 'mds-site-default-btn',
					onClick: () =>
						update( key, own[ key ] === null ? undefined : null ),
				},
				own[ key ] === null
					? __( 'Use site default', 'mds-release-studio' )
					: __( 'Ignore site default', 'mds-release-studio' )
			);
		}
		function select(
			key,
			label,
			options,
			showSiteDefault = true,
			help = undefined
		) {
			return el(
				'div',
				{ className: 'mds-style-field' },
				el( SelectControl, {
					label,
					help,
					options: [ { label: inherited, value: '' }, ...options ],
					value: options.some(
						( option ) => option.value === value[ key ]
					)
						? value[ key ]
						: '',
					onChange: ( setting ) => update( key, setting ),
					__next40pxDefaultSize: true,
					__nextHasNoMarginBottom: true,
				} ),
				showSiteDefault && siteDefault( key )
			);
		}
		function range(
			key,
			label,
			max,
			unit = 'px',
			step = 1,
			min = 0,
			showSiteDefault = true,
			help = undefined
		) {
			const current = value[ key ];
			const matches =
				current !== undefined &&
				String( current ).endsWith( unit ) &&
				Number.isFinite( parseFloat( current ) );
			return el(
				'div',
				{ className: 'mds-style-field' },
				el( RangeControl, {
					label,
					help,
					min,
					max,
					step,
					allowReset: true,
					value: matches ? parseFloat( current ) : undefined,
					onChange: ( setting ) =>
						update(
							key,
							setting === undefined
								? undefined
								: `${ setting }${ unit }`
						),
					__next40pxDefaultSize: true,
					__nextHasNoMarginBottom: true,
				} ),
				showSiteDefault && siteDefault( key )
			);
		}
		function size( key, label, max, extra = [], help = undefined ) {
			const presetLabel = sprintf(
				// translators: %s: Name of the spacing or width setting.
				__( '%s (Theme Preset)', 'mds-release-studio' ),
				label
			);
			const customLabel = sprintf(
				// translators: %s: Name of the spacing or width setting.
				__( '%s (Custom px)', 'mds-release-studio' ),
				label
			);
			return el(
				'div',
				{ className: 'mds-style-field mds-style-field--paired' },
				!! ( spacePresets.length || extra.length ) &&
					select(
						key,
						presetLabel,
						[ ...extra, ...spacePresets ],
						false
					),
				customSpacing !== false &&
					range( key, customLabel, max, 'px', 1, 0, false, help ),
				siteDefault( key )
			);
		}
		function box( key, label, help = undefined ) {
			const current = value[ key ];
			const values =
				current && typeof current === 'object'
					? current
					: Object.fromEntries(
							sides.map( ( side ) => [ side, current || '' ] )
					  );
			return el(
				'div',
				{ className: 'mds-style-field mds-style-field--paired' },
				!! spacePresets.length &&
					select(
						key,
						sprintf(
							// translators: %s: Name of the spacing setting.
							__( '%s (Theme Preset)', 'mds-release-studio' ),
							label
						),
						spacePresets,
						false
					),
				customSpacing !== false &&
					el( BoxControl, {
						label,
						values,
						__next40pxDefaultSize: true,
						onChange: ( next ) => {
							let overrides = {};
							if (
								own[ key ] &&
								typeof own[ key ] === 'object'
							) {
								overrides = { ...own[ key ] };
							} else if ( own[ key ] ) {
								overrides = Object.fromEntries(
									sides.map( ( side ) => [
										side,
										own[ key ],
									] )
								);
							}
							sides.forEach( ( side ) => {
								if (
									( next?.[ side ] || '' ) ===
									( values[ side ] || '' )
								) {
									return;
								}
								if ( next?.[ side ] ) {
									overrides[ side ] = next[ side ];
								} else {
									delete overrides[ side ];
								}
							} );
							update(
								key,
								Object.keys( overrides ).length
									? overrides
									: undefined
							);
						},
					} ),
				help && el( 'p', { className: 'mds-style-field__help' }, help ),
				siteDefault( key )
			);
		}
		function color( key, label, help = undefined ) {
			return el(
				'div',
				{ className: 'mds-style-field mds-style-field--color' },
				el( 'span', { className: 'mds-style-field__label' }, label ),
				customColor !== false &&
					el( window.mdsRsColorControl, {
						label,
						value: value[ key ],
						palette,
						onChange: ( setting ) => update( key, setting ),
					} ),
				help && el( 'p', { className: 'mds-style-field__help' }, help ),
				siteDefault( key )
			);
		}
		function border( prefix ) {
			return el(
				ControlGroup,
				{
					title: __( 'Border & Corners', 'mds-release-studio' ),
					description: prefix
						? __(
								'Customize the outline and rounded corners of each individual link button.',
								'mds-release-studio'
						  )
						: __(
								'Customize the outer frame border and rounded corners of the container box.',
								'mds-release-studio'
						  ),
				},
				el(
					'div',
					{ className: 'mds-style-grid-2col' },
					select(
						`${ prefix }border_style`,
						__( 'Border Style', 'mds-release-studio' ),
						[
							{
								value: 'none',
								label: __( 'None', 'mds-release-studio' ),
							},
							{
								value: 'solid',
								label: __( 'Solid', 'mds-release-studio' ),
							},
							{
								value: 'dashed',
								label: __( 'Dashed', 'mds-release-studio' ),
							},
							{
								value: 'dotted',
								label: __( 'Dotted', 'mds-release-studio' ),
							},
							{
								value: 'double',
								label: __( 'Double', 'mds-release-studio' ),
							},
						]
					),
					color(
						`${ prefix }border_color`,
						__( 'Border Color', 'mds-release-studio' )
					)
				),
				el(
					'div',
					{ className: 'mds-style-grid-2col' },
					box(
						`${ prefix }border_width`,
						__( 'Border Width', 'mds-release-studio' )
					),
					box(
						prefix ? 'button_radius' : 'radius',
						__( 'Corner Radius', 'mds-release-studio' )
					)
				)
			);
		}
		const widthChoices = [
			{
				value: 'auto',
				label: __( 'Auto (Fit Content)', 'mds-release-studio' ),
			},
			{
				value: '100%',
				label: __( 'Full Width (100%)', 'mds-release-studio' ),
			},
		];
		const axis = [
			{ value: 'flex-start', label: __( 'Start', 'mds-release-studio' ) },
			{ value: 'center', label: __( 'Center', 'mds-release-studio' ) },
			{ value: 'flex-end', label: __( 'End', 'mds-release-studio' ) },
		];
		const hasResponsive = [ 'tablet', 'mobile' ].some(
			( device ) => Object.keys( legacy[ device ] || {} ).length
		);
		const responsive =
			hasResponsive &&
			el(
				PanelBody,
				{
					title: __(
						'Legacy Responsive Styles',
						'mds-release-studio'
					),
					initialOpen: false,
					...stylePanelProps?.( 'legacy-responsive' ),
				},
				el(
					Notice,
					{ status: 'info', isDismissible: false },
					__(
						'Saved tablet and mobile overrides still apply at their original widths. Use Gutenberg’s device preview to check them.',
						'mds-release-studio'
					)
				),
				el(
					Button,
					{
						variant: 'secondary',
						onClick: () => {
							const { tablet, mobile, ...rest } = legacy;
							setAttributes( { styles: rest } );
						},
					},
					__(
						'Remove legacy tablet/mobile overrides',
						'mds-release-studio'
					)
				)
			);
		return {
			value,
			update,
			select,
			range,
			size,
			box,
			color,
			border,
			widthChoices,
			axis,
			responsive,
			presets,
			siteDefault,
		};
	};
} )( window.wp );
