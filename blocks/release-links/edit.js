( function ( wp ) {
	'use strict';

	const { createElement: el, useState } = wp.element;
	const { InspectorControls, useBlockProps } = wp.blockEditor;
	const { Button, PanelBody, SelectControl, TextControl, ToggleControl } =
		wp.components;
	const { registerBlockType } = wp.blocks;
	const ServerSideRender =
		wp.serverSideRender.ServerSideRender || wp.serverSideRender;
	const { __, sprintf } = wp.i18n;
	const name = 'mds-rs/release-links';

	registerBlockType( name, {
		edit: function Edit( props ) {
			const { attributes, setAttributes, context, isSelected } = props;
			const defaults =
				( window.mdsReleaseLinks && window.mdsReleaseLinks.defaults ) ||
				{};
			const providers =
				window.mdsReleaseLinks &&
				Array.isArray( window.mdsReleaseLinks.providers )
					? window.mdsReleaseLinks.providers
					: [];
			const [ customName, setCustomName ] = useState( '' );
			const contextId = context?.postId || 0;
			const { source, resolved, picker } = window.mdsRsUseReleasePicker( {
				attributes,
				setAttributes,
				contextId,
				enabled: isSelected,
			} );
			const { RepeaterCard, SectionInfo, ControlGroup } =
				window.mdsRsStylePrimitives || {};

			const inheritedItems = ( defaults.items || [] ).slice();
			providers
				.map( function ( provider ) {
					return provider.name;
				} )
				.concat( [ '__buy_now' ] )
				.forEach( function ( providerName ) {
					if (
						providerName &&
						! inheritedItems.some( function ( item ) {
							return (
								item.name.toLowerCase() ===
								providerName.toLowerCase()
							);
						} )
					) {
						inheritedItems.push( {
							name: providerName,
							enabled: true,
						} );
					}
				} );
			const items = window.mdsRsReleaseItems.resolve(
				inheritedItems,
				attributes,
				'name'
			);
			if ( attributes.items ) {
				inheritedItems.forEach( function ( item ) {
					if (
						! items.some( function ( saved ) {
							return (
								saved.name.toLowerCase() ===
								item.name.toLowerCase()
							);
						} )
					) {
						items.push( item );
					}
				} );
			}

			function updateItem( index, change ) {
				window.mdsRsReleaseItems.update(
					attributes,
					setAttributes,
					items,
					'name',
					index,
					change
				);
			}
			function moveItem( index, direction ) {
				window.mdsRsReleaseItems.move(
					attributes,
					setAttributes,
					items,
					'name',
					index,
					direction
				);
			}
			function resetProperty( item, key, label ) {
				if (
					attributes.items ||
					! Object.prototype.hasOwnProperty.call(
						attributes.itemOverrides?.[ item.name ] || {},
						key
					)
				) {
					return null;
				}
				return el(
					Button,
					{
						variant: 'link',
						className: 'mds-site-default-btn',
						onClick() {
							window.mdsRsReleaseItems.resetProperty(
								attributes,
								setAttributes,
								item.name,
								key
							);
						},
					},
					label
				);
			}

			const hasItemOverrides = Boolean(
				attributes.items ||
					attributes.itemOrder ||
					attributes.itemOverrides
			);

			return el(
				'div',
				useBlockProps(),
				el(
					InspectorControls,
					null,
					el(
						PanelBody,
						{
							title: __(
								'Release Source & Behavior',
								'mds-release-studio'
							),
							initialOpen: true,
						},
						picker,
						el( SelectControl, {
							label: __(
								'Open Links in a New Tab',
								'mds-release-studio'
							),
							value:
								attributes.newTab === undefined
									? ''
									: String( attributes.newTab ),
							options: [
								{
									label:
										defaults.newTab === false
											? __(
													'Use site default (No)',
													'mds-release-studio'
											  )
											: __(
													'Use site default (Yes)',
													'mds-release-studio'
											  ),
									value: '',
								},
								{
									label: __( 'Yes', 'mds-release-studio' ),
									value: 'true',
								},
								{
									label: __( 'No', 'mds-release-studio' ),
									value: 'false',
								},
							],
							onChange( value ) {
								setAttributes( {
									newTab:
										value === ''
											? undefined
											: value === 'true',
								} );
							},
						} ),
						el( SelectControl, {
							label: __(
								'Multi-Format Buy Now Behavior',
								'mds-release-studio'
							),
							help: __(
								'Applies when a release has 2+ Media Formats and no store extension overrides Buy Now.',
								'mds-release-studio'
							),
							value:
								attributes.buyNowMode === undefined
									? ''
									: String( attributes.buyNowMode ),
							options: [
								{
									label:
										defaults.buyNowMode === 'direct'
											? __(
													'Use site default (Primary Direct Link)',
													'mds-release-studio'
											  )
											: __(
													'Use site default (Choose Format Modal)',
													'mds-release-studio'
											  ),
									value: '',
								},
								{
									label: __(
										'Choose Format Modal',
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
							onChange( value ) {
								setAttributes( {
									buyNowMode:
										value === '' ? undefined : value,
								} );
							},
						} )
					),
					el(
						PanelBody,
						{
							title: __(
								'Streaming Providers & Buy Now',
								'mds-release-studio'
							),
							initialOpen: true,
						},
						SectionInfo &&
							el( SectionInfo, {
								title: __(
									'About Streaming Providers & Buy Now',
									'mds-release-studio'
								),
								summary: __(
									'Toggle visibility, reorder buttons, or click Customize to override icons and tooltips for this block only.',
									'mds-release-studio'
								),
								inheritance: __(
									'URLs come from the Release. Unchanged items inherit from Releases → Settings → Block Defaults.',
									'mds-release-studio'
								),
							} ),
						el(
							'div',
							{ className: 'mds-repeater-list' },
							items.map( function ( item, index ) {
								const isBuy = item.name === '__buy_now';
								const label = isBuy
									? __( 'Buy Now', 'mds-release-studio' )
									: item.name;
								const provider = providers.find(
									function ( p ) {
										return (
											p.name.toLowerCase() ===
											item.name.toLowerCase()
										);
									}
								);
								const isEnabled = item.enabled !== false;
								const displayIcon =
									( item.icon && item.icon.trim() ) ||
									( provider && provider.icon ) ||
									( isBuy ? 'fas fa-shopping-cart' : '' );

								const controls = [
									resetProperty(
										item,
										'enabled',
										__(
											'Use site visibility',
											'mds-release-studio'
										)
									),
									window.mdsRsIconPicker &&
									window.mdsRsIconPicker.IconPickerControl
										? el(
												window.mdsRsIconPicker
													.IconPickerControl,
												{
													key: 'icon-picker',
													label: __(
														'Link Icon',
														'mds-release-studio'
													),
													help: __(
														'Leave empty to use the provider default.',
														'mds-release-studio'
													),
													value: item.icon || '',
													defaultCategory: isBuy
														? 'commerce'
														: 'brands',
													onChange( value ) {
														updateItem( index, {
															icon: value,
														} );
													},
												}
										  )
										: el( TextControl, {
												key: 'icon-text',
												label: __(
													'Icon CSS Classes',
													'mds-release-studio'
												),
												value: item.icon || '',
												onChange( value ) {
													updateItem( index, {
														icon: value,
													} );
												},
										  } ),
									resetProperty(
										item,
										'icon',
										__(
											'Use site icon',
											'mds-release-studio'
										)
									),
									el( TextControl, {
										key: 'tooltip',
										label: __(
											'Accessible Label & Tooltip',
											'mds-release-studio'
										),
										help: __(
											'Leave blank to use the provider name.',
											'mds-release-studio'
										),
										value: item.title || '',
										onChange( value ) {
											updateItem( index, {
												title: value,
											} );
										},
									} ),
									resetProperty(
										item,
										'title',
										__(
											'Use site tooltip',
											'mds-release-studio'
										)
									),
									! attributes.items &&
										attributes.itemOverrides?.[
											item.name
										] &&
										el(
											Button,
											{
												key: 'reset-item',
												variant: 'tertiary',
												isDestructive: true,
												onClick() {
													window.mdsRsReleaseItems.resetItem(
														attributes,
														setAttributes,
														item.name
													);
												},
											},
											__(
												'Use site defaults for this link',
												'mds-release-studio'
											)
										),
								];

								if ( RepeaterCard ) {
									let badge = null;
									if ( isBuy ) {
										badge = __(
											'Core CTA',
											'mds-release-studio'
										);
									} else if ( ! isEnabled ) {
										badge = __(
											'Hidden',
											'mds-release-studio'
										);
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
											onToggleEnabled( value ) {
												updateItem( index, {
													enabled: value,
												} );
											},
											canMoveUp: index > 0,
											canMoveDown:
												index < items.length - 1,
											onMoveUp() {
												moveItem( index, -1 );
											},
											onMoveDown() {
												moveItem( index, 1 );
											},
										},
										controls
									);
								}

								return el(
									PanelBody,
									{
										key: item.name,
										title: label,
										initialOpen: false,
									},
									el( ToggleControl, {
										label: __(
											'Show link',
											'mds-release-studio'
										),
										checked: isEnabled,
										onChange( value ) {
											updateItem( index, {
												enabled: value,
											} );
										},
									} ),
									controls,
									el(
										Button,
										{
											variant: 'secondary',
											disabled: index === 0,
											onClick() {
												moveItem( index, -1 );
											},
											'aria-label': sprintf(
												// translators: %s: Link provider name.
												__(
													'Move %s up',
													'mds-release-studio'
												),
												label
											),
										},
										__( 'Move up', 'mds-release-studio' )
									),
									' ',
									el(
										Button,
										{
											variant: 'secondary',
											disabled:
												index === items.length - 1,
											onClick() {
												moveItem( index, 1 );
											},
											'aria-label': sprintf(
												// translators: %s: Link provider name.
												__(
													'Move %s down',
													'mds-release-studio'
												),
												label
											),
										},
										__( 'Move down', 'mds-release-studio' )
									)
								);
							} )
						),
						el(
							ControlGroup || 'div',
							ControlGroup
								? {
										title: __(
											'Custom Provider Override',
											'mds-release-studio'
										),
								  }
								: null,
							el( TextControl, {
								label: __(
									'Additional Provider Name',
									'mds-release-studio'
								),
								help: __(
									'Add an override for a saved provider not in current site settings.',
									'mds-release-studio'
								),
								value: customName,
								onChange: setCustomName,
							} ),
							el(
								Button,
								{
									variant: 'secondary',
									disabled:
										! customName.trim() ||
										items.some( function ( item ) {
											return (
												item.name.toLowerCase() ===
												customName.trim().toLowerCase()
											);
										} ),
									onClick() {
										const clean = customName.trim();
										if ( attributes.items ) {
											setAttributes( {
												items: items.concat( [
													{
														name: clean,
														enabled: true,
													},
												] ),
											} );
										} else {
											setAttributes( {
												itemOverrides: {
													...attributes.itemOverrides,
													[ clean ]: {
														enabled: true,
													},
												},
											} );
										}
										setCustomName( '' );
									},
								},
								__(
									'Add Provider Override',
									'mds-release-studio'
								)
							)
						),
						! attributes.items &&
							attributes.itemOrder &&
							el(
								Button,
								{
									variant: 'link',
									className: 'mds-site-default-btn',
									onClick() {
										setAttributes( {
											itemOrder: undefined,
										} );
									},
								},
								__(
									'Use site link order',
									'mds-release-studio'
								)
							),
						hasItemOverrides &&
							el(
								'div',
								{ className: 'mds-reset-row' },
								el(
									Button,
									{
										variant: 'tertiary',
										isDestructive: true,
										onClick() {
											setAttributes( {
												items: undefined,
												itemOrder: undefined,
												itemOverrides: undefined,
											} );
										},
									},
									__(
										'Use site link defaults',
										'mds-release-studio'
									)
								)
							)
					),
					el( window.mdsRsReleaseLinksControls, {
						attributes,
						setAttributes,
						defaults: defaults.linkStyles || {},
						standalone: true,
					} )
				),
				el( ServerSideRender, {
					block: name,
					attributes,
					httpMethod: 'POST',
					urlQueryArgs: contextId
						? { post_id: contextId }
						: undefined,
					EmptyResponsePlaceholder: () => {
						let message = __(
							'Select a Release to preview its links.',
							'mds-release-studio'
						);
						if ( resolved ) {
							message = __(
								'This Release has no links to display.',
								'mds-release-studio'
							);
						} else if ( source.error ) {
							message = __(
								'The Release source could not be checked.',
								'mds-release-studio'
							);
						} else if ( source.loading ) {
							message = __(
								'Checking Release context…',
								'mds-release-studio'
							);
						}
						return el( 'p', null, message );
					},
				} )
			);
		},
		save() {
			return null;
		},
	} );
} )( window.wp );
