( function ( wp ) {
	'use strict';

	const { createElement: el } = wp.element;
	const { InspectorControls, useBlockProps } = wp.blockEditor;
	const { Button, PanelBody, TextControl, ToggleControl } = wp.components;
	const { registerBlockType } = wp.blocks;
	const ServerSideRender =
		wp.serverSideRender.ServerSideRender || wp.serverSideRender;
	const { __, sprintf } = wp.i18n;
	const name = 'mds-rs/release-meta';

	registerBlockType( name, {
		edit: function Edit( props ) {
			const { attributes, setAttributes, context, isSelected } = props;
			const defaults =
				( window.mdsReleaseMeta && window.mdsReleaseMeta.defaults ) ||
				{};
			const inheritedItems =
				defaults.items ||
				( window.mdsReleaseMeta && window.mdsReleaseMeta.items ) ||
				[];
			const fields =
				( window.mdsReleaseMeta && window.mdsReleaseMeta.fields ) || {};
			const items = window.mdsRsReleaseItems.resolve(
				inheritedItems,
				attributes,
				'field'
			);
			const contextId = context?.postId || 0;
			const { picker, source, resolved } = window.mdsRsUseReleasePicker( {
				attributes,
				setAttributes,
				contextId,
				enabled: isSelected,
			} );
			const { RepeaterCard, SectionInfo } =
				window.mdsRsStylePrimitives || {};

			function updateItem( index, change ) {
				window.mdsRsReleaseItems.update(
					attributes,
					setAttributes,
					items,
					'field',
					index,
					change
				);
			}
			function moveItem( index, direction ) {
				window.mdsRsReleaseItems.move(
					attributes,
					setAttributes,
					items,
					'field',
					index,
					direction
				);
			}
			function resetProperty( item, key, label ) {
				if (
					attributes.items ||
					! Object.prototype.hasOwnProperty.call(
						attributes.itemOverrides?.[ item.field ] || {},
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
								item.field,
								key
							);
						},
					},
					label
				);
			}

			const hasOverrides = Boolean(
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
							title: __( 'Release Source', 'mds-release-studio' ),
							initialOpen: true,
						},
						picker
					),
					el(
						PanelBody,
						{
							title: __(
								'Fields & Ordering',
								'mds-release-studio'
							),
							initialOpen: true,
						},
						SectionInfo &&
							el( SectionInfo, {
								title: __(
									'About Fields & Ordering',
									'mds-release-studio'
								),
								summary: __(
									'Toggle visibility, reorder fields, or click Customize to override icons and tooltips for this block only.',
									'mds-release-studio'
								),
								inheritance: __(
									'Unchanged fields inherit from Releases → Settings → Block Defaults.',
									'mds-release-studio'
								),
							} ),
						el(
							'div',
							{ className: 'mds-repeater-list' },
							items.map( function ( item, index ) {
								const definition = fields[ item.field ];
								if ( ! definition ) {
									return null;
								}
								const isEnabled = item.enabled !== false;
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
														'Field Icon',
														'mds-release-studio'
													),
													help: __(
														'Choose a Font Awesome or Dashicons icon, or clear for no icon.',
														'mds-release-studio'
													),
													value: item.icon || '',
													defaultCategory: 'meta',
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
											'Field Tooltip Label',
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
											item.field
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
														item.field
													);
												},
											},
											__(
												'Use site defaults for this field',
												'mds-release-studio'
											)
										),
								];

								if ( RepeaterCard ) {
									return el(
										RepeaterCard,
										{
											key: item.field,
											icon: item.icon || '',
											title: definition.label,
											badge: isEnabled
												? null
												: __(
														'Hidden',
														'mds-release-studio'
												  ),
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
										key: item.field,
										title: definition.label,
										initialOpen: false,
									},
									el( ToggleControl, {
										label: __(
											'Show field',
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
												// translators: %s: Metadata field name.
												__(
													'Move %s up',
													'mds-release-studio'
												),
												definition.label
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
												// translators: %s: Metadata field name.
												__(
													'Move %s down',
													'mds-release-studio'
												),
												definition.label
											),
										},
										__( 'Move down', 'mds-release-studio' )
									)
								);
							} )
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
									'Use site field order',
									'mds-release-studio'
								)
							),
						hasOverrides &&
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
										'Use site field defaults',
										'mds-release-studio'
									)
								)
							)
					),
					el( window.mdsRsReleaseMetaControls, {
						attributes,
						setAttributes,
						defaults: defaults.metaStyles || {},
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
							'Select a Release to preview its metadata.',
							'mds-release-studio'
						);
						if ( resolved ) {
							message = __(
								'This Release has no enabled metadata to display.',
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
