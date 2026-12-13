( function ( wp ) {
	const { createElement: el, Fragment, useState } = wp.element;
	const { BlockEditorProvider, useSettings } = wp.blockEditor;
	const {
		BoxControl,
		Button,
		Notice,
		PanelBody,
		RangeControl,
		SelectControl,
		TabPanel,
		TextControl,
		ToggleControl,
	} = wp.components;
	const { __, sprintf } = wp.i18n;
	const speak =
		wp.a11y && typeof wp.a11y.speak === 'function'
			? wp.a11y.speak
			: () => {};
	const config = window.mdsRsDefaultsSettings;
	const input = document.getElementById( 'mds-rs-block-defaults' );
	let all = Array.isArray( config.defaults ) ? {} : { ...config.defaults };
	const emptyBlocks = [];
	const {
		SectionInfo,
		ControlGroup,
		AccordionToolbar,
		RepeaterCard,
		ThemeSchemeBar,
	} = window.mdsRsStylePrimitives;

	const PANEL_IDS = {
		'release-meta': [ 'items', 'container', 'typography', 'icons' ],
		'release-links': [ 'items', 'behavior', 'container', 'buttons' ],
		'artist-discography': [ 'outer', 'table', 'header', 'rows', 'cells' ],
	};

	function presetChoices( list, prefix ) {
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
						value: `var(--wp--preset--${ prefix }--${ slug })`,
					},
				] )
			).values()
		);
	}

	function WrapperStyles( { value, onChange, panelProps } ) {
		const [
			palette,
			customColor,
			spacing,
			customSpacing,
			sizes,
			customSize,
			families,
			lineHeight,
		] = useSettings(
			'color.palette',
			'color.custom',
			'spacing.spacingSizes',
			'spacing.customSpacingSize',
			'typography.fontSizes',
			'typography.customFontSize',
			'typography.fontFamilies',
			'typography.lineHeight'
		);
		function get( path ) {
			return path.reduce(
				( current, key ) => current && current[ key ],
				value
			);
		}
		function set( path, setting ) {
			function apply( current, index ) {
				const result = { ...current };
				const key = path[ index ];
				if ( index === path.length - 1 ) {
					if (
						setting === undefined ||
						setting === '' ||
						( typeof setting === 'object' &&
							! Object.keys( setting ).length )
					) {
						delete result[ key ];
					} else {
						result[ key ] = setting;
					}
				} else {
					const child = apply( result[ key ] || {}, index + 1 );
					if ( Object.keys( child ).length ) {
						result[ key ] = child;
					} else {
						delete result[ key ];
					}
				}
				return result;
			}
			const next = apply( value, 0 );
			onChange( Object.keys( next ).length ? next : undefined );
		}
		function select( path, label, options ) {
			const current = get( path );
			return el(
				'div',
				{ className: 'mds-style-field' },
				el( SelectControl, {
					label,
					value: options.some(
						( option ) => option.value === current
					)
						? current
						: '',
					options: [
						{
							label: __(
								'Theme / default',
								'mds-release-studio'
							),
							value: '',
						},
						...options,
					],
					onChange: ( setting ) => set( path, setting ),
					__next40pxDefaultSize: true,
					__nextHasNoMarginBottom: true,
				} )
			);
		}
		function color( path, label ) {
			const current = get( path );
			return el(
				'div',
				{ className: 'mds-style-field mds-style-field--color' },
				el( 'span', { className: 'mds-style-field__label' }, label ),
				customColor !== false &&
					el( window.mdsRsColorControl, {
						label,
						value: current,
						palette,
						onChange: ( setting ) => set( path, setting ),
					} )
			);
		}
		function range( path, label, min, max, step = 1, unit = 'px' ) {
			const current = get( path );
			return el(
				'div',
				{ className: 'mds-style-field' },
				el( RangeControl, {
					label,
					min,
					max,
					step,
					allowReset: true,
					value:
						typeof current === 'string' &&
						! current.startsWith( 'var(' )
							? parseFloat( current )
							: undefined,
					onChange: ( setting ) =>
						set(
							path,
							setting === undefined
								? undefined
								: `${ setting }${ unit }`
						),
					__next40pxDefaultSize: true,
					__nextHasNoMarginBottom: true,
				} )
			);
		}
		function box( key, label ) {
			const path = [ 'spacing', key ];
			const current = get( path );
			const sides = [ 'top', 'right', 'bottom', 'left' ];
			const values =
				current && typeof current === 'object'
					? current
					: Object.fromEntries(
							sides.map( ( side ) => [ side, current || '' ] )
					  );
			const spacePresets = presetChoices( spacing, 'spacing' );
			return el(
				'div',
				{ className: 'mds-style-field mds-style-field--paired' },
				// translators: %s: Name of the spacing setting.
				!! spacePresets.length &&
					select(
						path,
						sprintf(
							/* translators: %s: Dynamic value. */
							__( '%s (Theme Preset)', 'mds-release-studio' ),
							label
						),
						spacePresets
					),
				customSpacing !== false &&
					el( BoxControl, {
						label,
						values,
						onChange: ( next ) =>
							set(
								path,
								Object.fromEntries(
									sides
										.filter( ( side ) => next?.[ side ] )
										.map( ( side ) => [
											side,
											next[ side ],
										] )
								)
							),
						__next40pxDefaultSize: true,
					} )
			);
		}
		return el(
			PanelBody,
			{
				title: __( 'Outer Section Box', 'mds-release-studio' ),
				...panelProps,
			},
			el( SectionInfo, {
				title: __( 'About Outer Section Box', 'mds-release-studio' ),
				summary: __(
					'Styles the outer box surrounding the entire Artist Discography block, including its heading, table, and pagination links.',
					'mds-release-studio'
				),
				inheritance: __(
					'Individual table layers (Table Frame & Base Text, Column Headers, Table Rows, and Cells) below can override these base colors and typography.',
					'mds-release-studio'
				),
			} ),
			el(
				ControlGroup,
				{
					title: __( 'Surface & Link Colors', 'mds-release-studio' ),
					twoCol: true,
				},
				color(
					[ 'color', 'background' ],
					__( 'Background Color', 'mds-release-studio' )
				),
				color(
					[ 'color', 'text' ],
					__( 'Text Color', 'mds-release-studio' )
				),
				color(
					[ 'elements', 'link', 'color', 'text' ],
					__( 'Default Link Color', 'mds-release-studio' )
				)
			),
			el(
				ControlGroup,
				{
					title: __( 'Dimensions & Spacing', 'mds-release-studio' ),
					twoCol: true,
				},
				box( 'margin', __( 'Outer Margin', 'mds-release-studio' ) ),
				box( 'padding', __( 'Inner Padding', 'mds-release-studio' ) )
			),
			el(
				ControlGroup,
				{
					title: __( 'Base Typography', 'mds-release-studio' ),
					twoCol: true,
				},
				select(
					[ 'typography', 'fontFamily' ],
					__( 'Font Family', 'mds-release-studio' ),
					presetChoices( families, 'font-family' )
				),
				select(
					[ 'typography', 'fontSize' ],
					__( 'Font Size (Theme Preset)', 'mds-release-studio' ),
					presetChoices( sizes, 'font-size' )
				),
				customSize !== false &&
					range(
						[ 'typography', 'fontSize' ],
						__( 'Custom Font Size (px)', 'mds-release-studio' ),
						8,
						96
					),
				select(
					[ 'typography', 'fontWeight' ],
					__( 'Font Weight', 'mds-release-studio' ),
					[
						{
							label: __( 'Normal (400)', 'mds-release-studio' ),
							value: '400',
						},
						{
							label: __( 'Medium (500)', 'mds-release-studio' ),
							value: '500',
						},
						{
							label: __( 'Semibold (600)', 'mds-release-studio' ),
							value: '600',
						},
						{
							label: __( 'Bold (700)', 'mds-release-studio' ),
							value: '700',
						},
					]
				),
				select(
					[ 'typography', 'fontStyle' ],
					__( 'Font Style', 'mds-release-studio' ),
					[
						{
							label: __( 'Normal', 'mds-release-studio' ),
							value: 'normal',
						},
						{
							label: __( 'Italic', 'mds-release-studio' ),
							value: 'italic',
						},
					]
				),
				lineHeight !== false &&
					range(
						[ 'typography', 'lineHeight' ],
						__( 'Line Height', 'mds-release-studio' ),
						0.8,
						3,
						0.1,
						''
					),
				range(
					[ 'typography', 'letterSpacing' ],
					__( 'Letter Spacing (px)', 'mds-release-studio' ),
					-2,
					10,
					0.1
				)
			),
			el(
				ControlGroup,
				{
					title: __( 'Border & Corners', 'mds-release-studio' ),
					twoCol: true,
				},
				select(
					[ 'border', 'style' ],
					__( 'Border Style', 'mds-release-studio' ),
					[
						{
							label: __( 'None', 'mds-release-studio' ),
							value: 'none',
						},
						{
							label: __( 'Solid', 'mds-release-studio' ),
							value: 'solid',
						},
						{
							label: __( 'Dashed', 'mds-release-studio' ),
							value: 'dashed',
						},
						{
							label: __( 'Dotted', 'mds-release-studio' ),
							value: 'dotted',
						},
						{
							label: __( 'Double', 'mds-release-studio' ),
							value: 'double',
						},
					]
				),
				range(
					[ 'border', 'width' ],
					__( 'Border Width (px)', 'mds-release-studio' ),
					0,
					16
				),
				color(
					[ 'border', 'color' ],
					__( 'Border Color', 'mds-release-studio' )
				),
				range(
					[ 'border', 'radius' ],
					__( 'Corner Radius (px)', 'mds-release-studio' ),
					0,
					48
				)
			),
			!! Object.keys( value ).length &&
				el(
					'div',
					{ className: 'mds-reset-row' },
					el(
						Button,
						{
							variant: 'tertiary',
							isDestructive: true,
							onClick: () => onChange( undefined ),
						},
						__(
							'Reset Block Container styles',
							'mds-release-studio'
						)
					)
				)
		);
	}

	function Items( { value, onChange, panelProps } ) {
		const items = value.items || config.metaItems;
		function update( index, change ) {
			onChange( {
				items: items.map( ( item, i ) =>
					i === index ? { ...item, ...change } : item
				),
			} );
		}
		function move( index, direction ) {
			const target = index + direction;
			if ( target < 0 || target >= items.length ) {
				return;
			}
			const next = items.slice();
			[ next[ index ], next[ target ] ] = [
				next[ target ],
				next[ index ],
			];
			onChange( { items: next } );
		}
		return el(
			PanelBody,
			{
				title: __( 'Fields & Ordering', 'mds-release-studio' ),
				...panelProps,
			},
			el( SectionInfo, {
				title: __( 'About Fields & Ordering', 'mds-release-studio' ),
				summary: __(
					'Toggle visibility and reorder metadata fields directly from each row below. Click Customize on any field to change its icon or hover tooltip.',
					'mds-release-studio'
				),
				inheritance: __(
					'Only fields that have a saved value on a given Release will render on the frontend.',
					'mds-release-studio'
				),
			} ),
			el(
				'div',
				{ className: 'mds-repeater-list' },
				items.map( ( item, index ) => {
					const name = item.field;
					const label = config.metaFields[ name ]?.label;
					if ( ! label ) {
						return null;
					}
					const isEnabled = item.enabled !== false;
					return el(
						RepeaterCard,
						{
							key: name,
							icon: item.icon || '',
							title: label,
							badge: isEnabled
								? null
								: __( 'Hidden', 'mds-release-studio' ),
							enabled: isEnabled,
							onToggleEnabled: ( enabled ) =>
								update( index, { enabled } ),
							canMoveUp: index > 0,
							canMoveDown: index < items.length - 1,
							onMoveUp: () => move( index, -1 ),
							onMoveDown: () => move( index, 1 ),
						},
						window.mdsRsIconPicker &&
							window.mdsRsIconPicker.IconPickerControl
							? el( window.mdsRsIconPicker.IconPickerControl, {
									label: __(
										'Field Icon',
										'mds-release-studio'
									),
									help: __(
										'Choose a Font Awesome or Dashicons icon, or leave empty for no icon.',
										'mds-release-studio'
									),
									value: item.icon || '',
									defaultCategory: 'meta',
									onChange: ( icon ) =>
										update( index, { icon } ),
							  } )
							: el( TextControl, {
									label: __(
										'Icon CSS Classes',
										'mds-release-studio'
									),
									value: item.icon || '',
									onChange: ( icon ) =>
										update( index, { icon } ),
							  } ),
						el( TextControl, {
							label: __(
								'Field Tooltip Label',
								'mds-release-studio'
							),
							help: __(
								'Changes the hover text and accessible description for this field, not the displayed metadata value.',
								'mds-release-studio'
							),
							value: item.title || '',
							__next40pxDefaultSize: true,
							__nextHasNoMarginBottom: true,
							onChange: ( title ) => update( index, { title } ),
						} )
					);
				} )
			),
			value.items &&
				el(
					'div',
					{ className: 'mds-reset-row' },
					el(
						Button,
						{
							variant: 'tertiary',
							isDestructive: true,
							onClick: () => onChange( { items: undefined } ),
						},
						__(
							'Restore built-in field defaults',
							'mds-release-studio'
						)
					)
				)
		);
	}

	function LinkProviders( {
		value,
		onChange,
		providers,
		onProvidersChange,
		panelProps,
	} ) {
		const [ newName, setNewName ] = useState( '' );
		const fallback = providers
			.map( ( provider ) => ( { name: provider.name, enabled: true } ) )
			.concat( [ { name: '__buy_now', enabled: true } ] );
		const items = ( value.items || fallback ).slice();
		fallback.forEach( ( item ) => {
			if (
				! items.some(
					( existing ) =>
						existing.name.toLowerCase() === item.name.toLowerCase()
				)
			) {
				items.push( item );
			}
		} );
		const name = newName.trim();
		const invalidName =
			name.length > 200 ||
			/[<>\u0000-\u001f]|%[0-9a-f]{2}/i.test( name ) ||
			name.toLowerCase() === '__buy_now' ||
			providers.some(
				( provider ) =>
					provider.name.toLowerCase() === name.toLowerCase()
			);
		function updateItem( index, patch ) {
			onChange( {
				items: items.map( ( item, i ) =>
					i === index ? { ...item, ...patch } : item
				),
			} );
		}
		function removeIconOverride( index ) {
			onChange( {
				items: items.map( ( item, i ) => {
					if ( i !== index ) {
						return item;
					}
					const next = { ...item };
					delete next.icon;
					return next;
				} ),
			} );
		}
		function updateProvider( index, patch ) {
			onProvidersChange(
				providers.map( ( provider, i ) =>
					i === index ? { ...provider, ...patch } : provider
				)
			);
		}
		function move( index, direction ) {
			const target = index + direction;
			if ( target < 0 || target >= items.length ) {
				return;
			}
			const next = items.slice();
			[ next[ index ], next[ target ] ] = [
				next[ target ],
				next[ index ],
			];
			onChange( { items: next } );
		}
		return el(
			PanelBody,
			{
				title: __(
					'Streaming Providers & Buy Now',
					'mds-release-studio'
				),
				...panelProps,
			},
			el( SectionInfo, {
				title: __(
					'About Streaming Providers & Buy Now',
					'mds-release-studio'
				),
				summary: __(
					'Manage site-wide streaming providers (Spotify, Apple Music, Bandcamp, etc.) and the Buy Now button. Toggle visibility and reorder buttons directly on each row, or click Customize to edit icons, brand colors, and tooltips.',
					'mds-release-studio'
				),
				inheritance: __(
					'Provider icons and colors apply across the release editor, shortcodes, Elementor, and blocks. A Shared Button Background in Button Styling overrides individual provider colors.',
					'mds-release-studio'
				),
			} ),
			el(
				'div',
				{ className: 'mds-repeater-list' },
				items.map( ( item, index ) => {
					const isBuy = item.name === '__buy_now';
					const label = isBuy
						? __( 'Buy Now', 'mds-release-studio' )
						: item.name;
					const providerIndex = providers.findIndex(
						( provider ) =>
							provider.name.toLowerCase() ===
							item.name.toLowerCase()
					);
					const provider = providers[ providerIndex ];
					const conflict =
						provider &&
						item.icon &&
						item.icon.trim() !== ( provider.icon || '' ).trim();
					const isEnabled = item.enabled !== false;
					const displayIcon = provider
						? provider.icon || ''
						: item.icon || '';
					let badge = null;
					if ( isBuy ) {
						badge = __( 'Core CTA', 'mds-release-studio' );
					} else if ( ! isEnabled ) {
						badge = __( 'Hidden', 'mds-release-studio' );
					}
					return el(
						RepeaterCard,
						{
							key: item.name,
							icon: displayIcon,
							swatchColor:
								provider && provider.color
									? provider.color
									: null,
							title: label,
							badge,
							enabled: isEnabled,
							onToggleEnabled: ( enabled ) =>
								updateItem( index, { enabled } ),
							canMoveUp: index > 0,
							canMoveDown: index < items.length - 1,
							onMoveUp: () => move( index, -1 ),
							onMoveDown: () => move( index, 1 ),
						},
						! isBuy &&
							! provider &&
							el(
								Notice,
								{ status: 'info', isDismissible: false },
								__(
									'This saved block override has no configured provider. Existing release URLs and this override are retained.',
									'mds-release-studio'
								)
							),
						window.mdsRsIconPicker &&
							window.mdsRsIconPicker.IconPickerControl
							? el( window.mdsRsIconPicker.IconPickerControl, {
									label: provider
										? __(
												'Provider Icon',
												'mds-release-studio'
										  )
										: __(
												'Block Icon',
												'mds-release-studio'
										  ),
									help: provider
										? __(
												'Used across the release editor, shortcodes, Elementor, and blocks unless overridden.',
												'mds-release-studio'
										  )
										: __(
												'Changes the icon for this link in blocks.',
												'mds-release-studio'
										  ),
									value: provider
										? provider.icon || ''
										: item.icon || '',
									defaultCategory: isBuy
										? 'commerce'
										: 'brands',
									onChange: ( icon ) => {
										if ( provider ) {
											updateProvider( providerIndex, {
												icon,
											} );
										} else {
											updateItem( index, { icon } );
										}
									},
							  } )
							: el( TextControl, {
									label: __(
										'Icon CSS Classes',
										'mds-release-studio'
									),
									value: provider
										? provider.icon || ''
										: item.icon || '',
									onChange: ( icon ) => {
										if ( provider ) {
											updateProvider( providerIndex, {
												icon,
											} );
										} else {
											updateItem( index, { icon } );
										}
									},
							  } ),
						!! conflict &&
							el(
								Notice,
								{ status: 'warning', isDismissible: false },
								el(
									'p',
									null,
									sprintf(
										/* translators: %s: Saved icon class name. */
										__(
											'The saved block icon override is "%s"; it takes precedence over the provider icon in blocks. Other outputs continue to use the provider icon.',
											'mds-release-studio'
										),
										item.icon
									)
								),
								el(
									Button,
									{
										variant: 'secondary',
										onClick: () =>
											removeIconOverride( index ),
									},
									__(
										'Use provider icon in blocks',
										'mds-release-studio'
									)
								),
								' ',
								el(
									Button,
									{
										variant: 'secondary',
										onClick: () => {
											updateProvider( providerIndex, {
												icon: item.icon,
											} );
											removeIconOverride( index );
										},
									},
									__(
										'Use block icon for all outputs',
										'mds-release-studio'
									)
								)
							),
						provider &&
							el(
								'div',
								{
									className:
										'mds-style-field mds-style-field--color',
								},
								el(
									'span',
									{ className: 'mds-style-field__label' },
									sprintf(
										/* translators: %s: Dynamic value. */
										__(
											'Brand Background Color for %s',
											'mds-release-studio'
										),
										label
									)
								),
								el( window.mdsRsColorControl, {
									label: sprintf(
										/* translators: %s: Dynamic value. */
										__(
											'Background color for %s',
											'mds-release-studio'
										),
										label
									),
									value: provider.color || '',
									onChange: ( color ) =>
										updateProvider( providerIndex, {
											color: color || '',
										} ),
								} ),
								el(
									'p',
									{ className: 'mds-style-field__help' },
									__(
										'Clearing a built-in provider color restores its default brand color. Provider names are fixed to protect existing release links.',
										'mds-release-studio'
									)
								)
							),
						isBuy &&
							el(
								'p',
								{ className: 'mds-style-field__help' },
								__(
									'Buy Now uses its default accent background unless a Shared Button Background is set under Button Styling.',
									'mds-release-studio'
								)
							),
						el( TextControl, {
							label: __(
								'Accessible Label & Tooltip',
								'mds-release-studio'
							),
							help: __(
								'Changes the hover text and screen-reader label in blocks, not the destination URL.',
								'mds-release-studio'
							),
							value: item.title || '',
							__next40pxDefaultSize: true,
							__nextHasNoMarginBottom: true,
							onChange: ( title ) =>
								updateItem( index, { title } ),
						} ),
						provider &&
							el(
								'div',
								{ className: 'mds-reset-row' },
								el(
									Button,
									{
										variant: 'tertiary',
										isDestructive: true,
										disabled: providers.length === 1,
										onClick: () => {
											if (
												Reflect.apply(
													window.confirm,
													window,
													[
														sprintf(
															/* translators: %s: Dynamic value. */
															__(
																'Remove %s from configured providers? Saved release URLs and block overrides remain, but the provider defaults will no longer apply.',
																'mds-release-studio'
															),
															label
														),
													]
												)
											) {
												onProvidersChange(
													providers.filter(
														( _, i ) =>
															i !== providerIndex
													)
												);
											}
										},
									},
									__(
										'Remove provider',
										'mds-release-studio'
									)
								)
							)
					);
				} )
			),
			el(
				ControlGroup,
				{
					title: __(
						'Add New Streaming Provider',
						'mds-release-studio'
					),
					description: __(
						'At least one provider must remain configured. Hide its toggle above if it should not appear by default.',
						'mds-release-studio'
					),
				},
				el( TextControl, {
					label: __( 'Provider Name', 'mds-release-studio' ),
					value: newName,
					__next40pxDefaultSize: true,
					__nextHasNoMarginBottom: true,
					onChange: setNewName,
					help: invalidName
						? __(
								'Enter a unique provider name without markup or encoded characters (maximum 200 characters).',
								'mds-release-studio'
						  )
						: __(
								'Provider names are fixed after adding to protect saved release links.',
								'mds-release-studio'
						  ),
				} ),
				el(
					'div',
					null,
					el(
						Button,
						{
							variant: 'secondary',
							disabled: ! name || invalidName,
							onClick: () => {
								onProvidersChange( [
									...providers,
									{ name, icon: 'fas fa-link', color: '' },
								] );
								setNewName( '' );
							},
						},
						__( 'Add Provider', 'mds-release-studio' )
					)
				)
			),
			value.items &&
				el(
					'div',
					{ className: 'mds-reset-row' },
					el(
						Button,
						{
							variant: 'tertiary',
							isDestructive: true,
							onClick: () => onChange( { items: undefined } ),
						},
						__(
							'Restore block link defaults',
							'mds-release-studio'
						)
					)
				)
		);
	}

	const SAMPLE_META_VALUES = {
		release_year: '2025',
		record_label: 'Midnight Records',
		distributor: 'DistroKid',
		upc_ean: '012345678901',
		release_type: 'Album',
		release_media_format: 'Vinyl LP, CD, Digital',
		release_date: 'Oct 24, 2025',
		release_title: 'Neon Horizons',
		artist: 'The Midnight Drive',
		release_tags: 'Synthwave, Electronic',
	};

	const SAMPLE_DISCOGRAPHY = [
		{
			year: '2025',
			title: 'Neon Horizons',
			format: 'Album',
			label: 'Midnight Records',
		},
		{
			year: '2023',
			title: 'Starlight Overdrive',
			format: 'EP',
			label: 'Midnight Records',
		},
		{
			year: '2021',
			title: 'Afterglow',
			format: 'Single',
			label: 'Independent',
		},
	];

	function cssVarsFromStyles( styles, prefix ) {
		const vars = {};
		if ( ! styles || typeof styles !== 'object' ) {
			return vars;
		}
		Object.entries( styles ).forEach( ( [ key, val ] ) => {
			if ( val === null || val === undefined || val === '' ) {
				return;
			}
			const prop = `--mds-${ prefix }-${ key.replace(
				/_/g,
				'-'
			) }-desktop`;
			if ( typeof val === 'object' ) {
				const sides = [ 'top', 'right', 'bottom', 'left' ].map(
					( s ) => val[ s ] || ''
				);
				if ( sides.some( Boolean ) ) {
					vars[ prop ] = sides.map( ( s ) => s || '0' ).join( ' ' );
				}
			} else {
				vars[ prop ] = String( val );
			}
		} );
		return vars;
	}

	function ReleaseMetaPreview( { value } ) {
		const items =
			( Array.isArray( value.items ) && value.items.length
				? value.items
				: config.metaItems ) || [];
		const visible = items.filter(
			( item ) =>
				item &&
				item.enabled !== false &&
				config.metaFields[ item.field ]
		);
		if ( ! visible.length ) {
			return el(
				'p',
				{ className: 'mds-bd-preview-empty' },
				__(
					'All metadata fields are currently hidden. Enable one or more fields under Fields & Ordering to preview.',
					'mds-release-studio'
				)
			);
		}
		const styleVars = cssVarsFromStyles( value.metaStyles, 'meta' );

		return el(
			'div',
			{ className: 'wp-block-mds-rs-release-meta', style: styleVars },
			el(
				'div',
				{ className: 'mds-release-meta' },
				visible.map( ( item ) => {
					const sample =
						SAMPLE_META_VALUES[ item.field ] ||
						config.metaFields[ item.field ]?.label ||
						item.field;
					const tooltip =
						item.title ||
						config.metaFields[ item.field ]?.label ||
						'';
					return el(
						'span',
						{
							key: item.field,
							className: 'mds-release-meta__item',
							title: tooltip,
						},
						item.icon &&
							el( 'i', {
								className: `mds-release-meta__icon ${ item.icon }`,
								'aria-hidden': true,
							} ),
						el( 'span', null, sample )
					);
				} )
			)
		);
	}

	function ReleaseLinksPreview( { value, providers } ) {
		const list = Array.isArray( providers ) ? providers : [];
		const fallback = list
			.map( ( p ) => ( { name: p.name, enabled: true } ) )
			.concat( [ { name: '__buy_now', enabled: true } ] );
		const items = (
			Array.isArray( value.items ) && value.items.length
				? value.items
				: fallback
		).slice();
		fallback.forEach( ( item ) => {
			if (
				! items.some(
					( existing ) =>
						existing.name.toLowerCase() === item.name.toLowerCase()
				)
			) {
				items.push( item );
			}
		} );
		const visible = items.filter(
			( item ) => item && item.enabled !== false
		);
		if ( ! visible.length ) {
			return el(
				'p',
				{ className: 'mds-bd-preview-empty' },
				__(
					'All link buttons are currently hidden. Enable one or more providers to preview.',
					'mds-release-studio'
				)
			);
		}
		const styleVars = cssVarsFromStyles( value.linkStyles, 'links' );
		const newTabText =
			value.newTab !== false
				? __( 'Opens in new tab', 'mds-release-studio' )
				: __( 'Opens in same tab', 'mds-release-studio' );
		const buyModeText =
			( value.buyNowMode || 'picker' ) === 'direct'
				? __( 'Buy Now: Primary Direct Link', 'mds-release-studio' )
				: __( 'Buy Now: Choose Format Modal', 'mds-release-studio' );

		return el(
			Fragment,
			null,
			el(
				'div',
				{
					className: 'wp-block-mds-rs-release-links',
					style: styleVars,
				},
				el(
					'div',
					{ className: 'mds-release-links' },
					el(
						'div',
						{ className: 'mds-release-links__buttons' },
						visible.map( ( item ) => {
							const isBuy = item.name === '__buy_now';
							const provider = list.find(
								( p ) =>
									p.name.toLowerCase() ===
									item.name.toLowerCase()
							);
							const icon =
								( item.icon && item.icon.trim() ) ||
								( provider && provider.icon ) ||
								( isBuy
									? 'fas fa-shopping-cart'
									: 'fas fa-link' );
							const bg = isBuy
								? '#2271b1'
								: ( provider && provider.color ) || '#333333';
							const label =
								item.title ||
								( isBuy
									? __( 'Buy Now', 'mds-release-studio' )
									: item.name );
							return el(
								'a',
								{
									key: item.name,
									href: '#preview',
									className: `mds-release-links__link${
										isBuy
											? ' mds-release-links__link--buy'
											: ''
									}`,
									style: {
										'--mds-links-provider-background': bg,
									},
									title: label,
									onClick: ( e ) => e.preventDefault(),
								},
								el( 'i', {
									className: icon,
									'aria-hidden': true,
								} )
							);
						} )
					)
				)
			),
			el(
				'p',
				{ className: 'mds-bd-preview-caption' },
				`${ newTabText } · ${ buyModeText }`
			)
		);
	}

	function ArtistDiscographyPreview( { value } ) {
		const wrapper = value.style || {};
		const table = value.tableStyles || {};
		const outerStyle = {};

		if ( wrapper.color?.background ) {
			outerStyle.backgroundColor = wrapper.color.background;
		}
		if ( wrapper.color?.text ) {
			outerStyle.color = wrapper.color.text;
		}
		if ( wrapper.typography?.fontFamily ) {
			outerStyle.fontFamily = wrapper.typography.fontFamily;
		}
		if ( wrapper.typography?.fontSize ) {
			outerStyle.fontSize = wrapper.typography.fontSize;
		}
		if ( wrapper.typography?.fontWeight ) {
			outerStyle.fontWeight = wrapper.typography.fontWeight;
		}
		if ( wrapper.typography?.fontStyle ) {
			outerStyle.fontStyle = wrapper.typography.fontStyle;
		}
		if ( wrapper.typography?.lineHeight ) {
			outerStyle.lineHeight = wrapper.typography.lineHeight;
		}
		if ( wrapper.typography?.letterSpacing ) {
			outerStyle.letterSpacing = wrapper.typography.letterSpacing;
		}
		if ( wrapper.border?.style ) {
			outerStyle.borderStyle = wrapper.border.style;
		}
		if ( wrapper.border?.width ) {
			outerStyle.borderWidth = wrapper.border.width;
		}
		if ( wrapper.border?.color ) {
			outerStyle.borderColor = wrapper.border.color;
		}
		if ( wrapper.border?.radius ) {
			outerStyle.borderRadius = wrapper.border.radius;
		}

		[ 'margin', 'padding' ].forEach( ( prop ) => {
			const val = wrapper.spacing?.[ prop ];
			if ( ! val ) {
				return;
			}
			if ( typeof val === 'string' ) {
				outerStyle[ prop ] = val;
			} else if ( typeof val === 'object' ) {
				const sides = [ 'top', 'right', 'bottom', 'left' ].map(
					( s ) => val[ s ] || ''
				);
				if ( sides.some( Boolean ) ) {
					outerStyle[ prop ] = sides
						.map( ( s ) => s || '0' )
						.join( ' ' );
				}
			}
		} );

		Object.entries( table ).forEach( ( [ key, val ] ) => {
			if (
				key === 'striped' ||
				val === null ||
				val === undefined ||
				val === ''
			) {
				return;
			}
			outerStyle[ `--mds-discography-${ key }` ] = String( val );
		} );
		if ( table.striped && ! table[ 'stripe-background' ] ) {
			outerStyle[ '--mds-discography-stripe-background' ] =
				'rgba(127, 127, 127, 0.08)';
		}
		if ( wrapper.elements?.link?.color?.text && ! table[ 'link-color' ] ) {
			outerStyle[ '--mds-discography-link-color' ] =
				wrapper.elements.link.color.text;
		}

		return el(
			'div',
			{
				className: 'wp-block-mds-rs-artist-discography',
				style: outerStyle,
			},
			el(
				'div',
				{ className: 'mds-discography' },
				el(
					'div',
					{ className: 'mds-discography__scroll' },
					el(
						'table',
						{ className: 'mds-bd-preview-table' },
						el(
							'thead',
							null,
							el(
								'tr',
								null,
								el(
									'th',
									null,
									__( 'Year', 'mds-release-studio' )
								),
								el(
									'th',
									null,
									__( 'Release', 'mds-release-studio' )
								),
								el(
									'th',
									null,
									__( 'Format', 'mds-release-studio' )
								),
								el(
									'th',
									null,
									__( 'Label', 'mds-release-studio' )
								)
							)
						),
						el(
							'tbody',
							null,
							SAMPLE_DISCOGRAPHY.map( ( row, idx ) =>
								el(
									'tr',
									{
										key: row.title,
										style:
											table.striped && idx % 2 === 1
												? {
														backgroundColor:
															outerStyle[
																'--mds-discography-stripe-background'
															],
												  }
												: undefined,
									},
									el( 'td', null, row.year ),
									el(
										'td',
										null,
										el(
											'a',
											{
												href: '#preview',
												onClick: ( e ) =>
													e.preventDefault(),
												style: outerStyle[
													'--mds-discography-link-color'
												]
													? {
															color: outerStyle[
																'--mds-discography-link-color'
															],
															textDecoration:
																table[
																	'link-decoration'
																] || undefined,
													  }
													: {
															textDecoration:
																table[
																	'link-decoration'
																] || undefined,
													  },
											},
											row.title
										)
									),
									el( 'td', null, row.format ),
									el( 'td', null, row.label )
								)
							)
						)
					)
				)
			)
		);
	}

	const BLOCK_TITLES = {
		'release-meta': __( 'Release Meta', 'mds-release-studio' ),
		'release-links': __( 'Release Links', 'mds-release-studio' ),
		'artist-discography': __( 'Artist Discography', 'mds-release-studio' ),
	};

	function BlockLivePreview( { slug, value, providers, canvasMode } ) {
		const scheme = config.themeScheme || {};
		const isDark =
			canvasMode === 'dark' ||
			( canvasMode === 'theme' && Boolean( scheme.isDark ) );
		const stageStyle =
			canvasMode === 'theme' && scheme.background
				? {
						backgroundColor: scheme.background,
						color:
							scheme.text ||
							( scheme.isDark ? '#f9fafb' : '#1d2327' ),
						borderColor: scheme.border || undefined,
				  }
				: undefined;
		let canvasLabel;
		if ( canvasMode === 'theme' ) {
			const themeLabel =
				scheme.themeName ||
				( isDark
					? __( 'Dark', 'mds-release-studio' )
					: __( 'Light', 'mds-release-studio' ) );
			canvasLabel = sprintf(
				/* translators: %s: Active theme name. */
				__( 'Active Theme (%s)', 'mds-release-studio' ),
				themeLabel
			);
		} else {
			canvasLabel = isDark
				? __( 'Dark canvas', 'mds-release-studio' )
				: __( 'Light canvas', 'mds-release-studio' );
		}

		return el(
			'aside',
			{
				id: `mds-bd-live-preview-${ slug }`,
				className: 'mds-tpl-preview-col',
				role: 'region',
				// translators: %s: Block name.
				'aria-label': sprintf(
					/* translators: %s: Dynamic value. */
					__( '%s Live Preview', 'mds-release-studio' ),
					BLOCK_TITLES[ slug ] || slug
				),
			},
			el(
				'div',
				{ className: 'mds-tpl-preview-card' },
				el(
					'div',
					{ className: 'mds-tpl-preview-card__header' },
					el(
						'strong',
						null,
						sprintf(
							/* translators: %s: Dynamic value. */
							__( 'Live Preview — %s', 'mds-release-studio' ),
							BLOCK_TITLES[ slug ] || slug
						)
					),
					el(
						'span',
						{ className: 'mds-tpl-preview-card__hint' },
						canvasLabel
					)
				),
				el(
					'div',
					{
						className: `mds-bd-preview-stage${
							isDark ? ' is-dark' : ''
						}`,
						style: stageStyle,
					},
					slug === 'release-meta' &&
						el( ReleaseMetaPreview, { value } ),
					slug === 'release-links' &&
						el( ReleaseLinksPreview, { value, providers } ),
					slug === 'artist-discography' &&
						el( ArtistDiscographyPreview, { value } )
				),
				el(
					'p',
					{ className: 'mds-bd-preview-caption' },
					__(
						'Updates in real time as you adjust controls. Click Save Settings to apply site-wide.',
						'mds-release-studio'
					)
				)
			)
		);
	}

	function Defaults( {
		slug,
		isPreviewOpen,
		onTogglePreview,
		canvasMode,
		onCycleCanvas,
	} ) {
		const [ value, setValue ] = useState( all[ slug ] || {} );
		const [ providers, setProviders ] = useState( config.providers );
		const panelList = PANEL_IDS[ slug ] || [];
		const [ openPanels, setOpenPanels ] = useState( () =>
			panelList.length ? { [ panelList[ 0 ] ]: true } : {}
		);

		function stylePanelProps( id ) {
			return {
				opened: Boolean( openPanels[ id ] ),
				onToggle: () =>
					setOpenPanels( ( current ) => ( {
						...current,
						[ id ]: ! current[ id ],
					} ) ),
			};
		}
		function expandAll() {
			setOpenPanels(
				Object.fromEntries( panelList.map( ( id ) => [ id, true ] ) )
			);
		}
		function collapseAll() {
			setOpenPanels( {} );
		}
		const openCount = panelList.filter( ( id ) => openPanels[ id ] ).length;

		function change( patch ) {
			const next = { ...value, ...patch };
			Object.keys( next ).forEach( ( key ) => {
				if ( next[ key ] === undefined ) {
					delete next[ key ];
				}
			} );
			all = { ...all, [ slug ]: next };
			input.value = JSON.stringify( all );
			input.dispatchEvent( new Event( 'change', { bubbles: true } ) );
			setValue( next );
		}
		function changeProviders( next ) {
			const fields = document.getElementById( 'mds-provider-fields' );
			fields.replaceChildren(
				...next.flatMap( ( provider ) =>
					[ 'name', 'icon', 'color' ].map( ( key ) => {
						const field = document.createElement( 'input' );
						field.type = 'hidden';
						field.name = `mds_rs_providers[${ key }][]`;
						field.value = provider[ key ] || '';
						return field;
					} )
				)
			);
			input.dispatchEvent( new Event( 'change', { bubbles: true } ) );
			setProviders( next );
		}
		const isMeta = slug === 'release-meta';
		const isLinks = slug === 'release-links';
		const isDiscography = slug === 'artist-discography';
		let canvasBtnLabel;
		if ( canvasMode === 'theme' ) {
			canvasBtnLabel = __( 'Canvas: Active Theme', 'mds-release-studio' );
		} else if ( canvasMode === 'dark' ) {
			canvasBtnLabel = __( 'Canvas: Dark', 'mds-release-studio' );
		} else {
			canvasBtnLabel = __( 'Canvas: Light', 'mds-release-studio' );
		}

		return el(
			BlockEditorProvider,
			{
				settings: config.editorSettings,
				value: emptyBlocks,
				onInput: () => {},
				onChange: () => {},
			},
			el(
				'div',
				{ className: 'mds-bd-toolbar' },
				el( AccordionToolbar, {
					openCount,
					totalCount: panelList.length,
					onExpandAll: expandAll,
					onCollapseAll: collapseAll,
				} ),
				el(
					'div',
					{ className: 'mds-bd-toolbar__actions' },
					isPreviewOpen &&
						el(
							Button,
							{
								variant: 'tertiary',
								size: 'compact',
								onClick: onCycleCanvas,
							},
							canvasBtnLabel
						),
					el(
						Button,
						{
							variant: 'secondary',
							size: 'compact',
							'aria-expanded': isPreviewOpen,
							'aria-controls': `mds-bd-live-preview-${ slug }`,
							onClick: onTogglePreview,
						},
						isPreviewOpen
							? __( 'Hide Live Preview', 'mds-release-studio' )
							: __( 'Show Live Preview', 'mds-release-studio' )
					)
				)
			),
			el(
				'div',
				{
					className: `mds-bd-workspace${
						isPreviewOpen ? ' has-preview' : ''
					}`,
				},
				el(
					'div',
					{ className: 'mds-bd-controls-col' },
					isMeta &&
						el( Items, {
							value,
							onChange: change,
							panelProps: stylePanelProps( 'items' ),
						} ),
					isLinks &&
						el( LinkProviders, {
							value,
							onChange: change,
							providers,
							onProvidersChange: changeProviders,
							panelProps: stylePanelProps( 'items' ),
						} ),
					isLinks &&
						el(
							PanelBody,
							{
								title: __(
									'Behavior & Display',
									'mds-release-studio'
								),
								...stylePanelProps( 'behavior' ),
							},
							el( SectionInfo, {
								title: __(
									'About Behavior & Display',
									'mds-release-studio'
								),
								summary: __(
									'Controls link target behavior when visitors click a streaming or Buy Now button.',
									'mds-release-studio'
								),
								inheritance: __(
									'Applies site-wide to all Release Links blocks unless overridden on an individual block.',
									'mds-release-studio'
								),
							} ),
							el(
								ControlGroup,
								{
									title: __(
										'Interaction Defaults',
										'mds-release-studio'
									),
									twoCol: true,
								},
								el( ToggleControl, {
									label: __(
										'Open Links in a New Tab',
										'mds-release-studio'
									),
									help: __(
										'Adds target="_blank" and rel="noopener noreferrer" to streaming and Buy Now links.',
										'mds-release-studio'
									),
									checked: value.newTab !== false,
									__nextHasNoMarginBottom: true,
									onChange: ( newTab ) =>
										change( { newTab } ),
								} ),
								el( SelectControl, {
									label: __(
										'Multi-Format Buy Now Behavior',
										'mds-release-studio'
									),
									help: __(
										'When a release has multiple Media Formats and no WooCommerce White-Label override is active, choose whether clicking Buy Now opens a format picker modal or links directly to the Primary format.',
										'mds-release-studio'
									),
									value: value.buyNowMode || 'picker',
									__next40pxDefaultSize: true,
									__nextHasNoMarginBottom: true,
									options: [
										{
											label: __(
												'Choose Format Modal (Recommended)',
												'mds-release-studio'
											),
											value: 'picker',
										},
										{
											label: __(
												'Primary Direct Link',
												'mds-release-studio'
											),
											value: 'direct',
										},
									],
									onChange: ( buyNowMode ) =>
										change( { buyNowMode } ),
								} )
							)
						),
					isMeta &&
						el( window.mdsRsReleaseMetaControls, {
							standalone: true,
							stylePanelProps,
							attributes: value,
							setAttributes: change,
						} ),
					isLinks &&
						el( window.mdsRsReleaseLinksControls, {
							standalone: true,
							stylePanelProps,
							attributes: value,
							setAttributes: change,
						} ),
					isMeta &&
						value.metaStyles &&
						el(
							'div',
							{ className: 'mds-reset-row' },
							el(
								Button,
								{
									variant: 'tertiary',
									isDestructive: true,
									onClick: () =>
										change( { metaStyles: undefined } ),
								},
								__(
									'Reset Release Meta styles',
									'mds-release-studio'
								)
							)
						),
					isLinks &&
						value.linkStyles &&
						el(
							'div',
							{ className: 'mds-reset-row' },
							el(
								Button,
								{
									variant: 'tertiary',
									isDestructive: true,
									onClick: () =>
										change( { linkStyles: undefined } ),
								},
								__(
									'Reset Release Links styles',
									'mds-release-studio'
								)
							)
						),
					isDiscography &&
						el( WrapperStyles, {
							panelProps: stylePanelProps( 'outer' ),
							value: value.style || {},
							onChange: ( style ) => change( { style } ),
						} ),
					isDiscography &&
						el( window.mdsRsDiscographyTableControls, {
							standalone: true,
							stylePanelProps,
							value: value.tableStyles || {},
							onChange: ( tableStyles ) =>
								change( { tableStyles } ),
						} )
				),
				isPreviewOpen &&
					el( BlockLivePreview, {
						slug,
						value,
						providers,
						canvasMode,
					} )
			)
		);
	}

	function BlockDefaultsTabs() {
		const [ isPreviewOpen, setIsPreviewOpen ] = useState( false );
		const [ canvasMode, setCanvasMode ] = useState( 'theme' );
		const [ presetRevision, setPresetRevision ] = useState( 0 );

		function togglePreview() {
			const next = ! isPreviewOpen;
			setIsPreviewOpen( next );
			speak(
				next
					? __( 'Live preview shown.', 'mds-release-studio' )
					: __( 'Live preview hidden.', 'mds-release-studio' ),
				'polite'
			);
		}

		function cycleCanvas() {
			const order = [ 'theme', 'light', 'dark' ];
			const next =
				order[ ( order.indexOf( canvasMode ) + 1 ) % order.length ];
			setCanvasMode( next );
			speak(
				sprintf(
					/* translators: %s: Dynamic value. */
					__(
						'Preview canvas switched to %s.',
						'mds-release-studio'
					),
					next
				),
				'polite'
			);
		}

		function resetColorOverrides() {
			const nextAll = { ...all };
			const colorKeys = {
				'release-meta': {
					nested: 'metaStyles',
					keys: [
						'background',
						'color',
						'icon_color',
						'border_color',
					],
				},
				'release-links': {
					nested: 'linkStyles',
					keys: [
						'background',
						'color',
						'border_color',
						'button_background',
						'button_color',
						'button_border_color',
					],
				},
				'artist-discography': {
					nested: 'tableStyles',
					keys: [
						'header-background',
						'header-color',
						'body-background',
						'body-color',
						'stripe-background',
						'cell-border-color',
						'link-color',
					],
				},
			};
			Object.entries( colorKeys ).forEach( ( [ slug, spec ] ) => {
				if (
					! nextAll[ slug ] ||
					typeof nextAll[ slug ] !== 'object'
				) {
					return;
				}
				const current = { ...nextAll[ slug ] };
				if (
					spec.nested &&
					current[ spec.nested ] &&
					typeof current[ spec.nested ] === 'object'
				) {
					const nestedCopy = { ...current[ spec.nested ] };
					spec.keys.forEach( ( k ) => delete nestedCopy[ k ] );
					if ( Object.keys( nestedCopy ).length ) {
						current[ spec.nested ] = nestedCopy;
					} else {
						delete current[ spec.nested ];
					}
				} else if ( spec.keys ) {
					spec.keys.forEach( ( k ) => delete current[ k ] );
				}
				if (
					slug === 'artist-discography' &&
					current.style &&
					current.style.color
				) {
					const styleCopy = { ...current.style };
					delete styleCopy.color;
					if ( Object.keys( styleCopy ).length ) {
						current.style = styleCopy;
					} else {
						delete current.style;
					}
				}
				if ( Object.keys( current ).length ) {
					nextAll[ slug ] = current;
				} else {
					delete nextAll[ slug ];
				}
			} );
			all = nextAll;
			input.value = JSON.stringify( all );
			input.dispatchEvent( new Event( 'change', { bubbles: true } ) );
			setPresetRevision( ( r ) => r + 1 );
			setCanvasMode( 'theme' );
			speak(
				__(
					'Reset block color overrides to the detected theme baseline. Click Save Settings to persist.',
					'mds-release-studio'
				),
				'polite'
			);
		}

		const tabs = [
			{
				name: 'release-meta',
				title: __( 'Release Meta', 'mds-release-studio' ),
			},
			{
				name: 'release-links',
				title: __( 'Release Links', 'mds-release-studio' ),
			},
			{
				name: 'artist-discography',
				title: __( 'Artist Discography', 'mds-release-studio' ),
			},
		];
		return el(
			Fragment,
			null,
			el( ThemeSchemeBar, {
				scheme: config.themeScheme || {},
				onResetColors: resetColorOverrides,
			} ),
			el(
				TabPanel,
				{
					className: 'mds-block-defaults-tabs',
					activeClass: 'is-active',
					tabs,
				},
				( tab ) =>
					el(
						'div',
						{
							className: 'mds-block-defaults-tab-content',
							'data-block-tab': tab.name,
						},
						el( Defaults, {
							key: `${ tab.name }-${ presetRevision }`,
							slug: tab.name,
							isPreviewOpen,
							onTogglePreview: togglePreview,
							canvasMode,
							onCycleCanvas: cycleCanvas,
						} )
					)
			)
		);
	}

	const blockDefaultsTarget = document.getElementById(
		'mds-block-defaults-root'
	);
	if ( blockDefaultsTarget ) {
		const element = el( BlockDefaultsTabs );
		if ( wp.element.createRoot ) {
			wp.element.createRoot( blockDefaultsTarget ).render( element );
		} else {
			wp.element.render( element, blockDefaultsTarget );
		}
	}
} )( window.wp );
