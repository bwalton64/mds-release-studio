/* eslint-disable no-nested-ternary */
/**
 * Shared Design Studio controls for product-owned backend appearance profiles.
 *
 * @param {Object} wp WordPress global.
 */
( function ( wp ) {
	'use strict';

	if ( ! wp || ! wp.element || ! window.MdsAdminUi ) {
		return;
	}

	const { createElement: el, Fragment, useMemo, useState } = wp.element;
	const { TextControl, SelectControl } = wp.components || {};
	const { __ } = wp.i18n || { __: ( value ) => value };
	const ui = window.MdsAdminUi;
	const previewRegistry = new Map();
	const previewAliases = new Map( [
		[ 'WideDialog', 'StudioModalShell' ],
		[ 'DrawerModal', 'DrawerShell' ],
	] );
	const nonVisualExports = new Set( [
		'AI_ICON_SVG',
		'AiRecipeDiffModal',
		'AiStudioDrawer',
		'Card',
		'Deck',
		'DeckSectionCard',
		'ExtensionRegistry',
		'IntegrationProviderModal',
		'MdsAiContext',
		'PostTypeInfoExtensions',
		'STUDIO_ICONS',
		'SettingsSectionCard',
		'THEME_PRESETS',
		'contrastRatio',
		'initRestEnvelopeInspector',
		'moveToolkitGroupOrder',
		'normalizeToolkitGroupOrder',
		'registerMdsAiCommands',
		'registerScreenMetaTray',
		'screenMetaTrays',
		'sortToolkitItems',
		'uiPatterns',
		'useDeckPreferences',
		'version',
	] );

	function registerPreview( definition ) {
		if ( ! definition || ! definition.id || typeof definition.render !== 'function' ) {
			return () => {};
		}
		previewRegistry.set( definition.id, definition );
		return () => previewRegistry.delete( definition.id );
	}

	function BrandAssetField( { field, profile, onChange, disabled = false } ) {
		const idKey = field.id_key || field.key + '_id';
		const urlKey = field.url_key || field.key + '_url';
		const previewUrl = profile[ urlKey ] || profile[ field.key + '_url' ] || '';
		const chooseAsset = () => {
			if ( disabled || ! wp.media ) {
				return;
			}
			const frame = wp.media( {
				title: __( 'Select brand asset', 'mds-admin-ui' ),
				button: { text: __( 'Use this asset', 'mds-admin-ui' ) },
				multiple: false,
				library: { type: [ 'image' ] },
			} );
			frame.on( 'select', () => {
				const asset = frame.state().get( 'selection' ).first();
				const data = asset ? asset.toJSON() : null;
				if ( ! data ) {
					return;
				}
				onChange( {
					[ idKey ]: Number( data.id || 0 ),
					[ urlKey ]: data.url || '',
				} );
			} );
			frame.open();
		};

		return el(
			'div',
			{ className: 'mds-ui-brand-asset-field' },
			el(
				ui.FieldLabel,
				{ label: field.label, tooltip: field.help || '' }
			),
			previewUrl &&
				el(
					'div',
					{ className: 'mds-ui-brand-asset-preview' },
					el( 'img', { src: previewUrl, alt: '' } )
				),
			! previewUrl &&
				el(
					'div',
					{ className: 'mds-ui-brand-asset-placeholder', 'aria-hidden': 'true' },
					__( 'Uses product default', 'mds-admin-ui' )
				),
			el(
				'div',
				{ className: 'mds-ui-brand-asset-actions' },
				el(
					ui.ActionButton,
					{
						intent: 'secondary',
						disabled: disabled || ! wp.media,
						onClick: chooseAsset,
						'aria-label': ( previewUrl ? 'Replace ' : 'Choose ' ) + field.label,
					},
					previewUrl
						? __( 'Replace asset', 'mds-admin-ui' )
						: __( 'Choose asset', 'mds-admin-ui' )
				),
				previewUrl &&
					el(
						ui.ActionButton,
						{
							intent: 'quiet',
							disabled,
							onClick: () =>
								onChange( {
									[ idKey ]: 0,
									[ urlKey ]: '',
								} ),
						},
						__( 'Use default', 'mds-admin-ui' )
					)
			)
		);
	}

	function BrandingForm( {
		profile,
		fields = [],
		onChange,
		disabled = false,
		className = '',
	} ) {
		const change = ( key, value ) => onChange( { [ key ]: value } );
		return el(
			'div',
			{ className: 'mds-ui-branding-form ' + className },
			fields.map( ( field ) => {
				if ( 'asset' === field.type ) {
					return el( BrandAssetField, {
						key: field.key,
						field,
						profile,
						disabled,
						onChange,
					} );
				}
				if ( 'select' === field.type ) {
					return el(
						'div',
						{ key: field.key, className: 'mds-ui-branding-field' },
						el( ui.FieldLabel, {
							label: field.label,
							tooltip: field.help || '',
						} ),
						el( SelectControl, {
							label: field.label,
							hideLabelFromVision: true,
							disabled,
							value: profile[ field.key ] || '',
							options: field.options || [],
							onChange: ( value ) => change( field.key, value ),
						} )
					);
				}

				return el(
					'div',
					{ key: field.key, className: 'mds-ui-branding-field' },
					el( ui.FieldLabel, {
						label: field.label,
						tooltip: field.help || '',
					} ),
					el( TextControl, {
						label: field.label,
						hideLabelFromVision: true,
						disabled,
						type: 'url' === field.type ? 'url' : 'text',
						value: profile[ field.key ] || '',
						placeholder: field.example || '',
						onChange: ( value ) => change( field.key, value ),
						__nextHasNoMarginBottom: true,
					} )
				);
			} )
		);
	}

	function FontAwesomePolicy( {
		value = 'none',
		status = {},
		productName = __( 'This product', 'mds-admin-ui' ),
		onChange,
		disabled = false,
	} ) {
		const provider = status.provider || null;
		const effective = 'auto' === value ? status.source || 'none' : value;
		let effectiveCopy = __(
			'will use the SDK icon set without external Font Awesome assets.',
			'mds-admin-ui'
		);
		if ( 'cdn' === effective ) {
			effectiveCopy = __(
				'will request the pinned cdnjs Font Awesome stylesheet.',
				'mds-admin-ui'
			);
		} else if ( 'plugin' === effective ) {
			effectiveCopy = __(
				'will reuse the detected provider.',
				'mds-admin-ui'
			);
		}
		const providerCopy = provider
			? __( 'Detected:', 'mds-admin-ui' ) + ' ' + provider.label
			: __(
					'No installed Font Awesome provider detected.',
					'mds-admin-ui'
			  );
		const options = [
			{
				label: __( 'No external icon font', 'mds-admin-ui' ),
				value: 'none',
			},
			{
				label: __( 'Installed plugin or theme', 'mds-admin-ui' ),
				value: 'plugin',
			},
			{
				label: __( 'Font Awesome CDN (opt-in)', 'mds-admin-ui' ),
				value: 'cdn',
			},
			{
				label: __( 'Automatic: provider, then CDN', 'mds-admin-ui' ),
				value: 'auto',
			},
		];
		return el(
			'section',
			{ className: 'mds-ui-font-awesome-policy' },
			el( ui.FieldLabel, {
				label: __( 'Font Awesome source', 'mds-admin-ui' ),
				tooltip: __(
					'Controls only optional icon-font assets for this product.',
					'mds-admin-ui'
				),
			} ),
			el( SelectControl, {
				label: __( 'Font Awesome source', 'mds-admin-ui' ),
				hideLabelFromVision: true,
				value,
				options,
				disabled,
				onChange,
				__nextHasNoMarginBottom: true,
			} ),
			el(
				'p',
				{ className: 'mds-ui-font-awesome-status' },
				providerCopy
			),
			el(
				'p',
				{ className: 'description' },
				productName + ' ' + effectiveCopy
			),
			el(
				'div',
				{
					className: 'mds-ui-font-awesome-specimen',
					'aria-label': __( 'Font Awesome preview', 'mds-admin-ui' ),
				},
				el( ui.StudioIcon, { name: 'sync', size: 16 } ),
				el( 'span', null, __( 'SDK icon preview', 'mds-admin-ui' ) )
			)
		);
	}

	const previewCategories = [
		'Foundations',
		'Page Layouts',
		'Workspaces',
		'Dialogs',
		'Trays',
		'Frames & Views',
		'Studio Compositions',
		'Navigation',
		'Cards & Decks',
		'Forms',
		'Status & Feedback',
		'Data & Integrations',
		'AI',
		'Buttons & Actions',
		'Other',
	];
	const categoryGuides = {
		'Page Layouts': __(
			'Top-level WordPress admin pages. These own the page header, primary navigation, body, notifications, and footer.',
			'mds-admin-ui'
		),
		Workspaces: __(
			'Inner working surfaces placed inside a page layout. They organize fields or focused tools without replacing page chrome.',
			'mds-admin-ui'
		),
		Dialogs: __(
			'Blocking task surfaces for review, confirmation, or a bounded multi-section workflow.',
			'mds-admin-ui'
		),
		Trays: __(
			'Side surfaces for focused work that preserves and temporarily overlays the underlying page.',
			'mds-admin-ui'
		),
		'Frames & Views': __(
			'Non-shell compositions that arrange content inside an existing page or workspace.',
			'mds-admin-ui'
		),
		'Studio Compositions': __(
			'Domain workflows assembled from layouts, navigation, cards, forms, and extension contributions.',
			'mds-admin-ui'
		),
		Foundations: __(
			'Atomic visual primitives and shared title/icon structures. They do not own page workflow.',
			'mds-admin-ui'
		),
		'Buttons & Actions': __(
			'Semantic command and navigation triggers. Pair intent with meaning and density with surface geometry.',
			'mds-admin-ui'
		),
	};

	function specimenShell( title, body ) {
		return el(
			'div',
			{ className: 'mds-ui-control-specimen' },
			el( 'div', { className: 'mds-ui-control-specimen-label' }, title ),
			el( 'div', { className: 'mds-ui-control-specimen-body' }, body )
		);
	}

	function registerCorePreviews() {
		const add = (
			id,
			label,
			category,
			render,
			interactive = false,
			guide = null
		) =>
			registerPreview( {
				id,
				label,
				category,
				render,
				interactive,
				guide,
			} );

		add( 'InfoBox', 'Information callout', 'Status & Feedback', () =>
			el( ui.InfoBox, {
				title: __( 'Shared information', 'mds-admin-ui' ),
				text: __( 'This specimen verifies contextual copy and action contrast.', 'mds-admin-ui' ),
			} )
		);
		add(
			'PostTypeLayout',
			'Post type layout — list and edit modes',
			'Page Layouts',
			() =>
				el(
					'div',
					{ className: 'mds-ui-post-type-layout-specimen' },
					el(
						'div',
						{ className: 'mds-ui-post-type-header' },
						el(
							'div',
							{ className: 'mds-ui-post-type-header__inner' },
							el(
								'div',
								{ className: 'mds-ui-post-type-header__brand' },
								el( ui.StudioIcon, { name: 'catalog', size: 24 } ),
								el(
									'strong',
									{ className: 'mds-ui-post-type-header__title' },
									__( 'Edit Artist', 'mds-admin-ui' )
								),
								el(
									'span',
									{ className: 'mds-ui-post-type-header__version' },
									'v3.2.4'
								)
							),
							el(
								'nav',
								{
									className:
										'mds-ui-post-type-header__nav mds-ui-header-navigation',
									'aria-label': __(
										'Release Studio sections',
										'mds-admin-ui'
									),
								},
								[
									'Dashboard',
									'Releases',
									'Artists',
									'Labels',
								].map( ( label ) =>
									el(
										'a',
										{
											key: label,
											href: '#',
											className:
												'mds-ui-post-type-header__link' +
												( 'Artists' === label
													? ' is-active'
													: '' ),
										},
										label
									)
								)
							)
						)
					),
					el(
						'div',
						{ className: 'mds-ui-post-type-frame' },
						el(
							'div',
							{ className: 'mds-ui-post-type-frame__title-row' },
							el( 'h1', null, __( 'Edit Artist', 'mds-admin-ui' ) ),
							el(
								ui.LinkButton,
								{
									href: '#',
									intent: 'secondary',
									label: __( 'Add New Artist', 'mds-admin-ui' ),
								},
								__( 'Add New Artist', 'mds-admin-ui' )
							)
						),
						el(
							'div',
							{ className: 'mds-ui-post-type-frame__native-controls' },
							el(
								'label',
								null,
								__( 'Artist name', 'mds-admin-ui' ),
								el( 'input', {
									type: 'text',
									defaultValue: 'Brian Walton',
								} )
							),
							el(
								'section',
								{ className: 'postbox' },
								el( 'header', null, el( 'h2', null, 'Artist Manager' ) ),
								el(
									'div',
									{ className: 'inside' },
									__( 'Native WordPress metaboxes and SDK-owned inner controls remain unchanged.', 'mds-admin-ui' )
								)
							)
						)
					)
				),
			false,
			{
				owns: __(
					'Classic WordPress CPT list, edit, and term screens.',
					'mds-admin-ui'
				),
				contains: __(
					'PostTypeHeader, PostTypeFrame, WordPress controls, and SDK inner controls.',
					'mds-admin-ui'
				),
				avoid: __(
					'Standalone React SPA pages; use Page layout there.',
					'mds-admin-ui'
				),
			}
		);

		add(
			'ActionIconSemantics',
			'Semantic action icons',
			'Buttons & Actions',
			() =>
				el(
					'div',
					{ className: 'mds-ui-action-icon-matrix' },
					( ui.ACTION_ICON_SEMANTICS || [] ).map( ( semantic ) =>
						el(
							'div',
							{
								key: semantic,
								className: 'mds-ui-action-icon-specimen',
							},
							el( ui.IconButton, {
								intent: 'quiet',
								placement: 'toolbar',
								density: 'compact',
								icon: el( ui.StudioIcon, {
									name: semantic,
									size: 14,
								} ),
								ariaLabel: semantic,
								tooltip: semantic,
								onClick: () => {},
							} ),
							el(
								'code',
								{ className: 'mds-ui-action-icon-name' },
								semantic
							)
						)
					)
				)
		);
		add( 'ImpactBox', 'Impact callout', 'Status & Feedback', () =>
			el( ui.ImpactBox, {
				title: __( 'Review the impact', 'mds-admin-ui' ),
				text: __( 'Changes are previewed before publication.', 'mds-admin-ui' ),
			} )
		);
		add( 'SettingsNotice', 'Settings notice', 'Status & Feedback', () =>
			el(
				ui.SettingsNotice,
				{ status: 'warning' },
				__( 'This is a representative warning state.', 'mds-admin-ui' )
			)
		);
		add( 'SaveBar', 'Save actions', 'Status & Feedback', () =>
			el( ui.SaveBar, {
				disabled: false,
				onSave: () => {},
				label: __( 'Save changes', 'mds-admin-ui' ),
				secondaryActions: [
					{ id: 'reset', label: __( 'Reset', 'mds-admin-ui' ), onClick: () => {} },
				],
				status: { ok: true, text: __( 'Preview is ready.', 'mds-admin-ui' ) },
			} )
		);
		add( 'KpiGrid', 'KPI group', 'Cards & Decks', () =>
			el(
				'div',
				{ className: 'mds-ui-button-specimen-matrix' },
				el( 'strong', null, __( 'Detail', 'mds-admin-ui' ) ),
				el( ui.KpiGrid, {
					density: 'detail',
					columns: '2',
					items: [
						{ label: __( 'Healthy', 'mds-admin-ui' ), value: '37', tone: 'success', sub: __( 'Ready', 'mds-admin-ui' ) },
						{ label: __( 'Attention', 'mds-admin-ui' ), value: '12', tone: 'warn', sub: __( 'Review', 'mds-admin-ui' ) },
					],
				} ),
				el( 'strong', null, __( 'Compact manager summary', 'mds-admin-ui' ) ),
				el( ui.KpiGrid, {
					density: 'compact',
					columns: '2',
					items: [
						{ label: __( 'Registered nodes', 'mds-admin-ui' ), value: '24', tone: 'success', sub: __( 'All entitled', 'mds-admin-ui' ) },
						{ label: __( 'Needs attention', 'mds-admin-ui' ), value: '2', tone: 'warn', sub: __( 'Review reconciliation', 'mds-admin-ui' ) },
					],
				} )
			)
		);
		add(
			'StandardCard',
			'Standard Card',
			'Cards & Decks',
			() =>
				el(
					ui.StandardCard,
					{ title: __( 'Card title', 'mds-admin-ui' ) },
					el( 'p', null, __( 'Representative card content.', 'mds-admin-ui' ) )
				),
			false,
			{
				owns: __(
					'Primary grouped content, SettingsTables, and workflow panels inside workspaces, tabs, and modals.',
					'mds-admin-ui'
				),
				contains: __(
					'Optional semibold single-line header title, optional right-aligned ActionButtons, and padded body content. No subtitle by default.',
					'mds-admin-ui'
				),
				avoid: __(
					'Nesting StandardCard inside another StandardCard, verbose header subtitles, or raw .postbox/.mds-ui-card wrappers.',
					'mds-admin-ui'
				),
			}
		);
		add( 'AccordionCard', 'Collapsible card', 'Cards & Decks', () =>
			el(
				ui.AccordionCard,
				{ title: __( 'Expandable record', 'mds-admin-ui' ), defaultOpen: true },
				el( 'p', null, __( 'Expanded accordion content.', 'mds-admin-ui' ) )
			)
		);
		add( 'SettingsDeck', 'Movable settings deck', 'Cards & Decks', () =>
			el( ui.SettingsDeck, {
				screenId: 'mds-design-studio-preview-deck',
				columns: 1,
				sections: [
					{
						id: 'preview',
						title: __( 'Movable section', 'mds-admin-ui' ),
						render: () =>
							el( 'label', null, __( 'Example field', 'mds-admin-ui' ), el( 'input', { type: 'text', defaultValue: __( 'Shared control', 'mds-admin-ui' ) } ) ),
					},
				],
			} )
		);
		add( 'DashboardNoticeCenter', 'Notification center', 'Status & Feedback', () =>
			el( ui.DashboardNoticeCenter, {
				notices: [
					{ id: 'preview', status: 'info', title: __( 'Shared notice', 'mds-admin-ui' ), message: __( 'Notifications inherit the active profile.', 'mds-admin-ui' ) },
				],
			} )
		);
		add( 'SubTabs', 'Secondary tabs', 'Navigation', () =>
			el( ui.SubTabs, {
				tabs: [
					{ id: 'one', label: __( 'Overview', 'mds-admin-ui' ) },
					{ id: 'two', label: __( 'Details', 'mds-admin-ui' ) },
				],
				activeTab: 'one',
				onTabChange: () => {},
			} )
		);
		add( 'FieldLabel', 'Field label and tooltip', 'Forms', () =>
			el(
				'div',
				null,
				el( ui.FieldLabel, { label: __( 'Example setting', 'mds-admin-ui' ), tooltip: __( 'Explains where this value appears.', 'mds-admin-ui' ) } ),
				el( 'input', { type: 'text', defaultValue: __( 'Example value', 'mds-admin-ui' ) } )
			)
		);
		add( 'ColorField', 'Color field', 'Forms', () =>
			el( ui.ColorField, {
				label: __( 'Accent color', 'mds-admin-ui' ),
				value: '#2271b1',
				onChange: () => {},
			} )
		);
		add( 'TierBadge', 'Tier badge', 'Status & Feedback', () =>
			el( ui.TierBadge, { tier: 'pro', unlocked: true, alwaysShow: true } )
		);
		add( 'AiActionCard', 'AI action card', 'AI', () =>
			el( ui.AiActionCard, {
				title: __( 'Generate a palette', 'mds-admin-ui' ),
				tier: 'pro',
				credits: 1,
				info: __( 'Representative AI guidance.', 'mds-admin-ui' ),
				impact: __( 'Review before applying.', 'mds-admin-ui' ),
				ctaLabel: __( 'Preview action', 'mds-admin-ui' ),
				onAction: () => {},
			} )
		);
		add( 'ModalShell', 'Dialog', 'Dialogs', ( openDemo ) =>
			openDemo
				? el(
						ui.ModalShell,
						{
							isOpen: true,
							onClose: openDemo.close,
							title: __( 'Confirm action', 'mds-admin-ui' ),
							faIcon: 'catalog',
							footer: el(
								ui.ActionBar,
								{
									placement: 'modalFooter',
									actions: [
										{ id: 'cancel', label: __( 'Cancel', 'mds-admin-ui' ), intent: 'quiet', onClick: openDemo.close },
										{ id: 'confirm', label: __( 'Confirm', 'mds-admin-ui' ), intent: 'primary', onClick: openDemo.close },
									],
								}
							),
						},
						el( 'p', null, __( 'Use this focused dialog for one task, confirmation, or review.', 'mds-admin-ui' ) )
				  )
				: specimenShell(
						__( 'Standard Dialog', 'mds-admin-ui' ),
						el( 'div', { className: 'mds-ui-mini-studio' }, __( 'Task dialog specimen', 'mds-admin-ui' ) )
				  ),
			true,
			{
				owns: __( 'One focused task, confirmation, or review.', 'mds-admin-ui' ),
				contains: __( 'Title, concise task content, and footer actions.', 'mds-admin-ui' ),
				avoid: __( 'Long-lived record navigation or unrelated page content.', 'mds-admin-ui' ),
			}
		);
		add( 'DrawerShell', 'Side tray', 'Trays', ( openDemo ) =>
			openDemo
				? el(
						ui.DrawerShell,
						{
							isOpen: true,
							onClose: openDemo.close,
							title: __( 'Edit record', 'mds-admin-ui' ),
							faIcon: 'analytics',
							badges: el( 'span', { className: 'mds-ui-header-pill is-tier' }, 'READY' ),
						},
						el( 'p', null, __( 'Edit one record while preserving the underlying workspace.', 'mds-admin-ui' ) )
				  )
				: specimenShell(
						__( 'Drawer Modal', 'mds-admin-ui' ),
						el( 'div', { className: 'mds-ui-mini-drawer' }, __( 'Focused side panel', 'mds-admin-ui' ) )
				  ),
			true,
			{
				owns: __( 'Focused editing or detail work beside the current page.', 'mds-admin-ui' ),
				contains: __( 'A side panel, contextual content, and scoped actions.', 'mds-admin-ui' ),
				avoid: __( 'Page-level navigation or a complete standalone workflow.', 'mds-admin-ui' ),
			}
		);
		add( 'StudioModalShell', 'Large workflow dialog', 'Dialogs', ( openDemo ) =>
			openDemo
				? el(
						ui.StudioModalShell,
						{
							isOpen: true,
							title: __( 'Workspace', 'mds-admin-ui' ),
							recordTitle: __( 'Representative record', 'mds-admin-ui' ),
							onClose: openDemo.close,
							badges: [
								el( 'span', { key: 'status', className: 'mds-ui-header-pill is-tier' }, 'REVIEW' ),
								el( 'span', { key: 'version', className: 'mds-ui-header-pill is-ver' }, 'v1.0' ),
							],
							footer: __( 'Workflow footer', 'mds-admin-ui' ),
						},
						el( 'p', null, __( 'Use this wide dialog for a complex, multi-section workflow.', 'mds-admin-ui' ) )
				  )
				: specimenShell(
						__( 'Wide Dialog', 'mds-admin-ui' ),
						el( 'div', { className: 'mds-ui-mini-studio' }, __( 'Full workflow surface', 'mds-admin-ui' ) )
				  ),
			true,
			{
				owns: __( 'A bounded but complex multi-section workflow.', 'mds-admin-ui' ),
				contains: __( 'Workflow navigation, record context, body, and footer.', 'mds-admin-ui' ),
				avoid: __( 'A permanent top-level admin page.', 'mds-admin-ui' ),
			}
		);
	}

	function registerExtendedPreviews() {
		if (
			ui.ExtensionRegistry &&
			'function' ===
				typeof ui.ExtensionRegistry.registerEditorContribution
		) {
			ui.ExtensionRegistry.registerEditorContribution(
				'design-studio-preview',
				{
					id: 'inline-control-preview',
					slot: 'preview.actions',
					owner: 'mds-admin-ui',
					render: () =>
						el(
							ui.ActionButton || 'button',
							{ intent: 'secondary', icon: 'settings' },
							__( 'Inline action', 'mds-admin-ui' )
						),
				}
			);
		}
		const definitions = [
			[ 'AiIcon', 'AI icon', 'Foundations', { size: 24 } ],
			[ 'StudioIcon', 'Studio icon', 'Foundations', { name: 'catalog', size: 24 } ],
			[ 'ContrastBadge', 'Contrast badge', 'Status & Feedback', { bg: '#1d2327', fg: '#ffffff', label: 'Header text' } ],
			[ 'HelpTooltip', 'Help tooltip', 'Forms', { text: 'Control guidance', label: 'Example field' } ],
			[ 'PresetPicker', 'Preset picker', 'Forms', { value: 'mds-classic', fallbackId: 'mds-classic', presets: ui.THEME_PRESETS || [], onSelect: () => {} } ],
			[ 'LockedBanner', 'Locked entitlement', 'Status & Feedback', { tier: 'label', label: 'Label feature', message: 'Upgrade to customize this area.', onCta: () => {} } ],
			[ 'LoadingSkeleton', 'Loading skeleton', 'Status & Feedback', { scope: 'card', label: 'Loading workspace…', description: 'Refreshing scoped content.', rows: 3, columns: 2 } ],
			[ 'KpiCard', 'KPI tile', 'Cards & Decks', { label: 'Released Catalog', value: '37', tone: 'success', sub: 'Ready to publish' } ],
			[ 'DashboardWidgetCard', 'Dashboard widget card', 'Cards & Decks', { title: 'Operational widget', icon: 'dashboard' }, 'Representative widget content' ],
			[
				'GoalsCard',
				'Progress checklist',
				'Cards & Decks',
				{
					title: 'Readiness goals',
					goals: [
						{ label: 'Catalog ready', status: 'pass' },
						{ label: 'Review rights', status: 'attention' },
					],
				},
				null,
				{
					owns: __(
						'Guided completion and readiness checklists for a record or workspace (such as Required to Publish & Distribute and Recommended for Growth & Revenue).',
						'mds-admin-ui'
					),
					contains: __(
						'Progress header with completion ratio, status-badged goal rows (pass, attention, fail), concise guidance hints, and direct action buttons to jump to the target tab or tool.',
						'mds-admin-ui'
					),
					avoid: __(
						'Duplicating readiness checklists inline across multiple tabs, using it for editable forms or settings tables, or showing raw diagnostic logs.',
						'mds-admin-ui'
					),
				},
			],
			[ 'MiniKpiRow', 'Compact KPI strip', 'Cards & Decks', { items: [ { label: 'Healthy', value: '8' }, { label: 'Attention', value: '2' } ] } ],
			[ 'DashboardHealthSummary', 'Operational status banner', 'Cards & Decks', { status: 'warning', title: 'Two groups need attention', metrics: [ { label: 'Healthy', value: '4' }, { label: 'Attention', value: '2' } ] } ],
			[ 'DashboardFunctionalSummaries', 'Functional status cards', 'Cards & Decks', { items: [ { id: 'license', label: 'Licenses', status: 'healthy', value: '24', sub: 'Active' } ] } ],
			[ 'DashboardDeck', 'Movable dashboard deck', 'Cards & Decks', { screenId: 'mds-design-dashboard', columns: 1, sections: [ { id: 'preview', title: 'Dashboard section', render: () => 'Dashboard widget specimen' } ] } ],
			[ 'DetailCard', 'Detail card', 'Cards & Decks', { title: 'Identity', description: 'Fixed record detail group' }, 'Static fields or read-only detail content' ],
			[ 'SubmenuToolbar', 'Submenu toolbar', 'Navigation', { items: [ { id: 'overview', label: 'Overview' }, { id: 'settings', label: 'Settings' } ], activeId: 'overview', onSelect: () => {} } ],
			[ 'NavRail', 'Navigation rail', 'Navigation', { groups: [ { label: 'Workspace', items: [ { id: 'overview', label: 'Overview' }, { id: 'details', label: 'Details' } ] } ], activeId: 'overview', onSelect: () => {} }, 'Rail content' ],
			[ 'ToolkitNavigation', 'Toolkit navigation', 'Navigation', { title: 'Toolkit', navItems: [ { id: 'overview', label: 'Overview' } ], activeNav: 'overview', onNavChange: () => {} } ],
			[ 'HeaderNavigation', 'Header navigation', 'Navigation', { scope: 'preview', nodes: [ { id: 'home', type: 'item', label: 'Dashboard', slug: 'home', url: '#' }, { id: 'manage', type: 'group', label: 'Manage', items: [ { id: 'types', label: 'Types', slug: 'types', url: '#' } ] } ] } ],
			[ 'ScreenMetaTray', 'Screen options tray', 'Navigation', { id: 'preview', label: 'Screen Options', renderPanel: () => 'Layout controls' } ],
			[ 'PageShell', 'Page layout', 'Page Layouts', { title: 'Preview Page', subtitle: 'Full-page chrome', tabs: [ { id: 'overview', label: 'Overview' } ], activeTab: 'overview', onTabChange: () => {}, appearanceContext: 'backstage' }, 'Page content', {
				owns: __( 'The complete top-level admin page.', 'mds-admin-ui' ),
				contains: __( 'Brand, title, primary tabs, page body, and footer.', 'mds-admin-ui' ),
				avoid: __( 'Embedding it inside metaboxes or another page layout.', 'mds-admin-ui' ),
			} ],
			[ 'SettingsShell', 'Settings workspace', 'Workspaces', { tabs: [ { id: 'general', label: 'General' } ], activeTab: 'general', onTabChange: () => {}, contentMode: 'form' }, 'Settings content', {
				owns: __( 'Settings content inside an existing page.', 'mds-admin-ui' ),
				contains: __( 'Settings subtabs, forms, and a parent save bar.', 'mds-admin-ui' ),
				avoid: __( 'Top-level page headers or record-level navigation.', 'mds-admin-ui' ),
			} ],
			[ 'WorkspaceShell', 'Workspace', 'Workspaces', { inspector: 'Inspector' }, 'Workspace canvas', {
				owns: __( 'A dense inner working area.', 'mds-admin-ui' ),
				contains: __( 'Toolbar, optional inspector, canvas, and status.', 'mds-admin-ui' ),
				avoid: __( 'Simple settings pages or a top-level page header.', 'mds-admin-ui' ),
			} ],
			[
				'PostTypeEditorWorkspace',
				'Post type editor workspace',
				'Workspaces',
				{
					core: 'release-studio',
					postType: 'release',
					coreTabs: [
						{ id: 'info', label: 'Info' },
						{ id: 'distribution', label: 'Distribution' },
					],
					initialTabName: 'info',
					renderTab: () =>
						el(
							'div',
							{ className: 'mds-ui-detail-card' },
							el(
								'header',
								{ className: 'mds-ui-detail-card-head' },
								el(
									'h2',
									{ className: 'mds-ui-detail-card-title' },
									__( 'Release identity', 'mds-admin-ui' )
								)
							),
							el(
								'div',
								{ className: 'mds-ui-detail-card-body' },
								__( 'Host-owned Info tab content with extension tabs beside it.', 'mds-admin-ui' )
							)
						),
				},
				undefined,
				{
					owns: __(
						'The full editor workflow inside one Release Studio CPT Details metabox.',
						'mds-admin-ui'
					),
					contains: __(
						'Preamble actions, readiness, host-owned Info tab, companion tabs, DetailCards, and the single save/status area.',
						'mds-admin-ui'
					),
					avoid: __(
						'Top-level pages, native title/permalink controls, Artwork, Publish, or WordPress sidebar metabox chrome.',
						'mds-admin-ui'
					),
				},
			],
			[
				'OverlayTitle',
				'Overlay title',
				'Foundations',
				{
					title: 'Workflow title',
					subtitle: 'Secondary context',
					badges: el(
						'span',
						{ className: 'mds-ui-header-pill is-tier' },
						'READY'
					),
				},
			],
			[ 'DashboardFrame', 'Dashboard frame', 'Frames & Views', { notices: [], functionalSummaries: [] }, 'Dashboard content' ],
			[ 'ArtistHomeView', 'Artist home', 'Frames & Views', { artistOptions: [ { value: 1, label: 'Example Artist' } ], nextAction: { id: 'one', title: 'Review draft' } } ],
			[ 'ControlCenterView', 'Control center', 'Frames & Views', { health: [ { id: 'one', label: 'Connections', status: 'healthy' } ], problems: [ { id: 'two', title: 'Review one job', severity: 'attention' } ] } ],
			[ 'StudioOverview', 'Studio overview', 'Studio Compositions', { metrics: [ { label: 'Ready', value: '12' } ], goals: [], contributions: [] } ],
			[ 'ToolkitOverview', 'Toolkit overview', 'Studio Compositions', { postType: 'release', readiness: [], contributions: [], recent: [] } ],
			[ 'RecordToolkit', 'Record toolkit', 'Studio Compositions', { mode: 'page', postType: 'global', postId: 0, renderContext: {} } ],
			[ 'SettingsSection', 'Settings section', 'Forms', { title: 'Identity', description: 'Shared branding fields' }, el( 'input', { type: 'text', defaultValue: 'Example value' } ) ],
			[ 'FieldGroup', 'Field group', 'Forms', { label: 'Brand name', help: 'Shown in page chrome' }, el( 'input', { type: 'text', defaultValue: 'Musty Dungeon Studios' } ) ],
			[
				'SettingsTable',
				'Settings table',
				'Forms',
				{
					sections: [
						{
							id: 'general',
							title: 'General',
							rows: [
								{
									id: 'enabled',
									label: 'Enabled',
									tooltip: 'Controls this setting.',
									control: el( 'input', {
										type: 'checkbox',
										defaultChecked: true,
									} ),
								},
							],
						},
					],
				},
			],
			[ 'AiDiagnosticCard', 'AI diagnostic card', 'AI', { title: 'AI Diagnostics', summary: 'Provider and route health', contextPanels: [ { label: 'Route', value: 'Managed Gateway' } ], onRun: () => {} } ],
			[ 'AiGhostAssist', 'AI field assist', 'AI', { taskSlug: 'draft_release_notes', fieldLabel: 'Draft copy', value: '', onChange: () => {}, onGenerate: () => Promise.resolve( '' ) } ],
			[ 'DetectedPluginsTable', 'Detected plugins', 'Data & Integrations', { plugins: [ { slug: 'mds-cloud-gateway', name: 'Cloud Gateway', version: '2.0.12', role: 'Control Plane', active: true } ] } ],
			[ 'CollectionView', 'Collection view', 'Data & Integrations', { collectionId: 'design-preview', ariaLabel: 'Preview collection', items: [ { id: 1, name: 'Representative record' } ], fields: [ { id: 'name', label: 'Name', getValue: ( item ) => item.name } ], selected: [], onSelectionChange: () => {}, getItemId: ( item ) => item.id, toolbarActions: [ { id: 'refresh', label: 'Refresh', icon: '↻', intent: 'secondary', onClick: () => {} }, { id: 'purge', label: 'Purge failed', icon: '♻', intent: 'destructive', overflow: true, onClick: () => {} } ], toolbarDisplay: 'auto' } ],
			[ 'DataViewWorkspace', 'Data view workspace', 'Data & Integrations', { title: 'Records' }, 'Host-owned DataView content' ],
			[ 'DataViewActionMenu', 'Data actions menu', 'Data & Integrations', { label: 'Actions', actions: [ { id: 'refresh', label: 'Refresh', onClick: () => {} } ] } ],
			[ 'IntegrationProviderCard', 'Integration provider card', 'Data & Integrations', { provider: { id: 'example', name: 'Example Provider', description: 'Provider summary' }, statusLabel: 'Connected', statusTone: 'success', onAction: () => {} } ],
			[ 'EditorTabs', 'Editor tabs', 'Data & Integrations', { core: 'release-studio', postType: 'release', coreTabs: [ { name: 'overview', label: 'Overview' } ], activeTab: 'overview', onTabChange: () => {} } ],
			[
				'EditorSlot',
				'Inline editor slot',
				'Data & Integrations',
				{
					core: 'design-studio-preview',
					slot: 'preview.actions',
					postType: 'release',
					context: 'details',
				},
			],
			[ 'PortalQueue', 'Portal queue', 'Data & Integrations', { title: 'Needs attention', items: [ { id: 'one', title: 'Review a release', severity: 'attention' } ] } ],
			[ 'HealthyCompletedSection', 'Healthy/completed', 'Data & Integrations', { items: [ { id: 'one', title: 'Catalog synchronized', is_healthy: true } ] } ],
			[ 'NextActionCard', 'Next action', 'Data & Integrations', { item: { id: 'one', title: 'Finish release details', description: 'One required field remains' } } ],
			[ 'DebugFlagsCard', 'Debug flags', 'Data & Integrations', { title: 'Debug flags', state: { flags: {}, overrides: {} }, onSave: () => {} } ],
			[
				'ActionButton',
				'Action Buttons',
				'Buttons & Actions',
				null,
				null,
			],
			[
				'LinkButton',
				'Link Buttons',
				'Buttons & Actions',
				null,
				null,
			],
			[
				'IconButton',
				'Icon buttons',
				'Buttons & Actions',
				{
					intent: 'quiet',
					ariaLabel: 'Copy profile',
					icon: '⧉',
				},
			],
			[
				'ButtonGroup',
				'Button group',
				'Buttons & Actions',
				{
					placement: 'inline',
					actions: [
						{ id: 'cancel', label: 'Cancel', intent: 'quiet' },
						{
							id: 'save',
							label: 'Save Changes',
							intent: 'primary',
						},
					],
				},
			],
			[
				'ActionBar',
				'Action bar ordering',
				'Buttons & Actions',
				{
					placement: 'modalFooter',
					display: 'auto',
					actions: [
						{
							id: 'delete',
							label: 'Delete',
							intent: 'destructive',
							icon: '×',
							overflow: true,
						},
						{ id: 'cancel', label: 'Cancel', intent: 'quiet', icon: '↶' },
						{
							id: 'save',
							label: 'Publish Changes',
							intent: 'primary',
							icon: '✓',
						},
					],
				},
			],
		];
		definitions.forEach( ( definition ) => {
			const [ id, label, category, props, children, guide ] = definition;
			registerPreview( {
				id,
				label,
				category,
				guide: guide || null,
				render: () => el( ui[ id ], props || {}, children ),
			} );
		} );
		registerPreview( {
			id: 'LinkButton',
			label: 'Link Buttons',
			category: 'Buttons & Actions',
			guide: {
				owns: __(
					'Hyperlink navigation and external/download actions that look and align identically to ActionButton.',
					'mds-admin-ui'
				),
				contains: __(
					'Semantic intents (primary, secondary, quiet, link, ghost), densities (comfortable, compact, condensed for table/checklist rows), optional icon, and automatic safe rel="noopener noreferrer" for external targets.',
					'mds-admin-ui'
				),
				avoid: __(
					'In-page mutations or modal triggers (use ActionButton), raw <a class="button"> HTML, or WordPress native preamble .page-title-action anchors.',
					'mds-admin-ui'
				),
			},
			render: () =>
				el(
					'div',
					{ className: 'mds-ui-button-specimen-matrix' },
					...[ 'comfortable', 'compact', 'condensed' ].map(
						( density ) =>
							el(
								'div',
								{
									key: density,
									className: 'mds-ui-button-specimen-row',
								},
								el( 'strong', null, density ),
								[
									[ 'primary', 'Open Studio ↗' ],
									[ 'secondary', 'Open Portal ↗' ],
									[ 'quiet', 'View Record' ],
									[ 'link', 'Documentation ↗' ],
								].map( ( item ) =>
									el( ui.LinkButton, {
										key: item[ 0 ],
										href: '#',
										intent: item[ 0 ],
										density,
										label: item[ 1 ],
										onClick: ( e ) => e.preventDefault(),
									} )
								)
							)
					)
				),
		} );
		registerPreview( {
			id: 'ActionButton',
			label: 'Action Buttons',
			category: 'Buttons & Actions',
			guide: {
				owns: __(
					'All in-page command, save, publish, modal, reset, AI, and destructive <button> controls across tabs and overlays.',
					'mds-admin-ui'
				),
				contains: __(
					'Semantic intents (primary, secondary, quiet, ghost, link, destructive, ai), densities (comfortable, compact for cards/modals, condensed for table rows), optional icon, and built-in loading state.',
					'mds-admin-ui'
				),
				avoid: __(
					'Navigation or external links (use LinkButton), WordPress native preamble .page-title-action anchors, or raw .button/.button-primary HTML buttons.',
					'mds-admin-ui'
				),
			},
			render: () =>
				el(
					'div',
					{ className: 'mds-ui-button-specimen-matrix' },
					...[ 'comfortable', 'compact', 'condensed' ].map(
						( density ) =>
							el(
								'div',
								{
									key: density,
									className: 'mds-ui-button-specimen-row',
								},
								el( 'strong', null, density ),
								[
									[ 'primary', 'Publish' ],
									[ 'secondary', 'Review' ],
									[ 'quiet', 'Reset Draft' ],
									[ 'destructive', 'Delete' ],
									[ 'ai', 'Generate Draft' ],
								].map( ( item ) =>
									el( ui.ActionButton, {
										key: item[ 0 ],
										intent: item[ 0 ],
										density,
										label: item[ 1 ],
										onClick: () => {},
									} )
								)
							)
					),
					el(
						'div',
						{ className: 'mds-ui-button-ghost-preview' },
						el( 'strong', null, 'dark / ghost' ),
						el( ui.ActionButton, {
							intent: 'ghost',
							density: 'compact',
							label: 'Preview',
							onClick: () => {},
						} )
					)
				),
		} );
		registerPreview( {
			id: 'AiDiffModal',
			label: 'AI draft review dialog',
			category: 'AI',
			interactive: true,
			render: ( demo ) =>
				demo
					? el( ui.AiDiffModal, { isOpen: true, before: 'Before', after: 'After', onClose: demo.close, onApply: demo.close } )
					: specimenShell( 'AI diff', el( 'div', { className: 'mds-ui-mini-studio' }, 'Review AI changes' ) ),
		} );
	}

	registerCorePreviews();
	registerExtendedPreviews();

	function previewEntries() {
		const entries = Array.from( previewRegistry.values() );
		Object.keys( ui ).forEach( ( exportName ) => {
			if (
				nonVisualExports.has( exportName ) ||
				previewRegistry.has( exportName ) ||
				previewAliases.get( exportName ) &&
					previewRegistry.has( previewAliases.get( exportName ) ) ||
				'function' !== typeof ui[ exportName ] ||
				! /^[A-Z]/.test( exportName )
			) {
				return;
			}
			entries.push( {
				id: exportName,
				label: exportName,
				category: 'Other',
				needsSpecimen: true,
				render: () =>
					el(
						'div',
						{ className: 'mds-ui-control-specimen-fallback' },
						el( 'strong', null, exportName ),
						el(
							'p',
							null,
							__( 'This control is automatically discovered. Add gallery metadata before release.', 'mds-admin-ui' )
						)
					),
			} );
		} );
		return entries.sort( ( left, right ) =>
			( left.category + ':' + left.label ).localeCompare( right.category + ':' + right.label )
		);
	}

	function ControlSurfaceGallery( { context = 'backstage' } ) {
		const entries = useMemo( previewEntries, [] );
		const [ category, setCategory ] = useState( previewCategories[ 0 ] );
		const [ interactive, setInteractive ] = useState( null );
		const available = previewCategories.filter( ( value ) =>
			entries.some( ( entry ) => entry.category === value )
		);
		const activeCategory = available.includes( category ) ? category : available[ 0 ];
		const selected = entries.filter( ( entry ) => entry.category === activeCategory );
		return el(
			'div',
			{
				className: 'mds-ui-control-gallery',
				'data-mds-ui-context': context,
			},
			el(
				'nav',
				{ className: 'mds-ui-control-gallery-nav', 'aria-label': __( 'Control categories', 'mds-admin-ui' ) },
				available.map( ( value ) =>
					el(
						'button',
						{
							key: value,
							type: 'button',
							className: activeCategory === value ? 'is-active' : '',
							onClick: () => setCategory( value ),
						},
						value
					)
				)
			),
			el(
				'section',
				{ className: 'mds-ui-control-gallery-canvas', 'aria-label': activeCategory + ' control specimens' },
				el( 'h2', null, activeCategory ),
				categoryGuides[ activeCategory ] &&
					el(
						'p',
						{ className: 'mds-ui-control-gallery-guide' },
						categoryGuides[ activeCategory ]
					),
				selected.map( ( entry ) =>
					el(
						'div',
						{ key: entry.id, className: 'mds-ui-control-gallery-entry' },
						el(
							'div',
							{ className: 'mds-ui-control-gallery-entry-header' },
							el(
								'div',
								{ className: 'mds-ui-control-gallery-entry-title' },
								el( 'h3', null, entry.label ),
								entry.guide &&
									el(
										'p',
										{ className: 'mds-ui-control-gallery-entry-contract' },
										__( 'Owns', 'mds-admin-ui' ) +
											': ' +
											entry.guide.owns
									)
							),
							entry.interactive &&
								el(
									ui.ActionButton,
									{
										intent: 'secondary',
										density: 'condensed',
										onClick: () => setInteractive( entry ),
									},
									__( 'Open interactive demo', 'mds-admin-ui' )
								)
						),
						entry.guide &&
							el(
								'dl',
								{ className: 'mds-ui-control-gallery-contract' },
								el( 'dt', null, __( 'Contains', 'mds-admin-ui' ) ),
								el( 'dd', null, entry.guide.contains ),
								el( 'dt', null, __( 'Do not use when', 'mds-admin-ui' ) ),
								el( 'dd', null, entry.guide.avoid )
							),
						entry.render()
					)
				)
			),
			interactive &&
				interactive.render( {
					close: () => setInteractive( null ),
				} )
		);
	}

	window.MdsDesignStudioUi = {
		BrandAssetField,
		BrandingForm,
		ControlSurfaceGallery,
		FontAwesomePolicy,
		getControlSurfacePreviews: previewEntries,
		registerControlSurfacePreview: registerPreview,
	};
} )( window.wp );
