/* eslint-disable no-nested-ternary */
/**
 * MDS Backstage — Shared Unified Admin UI React Components (`window.MdsAdminUi`, v1.0.0)
 *
 * Built strictly on WordPress core globals (`wp.element`, `wp.components`, `wp.i18n`, `wp.a11y`).
 * 100% WordPress.org-pristine (zero licensing/phone-home code).
 * @param {Object} wp
 */
( function ( wp ) {
	'use strict';

	if ( ! wp || ! wp.element ) {
		return;
	}

	const {
		createElement: el,
		Fragment,
		useState,
		useEffect,
		useMemo,
		useRef,
		createPortal,
	} = wp.element;
	const {
		Button,
		TextControl,
		SelectControl,
		ToggleControl,
		ColorPicker,
		Dropdown,
		Spinner,
	} = wp.components || {};
	const { __ } = wp.i18n || { __: ( s ) => s };

	function hexLuminance( hex ) {
		const c = String( hex || '#000000' )
			.replace( '#', '' )
			.trim();
		const full =
			c.length === 3
				? c
						.split( '' )
						.map( ( x ) => x + x )
						.join( '' )
				: c;
		if ( full.length !== 6 ) {
			return 0;
		}
		const rgb = [ 0, 2, 4 ].map( ( i ) => {
			const v = parseInt( full.slice( i, i + 2 ), 16 ) / 255;
			return v <= 0.03928
				? v / 12.92
				: Math.pow( ( v + 0.055 ) / 1.055, 2.4 );
		} );
		return 0.2126 * rgb[ 0 ] + 0.7152 * rgb[ 1 ] + 0.0722 * rgb[ 2 ];
	}

	function contrastRatio( bg, fg ) {
		const l1 = hexLuminance( bg );
		const l2 = hexLuminance( fg );
		return ( Math.max( l1, l2 ) + 0.05 ) / ( Math.min( l1, l2 ) + 0.05 );
	}

	function ContrastBadge( { bg, fg, label } ) {
		const ratio = contrastRatio( bg, fg );
		const grade = ratio >= 7.0 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'FAIL';
		const cls =
			'mds-ui-wcag-badge ' +
			( grade === 'AAA'
				? 'is-aaa'
				: grade === 'AA'
				? 'is-aa'
				: 'is-fail' );
		return el(
			'span',
			{
				className: cls,
				title:
					( label ? label + ': ' : '' ) + ratio.toFixed( 2 ) + ':1',
			},
			label && el( 'span', { style: { fontWeight: 500 } }, label + ':' ),
			el( 'span', null, ratio.toFixed( 2 ) + ':1' ),
			el( 'span', null, grade === 'FAIL' ? '⚠ Low' : grade + ' ✓' )
		);
	}

	function ColorField( {
		label,
		value = '',
		onChange,
		disabled = false,
		allowAlpha = true,
		palette = null,
		allowReset = true,
		placeholder = __( 'Theme default', 'mds-admin-ui' ),
		className = '',
	} ) {
		const Picker = ColorPicker;
		const DropdownControl = Dropdown;
		const ButtonControl = Button || 'button';
		if ( ! Picker || ! DropdownControl ) {
			return el( 'input', {
				type: 'color',
				'aria-label': label,
				value: /^#[0-9a-f]{6}$/i.test( value || '' )
					? value
					: '#000000',
				disabled,
				onChange: ( event ) =>
					onChange && onChange( event.target.value ),
			} );
		}
		const displayValue = value || placeholder;
		const paletteItems = (
			Array.isArray( palette )
				? palette
				: palette
				? [ 'theme', 'custom', 'default' ].flatMap( ( origin ) =>
						Array.isArray( palette[ origin ] )
							? palette[ origin ]
							: []
				  )
				: []
		).filter( ( item ) => item && item.color && item.slug );
		const matchedPaletteItem = paletteItems.find(
			( item ) => value === 'var(--wp--preset--color--' + item.slug + ')'
		);
		return el( DropdownControl, {
			className:
				'mds-ui-color-field' + ( className ? ' ' + className : '' ),
			renderToggle: ( { isOpen, onToggle } ) =>
				el(
					ButtonControl,
					Button
						? {
								variant: 'secondary',
								className: 'mds-ui-color-trigger',
								disabled,
								'aria-expanded': isOpen ? 'true' : 'false',
								'aria-label': label
									? __( 'Choose color for', 'mds-admin-ui' ) +
									  ' ' +
									  label
									: __( 'Choose color', 'mds-admin-ui' ),
								onClick: onToggle,
						  }
						: {
								type: 'button',
								className: 'button mds-ui-color-trigger',
								disabled,
								'aria-expanded': isOpen ? 'true' : 'false',
								'aria-label':
									label ||
									__( 'Choose color', 'mds-admin-ui' ),
								onClick: onToggle,
						  },
					el( 'span', {
						className:
							'mds-ui-color-trigger-swatch' +
							( value ? '' : ' is-empty' ),
						style: value ? { backgroundColor: value } : undefined,
						'aria-hidden': 'true',
					} ),
					el(
						'span',
						{ className: 'mds-ui-color-trigger-value' },
						displayValue
					)
				),
			renderContent: () =>
				el(
					'div',
					{ className: 'mds-ui-color-popover' },
					label &&
						el(
							'strong',
							{ className: 'mds-ui-color-popover-label' },
							label
						),
					paletteItems.length > 0 &&
						el(
							'div',
							{ className: 'mds-ui-color-palette' },
							paletteItems.map( ( item ) =>
								el( 'button', {
									key: item.slug,
									type: 'button',
									className: 'mds-ui-color-palette-swatch',
									style: { backgroundColor: item.color },
									title: item.name || item.slug,
									'aria-label': item.name || item.slug,
									'aria-pressed':
										value ===
										'var(--wp--preset--color--' +
											item.slug +
											')'
											? 'true'
											: 'false',
									onClick: () =>
										onChange &&
										onChange(
											'var(--wp--preset--color--' +
												item.slug +
												')'
										),
								} )
							)
						),
					el( Picker, {
						color: matchedPaletteItem
							? matchedPaletteItem.color
							: /^#(?:[0-9a-f]{3,8})$/i.test( value || '' ) ||
							  /^rgba?\(/i.test( value || '' )
							? value
							: '#000000',
						enableAlpha: !! allowAlpha,
						onChange: ( next ) => onChange && onChange( next ),
					} ),
					allowReset &&
						value &&
						el(
							'div',
							{ className: 'mds-ui-color-popover-actions' },
							el(
								ButtonControl,
								Button
									? {
											variant: 'tertiary',
											isDestructive: true,
											onClick: () =>
												onChange && onChange( '' ),
									  }
									: {
											type: 'button',
											className:
												'button button-link-delete',
											onClick: () =>
												onChange && onChange( '' ),
									  },
								__( 'Reset to default', 'mds-admin-ui' )
							)
						)
				),
		} );
	}

	// 25 Mathematically Verified WCAG AA/AAA Theme Presets (Header & Accent pairs >= 4.5:1).
	const THEME_PRESETS = [
		// Dark Studio (7)
		{
			id: 'mds-classic',
			group: 'Dark Studio',
			label: 'MDS Default Scheme',
			header_bg: '#1d2327',
			header_text: '#ffffff',
			accent_color: '#2271b1',
			accent_hover: '#135e96',
			surface_bg: '#ffffff',
			border_color: '#dcdcde',
			border_radius: '6px',
		},
		{
			id: 'obsidian-cyan',
			group: 'Dark Studio',
			label: 'Obsidian Cyan',
			header_bg: '#0f172a',
			header_text: '#f8fafc',
			accent_color: '#0369a1',
			accent_hover: '#075985',
			surface_bg: '#ffffff',
			border_color: '#cbd5e1',
			border_radius: '6px',
		},
		{
			id: 'midnight-indigo',
			group: 'Dark Studio',
			label: 'Midnight Indigo',
			header_bg: '#18183a',
			header_text: '#ffffff',
			accent_color: '#5b21b6',
			accent_hover: '#4c1d95',
			surface_bg: '#ffffff',
			border_color: '#dcd7f0',
			border_radius: '12px',
		},
		{
			id: 'carbon-emerald',
			group: 'Dark Studio',
			label: 'Carbon Emerald',
			header_bg: '#111827',
			header_text: '#f9fafb',
			accent_color: '#047857',
			accent_hover: '#065f46',
			surface_bg: '#ffffff',
			border_color: '#d1d5db',
			border_radius: '6px',
		},
		{
			id: 'console-crimson',
			group: 'Dark Studio',
			label: 'Console Crimson',
			header_bg: '#1f1619',
			header_text: '#ffffff',
			accent_color: '#b91c1c',
			accent_hover: '#991b1b',
			surface_bg: '#ffffff',
			border_color: '#e5d5d8',
			border_radius: '4px',
		},
		{
			id: 'graphite-amber',
			group: 'Dark Studio',
			label: 'Graphite Amber',
			header_bg: '#212529',
			header_text: '#fffbeb',
			accent_color: '#92400e',
			accent_hover: '#78350f',
			surface_bg: '#ffffff',
			border_color: '#dee2e6',
			border_radius: '6px',
		},
		{
			id: 'deep-teal',
			group: 'Dark Studio',
			label: 'Deep Teal Console',
			header_bg: '#0d2b2e',
			header_text: '#f0fdfa',
			accent_color: '#0f766e',
			accent_hover: '#115e59',
			surface_bg: '#ffffff',
			border_color: '#cce3e1',
			border_radius: '6px',
		},

		// Label & Vinyl (6)
		{
			id: 'vinyl-gold',
			group: 'Label & Vinyl',
			label: 'Vinyl Gold',
			header_bg: '#1c1917',
			header_text: '#fef3c7',
			accent_color: '#854d0e',
			accent_hover: '#713f12',
			surface_bg: '#fffdf7',
			border_color: '#e7dcc6',
			border_radius: '4px',
		},
		{
			id: 'analog-espresso',
			group: 'Label & Vinyl',
			label: 'Analog Espresso',
			header_bg: '#271a14',
			header_text: '#fdf6ec',
			accent_color: '#9a3412',
			accent_hover: '#7c2d12',
			surface_bg: '#ffffff',
			border_color: '#e6d8cf',
			border_radius: '6px',
		},
		{
			id: 'velvet-plum',
			group: 'Label & Vinyl',
			label: 'Velvet Plum',
			header_bg: '#2e1036',
			header_text: '#faf5ff',
			accent_color: '#7e22ce',
			accent_hover: '#6b21a8',
			surface_bg: '#ffffff',
			border_color: '#e4d4eb',
			border_radius: '12px',
		},
		{
			id: 'copper-tape',
			group: 'Label & Vinyl',
			label: 'Copper Tape',
			header_bg: '#241c17',
			header_text: '#ffedd5',
			accent_color: '#9a3412',
			accent_hover: '#7c2d12',
			surface_bg: '#fffcf9',
			border_color: '#e7d7cb',
			border_radius: '4px',
		},
		{
			id: 'forest-mastering',
			group: 'Label & Vinyl',
			label: 'Forest Mastering',
			header_bg: '#14261c',
			header_text: '#ecfdf5',
			accent_color: '#15803d',
			accent_hover: '#166534',
			surface_bg: '#ffffff',
			border_color: '#cfe3d5',
			border_radius: '6px',
		},
		{
			id: 'burgundy-press',
			group: 'Label & Vinyl',
			label: 'Burgundy Press',
			header_bg: '#3b0a18',
			header_text: '#fff1f2',
			accent_color: '#9f1239',
			accent_hover: '#881337',
			surface_bg: '#ffffff',
			border_color: '#ebd4da',
			border_radius: '6px',
		},

		// Modern High-Contrast (6)
		{
			id: 'cobalt-pro',
			group: 'Modern High-Contrast',
			label: 'Cobalt Pro',
			header_bg: '#172554',
			header_text: '#ffffff',
			accent_color: '#1d4ed8',
			accent_hover: '#1e40af',
			surface_bg: '#ffffff',
			border_color: '#cbd5e1',
			border_radius: '6px',
		},
		{
			id: 'electric-violet',
			group: 'Modern High-Contrast',
			label: 'Electric Violet',
			header_bg: '#2e1065',
			header_text: '#ffffff',
			accent_color: '#6d28d9',
			accent_hover: '#5b21b6',
			surface_bg: '#ffffff',
			border_color: '#ddd6fe',
			border_radius: '12px',
		},
		{
			id: 'nordic-navy',
			group: 'Modern High-Contrast',
			label: 'Nordic Navy',
			header_bg: '#1e293b',
			header_text: '#f1f5f9',
			accent_color: '#1e40af',
			accent_hover: '#1e3a8a',
			surface_bg: '#f8fafc',
			border_color: '#cbd5e1',
			border_radius: '6px',
		},
		{
			id: 'synth-magenta',
			group: 'Modern High-Contrast',
			label: 'Synth Magenta',
			header_bg: '#3b0764',
			header_text: '#fdf4ff',
			accent_color: '#a21caf',
			accent_hover: '#86198f',
			surface_bg: '#ffffff',
			border_color: '#f0d4f5',
			border_radius: '12px',
		},
		{
			id: 'steel-sapphire',
			group: 'Modern High-Contrast',
			label: 'Steel Sapphire',
			header_bg: '#1e3a5f',
			header_text: '#ffffff',
			accent_color: '#0369a1',
			accent_hover: '#075985',
			surface_bg: '#ffffff',
			border_color: '#cddae8',
			border_radius: '4px',
		},
		{
			id: 'charcoal-coral',
			group: 'Modern High-Contrast',
			label: 'Charcoal Rose',
			header_bg: '#18181b',
			header_text: '#fafafa',
			accent_color: '#be123c',
			accent_hover: '#9f1239',
			surface_bg: '#ffffff',
			border_color: '#e4e4e7',
			border_radius: '6px',
		},

		// Clean Light (6)
		{
			id: 'clean-light',
			group: 'Clean Light',
			label: 'Clean Light',
			header_bg: '#f8fafc',
			header_text: '#0f172a',
			accent_color: '#1d4ed8',
			accent_hover: '#1e40af',
			surface_bg: '#ffffff',
			border_color: '#cbd5e1',
			border_radius: '12px',
		},
		{
			id: 'paper-ink',
			group: 'Clean Light',
			label: 'Paper & Ink',
			header_bg: '#f5f5f4',
			header_text: '#1c1917',
			accent_color: '#292524',
			accent_hover: '#0c0a09',
			surface_bg: '#ffffff',
			border_color: '#d6d3d1',
			border_radius: '4px',
		},
		{
			id: 'warm-parchment',
			group: 'Clean Light',
			label: 'Warm Parchment',
			header_bg: '#fef9c3',
			header_text: '#422006',
			accent_color: '#854d0e',
			accent_hover: '#713f12',
			surface_bg: '#fffdf7',
			border_color: '#e7dcc6',
			border_radius: '6px',
		},
		{
			id: 'studio-frost',
			group: 'Clean Light',
			label: 'Studio Frost',
			header_bg: '#e0f2fe',
			header_text: '#0c4a6e',
			accent_color: '#0369a1',
			accent_hover: '#075985',
			surface_bg: '#ffffff',
			border_color: '#bae6fd',
			border_radius: '12px',
		},
		{
			id: 'mint-editorial',
			group: 'Clean Light',
			label: 'Mint Editorial',
			header_bg: '#ecfdf5',
			header_text: '#064e3b',
			accent_color: '#047857',
			accent_hover: '#065f46',
			surface_bg: '#ffffff',
			border_color: '#a7f3d0',
			border_radius: '6px',
		},
		{
			id: 'rose-quartz',
			group: 'Clean Light',
			label: 'Rose Quartz',
			header_bg: '#fff1f2',
			header_text: '#4c0519',
			accent_color: '#9f1239',
			accent_hover: '#881337',
			surface_bg: '#ffffff',
			border_color: '#fecdd3',
			border_radius: '12px',
		},
	];

	function PresetPicker( {
		value,
		fallbackId = '',
		presets,
		customPresets,
		disabled,
		onSelect,
		onDeleteCustom,
	} ) {
		const [ open, setOpen ] = useState( false );
		const wrapRef = useRef( null );
		const builtIn =
			Array.isArray( presets ) && presets.length
				? presets
				: THEME_PRESETS;
		const custom = Array.isArray( customPresets ) ? customPresets : [];
		const all = custom.concat( builtIn );

		useEffect( () => {
			if ( ! open ) {
				return undefined;
			}
			const onDocClick = ( e ) => {
				if (
					wrapRef.current &&
					! wrapRef.current.contains( e.target )
				) {
					setOpen( false );
				}
			};
			document.addEventListener( 'mousedown', onDocClick );
			return () =>
				document.removeEventListener( 'mousedown', onDocClick );
		}, [ open ] );

		const active =
			all.find( ( p ) => p.id === value ) ||
			all.find( ( p ) => p.id === fallbackId ) ||
			null;
		const groups = [];
		const byGroup = {};
		if ( custom.length > 0 ) {
			groups.push( 'My Saved Presets' );
			byGroup[ 'My Saved Presets' ] = custom;
		}
		builtIn.forEach( ( p ) => {
			const g = p.group || 'Presets';
			if ( ! byGroup[ g ] ) {
				groups.push( g );
				byGroup[ g ] = [];
			}
			byGroup[ g ].push( p );
		} );

		const renderSwatches = ( p ) =>
			el(
				'span',
				{ className: 'mds-ui-swatches', 'aria-hidden': 'true' },
				el( 'span', {
					className: 'mds-ui-swatch',
					style: { background: p.header_bg || '#1d2327' },
				} ),
				el( 'span', {
					className: 'mds-ui-swatch',
					style: { background: p.accent_color || '#2271b1' },
				} ),
				el( 'span', {
					className: 'mds-ui-swatch',
					style: { background: p.surface_bg || '#ffffff' },
				} )
			);

		return el(
			'div',
			{ className: 'mds-ui-preset-picker', ref: wrapRef },
			el(
				'button',
				{
					type: 'button',
					className: 'mds-ui-preset-trigger',
					disabled: Boolean( disabled ),
					'aria-expanded': open ? 'true' : 'false',
					onClick: () => setOpen( ( o ) => ! o ),
				},
				el(
					'span',
					{
						style: {
							display: 'inline-flex',
							alignItems: 'center',
							gap: '8px',
						},
					},
					active && renderSwatches( active ),
					el(
						'span',
						null,
						active
							? active.label
							: __(
									'Choose a WCAG Theme Preset (25+)…',
									'mds-admin-ui'
							  )
					)
				),
				el( 'span', { 'aria-hidden': 'true' }, open ? '▴' : '▾' )
			),
			open &&
				el(
					'div',
					{
						className: 'mds-ui-preset-menu',
						role: 'listbox',
						onKeyDown: ( e ) => {
							if ( 'Escape' === e.key ) {
								e.preventDefault();
								setOpen( false );
								const trigger =
									wrapRef.current &&
									wrapRef.current.querySelector(
										'.mds-ui-preset-trigger'
									);
								if ( trigger ) {
									trigger.focus();
								}
								return;
							}
							if (
								'ArrowDown' === e.key ||
								'ArrowUp' === e.key
							) {
								e.preventDefault();
								const rows = wrapRef.current
									? Array.from(
											wrapRef.current.querySelectorAll(
												'.mds-ui-preset-row'
											)
									  )
									: [];
								if ( ! rows.length ) {
									return;
								}
								const idx = rows.indexOf(
									wrapRef.current.ownerDocument.activeElement
								);
								const next =
									'ArrowDown' === e.key
										? rows[ ( idx + 1 ) % rows.length ]
										: rows[
												( idx - 1 + rows.length ) %
													rows.length
										  ];
								if ( next ) {
									next.focus();
								}
							}
						},
					},
					groups.map( ( grp ) =>
						el(
							Fragment,
							{ key: grp },
							el(
								'div',
								{ className: 'mds-ui-preset-group' },
								grp
							),
							byGroup[ grp ].map( ( p ) => {
								const r = contrastRatio(
									p.header_bg,
									p.header_text
								);
								const grade =
									r >= 7.0 ? 'AAA' : r >= 4.5 ? 'AA' : 'LOW';
								const isCustom = grp === 'My Saved Presets';
								return el(
									'div',
									{
										key: p.id,
										role: 'option',
										tabIndex: 0,
										'aria-selected':
											( value || fallbackId ) === p.id
												? 'true'
												: 'false',
										className:
											'mds-ui-preset-row' +
											( ( value || fallbackId ) === p.id
												? ' is-selected'
												: '' ),
										onClick: () => {
											if ( onSelect ) {
												onSelect( p );
											}
											setOpen( false );
										},
										onKeyDown: ( e ) => {
											if (
												'Enter' === e.key ||
												' ' === e.key
											) {
												e.preventDefault();
												if ( onSelect ) {
													onSelect( p );
												}
												setOpen( false );
											}
										},
									},
									el(
										'span',
										{
											style: {
												display: 'inline-flex',
												alignItems: 'center',
												gap: '8px',
											},
										},
										renderSwatches( p ),
										el( 'span', null, p.label )
									),
									el(
										'span',
										{
											style: {
												display: 'inline-flex',
												alignItems: 'center',
												gap: '6px',
											},
										},
										el(
											'span',
											{
												className: 'mds-ui-badge',
												style: {
													fontSize: '9.5px',
													padding: '1px 5px',
													background:
														grade === 'LOW'
															? '#fcf0f1'
															: '#edfaef',
													color:
														grade === 'LOW'
															? '#8a2424'
															: '#005c12',
												},
											},
											grade
										),
										isCustom &&
											onDeleteCustom &&
											el(
												'button',
												{
													type: 'button',
													className:
														'mds-ui-preset-del',
													title: __(
														'Delete preset',
														'mds-admin-ui'
													),
													'aria-label':
														__(
															'Delete preset',
															'mds-admin-ui'
														) +
														': ' +
														p.label,
													onClick: ( e ) => {
														e.stopPropagation();
														onDeleteCustom( p.id );
													},
												},
												'×'
											)
									)
								);
							} )
						)
					)
				)
		);
	}

	function TierBadge( { tier, unlocked, alwaysShow, label } ) {
		const normTier = String( tier || '' ).toLowerCase();
		if ( window.MdsTierBadge ) {
			return el( window.MdsTierBadge, {
				tier: normTier || tier,
				unlocked,
				alwaysShow,
				label,
				classPrefix: 'mds-ui-badge',
			} );
		}
		if (
			! alwaysShow &&
			( unlocked || ! normTier || 'free' === normTier )
		) {
			return null;
		}
		return el(
			'span',
			{
				className:
					'mds-ui-badge mds-ui-badge--' + ( normTier || 'free' ),
			},
			label || ( normTier || 'free' ).toUpperCase()
		);
	}

	const AI_ICON_SVG =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" width="16" height="16" focusable="false"><path fill="#FFAC33" d="M34.347 16.893l-8.899-3.294-3.323-10.891c-.128-.42-.517-.708-.956-.708-.439 0-.828.288-.956.708l-3.322 10.891-8.9 3.294c-.393.146-.653.519-.653.938 0 .418.26.793.653.938l8.895 3.293 3.324 11.223c.126.424.516.715.959.715.442 0 .833-.291.959-.716l3.324-11.223 8.896-3.293c.391-.144.652-.518.652-.937 0-.418-.261-.792-.653-.938z"/><path fill="#FFCC4D" d="M14.347 27.894l-2.314-.856-.9-3.3c-.118-.436-.513-.738-.964-.738-.451 0-.846.302-.965.737l-.9 3.3-2.313.856c-.393.145-.653.52-.653.938 0 .418.26.793.653.938l2.301.853.907 3.622c.112.444.511.756.97.756.459 0 .858-.312.97-.757l.907-3.622 2.301-.853c.393-.144.653-.519.653-.937 0-.418-.26-.793-.653-.937zM10.009 6.231l-2.364-.875-.876-2.365c-.145-.393-.519-.653-.938-.653-.418 0-.792.26-.938.653l-.875 2.365-2.365.875c-.393.146-.653.52-.653.938 0 .418.26.793.653.938l2.365.875.875 2.365c.146.393.52.653.938.653.418 0 .792-.26.938-.653l.875-2.365 2.365-.875c.393-.146.653-.52.653-.938 0-.418-.26-.792-.653-.938z"/></svg>';

	function AiIcon( { size = 16, style, className } = {} ) {
		const px = Number( size ) || 16;
		return el(
			'span',
			{
				className:
					'mds-ui-ai-icon' + ( className ? ' ' + className : '' ),
				'aria-hidden': 'true',
				style: Object.assign(
					{ width: px + 'px', height: px + 'px' },
					style || {}
				),
			},
			el(
				'svg',
				{
					xmlns: 'http://www.w3.org/2000/svg',
					viewBox: '0 0 36 36',
					width: px,
					height: px,
					focusable: 'false',
				},
				el( 'path', {
					fill: '#FFAC33',
					d: 'M34.347 16.893l-8.899-3.294-3.323-10.891c-.128-.42-.517-.708-.956-.708-.439 0-.828.288-.956.708l-3.322 10.891-8.9 3.294c-.393.146-.653.519-.653.938 0 .418.26.793.653.938l8.895 3.293 3.324 11.223c.126.424.516.715.959.715.442 0 .833-.291.959-.716l3.324-11.223 8.896-3.293c.391-.144.652-.518.652-.937 0-.418-.261-.792-.653-.938z',
				} ),
				el( 'path', {
					fill: '#FFCC4D',
					d: 'M14.347 27.894l-2.314-.856-.9-3.3c-.118-.436-.513-.738-.964-.738-.451 0-.846.302-.965.737l-.9 3.3-2.313.856c-.393.145-.653.52-.653.938 0 .418.26.793.653.938l2.301.853.907 3.622c.112.444.511.756.97.756.459 0 .858-.312.97-.757l.907-3.622 2.301-.853c.393-.144.653-.519.653-.937 0-.418-.26-.793-.653-.937zM10.009 6.231l-2.364-.875-.876-2.365c-.145-.393-.519-.653-.938-.653-.418 0-.792.26-.938.653l-.875 2.365-2.365.875c-.393.146-.653.52-.653.938 0 .418.26.793.653.938l2.365.875.875 2.365c.146.393.52.653.938.653.418 0 .792-.26.938-.653l.875-2.365 2.365-.875c.393-.146.653-.52.653-.938 0-.418-.26-.792-.653-.938z',
				} )
			)
		);
	}

	function InfoBox( { title, text, children, style, ai } ) {
		return el(
			'div',
			{
				className:
					'mds-ui-info-box' + ( ai ? ' mds-ui-info-box--ai' : '' ),
				style: style || undefined,
			},
			ai &&
				el( AiIcon, {
					size: 16,
					style: { marginRight: '6px', verticalAlign: '-3px' },
				} ),
			title && el( 'strong', null, title + ' ' ),
			text || children
		);
	}

	function ImpactBox( { title, text, children, style, ai } ) {
		return el(
			'div',
			{
				className:
					'mds-ui-impact-box' +
					( ai ? ' mds-ui-impact-box--ai' : '' ),
				role: 'note',
				style: style || undefined,
			},
			el(
				'span',
				{ className: 'mds-ui-impact-icon', 'aria-hidden': 'true' },
				ai
					? el( AiIcon, { size: 17 } )
					: el(
							'svg',
							{
								viewBox: '0 0 384 512',
								width: 16,
								height: 16,
								fill: 'currentColor',
							},
							el( 'path', {
								d: 'M272 384c9.6-31.9 29.5-59.1 49.2-86.2c5.2-7.1 10.4-14.2 15.4-21.4c19.8-28.5 31.4-63 31.4-100.3C368 78.8 289.2 0 192 0S16 78.8 16 176c0 37.3 11.6 71.9 31.4 100.3c5 7.2 10.2 14.3 15.4 21.4c19.8 27.1 39.7 54.4 49.2 86.2H272zM192 512c44.2 0 80-35.8 80-80V416H112v16c0 44.2 35.8 80 80 80zM112 176c0 8.8-7.2 16-16 16s-16-7.2-16-16c0-61.9 50.1-112 112-112c8.8 0 16 7.2 16 16s-7.2 16-16 16c-44.2 0-80 35.8-80 80z',
							} )
					  )
			),
			el(
				'div',
				null,
				title && el( 'strong', null, title + ' ' ),
				text || children
			)
		);
	}

	/**
	 * Unified AI Action Card (`.mds-ui-ai-card`) — canonical container for every AI action
	  /**
	 * Live Screen AI Actions Registry (`MdsScreenAiActions`) so legacy `AiActionCard` instances
	 * automatically declutter from admin forms into the native `#screen-meta` AI Studio drawer
	 * without breaking any plugin's local state or `onAction` callbacks.
	 */
	const MdsScreenAiActions = ( function () {
		const actions = new Map();
		let drawerCount = 0;
		const listeners = new Set();
		const notify = () =>
			listeners.forEach( ( fn ) => {
				try {
					fn();
				} catch ( e ) {}
			} );
		return {
			registerDrawer: () => {
				drawerCount += 1;
				notify();
				return () => {
					drawerCount = Math.max( 0, drawerCount - 1 );
					notify();
				};
			},
			hasDrawer: () => drawerCount > 0,
			upsert: ( id, item ) => {
				actions.set( id, item );
				notify();
			},
			remove: ( id ) => {
				if ( actions.delete( id ) ) {
					notify();
				}
			},
			list: () => Array.from( actions.values() ),
			subscribe: ( fn ) => {
				if ( 'function' !== typeof fn ) {
					return () => {};
				}
				listeners.add( fn );
				return () => listeners.delete( fn );
			},
		};
	} )();

	/**
	 * Standardized AI Feature Card (`AiActionCard`).
	 *
	 * - Simple cards (short description, no `impactText`, no extra `children` or `secondaryActions`)
	 *   render as a compact 1-line inline bar (`mds-ui-ai-card--inline`).
	 * - Rich cards (with `children`, `impactText`, `secondaryActions`, or long description)
	 *   render as a collapsed-by-default accordion (`mds-ui-ai-card--collapsible`) with the
	 *   description right in the header row, auto-expanding when `result` is populated.
	 * - Coexists with the `#screen-meta` `AI Studio` global launcher without hiding inline cards.
	 */
	let aiActionCardSeq = 0;
	function AiActionCard( {
		title,
		tier,
		unlocked,
		creditLabel,
		infoText,
		impactTitle,
		impactText,
		actionLabel,
		busyLabel,
		busy,
		disabled,
		onAction,
		secondaryActions,
		children,
		result,
		style,
		collapsible,
		defaultExpanded = false,
	} ) {
		const idRef = useRef( '' );
		if ( ! idRef.current ) {
			aiActionCardSeq += 1;
			idRef.current = 'mds_screen_ai_' + aiActionCardSeq;
		}
		const [ expanded, setExpanded ] = useState(
			Boolean( defaultExpanded )
		);

		useEffect( () => {
			if ( result ) {
				setExpanded( true );
			}
		}, [ result ] );

		useEffect( () => {
			const id = idRef.current;
			if ( 'function' !== typeof onAction || children ) {
				MdsScreenAiActions.remove( id );
				return;
			}
			MdsScreenAiActions.upsert( id, {
				id,
				title: title || 'AI Assistant',
				actionLabel: actionLabel || title || 'Run AI',
				busyLabel: busyLabel || 'Running…',
				description: infoText || impactText || '',
				creditLabel: creditLabel || '',
				tier: tier || '',
				unlocked: !! unlocked,
				busy: !! busy,
				disabled: !! disabled,
				onAction,
				secondaryActions: Array.isArray( secondaryActions )
					? secondaryActions
					: [],
			} );
			return () => MdsScreenAiActions.remove( id );
		}, [
			title,
			actionLabel,
			busyLabel,
			infoText,
			impactText,
			creditLabel,
			tier,
			unlocked,
			busy,
			disabled,
			onAction,
			children,
		] );

		const cleanSecondary = Array.isArray( secondaryActions )
			? secondaryActions.filter( Boolean )
			: [];
		const infoStr = typeof infoText === 'string' ? infoText.trim() : '';
		const hasRichBody = Boolean(
			children ||
				impactText ||
				cleanSecondary.length > 0 ||
				infoStr.length > 140
		);
		const isInline =
			collapsible !== true &&
			! hasRichBody &&
			'function' === typeof onAction;

		if ( isInline ) {
			return el(
				'section',
				{
					className: 'mds-ui-ai-card mds-ui-ai-card--inline',
					style: style || undefined,
				},
				el(
					'div',
					{ className: 'mds-ui-ai-inline-row' },
					el(
						'div',
						{ className: 'mds-ui-ai-inline-main' },
						el( AiIcon, { size: 16 } ),
						el(
							'h3',
							{ className: 'mds-ui-ai-card-title' },
							title || 'AI Assistant'
						),
						infoStr &&
							el(
								'span',
								{ className: 'mds-ui-ai-inline-desc' },
								infoStr
							),
						( creditLabel || tier ) &&
							el(
								'span',
								{ className: 'mds-ui-ai-card-badges' },
								creditLabel &&
									el(
										'span',
										{ className: 'mds-ui-ai-credit-pill' },
										creditLabel
									),
								tier &&
									el( TierBadge, {
										tier,
										unlocked: !! unlocked,
										alwaysShow: true,
									} )
							)
					),
					el(
						'div',
						{ className: 'mds-ui-ai-inline-action' },
						el(
							'button',
							{
								type: 'button',
								className:
									'button button-primary mds-ui-ai-btn',
								'aria-busy': busy ? 'true' : undefined,
								disabled: Boolean( busy || disabled ),
								onClick: onAction,
							},
							el( AiIcon, { size: 15 } ),
							busy
								? busyLabel || 'Working…'
								: actionLabel || 'Run AI Action'
						)
					)
				),
				result &&
					el(
						'div',
						{
							className: 'mds-ui-ai-card-result',
							role: 'status',
							'aria-live': 'polite',
						},
						result
					)
			);
		}

		const bodyId = idRef.current + '_body';
		return el(
			'section',
			{
				className:
					'mds-ui-ai-card mds-ui-ai-card--collapsible' +
					( expanded ? ' is-open' : '' ),
				style: style || undefined,
			},
			el(
				'button',
				{
					type: 'button',
					className: 'mds-ui-ai-card-toggle',
					'aria-expanded': expanded ? 'true' : 'false',
					'aria-controls': bodyId,
					onClick: () => setExpanded( ( prev ) => ! prev ),
				},
				el(
					'span',
					{ className: 'mds-ui-ai-card-toggle-main' },
					el( AiIcon, { size: 17 } ),
					el(
						'span',
						{ className: 'mds-ui-ai-card-title' },
						title || 'AI Assistant'
					),
					infoStr &&
						el(
							'span',
							{ className: 'mds-ui-ai-card-summary' },
							infoStr
						)
				),
				el(
					'span',
					{ className: 'mds-ui-ai-card-badges' },
					creditLabel &&
						el(
							'span',
							{ className: 'mds-ui-ai-credit-pill' },
							creditLabel
						),
					tier &&
						el( TierBadge, {
							tier,
							unlocked: !! unlocked,
							alwaysShow: true,
						} ),
					el(
						'span',
						{
							className: 'mds-ui-ai-card-chevron',
							'aria-hidden': 'true',
						},
						expanded ? '▴' : '▾'
					)
				)
			),
			expanded &&
				el(
					'div',
					{ id: bodyId, className: 'mds-ui-ai-card-body' },
					impactText &&
						el( ImpactBox, {
							ai: true,
							title: impactTitle || 'Impact & Safety:',
							text: impactText,
						} ),
					children &&
						el(
							'div',
							{ className: 'mds-ui-ai-card-controls' },
							children
						),
					( onAction || cleanSecondary.length > 0 ) &&
						el(
							'div',
							{ className: 'mds-ui-ai-card-actions' },
							onAction &&
								el(
									'button',
									{
										type: 'button',
										className:
											'button button-primary mds-ui-ai-btn',
										'aria-busy': busy ? 'true' : undefined,
										disabled: Boolean( busy || disabled ),
										onClick: onAction,
									},
									el( AiIcon, { size: 15 } ),
									busy
										? busyLabel || 'Working…'
										: actionLabel || 'Run AI Action'
								),
							cleanSecondary.map( ( act, idx ) =>
								el(
									'button',
									{
										key: act.key || idx,
										type: 'button',
										className:
											( act.className || 'button' ) +
											( act.ai ? ' mds-ui-ai-btn' : '' ),
										disabled: Boolean(
											act.disabled || busy
										),
										onClick: act.onClick,
									},
									act.ai && el( AiIcon, { size: 15 } ),
									act.label
								)
							)
						),
					result &&
						el(
							'div',
							{
								className: 'mds-ui-ai-card-result',
								role: 'status',
								'aria-live': 'polite',
							},
							result
						)
				)
		);
	}

	let aiDiagnosticCardSeq = 0;
	function AiDiagnosticCard( {
		title = __( 'AI Diagnostics', 'mds-admin-ui' ),
		summary = '',
		metaLabel = '',
		contextPanels = [],
		actions = [],
		status = null,
		result = null,
		children = null,
		embedded = false,
		defaultExpanded = false,
	} ) {
		const collapsible = ! embedded;
		const idRef = useRef( '' );
		if ( ! idRef.current ) {
			aiDiagnosticCardSeq += 1;
			idRef.current = 'mds_ai_diagnostic_' + aiDiagnosticCardSeq;
		}
		const [ expanded, setExpanded ] = useState(
			collapsible && Boolean( defaultExpanded )
		);
		const bodyId = idRef.current + '_body';
		const panels = (
			Array.isArray( contextPanels ) ? contextPanels : []
		).filter( Boolean );
		const actionNodes = ( Array.isArray( actions ) ? actions : [] ).filter(
			Boolean
		);

		useEffect( () => {
			if ( result && collapsible ) {
				setExpanded( true );
			}
		}, [ result, collapsible ] );

		return el(
			'section',
			{
				className:
					'mds-ui-ai-diagnostic' +
					( embedded ? ' is-embedded' : '' ) +
					( ! collapsible || expanded ? ' is-open' : '' ),
			},
			el(
				collapsible ? 'button' : 'div',
				{
					type: collapsible ? 'button' : undefined,
					className: 'mds-ui-ai-diagnostic-toggle',
					'aria-expanded': collapsible
						? expanded
							? 'true'
							: 'false'
						: undefined,
					'aria-controls': collapsible ? bodyId : undefined,
					onClick: collapsible
						? () => setExpanded( ( value ) => ! value )
						: undefined,
				},
				el(
					'span',
					{ className: 'mds-ui-ai-diagnostic-heading' },
					el( AiIcon, { size: 17 } ),
					el(
						'span',
						{ className: 'mds-ui-ai-diagnostic-title' },
						title
					),
					summary &&
						el(
							'span',
							{ className: 'mds-ui-ai-diagnostic-summary' },
							summary
						)
				),
				el(
					'span',
					{ className: 'mds-ui-ai-diagnostic-meta' },
					metaLabel &&
						el(
							'span',
							{ className: 'mds-ui-ai-credit-pill' },
							metaLabel
						),
					collapsible &&
						el(
							'span',
							{
								className: 'mds-ui-ai-card-chevron',
								'aria-hidden': 'true',
							},
							expanded ? '▴' : '▾'
						)
				)
			),
			( ! collapsible || expanded ) &&
				el(
					'div',
					{ id: bodyId, className: 'mds-ui-ai-diagnostic-body' },
					panels.length > 0 &&
						el(
							'div',
							{ className: 'mds-ui-ai-diagnostic-context' },
							panels.map( ( panel, index ) =>
								el(
									'section',
									{
										key: panel.id || index,
										className:
											'mds-ui-ai-diagnostic-panel is-' +
											( panel.tone || 'info' ),
									},
									panel.title &&
										el( 'h3', null, panel.title ),
									panel.text && el( 'p', null, panel.text )
								)
							)
						),
					children &&
						el(
							'div',
							{ className: 'mds-ui-ai-diagnostic-controls' },
							children
						),
					( actionNodes.length > 0 || status ) &&
						el(
							'div',
							{ className: 'mds-ui-ai-diagnostic-actions' },
							actionNodes.map( ( action, index ) =>
								el( Fragment, { key: index }, action )
							),
							status &&
								el(
									'span',
									{
										className:
											'mds-ui-ai-diagnostic-status is-' +
											( status.ok ? 'success' : 'error' ),
										role: status.ok ? 'status' : 'alert',
									},
									( status.ok ? '✓ ' : '✕ ' ) +
										( status.label || '' )
								)
						),
					result &&
						el(
							'div',
							{
								className: 'mds-ui-ai-diagnostic-result',
								role: 'status',
								'aria-live': 'polite',
							},
							result
						)
				)
		);
	}

	function FieldLabel( textOrProps, tipArg ) {
		let text = textOrProps;
		let tip = tipArg;
		if (
			textOrProps &&
			'object' === typeof textOrProps &&
			! wp.element.isValidElement( textOrProps )
		) {
			text = textOrProps.label || textOrProps.text || '';
			tip = textOrProps.tooltip || textOrProps.tip || '';
		}
		if ( ! tip ) {
			return el( 'span', { className: 'mds-ui-label-tip' }, text );
		}
		return el(
			'span',
			{ className: 'mds-ui-label-tip' },
			el( 'span', null, text ),
			el(
				'span',
				{ className: 'mds-ui-tip-wrap' },
				el(
					'button',
					{
						type: 'button',
						className: 'mds-ui-tip-btn',
						'aria-label': text + ': ' + tip,
						onClick: ( e ) => e.preventDefault(),
					},
					'?'
				),
				el(
					'span',
					{ className: 'mds-ui-tip-pop', role: 'tooltip' },
					tip
				)
			)
		);
	}

	/**
	 * Standard single-component card. Use instead of a one-section SettingsDeck.
	 * @param {Object} root0
	 * @param {*}      root0.title
	 * @param {*}      root0.subtitle
	 * @param {*}      root0.icon
	 * @param {*}      root0.actions
	 * @param {*}      root0.tone
	 * @param {*}      root0.className
	 * @param {*}      root0.children
	 */
	function StandardCard( {
		title = '',
		subtitle = '',
		icon = '',
		actions = null,
		tone = 'default',
		className = '',
		children,
	} ) {
		return el(
			'section',
			{
				className:
					'mds-ui-standard-card is-' +
					normalizeKpiTone( tone ) +
					( className ? ' ' + className : '' ),
			},
			( title || subtitle || icon || actions ) &&
				el(
					'header',
					{ className: 'mds-ui-standard-card-head' },
					el(
						'div',
						{ className: 'mds-ui-standard-card-title' },
						icon && el( StudioIcon, { name: icon, size: 16 } ),
						el(
							'div',
							null,
							title && el( 'h2', null, title ),
							subtitle && el( 'p', null, subtitle )
						)
					),
					actions &&
						el(
							'div',
							{ className: 'mds-ui-standard-card-actions' },
							actions
						)
				),
			el( 'div', { className: 'mds-ui-standard-card-body' }, children )
		);
	}

	/**
	 * Dense administrator data workspace. Existing tables/DataViews render in the
	 * body while title, filters, actions, and feedback share one stable frame.
	 * @param {Object} root0
	 * @param {*}      root0.title
	 * @param {*}      root0.subtitle
	 * @param {*}      root0.icon
	 * @param {*}      root0.toolbar
	 * @param {*}      root0.actions
	 * @param {*}      root0.status
	 * @param {*}      root0.density
	 * @param {*}      root0.className
	 * @param {*}      root0.children
	 */
	function DataViewWorkspace( {
		title = '',
		subtitle = '',
		icon = '',
		toolbar = null,
		actions = null,
		status = null,
		density = 'comfortable',
		className = '',
		children,
	} ) {
		return el(
			'section',
			{
				className:
					'mds-ui-data-view-workspace is-' +
					( 'compact' === density ? 'compact' : 'comfortable' ) +
					( className ? ' ' + className : '' ),
			},
			( title || subtitle || icon || actions || toolbar ) &&
				el(
					'header',
					{ className: 'mds-ui-data-view-workspace-head' },
					el(
						'div',
						{ className: 'mds-ui-data-view-workspace-title' },
						icon && el( StudioIcon, { name: icon, size: 17 } ),
						el(
							'div',
							null,
							title && el( 'h2', null, title ),
							subtitle && el( 'p', null, subtitle )
						)
					),
					( actions || toolbar ) &&
						el(
							'div',
							{ className: 'mds-ui-data-view-workspace-tools' },
							toolbar,
							actions
						)
				),
			status &&
				el(
					'div',
					{
						className: 'mds-ui-data-view-workspace-status',
						role: 'status',
					},
					status
				),
			el(
				'div',
				{ className: 'mds-ui-data-view-workspace-body' },
				children
			)
		);
	}

	function DataViewActionMenu( { label = 'Actions', actions = [] } ) {
		const available = ( Array.isArray( actions ) ? actions : [] ).filter(
			( action ) =>
				action && action.label && 'function' === typeof action.onClick
		);
		const DropdownMenu = wp.components && wp.components.DropdownMenu;
		if ( DropdownMenu ) {
			return el( DropdownMenu, {
				icon: 'ellipsis',
				label,
				toggleProps: { size: 'compact' },
				controls: available.map( ( action ) => ( {
					title: action.label,
					onClick: action.onClick,
					isDisabled: !! action.disabled,
				} ) ),
			} );
		}
		return el(
			'details',
			{ className: 'mds-ui-data-view-action-menu' },
			el(
				'summary',
				{ className: 'button button-small', 'aria-label': label },
				label
			),
			el(
				'div',
				{ className: 'mds-ui-data-view-action-menu-popover' },
				available.map( ( action, index ) =>
					el(
						'button',
						{
							key: index,
							type: 'button',
							className: 'button button-small',
							disabled: !! action.disabled,
							onClick: action.onClick,
						},
						action.label
					)
				)
			)
		);
	}

	function CollectionView( {
		collectionId = 'collection',
		ariaLabel = '',
		items = [],
		fields = [],
		filters = [],
		query = {},
		onQueryChange,
		selected = [],
		onSelectionChange,
		getItemId = ( item ) => item.id,
		bulkActions = [],
		selectedLabel = 'items selected',
		loading = false,
		emptyState = null,
		sortBy = '',
		sortDirection = 'asc',
		onSortChange,
		pagination = null,
		search = null,
		className = '',
	} ) {
		const list = Array.isArray( items ) ? items : [];
		const [ extensionRevision, setExtensionRevision ] = useState( 0 );
		useEffect( () => {
			if (
				! window.MdsExtensionRegistry ||
				'function' !== typeof window.MdsExtensionRegistry.subscribe
			) {
				return undefined;
			}
			return window.MdsExtensionRegistry.subscribe( () =>
				setExtensionRevision( ( current ) => current + 1 )
			);
		}, [ collectionId ] );
		void extensionRevision;
		const extension =
			window.MdsExtensionRegistry &&
			typeof window.MdsExtensionRegistry.getCollectionExtensions ===
				'function'
				? window.MdsExtensionRegistry.getCollectionExtensions(
						collectionId
				  )
				: {};
		const mergeItems = ( core, contributed ) => {
			const seen = new Set();
			return ( Array.isArray( core ) ? core : [] )
				.concat( Array.isArray( contributed ) ? contributed : [] )
				.filter( ( item ) => {
					if ( ! item || ! item.id || seen.has( item.id ) ) {
						return false;
					}
					seen.add( item.id );
					return true;
				} );
		};
		const fieldList = mergeItems( fields, extension.fields );
		const filterList = mergeItems( filters, extension.filters );
		const bulkActionList = mergeItems( bulkActions, extension.bulkActions );
		const selection = Array.isArray( selected ) ? selected : [];
		const visibleIds = list.map( getItemId ).map( String );
		const allSelected =
			visibleIds.length > 0 &&
			visibleIds.every( ( id ) =>
				selection.map( String ).includes( id )
			);
		const Text = TextControl || 'input';
		const Select = SelectControl || 'select';
		const Loading = Spinner || 'span';

		const updateQuery = ( key, value ) => {
			if ( onQueryChange ) {
				onQueryChange( Object.assign( {}, query, { [ key ]: value } ) );
			}
		};

		const updateSelection = ( id ) => {
			const value = String( id );
			const next = selection.map( String );
			if ( onSelectionChange ) {
				onSelectionChange(
					next.includes( value )
						? next.filter( ( current ) => current !== value )
						: next.concat( [ value ] )
				);
			}
		};

		const setSort = ( field ) => {
			const nextDirection =
				sortBy === field.id && sortDirection === 'asc' ? 'desc' : 'asc';
			if ( onSortChange ) {
				onSortChange( field.id, nextDirection );
			}
		};

		return el(
			'div',
			{
				className:
					'mds-ui-collection' + ( className ? ' ' + className : '' ),
				'data-collection-id': collectionId,
			},
			( search || filterList.length > 0 ) &&
				el(
					'div',
					{ className: 'mds-ui-collection-filters' },
					search &&
						el(
							Text,
							TextControl
								? {
										label: search.label || __( 'Search' ),
										placeholder: search.placeholder || '',
										value:
											query[ search.id || 'search' ] ||
											'',
										onChange: ( value ) =>
											updateQuery(
												search.id || 'search',
												value
											),
										__nextHasNoMarginBottom: true,
								  }
								: {
										type: 'search',
										'aria-label':
											search.label || __( 'Search' ),
										value:
											query[ search.id || 'search' ] ||
											'',
										onChange: ( event ) =>
											updateQuery(
												search.id || 'search',
												event.target.value
											),
								  }
						),
					filterList.map( ( filter ) =>
						el(
							Select,
							SelectControl
								? {
										key: filter.id,
										label: filter.label,
										value: query[ filter.id ] || '',
										options: filter.options || [],
										onChange: ( value ) =>
											updateQuery( filter.id, value ),
								  }
								: {
										key: filter.id,
										'aria-label': filter.label,
										value: query[ filter.id ] || '',
										onChange: ( event ) =>
											updateQuery(
												filter.id,
												event.target.value
											),
								  },
							! SelectControl &&
								( filter.options || [] ).map( ( option ) =>
									el(
										'option',
										{
											key: option.value,
											value: option.value,
										},
										option.label
									)
								)
						)
					)
				),
			selection.length > 0 &&
				el(
					'div',
					{
						className: 'mds-ui-collection-bulk',
						role: 'region',
						'aria-label': __( 'Bulk actions', 'mds-admin-ui' ),
					},
					el(
						'strong',
						null,
						selection.length + ' ' + selectedLabel
					),
					bulkActionList.map( ( action ) =>
						el(
							'action' === action.type
								? Button || 'button'
								: Fragment,
							'action' === action.type
								? {
										key: action.id,
										type: Button ? undefined : 'button',
										variant: action.variant || 'secondary',
										disabled: action.disabled,
										onClick: () =>
											action.onAction &&
											action.onAction(
												selection.slice()
											),
								  }
								: { key: action.id },
							'action' === action.type
								? action.label
								: 'function' === typeof action.render
								? action.render( {
										selected: selection.slice(),
										clear: () =>
											onSelectionChange &&
											onSelectionChange( [] ),
								  } )
								: null
						)
					),
					el(
						Button || 'button',
						{
							type: Button ? undefined : 'button',
							variant: 'tertiary',
							onClick: () =>
								onSelectionChange && onSelectionChange( [] ),
						},
						__( 'Clear selection', 'mds-admin-ui' )
					)
				),
			loading
				? el(
						'div',
						{
							className: 'mds-ui-collection-loading',
							role: 'status',
						},
						el( Loading, null )
				  )
				: list.length === 0
				? emptyState || null
				: el(
						'div',
						{ className: 'mds-ui-collection-scroll' },
						el(
							'table',
							{
								className: 'mds-ui-collection-table',
								'aria-label':
									ariaLabel ||
									__( 'Collection', 'mds-admin-ui' ),
							},
							el(
								'thead',
								null,
								el(
									'tr',
									null,
									onSelectionChange &&
										el(
											'th',
											{
												scope: 'col',
												className: 'is-selection',
											},
											el( 'input', {
												type: 'checkbox',
												checked: allSelected,
												'aria-label': __(
													'Select all visible items',
													'mds-admin-ui'
												),
												onChange: () =>
													onSelectionChange(
														allSelected
															? []
															: visibleIds
													),
											} )
										),
									fieldList.map( ( field ) =>
										el(
											'th',
											{
												key: field.id,
												scope: 'col',
												style: field.width
													? { width: field.width }
													: undefined,
												'aria-sort':
													sortBy === field.id
														? 'asc' ===
														  sortDirection
															? 'ascending'
															: 'descending'
														: undefined,
											},
											field.sortable
												? el(
														'button',
														{
															type: 'button',
															className:
																'button-link mds-ui-collection-sort',
															onClick: () =>
																setSort(
																	field
																),
														},
														field.label,
														sortBy === field.id
															? sortDirection ===
															  'asc'
																? ' ↑'
																: ' ↓'
															: ''
												  )
												: field.label
										)
									)
								)
							),
							el(
								'tbody',
								null,
								list.map( ( item ) => {
									const id = String( getItemId( item ) );
									return el(
										'tr',
										{
											key: id,
											className: selection
												.map( String )
												.includes( id )
												? 'is-selected'
												: '',
										},
										onSelectionChange &&
											el(
												'td',
												{ className: 'is-selection' },
												el( 'input', {
													type: 'checkbox',
													checked: selection
														.map( String )
														.includes( id ),
													'aria-label':
														__(
															'Select item',
															'mds-admin-ui'
														) +
														' ' +
														( fieldList[ 0 ] &&
														'function' ===
															typeof fieldList[ 0 ]
																.getValue
															? fieldList[ 0 ].getValue(
																	item
															  )
															: id ),
													onChange: () =>
														updateSelection( id ),
												} )
											),
										fieldList.map( ( field ) =>
											el(
												'td',
												{
													key: field.id,
													'data-label': field.label,
												},
												'function' ===
													typeof field.render
													? field.render( {
															item,
															field,
															selected: selection
																.map( String )
																.includes( id ),
													  } )
													: 'function' ===
													  typeof field.getValue
													? field.getValue( item )
													: ''
											)
										)
									);
								} )
							)
						)
				  ),
			pagination &&
				el(
					'nav',
					{
						className: 'mds-ui-collection-pagination',
						'aria-label':
							pagination.ariaLabel ||
							__( 'Collection pagination', 'mds-admin-ui' ),
					},
					el(
						Button || 'button',
						{
							type: Button ? undefined : 'button',
							variant: 'secondary',
							disabled: pagination.page <= 1,
							onClick: () =>
								pagination.onPageChange( pagination.page - 1 ),
						},
						pagination.previousLabel ||
							__( 'Previous', 'mds-admin-ui' )
					),
					el(
						'span',
						null,
						pagination.summary ||
							__( 'Page', 'mds-admin-ui' ) +
								' ' +
								pagination.page +
								' / ' +
								pagination.totalPages
					),
					el(
						Button || 'button',
						{
							type: Button ? undefined : 'button',
							variant: 'secondary',
							disabled: pagination.page >= pagination.totalPages,
							onClick: () =>
								pagination.onPageChange( pagination.page + 1 ),
						},
						pagination.nextLabel || __( 'Next', 'mds-admin-ui' )
					)
				)
		);
	}

	function IntegrationProviderCard( {
		provider = {},
		statusLabel = '',
		statusTone = 'neutral',
		actionLabel = 'Configure',
		onAction = null,
		children = null,
	} ) {
		const scopes = Array.isArray( provider.scopes ) ? provider.scopes : [];
		const formattedScopes = scopes.map(
			( scope ) => scope.charAt( 0 ).toUpperCase() + scope.slice( 1 )
		);
		const scopeLabel =
			provider.scope ||
			( formattedScopes.length === 2
				? formattedScopes.join( ' & ' )
				: formattedScopes.join( ', ' ) ) ||
			'Release';
		return el(
			'article',
			{
				className: 'mds-ui-integration-provider-card',
				'data-provider-id': provider.id || provider.slug || '',
			},
			el(
				'div',
				{ className: 'mds-ui-integration-provider-head' },
				el(
					'strong',
					{ className: 'mds-ui-integration-provider-name' },
					provider.label || provider.id || provider.slug || 'Provider'
				),
				statusLabel &&
					el(
						'span',
						{
							className:
								'mds-ui-integration-provider-status is-' +
								statusTone,
						},
						statusLabel
					)
			),
			el(
				'p',
				{ className: 'mds-ui-integration-provider-scope' },
				'Used in: ',
				el( 'strong', null, scopeLabel )
			),
			( provider.impact || provider.description ) &&
				el(
					'p',
					{ className: 'description' },
					provider.impact || provider.description
				),
			provider.notice &&
				el(
					'p',
					{
						role: 'note',
						className: 'mds-ui-integration-provider-notice',
					},
					provider.notice
				),
			children &&
				el(
					'div',
					{ className: 'mds-ui-integration-provider-extra' },
					children
				),
			onAction &&
				el(
					'div',
					{ className: 'mds-ui-integration-provider-actions' },
					el(
						'button',
						{
							type: 'button',
							className: 'button button-small',
							onClick: onAction,
						},
						actionLabel
					)
				)
		);
	}

	function IntegrationProviderModal( {
		provider = {},
		title = '',
		result = null,
		onClose = null,
		applyLabel = '',
		onNoticeDismiss = null,
		children = null,
		actions = null,
	} ) {
		const Modal = wp.components && wp.components.Modal;
		const Notice = wp.components && wp.components.Notice;
		const steps = Array.isArray( provider.steps ) ? provider.steps : [];
		const appUrls = Array.isArray( provider.app_urls )
			? provider.app_urls
			: [];
		const applyUrl = provider.apply_url || provider.applyUrl || '';
		const resultMessage = result
			? result.message || result.text || result.error || ''
			: '';
		return el(
			Modal || 'div',
			Modal
				? {
						title:
							title ||
							( provider.label ||
								provider.id ||
								provider.slug ||
								'Provider' ) +
								' — Guided Setup & Connection Test',
						onRequestClose: onClose,
						className: 'mds-ui-integration-provider-modal',
						size: 'medium',
				  }
				: {
						role: 'dialog',
						'aria-modal': 'true',
						className: 'mds-ui-integration-provider-modal-fallback',
				  },
			el(
				'div',
				{ className: 'mds-ui-integration-provider-modal-body' },
				provider.endpoint &&
					el(
						'p',
						{ className: 'mds-ui-integration-provider-endpoint' },
						el( 'strong', null, 'API Endpoint: ' ),
						el( 'code', null, provider.endpoint )
					),
				( provider.impact || provider.description ) &&
					el(
						'p',
						{ className: 'mds-ui-integration-provider-impact' },
						provider.impact || provider.description
					),
				provider.notice && onNoticeDismiss && Notice
					? el(
							Notice,
							{
								status: 'warning',
								isDismissible: true,
								onRemove: onNoticeDismiss,
							},
							provider.notice
					  )
					: provider.notice &&
							el(
								'div',
								{
									role: 'note',
									className: 'notice notice-warning inline',
								},
								el( 'p', null, provider.notice )
							),
				steps.length > 0 &&
					el(
						'ol',
						{ className: 'mds-ui-integration-provider-steps' },
						steps.map( ( step, index ) =>
							el( 'li', { key: index }, step )
						)
					),
				appUrls.length > 0 &&
					el(
						'div',
						{ className: 'mds-ui-integration-provider-urls' },
						el( 'strong', null, 'Required App Registration URLs' ),
						appUrls.map( ( item, index ) =>
							el(
								'div',
								{ key: index },
								el(
									'span',
									null,
									item.label + ': ',
									el( 'code', null, item.value )
								)
							)
						)
					),
				applyUrl &&
					el(
						'p',
						null,
						el(
							'a',
							{
								className: 'button',
								href: applyUrl,
								target: '_blank',
								rel: 'noopener noreferrer',
							},
							applyLabel || 'Open Provider Portal ↗'
						)
					),
				result &&
					result.saved &&
					el(
						'div',
						{
							className:
								'mds-ui-integration-provider-result is-success',
							role: 'status',
						},
						el( 'strong', null, '✓ Saved: ' ),
						'Credentials saved to the Gateway vault.'
					),
				result &&
					el(
						'div',
						{
							className:
								'mds-ui-integration-provider-result is-' +
								( result.ok ? 'success' : 'error' ),
							role: result.ok ? 'status' : 'alert',
							'aria-live': 'polite',
						},
						el(
							'strong',
							null,
							result.ok
								? '✓ Verified Active: '
								: '✗ Connection Test Failed: '
						),
						resultMessage
					),
				children
			),
			actions &&
				el(
					'div',
					{ className: 'mds-ui-integration-provider-modal-actions' },
					actions
				)
		);
	}

	function SubTabs( { tabs, activeTab, onChange } ) {
		const list = tabs || [];
		const handleKeyDown = ( e, index ) => {
			if ( ! list.length ) {
				return;
			}
			let nextIdx = null;
			if ( 'ArrowRight' === e.key ) {
				nextIdx = ( index + 1 ) % list.length;
			} else if ( 'ArrowLeft' === e.key ) {
				nextIdx = ( index - 1 + list.length ) % list.length;
			} else if ( 'Home' === e.key ) {
				nextIdx = 0;
			} else if ( 'End' === e.key ) {
				nextIdx = list.length - 1;
			}
			if ( null !== nextIdx ) {
				e.preventDefault();
				const nextTab = list[ nextIdx ];
				if ( onChange && nextTab ) {
					onChange( nextTab.id );
				}
				const parent = e.currentTarget && e.currentTarget.parentElement;
				const btns = parent
					? parent.querySelectorAll( '[role="tab"]' )
					: [];
				if ( btns[ nextIdx ] ) {
					btns[ nextIdx ].focus();
				}
			}
		};

		return el(
			'div',
			{ className: 'mds-ui-subtabs', role: 'tablist' },
			list.map( ( t, index ) =>
				el(
					'button',
					{
						key: t.id,
						id: 'mds-subtab-' + t.id,
						type: 'button',
						role: 'tab',
						tabIndex: activeTab === t.id ? 0 : -1,
						'aria-selected': activeTab === t.id ? 'true' : 'false',
						'aria-controls': t.panelId || undefined,
						className:
							'mds-ui-subtab' +
							( activeTab === t.id ? ' is-active' : '' ),
						onClick: () => onChange && onChange( t.id ),
						onKeyDown: ( e ) => handleKeyDown( e, index ),
					},
					t.ai && el( AiIcon, { size: 14 } ),
					t.label
				)
			)
		);
	}

	function SaveBar( {
		label,
		saving,
		disabled,
		status,
		onSave,
		secondaryActions = [],
		align = 'start',
	} ) {
		const Btn = Button || 'button';
		const btnProps = Button
			? {
					variant: 'primary',
					isBusy: Boolean( saving ),
					disabled: Boolean( saving || disabled ),
					onClick: onSave,
			  }
			: {
					type: 'button',
					className: 'button button-primary',
					disabled: Boolean( saving || disabled ),
					onClick: onSave,
			  };

		return el(
			'div',
			{
				className:
					'mds-ui-save-row is-' +
					( 'end' === align ? 'end' : 'start' ),
			},
			el( Btn, btnProps, label || __( 'Save Settings', 'mds-admin-ui' ) ),
			( Array.isArray( secondaryActions ) ? secondaryActions : [] ).map(
				( action, idx ) =>
					action &&
					el(
						Btn,
						Button
							? {
									key: action.id || idx,
									variant: action.variant || 'secondary',
									disabled: Boolean(
										action.disabled || saving
									),
									onClick: action.onClick,
							  }
							: {
									key: action.id || idx,
									type: 'button',
									className: 'button',
									disabled: Boolean(
										action.disabled || saving
									),
									onClick: action.onClick,
							  },
						action.label
					)
			),
			status &&
				status.text &&
				el(
					'span',
					{
						className: status.ok
							? 'mds-ui-save-ok'
							: 'mds-ui-save-err',
						role: 'status',
					},
					( status.ok ? '✓ ' : '✕ ' ) + status.text
				)
		);
	}

	function SettingsShell( {
		tabs,
		activeTab,
		onTabChange,
		intro,
		mode = 'form',
		children,
		className = '',
	} ) {
		const validModes = [ 'form', 'deck', 'workspace', 'custom' ];
		const resolvedMode = validModes.includes( mode ) ? mode : 'custom';
		/* eslint-disable no-console */
		if (
			mode &&
			resolvedMode !== mode &&
			'undefined' !== typeof console &&
			console.warn
		) {
			console.warn(
				'MdsAdminUi.SettingsShell received unsupported mode "' +
					mode +
					'". Falling back to custom.'
			);
		}
		/* eslint-enable no-console */
		return el(
			'section',
			{
				className:
					'mds-ui-settings-shell is-' +
					resolvedMode +
					( className ? ' ' + className : '' ),
				'data-settings-mode': resolvedMode,
			},
			Array.isArray( tabs ) &&
				tabs.length > 0 &&
				el( SubTabs, { tabs, activeTab, onChange: onTabChange } ),
			intro && el( InfoBox, intro ),
			el( 'div', { className: 'mds-ui-settings-content' }, children )
		);
	}

	function WorkspaceShell( {
		toolbar = null,
		inspector = null,
		children,
		secondaryTabs = null,
		activeSecondaryTab = '',
		onSecondaryTabChange = null,
		status = '',
		className = '',
	} ) {
		return el(
			'section',
			{
				className:
					'mds-ui-workspace' +
					( inspector ? '' : ' has-no-inspector' ) +
					( className ? ' ' + className : '' ),
			},
			toolbar &&
				el( 'div', { className: 'mds-ui-workspace-toolbar' }, toolbar ),
			Array.isArray( secondaryTabs ) &&
				secondaryTabs.length > 0 &&
				el( SubTabs, {
					tabs: secondaryTabs,
					activeTab: activeSecondaryTab,
					onChange: onSecondaryTabChange,
				} ),
			el(
				'div',
				{ className: 'mds-ui-workspace-grid' },
				inspector &&
					el(
						'aside',
						{ className: 'mds-ui-workspace-inspector' },
						inspector
					),
				el( 'main', { className: 'mds-ui-workspace-canvas' }, children )
			),
			status &&
				el(
					'div',
					{ className: 'mds-ui-workspace-status', role: 'status' },
					status
				)
		);
	}

	function SettingsSection( {
		title,
		description,
		children,
		columns = 1,
		className = '',
	} ) {
		return el(
			'section',
			{
				className:
					'mds-ui-settings-section' +
					( className ? ' ' + className : '' ),
			},
			( title || description ) &&
				el(
					'header',
					{ className: 'mds-ui-settings-section-head' },
					title && el( 'h2', null, title ),
					description && el( 'p', null, description )
				),
			el(
				'div',
				{
					className:
						'mds-ui-settings-fields is-' +
						( 2 === columns ? 'two' : 'one' ),
				},
				children
			)
		);
	}

	function FieldGroup( { label, help, children, className = '' } ) {
		return el(
			'div',
			{
				className:
					'mds-ui-settings-field' +
					( className ? ' ' + className : '' ),
			},
			label &&
				el(
					'div',
					{ className: 'mds-ui-settings-field-label' },
					label
				),
			help &&
				el( 'p', { className: 'mds-ui-settings-field-help' }, help ),
			children
		);
	}

	function SettingsNotice( {
		status = 'info',
		children,
		dismissible = false,
		onRemove,
	} ) {
		const tone = [ 'success', 'warning', 'error' ].includes( status )
			? status
			: 'info';
		const role = 'error' === tone ? 'alert' : 'status';
		return el(
			'div',
			{ className: 'mds-ui-settings-notice is-' + tone, role },
			el( 'div', null, children ),
			dismissible &&
				el(
					'button',
					{
						type: 'button',
						className: 'button button-link',
						onClick: onRemove,
						'aria-label': __( 'Dismiss notice', 'mds-admin-ui' ),
					},
					'×'
				)
		);
	}

	function AccordionCard( {
		id,
		title,
		subtitle = '',
		meta = null,
		children,
		defaultOpen = false,
		className = '',
		tone = 'default',
	} ) {
		const [ open, setOpen ] = useState( !! defaultOpen );
		const bodyId = 'mds-ui-accordion-body-' + id;
		const normalizedTone = [ 'success', 'warn', 'error' ].includes( tone )
			? tone
			: 'default';
		return el(
			'section',
			{
				className:
					'mds-ui-accordion-card is-' +
					normalizedTone +
					( open ? ' is-open' : '' ) +
					( className ? ' ' + className : '' ),
			},
			el(
				'header',
				{ className: 'mds-ui-accordion-card-head' },
				el(
					'button',
					{
						type: 'button',
						className: 'mds-ui-accordion-card-toggle',
						'aria-expanded': open ? 'true' : 'false',
						'aria-controls': bodyId,
						onClick: () => setOpen( ( current ) => ! current ),
					},
					el(
						'span',
						{ className: 'mds-ui-accordion-card-copy' },
						el(
							'span',
							{
								className: 'mds-ui-accordion-card-title',
								role: 'heading',
								'aria-level': '2',
							},
							title
						),
						subtitle &&
							el(
								'span',
								{ className: 'mds-ui-accordion-card-subtitle' },
								subtitle
							)
					),
					el(
						'span',
						{ className: 'mds-ui-accordion-card-meta' },
						meta
					),
					el(
						'span',
						{
							className: 'mds-ui-accordion-card-chevron',
							'aria-hidden': 'true',
						},
						open ? '▴' : '▾'
					)
				)
			),
			open &&
				el(
					'div',
					{ id: bodyId, className: 'mds-ui-accordion-card-body' },
					children
				)
		);
	}

	function useDeckPreferences( {
		screenId,
		storageKey = '',
		preferencePath = '',
		preferenceGetPath = '',
		preferenceSavePath = '',
		normalize,
		defaults,
		loadError,
		saveError,
	} ) {
		const readLocal = () => {
			if (
				preferencePath ||
				preferenceGetPath ||
				! storageKey ||
				! window.localStorage
			) {
				return defaults;
			}
			try {
				const raw = window.localStorage.getItem( storageKey );
				return raw ? normalize( JSON.parse( raw ) ) : defaults;
			} catch ( error ) {
				return defaults;
			}
		};
		const [ prefs, setPrefs ] = useState( readLocal );
		const [ loaded, setLoaded ] = useState(
			! preferencePath && ! preferenceGetPath
		);
		const [ persistenceError, setPersistenceError ] = useState( '' );
		const prefsRef = useRef( prefs );
		const queueRef = useRef( Promise.resolve() );
		const revisionRef = useRef( 0 );
		const pathFor = ( method ) => {
			const configured =
				'GET' === method
					? preferenceGetPath || preferencePath
					: preferenceSavePath || preferencePath;
			return 'function' === typeof configured
				? configured( { method, screenId } )
				: configured;
		};
		const persist = ( next, announce ) => {
			revisionRef.current += 1;
			const normalized = normalize( next );
			prefsRef.current = normalized;
			setPrefs( normalized );
			const path = pathFor( 'POST' );
			if ( path && screenId && wp.apiFetch ) {
				queueRef.current = queueRef.current
					.catch( () => undefined )
					.then( () =>
						wp.apiFetch( {
							path,
							method: 'POST',
							data: { screen: screenId, preferences: normalized },
						} )
					)
					.then( () => {
						setPersistenceError( '' );
						if ( announce && wp.a11y && wp.a11y.speak ) {
							wp.a11y.speak( announce, 'polite' );
						}
					} )
					.catch( ( error ) =>
						setPersistenceError(
							error && error.message ? error.message : saveError
						)
					);
				return queueRef.current;
			}
			if ( storageKey && window.localStorage ) {
				try {
					window.localStorage.setItem(
						storageKey,
						JSON.stringify( normalized )
					);
					setPersistenceError( '' );
				} catch ( error ) {
					setPersistenceError( saveError );
				}
			}
			if ( announce && wp.a11y && wp.a11y.speak ) {
				wp.a11y.speak( announce, 'polite' );
			}
			return Promise.resolve();
		};
		useEffect( () => {
			let active = true;
			const revision = revisionRef.current;
			const path = pathFor( 'GET' );
			if ( ! path || ! screenId || ! wp.apiFetch ) {
				setLoaded( true );
				return () => {
					active = false;
				};
			}
			const separator = path.includes( '?' ) ? '&' : '?';
			wp.apiFetch( {
				path:
					path +
					separator +
					'screen=' +
					encodeURIComponent( screenId ) +
					'&_=' +
					Date.now(),
			} )
				.then( ( result ) => {
					if ( ! active || revision !== revisionRef.current ) {
						return;
					}
					const envelope =
						result && result.data ? result.data : result;
					const normalized = normalize(
						envelope && envelope.preferences
							? envelope.preferences
							: envelope
					);
					prefsRef.current = normalized;
					setPrefs( normalized );
					setPersistenceError( '' );
				} )
				.catch(
					( error ) =>
						active &&
						setPersistenceError(
							error && error.message ? error.message : loadError
						)
				)
				.finally( () => active && setLoaded( true ) );
			return () => {
				active = false;
			};
		}, [
			preferencePath,
			preferenceGetPath,
			preferenceSavePath,
			screenId,
			storageKey,
		] );
		const setCurrent = ( next ) => {
			const normalized = normalize( next );
			prefsRef.current = normalized;
			setPrefs( normalized );
		};
		return {
			prefs,
			prefsRef,
			loaded,
			persistenceError,
			persist,
			setCurrent,
		};
	}

	const uniqueDeckIds = ( values, allowed ) => {
		const seen = new Set();
		return ( Array.isArray( values ) ? values : [] ).filter( ( id ) => {
			if ( ! allowed.includes( id ) || seen.has( id ) ) {
				return false;
			}
			seen.add( id );
			return true;
		} );
	};

	const normalizeDeckOrder = ( input, ids, columns, fallbackOrder ) => {
		let source = Array.isArray( input ) ? input : [];
		if ( source.length > 0 && source.length < columns ) {
			source = [];
		}
		const used = [];
		const result = Array.from( { length: columns }, ( _, column ) =>
			uniqueDeckIds( source[ column ], ids ).filter( ( id ) => {
				if ( used.includes( id ) ) {
					return false;
				}
				used.push( id );
				return true;
			} )
		);
		const fallback = uniqueDeckIds(
			Array.isArray( fallbackOrder ) ? fallbackOrder : ids,
			ids
		);
		ids.filter( ( id ) => ! used.includes( id ) ).forEach( ( id ) => {
			const index =
				Math.max( 0, fallback.indexOf( id ) ) % Math.max( columns, 1 );
			result[ index ].push( id );
		} );
		return result;
	};

	const flattenDeckOrder = ( columnOrder ) =>
		Array.isArray( columnOrder )
			? columnOrder.reduce(
					( all, ids ) =>
						all.concat( Array.isArray( ids ) ? ids : [] ),
					[]
			  )
			: [];

	const restoreDeckColumns = ( nextOrder, previousOrder, hiddenIds ) =>
		nextOrder.map( ( ids, column ) => {
			const restored = ( previousOrder[ column ] || [] ).filter(
				( id ) => hiddenIds.includes( id ) && ! ids.includes( id )
			);
			return ids.concat( restored );
		} );
	let deckSortableId = 0;

	const deckLayoutSnapshot = ( prefs ) => ( {
		columns: prefs.columns,
		hidden: Array.isArray( prefs.hidden ) ? prefs.hidden.slice() : [],
		collapsed: Array.isArray( prefs.collapsed )
			? prefs.collapsed.slice()
			: [],
		order: Array.isArray( prefs.order ) ? prefs.order.slice() : [],
		columnOrder: Array.isArray( prefs.columnOrder )
			? prefs.columnOrder.map( ( ids ) => ids.slice() )
			: [],
		fullOrder: Array.isArray( prefs.fullOrder )
			? prefs.fullOrder.slice()
			: [],
	} );

	const balanceDeckColumns = ( sections, columns, hidden ) => {
		const normal = ( sections || [] ).filter(
			( section ) =>
				'full' !== section.span && ! hidden.includes( section.id )
		);
		const result = Array.from(
			{ length: Math.max( 1, columns ) },
			() => []
		);
		const weights = Array.from( { length: result.length }, () => 0 );
		normal
			.slice()
			.sort(
				( left, right ) =>
					( Number( right.estimatedHeight || 1 ) || 1 ) -
					( Number( left.estimatedHeight || 1 ) || 1 )
			)
			.forEach( ( section ) => {
				const target = weights.indexOf(
					Math.min.apply( null, weights )
				);
				result[ target ].push( section.id );
				weights[ target ] +=
					Number( section.estimatedHeight || 1 ) || 1;
			} );
		return result;
	};

	function useSortableDeck( {
		rootRef,
		columnOrder,
		fullOrder,
		onColumnOrder,
		onFullOrder,
		enabled = true,
	} ) {
		const layoutKey = JSON.stringify( [ columnOrder, fullOrder ] );
		const callbacksRef = useRef( { onColumnOrder, onFullOrder } );
		callbacksRef.current = { onColumnOrder, onFullOrder };
		useEffect( () => {
			const root = rootRef && rootRef.current;
			const $ = window.jQuery;
			if ( ! enabled || ! root || ! $ || ! $.fn || ! $.fn.sortable ) {
				return undefined;
			}
			const sortableRoot =
				root.getAttribute( 'data-mds-sortable-root' ) ||
				'mds-sortable-' + ++deckSortableId;
			root.setAttribute( 'data-mds-sortable-root', sortableRoot );
			const normalColumns = Array.from(
				root.querySelectorAll(
					'.mds-ui-deck-column[data-deck-group="normal"]'
				)
			);
			const fullColumns = Array.from(
				root.querySelectorAll(
					'.mds-ui-deck-column[data-deck-group="full"]'
				)
			);
			const instances = [];
			const initialize = ( nodes, group ) => {
				if ( ! nodes.length ) {
					return;
				}
				const $nodes = $( nodes );
				const connector =
					'[data-mds-sortable-root="' +
					sortableRoot +
					'"] .mds-ui-deck-column[data-deck-group="' +
					group +
					'"]';
				let dragSnapshot = [];
				$nodes.sortable( {
					items: '> .mds-ui-settings-section-card',
					handle: '.mds-ui-settings-section-grip',
					cancel: 'input, textarea, select, option',
					connectWith: connector,
					placeholder: 'mds-ui-deck-placeholder sortable-placeholder',
					forcePlaceholderSize: true,
					tolerance: 'pointer',
					cursor: 'grabbing',
					delay:
						window.matchMedia &&
						window.matchMedia( '(max-width: 782px)' ).matches
							? 200
							: 0,
					distance: 3,
					opacity: 0.68,
					helper( event, element ) {
						const clone = element.clone();
						clone.addClass( 'mds-ui-deck-drag-helper' );
						clone
							.find( ':input' )
							.attr( 'name', function ( index, name ) {
								return (
									'mds_sort_' +
									Math.floor( Math.random() * 100000 ) +
									'_' +
									( name || index )
								);
							} );
						return clone;
					},
					start() {
						dragSnapshot = nodes.map( ( node ) =>
							Array.from(
								node.querySelectorAll(
									':scope > .mds-ui-settings-section-card'
								)
							)
								.map( ( card ) =>
									card.getAttribute( 'data-section-id' )
								)
								.filter( Boolean )
						);
						root.classList.add( 'is-dragging' );
						document.body.classList.add(
							'mds-ui-is-dragging-deck'
						);
						$nodes.sortable( 'refreshPositions' );
						if ( wp.a11y && wp.a11y.speak ) {
							wp.a11y.speak(
								__(
									'Card moved. Choose a highlighted column and release to place it.',
									'mds-admin-ui'
								),
								'polite'
							);
						}
					},
					stop() {
						const values = nodes.map( ( node ) =>
							Array.from(
								node.querySelectorAll(
									':scope > .mds-ui-settings-section-card'
								)
							)
								.map( ( card ) =>
									card.getAttribute( 'data-section-id' )
								)
								.filter( Boolean )
						);
						const cards = new Map(
							Array.from(
								root.querySelectorAll( '[data-section-id]' )
							).map( ( card ) => [
								card.getAttribute( 'data-section-id' ),
								card,
							] )
						);
						nodes.forEach( ( node, column ) => {
							( dragSnapshot[ column ] || [] ).forEach(
								( id ) => {
									const card = cards.get( id );
									if ( card ) {
										node.appendChild( card );
									}
								}
							);
						} );
						root.classList.remove( 'is-dragging' );
						document.body.classList.remove(
							'mds-ui-is-dragging-deck'
						);
						window.setTimeout( () => {
							const callbacks = callbacksRef.current;
							if ( 'normal' === group ) {
								callbacks.onColumnOrder( values );
							} else {
								callbacks.onFullOrder( values[ 0 ] || [] );
							}
						}, 0 );
					},
				} );
				instances.push( $nodes );
			};
			initialize( normalColumns, 'normal' );
			initialize( fullColumns, 'full' );
			return () => {
				instances.forEach( ( $nodes ) =>
					$nodes
						.filter( function () {
							return !! this;
						} )
						.sortable( 'destroy' )
				);
				root.classList.remove( 'is-dragging' );
			};
		}, [ enabled, layoutKey ] );
	}

	/**
	 * Neutral, branded, movable MDS Deck section card.
	 * @param {Object} root0
	 * @param {*}      root0.id
	 * @param {*}      root0.icon
	 * @param {*}      root0.title
	 * @param {*}      root0.subtitle
	 * @param {*}      root0.tone
	 * @param {*}      root0.span
	 * @param {*}      root0.collapsed
	 * @param {*}      root0.draggable
	 * @param {*}      root0.canMoveUp
	 * @param {*}      root0.canMoveDown
	 * @param {*}      root0.onToggle
	 * @param {*}      root0.onDragStart
	 * @param {*}      root0.onDragEnd
	 * @param {*}      root0.onDragOver
	 * @param {*}      root0.onDrop
	 * @param {*}      root0.onMoveUp
	 * @param {*}      root0.onMoveDown
	 * @param {*}      root0.position
	 * @param {*}      root0.total
	 * @param {*}      root0.children
	 */
	function DeckSectionCard( {
		id,
		icon = '',
		title,
		subtitle = '',
		tone = 'default',
		span = 'normal',
		collapsed = false,
		draggable = false,
		canMoveUp = false,
		canMoveDown = false,
		onToggle,
		onDragStart,
		onDragEnd,
		onDragOver,
		onDrop,
		onMoveUp,
		onMoveDown,
		position,
		total,
		children,
	} ) {
		const normalizedTone = normalizeKpiTone( tone );
		const bodyId = 'mds-ui-deck-section-body-' + id;
		const reorderLabel =
			position && total
				? __( 'Reorder', 'mds-admin-ui' ) +
				  ' ' +
				  title +
				  '. ' +
				  __( 'Position', 'mds-admin-ui' ) +
				  ' ' +
				  position +
				  ' ' +
				  __( 'of', 'mds-admin-ui' ) +
				  ' ' +
				  total +
				  '. ' +
				  __( 'Use the up and down arrow keys.', 'mds-admin-ui' )
				: __( 'Reorder', 'mds-admin-ui' ) + ' ' + title;
		return el(
			'section',
			{
				key: id,
				className:
					'mds-ui-deck-section-card mds-ui-settings-section-card is-' +
					normalizedTone +
					( 'full' === span ? ' is-full' : '' ) +
					( collapsed ? ' is-collapsed' : '' ),
				'data-section-id': id,
				onDragOver,
				onDrop,
			},
			el(
				'header',
				{
					className:
						'mds-ui-settings-section-card-head postbox-header',
				},
				icon &&
					el( StudioIcon, {
						name: icon,
						size: 16,
						style: { color: 'var(--mds-ui-accent)' },
					} ),
				el(
					'button',
					{
						type: 'button',
						className: 'mds-ui-settings-section-toggle',
						'aria-expanded': collapsed ? 'false' : 'true',
						'aria-controls': bodyId,
						onClick: onToggle,
					},
					el(
						'span',
						{ className: 'mds-ui-settings-section-card-title' },
						el(
							'span',
							{
								className:
									'mds-ui-settings-section-card-title-text',
								role: 'heading',
								'aria-level': '2',
							},
							title
						),
						subtitle &&
							el(
								'span',
								{
									className:
										'mds-ui-settings-section-card-subtitle',
								},
								subtitle
							)
					),
					el(
						'span',
						{
							className: 'mds-ui-settings-section-collapse',
							'aria-hidden': 'true',
						},
						collapsed ? '▾' : '▴'
					)
				),
				el(
					'div',
					{ className: 'mds-ui-settings-section-controls' },
					draggable &&
						el(
							'button',
							{
								type: 'button',
								className:
									'mds-ui-settings-section-order handle-order-higher',
								disabled: ! canMoveUp,
								'aria-disabled': canMoveUp ? 'false' : 'true',
								'aria-label':
									__( 'Move up', 'mds-admin-ui' ) +
									': ' +
									title,
								title: __( 'Move up', 'mds-admin-ui' ),
								onClick: onMoveUp,
							},
							el( 'span', {
								className: 'dashicons dashicons-arrow-up-alt2',
								'aria-hidden': 'true',
							} )
						),
					draggable &&
						el(
							'button',
							{
								type: 'button',
								className:
									'mds-ui-settings-section-order handle-order-lower',
								disabled: ! canMoveDown,
								'aria-disabled': canMoveDown ? 'false' : 'true',
								'aria-label':
									__( 'Move down', 'mds-admin-ui' ) +
									': ' +
									title,
								title: __( 'Move down', 'mds-admin-ui' ),
								onClick: onMoveDown,
							},
							el( 'span', {
								className:
									'dashicons dashicons-arrow-down-alt2',
								'aria-hidden': 'true',
							} )
						),
					draggable &&
						el(
							'button',
							{
								type: 'button',
								className: 'mds-ui-settings-section-grip',
								draggable: false,
								onDragStart,
								onDragEnd,
								'aria-label': reorderLabel,
								'aria-keyshortcuts': 'ArrowUp ArrowDown',
								title: __(
									'Drag or use the up and down arrow keys to reorder',
									'mds-admin-ui'
								),
								onKeyDown: ( event ) => {
									if (
										'ArrowUp' === event.key &&
										canMoveUp &&
										onMoveUp
									) {
										event.preventDefault();
										event.stopPropagation();
										onMoveUp();
									} else if (
										'ArrowDown' === event.key &&
										canMoveDown &&
										onMoveDown
									) {
										event.preventDefault();
										event.stopPropagation();
										onMoveDown();
									}
								},
							},
							'⋮⋮'
						)
				)
			),
			! collapsed &&
				el(
					'div',
					{
						id: bodyId,
						className: 'mds-ui-settings-section-card-body',
					},
					children
				)
		);
	}

	function SettingsSectionCard( props ) {
		return el( DeckSectionCard, props );
	}

	/**
	 * Parent deck with native Screen Options controls and WordPress user preference persistence.
	 * @param {Object} root0
	 * @param {*}      root0.screenId
	 * @param {*}      root0.sections
	 * @param {*}      root0.preferencePath
	 * @param {*}      root0.preferenceGetPath
	 * @param {*}      root0.preferenceSavePath
	 * @param {*}      root0.columns
	 * @param {*}      root0.allowHide
	 * @param {*}      root0.layoutAssistant
	 * @param {*}      root0.children
	 */
	function SettingsDeck( {
		screenId,
		sections = [],
		preferencePath = '',
		preferenceGetPath = '',
		preferenceSavePath = '',
		columns: defaultColumns = 2,
		allowHide = true,
		layoutAssistant = null,
		children = null,
	} ) {
		const list = ( Array.isArray( sections ) ? sections : [] ).filter(
			Boolean
		);
		const defaultIds = list.map( ( section ) => section.id );
		const fullIds = list
			.filter( ( section ) => 'full' === section.span )
			.map( ( section ) => section.id );
		const normalIds = defaultIds.filter(
			( id ) => ! fullIds.includes( id )
		);
		const normalizePrefs = ( input ) => {
			const source = input && 'object' === typeof input ? input : {};
			const columns = 1 === Number( source.columns ) ? 1 : 2;
			const collapsed = Array.isArray( source.collapsed )
				? source.collapsed.filter( ( id ) => defaultIds.includes( id ) )
				: [];
			const order = Array.isArray( source.order )
				? source.order.filter( ( id ) => defaultIds.includes( id ) )
				: [];
			const fullOrder = uniqueDeckIds(
				source.fullOrder ||
					order.filter( ( id ) => fullIds.includes( id ) ),
				fullIds
			).concat(
				fullIds.filter(
					( id ) =>
						! uniqueDeckIds(
							source.fullOrder || order,
							fullIds
						).includes( id )
				)
			);
			return {
				columns,
				collapsed,
				hidden:
					source.hidden && allowHide
						? source.hidden.filter(
								( id ) =>
									defaultIds.includes( id ) &&
									! list.find(
										( section ) =>
											section.id === id &&
											section.required
									)
						  )
						: [],
				columnOrder: normalizeDeckOrder(
					source.columnOrder,
					normalIds,
					columns,
					order
				),
				fullOrder,
				order: order.concat(
					defaultIds.filter( ( id ) => ! order.includes( id ) )
				),
				myLayout:
					source.myLayout && 'object' === typeof source.myLayout
						? source.myLayout
						: null,
			};
		};
		const defaultPrefs = normalizePrefs( {
			columns: defaultColumns,
			order: defaultIds,
		} );
		const preferenceState = useDeckPreferences( {
			screenId,
			preferencePath,
			preferenceGetPath,
			preferenceSavePath,
			normalize: normalizePrefs,
			defaults: defaultPrefs,
			loadError: __(
				'Could not load layout preferences.',
				'mds-admin-ui'
			),
			saveError: __(
				'Could not save layout preferences.',
				'mds-admin-ui'
			),
		} );
		const {
			prefs,
			prefsRef,
			loaded,
			persistenceError,
			persist,
			setCurrent,
		} = preferenceState;
		const deckRef = useRef( null );
		const [ nativeScreenOptions, setNativeScreenOptions ] =
			useState( null );
		const [ nativeColumnControl, setNativeColumnControl ] =
			useState( null );
		const [ isMobile, setIsMobile ] = useState( () =>
			'undefined' !== typeof window && window.matchMedia
				? window.matchMedia( '(max-width: 782px)' ).matches
				: false
		);

		useEffect( () => {
			if ( 'undefined' === typeof window || ! window.matchMedia ) {
				return undefined;
			}
			const query = window.matchMedia( '(max-width: 782px)' );
			const update = () => setIsMobile( query.matches );
			if ( query.addEventListener ) {
				query.addEventListener( 'change', update );
				return () => query.removeEventListener( 'change', update );
			}
			query.addListener( update );
			return () => query.removeListener( update );
		}, [] );

		useEffect( () => {
			const resolveTarget = () => {
				const target = document.getElementById( 'screen-options-wrap' );
				if ( target ) {
					setNativeScreenOptions( target );
					const controls = Array.from(
						target.querySelectorAll(
							'input[name="screen_columns"]'
						)
					);
					if ( controls.length ) {
						setNativeColumnControl( controls );
					}
					return true;
				}
				return false;
			};
			if ( resolveTarget() ) {
				return undefined;
			}
			const observer = new window.MutationObserver( () => {
				if ( resolveTarget() ) {
					observer.disconnect();
				}
			} );
			observer.observe( document.body, {
				childList: true,
				subtree: true,
			} );
			return () => observer.disconnect();
		}, [] );

		useEffect( () => {
			const updateColumns = ( persistChange, source = null ) => {
				const controls =
					nativeColumnControl ||
					Array.from(
						document.querySelectorAll(
							'input[name="screen_columns"]'
						)
					);
				const checked = controls.find( ( control ) => control.checked );
				const columns = source
					? 1 === Number( source.value )
						? 1
						: 2
					: checked && 1 === Number( checked.value )
					? 1
					: 2;
				const next = Object.assign( {}, prefsRef.current, { columns } );
				if ( persistChange ) {
					persist( next );
				} else {
					setCurrent( next );
				}
			};
			const onChange = ( event ) => {
				if (
					! event.target ||
					'screen_columns' !== event.target.getAttribute( 'name' )
				) {
					return;
				}
				updateColumns( true, event.target );
			};
			( nativeColumnControl || [] ).forEach( ( control ) => {
				control.checked =
					Number( control.value ) === prefsRef.current.columns;
			} );
			document.addEventListener( 'change', onChange );
			const checked = ( nativeColumnControl || [] ).find(
				( control ) => control.checked
			);
			if ( nativeColumnControl && ! checked ) {
				const fallback =
					nativeColumnControl.find(
						( control ) => 2 === Number( control.value )
					) || nativeColumnControl[ 0 ];
				if ( fallback ) {
					fallback.click();
				}
			}
			return () => document.removeEventListener( 'change', onChange );
		}, [
			loaded,
			nativeColumnControl,
			preferenceGetPath,
			preferenceSavePath,
			preferencePath,
			screenId,
		] );

		const ordered = prefs.order
			.map( ( id ) => list.find( ( section ) => section.id === id ) )
			.filter( Boolean );
		const sectionMap = new Map(
			list.map( ( section ) => [ section.id, section ] )
		);
		const displayColumns = prefs.columnOrder.map( ( ids ) =>
			ids.map( ( id ) => sectionMap.get( id ) ).filter( Boolean )
		);
		const fullSections = prefs.fullOrder
			.map( ( id ) => sectionMap.get( id ) )
			.filter( Boolean );
		const visibleFullSections = fullSections.filter(
			( section ) => ! prefs.hidden.includes( section.id )
		);

		const toggleCollapsed = ( id ) => {
			const collapsed = prefs.collapsed.includes( id )
				? prefs.collapsed.filter( ( value ) => value !== id )
				: prefs.collapsed.concat( [ id ] );
			persist(
				Object.assign( {}, prefs, { collapsed } ),
				__( 'Section layout updated.', 'mds-admin-ui' )
			);
		};
		const saveColumnOrder = ( columnOrder ) => {
			const order = prefs.fullOrder.concat(
				flattenDeckOrder( columnOrder )
			);
			persist(
				Object.assign( {}, prefs, { columnOrder, order } ),
				__( 'Section order saved.', 'mds-admin-ui' )
			);
		};
		const saveFullOrder = ( fullOrder ) => {
			const order = fullOrder.concat(
				flattenDeckOrder( prefs.columnOrder )
			);
			persist(
				Object.assign( {}, prefs, { fullOrder, order } ),
				__( 'Full-width section order saved.', 'mds-admin-ui' )
			);
		};
		const move = ( id, direction ) => {
			const nextColumns = prefs.columnOrder.map( ( ids ) => ids.slice() );
			let column = nextColumns.findIndex( ( ids ) => ids.includes( id ) );
			if ( column < 0 ) {
				return;
			}
			const index = nextColumns[ column ].indexOf( id );
			const target = index + direction;
			if ( target >= 0 && target < nextColumns[ column ].length ) {
				nextColumns[ column ].splice( index, 1 );
				nextColumns[ column ].splice( target, 0, id );
			} else {
				const targetColumn = column + direction;
				if ( targetColumn < 0 || targetColumn >= nextColumns.length ) {
					return;
				}
				nextColumns[ column ].splice( index, 1 );
				nextColumns[ targetColumn ][
					direction < 0 ? 'push' : 'unshift'
				]( id );
				column = targetColumn;
			}
			saveColumnOrder( nextColumns );
		};
		const moveFull = ( id, direction ) => {
			const fullOrder = prefs.fullOrder.slice();
			const index = fullOrder.indexOf( id );
			const target = index + direction;
			if ( index < 0 || target < 0 || target >= fullOrder.length ) {
				return;
			}
			fullOrder.splice( index, 1 );
			fullOrder.splice( target, 0, id );
			saveFullOrder( fullOrder );
		};
		useSortableDeck( {
			rootRef: deckRef,
			columnOrder: prefs.columnOrder,
			fullOrder: prefs.fullOrder,
			onColumnOrder: saveColumnOrder,
			onFullOrder: saveFullOrder,
			enabled: loaded && ! isMobile,
		} );

		const resetLayout = () => {
			persist( defaultPrefs, __( 'Layout reset.', 'mds-admin-ui' ) );
			if ( nativeColumnControl ) {
				const twoColumnControl = nativeColumnControl.find(
					( control ) => 2 === Number( control.value )
				);
				if ( twoColumnControl && ! twoColumnControl.checked ) {
					twoColumnControl.click();
				}
			}
		};
		const saveMyLayout = () =>
			persist(
				Object.assign( {}, prefs, {
					myLayout: deckLayoutSnapshot( prefs ),
				} ),
				__( 'My layout saved.', 'mds-admin-ui' )
			);
		const restoreMyLayout = () =>
			prefs.myLayout &&
			persist(
				Object.assign( {}, prefs, prefs.myLayout ),
				__( 'My layout restored.', 'mds-admin-ui' )
			);
		const balanceLayout = () =>
			persist(
				Object.assign( {}, prefs, {
					columnOrder: balanceDeckColumns(
						list,
						prefs.columns,
						prefs.hidden
					),
				} ),
				__( 'Dashboard layout balanced.', 'mds-admin-ui' )
			);

		const layoutPanel = el(
			'div',
			{ className: 'mds-ui-settings-layout-tray' },
			persistenceError &&
				el( SettingsNotice, { status: 'error' }, persistenceError ),
			allowHide &&
				el(
					'fieldset',
					{ className: 'metabox-prefs' },
					el(
						'legend',
						null,
						__( 'Screen elements', 'mds-admin-ui' )
					),
					el(
						'div',
						{ className: 'mds-ui-dashboard-screen-elements' },
						ordered.map( ( section ) =>
							el(
								'label',
								{ key: section.id },
								el( 'input', {
									type: 'checkbox',
									checked: ! prefs.hidden.includes(
										section.id
									),
									disabled: !! section.required,
									onChange: ( event ) =>
										persist(
											Object.assign( {}, prefs, {
												hidden: event.target.checked
													? prefs.hidden.filter(
															( id ) =>
																id !==
																section.id
													  )
													: prefs.hidden.concat( [
															section.id,
													  ] ),
											} )
										),
								} ),
								section.title
							)
						)
					)
				),
			! nativeColumnControl &&
				el(
					'fieldset',
					null,
					el( 'legend', null, __( 'Layout', 'mds-admin-ui' ) ),
					[ 1, 2 ].map( ( value ) =>
						el(
							'label',
							{
								key: value,
								className: 'mds-ui-settings-layout-option',
							},
							el( 'input', {
								type: 'radio',
								name: 'mds-settings-layout-' + screenId,
								checked: prefs.columns === value,
								onChange: () =>
									persist(
										Object.assign( {}, prefs, {
											columns: value,
										} )
									),
							} ),
							value === 1
								? __( 'One Column', 'mds-admin-ui' )
								: __( 'Two Columns', 'mds-admin-ui' )
						)
					)
				),
			el(
				'div',
				{ className: 'mds-ui-settings-layout-actions' },
				el(
					'button',
					{
						type: 'button',
						className: 'button',
						onClick: balanceLayout,
					},
					__( 'Balance Layout', 'mds-admin-ui' )
				),
				el(
					'button',
					{
						type: 'button',
						className: 'button',
						onClick: saveMyLayout,
					},
					__( 'Save My Layout', 'mds-admin-ui' )
				),
				prefs.myLayout &&
					el(
						'button',
						{
							type: 'button',
							className: 'button',
							onClick: restoreMyLayout,
						},
						__( 'Restore My Layout', 'mds-admin-ui' )
					),
				layoutAssistant &&
					layoutAssistant.enabled &&
					el(
						'button',
						{
							type: 'button',
							className: 'button mds-ui-ai-btn',
							disabled: !! layoutAssistant.busy,
							onClick: () =>
								layoutAssistant.onSuggest &&
								layoutAssistant.onSuggest( {
									screenId,
									columns: prefs.columns,
									sections: list.map( ( section ) => ( {
										id: section.id,
										label: section.title,
										span: section.span || 'normal',
										required: !! section.required,
										priority: Number(
											section.priority || 0
										),
										frequency:
											section.frequency || 'normal',
										estimatedHeight: Number(
											section.estimatedHeight || 1
										),
									} ) ),
									layout: deckLayoutSnapshot( prefs ),
									apply: ( next ) =>
										persist(
											Object.assign( {}, prefs, next ),
											__(
												'Suggested layout applied.',
												'mds-admin-ui'
											)
										),
								} ),
						},
						el( AiIcon, { size: 14 } ),
						layoutAssistant.busy
							? __( 'Suggesting…', 'mds-admin-ui' )
							: __( 'Suggest with AI', 'mds-admin-ui' )
					),
				el(
					'button',
					{
						type: 'button',
						className: 'button',
						onClick: resetLayout,
					},
					__( 'Reset Layout', 'mds-admin-ui' )
				)
			)
		);

		return el(
			'div',
			{ className: 'mds-ui-settings-deck', ref: deckRef },
			nativeScreenOptions && createPortal
				? createPortal( layoutPanel, nativeScreenOptions )
				: ! nativeScreenOptions &&
						el(
							ScreenMetaTray,
							{
								id:
									'screen-options-' +
									( screenId || 'settings' ),
								label: __( 'Screen Options', 'mds-admin-ui' ),
								priority: 90,
								linkWrapId: 'screen-options-link-wrap-settings',
								panelId: 'screen-options-wrap-settings',
								buttonClassName: 'mds-ui-screen-options-btn',
								panelClassName: 'mds-ui-wp-screen-options',
								panelAriaLabel: __(
									'Screen Options',
									'mds-admin-ui'
								),
							},
							layoutPanel
						),
			el(
				'div',
				{
					className:
						'mds-ui-settings-deck-grid cols-' + prefs.columns,
					'aria-busy': loaded ? 'false' : 'true',
				},
				fullSections.length > 0 &&
					el(
						'div',
						{
							className:
								'mds-ui-deck-full-row mds-ui-deck-column',
							'data-deck-group': 'full',
						},
						visibleFullSections.map( ( section ) =>
							el(
								DeckSectionCard,
								{
									key: section.id,
									id: section.id,
									icon: section.icon || 'backstage',
									title: section.title,
									subtitle: section.subtitle,
									tone: section.tone,
									span: section.span,
									collapsed: prefs.collapsed.includes(
										section.id
									),
									draggable: ! isMobile,
									canMoveUp:
										prefs.fullOrder.indexOf( section.id ) >
										0,
									canMoveDown:
										prefs.fullOrder.indexOf( section.id ) <
										prefs.fullOrder.length - 1,
									position:
										prefs.fullOrder.indexOf( section.id ) +
										1,
									total: prefs.fullOrder.length,
									onToggle: () =>
										toggleCollapsed( section.id ),
									onMoveUp: () => moveFull( section.id, -1 ),
									onMoveDown: () => moveFull( section.id, 1 ),
								},
								typeof section.render === 'function'
									? section.render()
									: section.children
							)
						)
					),
				displayColumns.map( ( columnSections, columnIndex ) =>
					el(
						'div',
						{
							key: 'column-' + columnIndex,
							className: 'mds-ui-deck-column',
							'data-deck-group': 'normal',
							'data-column': columnIndex,
						},
						columnSections
							.filter(
								( section ) =>
									! prefs.hidden.includes( section.id )
							)
							.map( ( section ) =>
								el(
									DeckSectionCard,
									{
										key: section.id,
										id: section.id,
										icon: section.icon || 'backstage',
										title: section.title,
										subtitle: section.subtitle,
										tone: section.tone,
										span: section.span,
										collapsed: prefs.collapsed.includes(
											section.id
										),
										draggable: ! isMobile,
										canMoveUp:
											0 !== columnIndex ||
											prefs.columnOrder[
												columnIndex
											].indexOf( section.id ) > 0,
										canMoveDown:
											columnIndex !==
												displayColumns.length - 1 ||
											prefs.columnOrder[
												columnIndex
											].indexOf( section.id ) <
												prefs.columnOrder[ columnIndex ]
													.length -
													1,
										position:
											flattenDeckOrder(
												prefs.columnOrder
											).indexOf( section.id ) + 1,
										total: normalIds.length,
										onToggle: () =>
											toggleCollapsed( section.id ),
										onMoveUp: () => move( section.id, -1 ),
										onMoveDown: () => move( section.id, 1 ),
									},
									typeof section.render === 'function'
										? section.render()
										: section.children
								)
							)
					)
				)
			),
			children
		);
	}

	/**
	 * Dashboard preset of the shared MDS Deck visual system.
	 * Hosts provide neutral section definitions; the deck owns responsive layout,
	 * collapse, visibility, ordering, Screen Options, and per-user preferences.
	 * @param {Object} root0
	 * @param {*}      root0.screenId
	 * @param {*}      root0.sections
	 * @param {*}      root0.columns
	 * @param {*}      root0.maxColumns
	 * @param {*}      root0.storageKey
	 * @param {*}      root0.preferencePath
	 * @param {*}      root0.preferenceGetPath
	 * @param {*}      root0.preferenceSavePath
	 * @param {*}      root0.allowHide
	 * @param {*}      root0.layoutAssistant
	 * @param {*}      root0.children
	 */
	function DashboardDeck( {
		screenId,
		sections = [],
		columns: defaultColumns = 2,
		maxColumns = 4,
		storageKey = '',
		preferencePath = '',
		preferenceGetPath = '',
		preferenceSavePath = '',
		allowHide = true,
		layoutAssistant = null,
		children = null,
	} ) {
		const list = ( Array.isArray( sections ) ? sections : [] ).filter(
			( section ) => section && section.id
		);
		const defaultIds = list.map( ( section ) => section.id );
		const fullIds = list
			.filter( ( section ) => 'full' === section.span )
			.map( ( section ) => section.id );
		const normalIds = defaultIds.filter(
			( id ) => ! fullIds.includes( id )
		);
		const max = Math.min( 4, Math.max( 1, Number( maxColumns ) || 4 ) );
		const localKey =
			'mds_dashboard_deck_' + ( storageKey || screenId || 'default' );
		const normalize = ( input ) => {
			const source = input && 'object' === typeof input ? input : {};
			const columnCount = Math.max(
				1,
				Math.min(
					max,
					Number( source.columns ) || Number( defaultColumns ) || 2
				)
			);
			const collapsed = Array.isArray( source.collapsed )
				? source.collapsed.filter( ( id ) => defaultIds.includes( id ) )
				: [];
			const hidden =
				allowHide && Array.isArray( source.hidden )
					? source.hidden.filter(
							( id ) =>
								defaultIds.includes( id ) &&
								! list.find(
									( section ) =>
										section.id === id && section.required
								)
					  )
					: [];
			const order = Array.isArray( source.order )
				? source.order.filter( ( id ) => defaultIds.includes( id ) )
				: [];
			const existingFull =
				source.fullOrder ||
				order.filter( ( id ) => fullIds.includes( id ) );
			const fullOrder = uniqueDeckIds( existingFull, fullIds ).concat(
				fullIds.filter(
					( id ) =>
						! uniqueDeckIds( existingFull, fullIds ).includes( id )
				)
			);
			return {
				columns: columnCount,
				collapsed,
				hidden,
				columnOrder: normalizeDeckOrder(
					source.columnOrder,
					normalIds,
					columnCount,
					order
				),
				fullOrder,
				order: order.concat(
					defaultIds.filter( ( id ) => ! order.includes( id ) )
				),
				myLayout:
					source.myLayout && 'object' === typeof source.myLayout
						? source.myLayout
						: null,
			};
		};
		const defaults = normalize( {
			columns: defaultColumns,
			order: defaultIds,
		} );
		const preferenceState = useDeckPreferences( {
			screenId,
			storageKey: localKey,
			preferencePath,
			preferenceGetPath,
			preferenceSavePath,
			normalize,
			defaults,
			loadError: __( 'Could not load dashboard layout.', 'mds-admin-ui' ),
			saveError: __( 'Could not save dashboard layout.', 'mds-admin-ui' ),
		} );
		const { prefs, loaded, persistenceError, persist } = preferenceState;
		const [ nativeScreenOptions, setNativeScreenOptions ] =
			useState( null );
		const deckRef = useRef( null );
		const [ isMobile, setIsMobile ] = useState( () =>
			'undefined' !== typeof window && window.matchMedia
				? window.matchMedia( '(max-width: 782px)' ).matches
				: false
		);

		useEffect( () => {
			if ( 'undefined' === typeof window || ! window.matchMedia ) {
				return undefined;
			}
			const query = window.matchMedia( '(max-width: 782px)' );
			const update = () => setIsMobile( query.matches );
			if ( query.addEventListener ) {
				query.addEventListener( 'change', update );
				return () => query.removeEventListener( 'change', update );
			}
			query.addListener( update );
			return () => query.removeListener( update );
		}, [] );

		useEffect( () => {
			const target = document.getElementById( 'screen-options-wrap' );
			if ( target ) {
				setNativeScreenOptions( target );
				return undefined;
			}
			const observer = new window.MutationObserver( () => {
				const nextTarget = document.getElementById(
					'screen-options-wrap'
				);
				if ( nextTarget ) {
					setNativeScreenOptions( nextTarget );
					observer.disconnect();
				}
			} );
			observer.observe( document.body, {
				childList: true,
				subtree: true,
			} );
			return () => observer.disconnect();
		}, [] );

		const ordered = prefs.order
			.map( ( id ) => list.find( ( section ) => section.id === id ) )
			.filter( Boolean );
		const sectionMap = new Map(
			list.map( ( section ) => [ section.id, section ] )
		);
		const displayColumns = prefs.columnOrder.map( ( ids ) =>
			ids
				.filter( ( id ) => ! prefs.hidden.includes( id ) )
				.map( ( id ) => sectionMap.get( id ) )
				.filter( Boolean )
		);
		const fullSections = prefs.fullOrder
			.filter( ( id ) => ! prefs.hidden.includes( id ) )
			.map( ( id ) => sectionMap.get( id ) )
			.filter( Boolean );
		const saveColumnOrder = ( columnOrder ) => {
			const completeColumns = restoreDeckColumns(
				columnOrder,
				prefs.columnOrder,
				prefs.hidden
			);
			const order = prefs.fullOrder.concat(
				flattenDeckOrder( completeColumns )
			);
			persist(
				Object.assign( {}, prefs, {
					columnOrder: completeColumns,
					order,
				} ),
				__( 'Dashboard card order saved.', 'mds-admin-ui' )
			);
		};
		const saveFullOrder = ( fullOrder ) => {
			const completeFullOrder = fullOrder.concat(
				prefs.fullOrder.filter(
					( id ) =>
						prefs.hidden.includes( id ) &&
						! fullOrder.includes( id )
				)
			);
			const order = completeFullOrder.concat(
				flattenDeckOrder( prefs.columnOrder )
			);
			persist(
				Object.assign( {}, prefs, {
					fullOrder: completeFullOrder,
					order,
				} ),
				__( 'Full-width dashboard order saved.', 'mds-admin-ui' )
			);
		};
		const move = ( id, direction ) => {
			const nextColumns = prefs.columnOrder.map( ( ids ) => ids.slice() );
			const column = nextColumns.findIndex( ( ids ) =>
				ids.includes( id )
			);
			if ( column < 0 ) {
				return;
			}
			const index = nextColumns[ column ].indexOf( id );
			const target = index + direction;
			if ( target >= 0 && target < nextColumns[ column ].length ) {
				nextColumns[ column ].splice( index, 1 );
				nextColumns[ column ].splice( target, 0, id );
			} else {
				const targetColumn = column + direction;
				if ( targetColumn < 0 || targetColumn >= nextColumns.length ) {
					return;
				}
				nextColumns[ column ].splice( index, 1 );
				nextColumns[ targetColumn ][
					direction < 0 ? 'push' : 'unshift'
				]( id );
			}
			saveColumnOrder( nextColumns );
		};
		const moveFull = ( id, direction ) => {
			const fullOrder = prefs.fullOrder.slice();
			const index = fullOrder.indexOf( id );
			const target = index + direction;
			if ( index < 0 || target < 0 || target >= fullOrder.length ) {
				return;
			}
			fullOrder.splice( index, 1 );
			fullOrder.splice( target, 0, id );
			saveFullOrder( fullOrder );
		};
		useSortableDeck( {
			rootRef: deckRef,
			columnOrder: prefs.columnOrder,
			fullOrder: prefs.fullOrder,
			onColumnOrder: saveColumnOrder,
			onFullOrder: saveFullOrder,
			enabled: loaded && ! isMobile,
		} );

		const tray = el(
			'div',
			{ className: 'mds-ui-dashboard-layout-tray' },
			persistenceError &&
				el( SettingsNotice, { status: 'error' }, persistenceError ),
			allowHide &&
				el(
					'fieldset',
					{ className: 'metabox-prefs' },
					el(
						'legend',
						null,
						__( 'Screen elements', 'mds-admin-ui' )
					),
					el(
						'div',
						{ className: 'mds-ui-dashboard-screen-elements' },
						ordered.map( ( section ) =>
							el(
								'label',
								{ key: section.id },
								el( 'input', {
									type: 'checkbox',
									checked: ! prefs.hidden.includes(
										section.id
									),
									disabled: !! section.required,
									onChange: ( event ) => {
										const hidden = event.target.checked
											? prefs.hidden.filter(
													( id ) => id !== section.id
											  )
											: prefs.hidden.concat( [
													section.id,
											  ] );
										persist(
											Object.assign( {}, prefs, {
												hidden,
											} )
										);
									},
								} ),
								section.title
							)
						)
					)
				),
			el(
				'fieldset',
				{ className: 'columns-prefs' },
				el( 'legend', null, __( 'Layout', 'mds-admin-ui' ) ),
				el(
					'div',
					{ className: 'mds-ui-dashboard-column-options' },
					Array.from(
						{ length: max },
						( value, index ) => index + 1
					).map( ( value ) =>
						el(
							'label',
							{ key: value },
							el( 'input', {
								type: 'radio',
								name:
									'mds-dashboard-columns-' +
									( screenId || 'default' ),
								checked: prefs.columns === value,
								onChange: () =>
									persist(
										Object.assign( {}, prefs, {
											columns: value,
										} )
									),
							} ),
							' ' + value
						)
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button button-small',
							onClick: () =>
								persist(
									Object.assign( {}, prefs, {
										columnOrder: balanceDeckColumns(
											list,
											prefs.columns,
											prefs.hidden
										),
									} ),
									__(
										'Dashboard layout balanced.',
										'mds-admin-ui'
									)
								),
						},
						__( 'Balance Layout', 'mds-admin-ui' )
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button button-small',
							onClick: () =>
								persist(
									Object.assign( {}, prefs, {
										myLayout: deckLayoutSnapshot( prefs ),
									} ),
									__( 'My layout saved.', 'mds-admin-ui' )
								),
						},
						__( 'Save My Layout', 'mds-admin-ui' )
					),
					prefs.myLayout &&
						el(
							'button',
							{
								type: 'button',
								className: 'button button-small',
								onClick: () =>
									persist(
										Object.assign(
											{},
											prefs,
											prefs.myLayout
										),
										__(
											'My layout restored.',
											'mds-admin-ui'
										)
									),
							},
							__( 'Restore My Layout', 'mds-admin-ui' )
						),
					layoutAssistant &&
						layoutAssistant.enabled &&
						el(
							'button',
							{
								type: 'button',
								className: 'button button-small mds-ui-ai-btn',
								disabled: !! layoutAssistant.busy,
								onClick: () =>
									layoutAssistant.onSuggest &&
									layoutAssistant.onSuggest( {
										screenId,
										columns: prefs.columns,
										sections: list.map( ( section ) => ( {
											id: section.id,
											label: section.title,
											span: section.span || 'normal',
											required: !! section.required,
											priority: Number(
												section.priority || 0
											),
											frequency:
												section.frequency || 'normal',
											estimatedHeight: Number(
												section.estimatedHeight || 1
											),
										} ) ),
										layout: deckLayoutSnapshot( prefs ),
										apply: ( next ) =>
											persist(
												Object.assign(
													{},
													prefs,
													next
												),
												__(
													'Suggested layout applied.',
													'mds-admin-ui'
												)
											),
									} ),
							},
							el( AiIcon, { size: 13 } ),
							layoutAssistant.busy
								? __( 'Suggesting…', 'mds-admin-ui' )
								: __( 'Suggest with AI', 'mds-admin-ui' )
						),
					el(
						'button',
						{
							type: 'button',
							className: 'button-link',
							onClick: () =>
								persist(
									defaults,
									__(
										'Dashboard layout reset.',
										'mds-admin-ui'
									)
								),
						},
						__( 'Reset Layout', 'mds-admin-ui' )
					)
				)
			)
		);

		return el(
			'div',
			{ className: 'mds-ui-dashboard-deck', ref: deckRef },
			nativeScreenOptions && createPortal
				? createPortal( tray, nativeScreenOptions )
				: ! nativeScreenOptions &&
						el(
							ScreenMetaTray,
							{
								id:
									'dashboard-screen-options-' +
									( screenId || 'default' ),
								label: __( 'Screen Options', 'mds-admin-ui' ),
								priority: 90,
								linkWrapId:
									'screen-options-link-wrap-dashboard',
								panelId: 'screen-options-wrap-dashboard',
								buttonClassName: 'mds-ui-screen-options-btn',
								panelClassName: 'mds-ui-wp-screen-options',
								panelAriaLabel: __(
									'Screen Options',
									'mds-admin-ui'
								),
							},
							tray
						),
			el(
				'div',
				{
					className:
						'mds-ui-dashboard-deck-grid cols-' + prefs.columns,
					'aria-busy': loaded ? 'false' : 'true',
				},
				fullSections.length > 0 &&
					el(
						'div',
						{
							className:
								'mds-ui-deck-full-row mds-ui-deck-column',
							'data-deck-group': 'full',
						},
						fullSections.map( ( section ) =>
							el(
								DeckSectionCard,
								{
									key: section.id,
									id: section.id,
									icon: section.icon || 'dashboard',
									title: section.title,
									subtitle: section.subtitle,
									tone: section.tone,
									span: section.span,
									collapsed: prefs.collapsed.includes(
										section.id
									),
									draggable: ! isMobile,
									canMoveUp:
										prefs.fullOrder.indexOf( section.id ) >
										0,
									canMoveDown:
										prefs.fullOrder.indexOf( section.id ) <
										prefs.fullOrder.length - 1,
									position:
										prefs.fullOrder.indexOf( section.id ) +
										1,
									total: prefs.fullOrder.length,
									onToggle: () => {
										const collapsed =
											prefs.collapsed.includes(
												section.id
											)
												? prefs.collapsed.filter(
														( id ) =>
															id !== section.id
												  )
												: prefs.collapsed.concat( [
														section.id,
												  ] );
										persist(
											Object.assign( {}, prefs, {
												collapsed,
											} )
										);
									},
									onMoveUp: () => moveFull( section.id, -1 ),
									onMoveDown: () => moveFull( section.id, 1 ),
								},
								typeof section.render === 'function'
									? section.render()
									: section.children
							)
						)
					),
				displayColumns.map( ( columnSections, columnIndex ) =>
					el(
						'div',
						{
							key: 'column-' + columnIndex,
							className: 'mds-ui-deck-column',
							'data-deck-group': 'normal',
							'data-column': columnIndex,
						},
						columnSections.map( ( section ) =>
							el(
								DeckSectionCard,
								{
									key: section.id,
									id: section.id,
									icon: section.icon || 'dashboard',
									title: section.title,
									subtitle: section.subtitle,
									tone: section.tone,
									span: section.span,
									collapsed: prefs.collapsed.includes(
										section.id
									),
									draggable: ! isMobile,
									canMoveUp:
										0 !== columnIndex ||
										prefs.columnOrder[
											columnIndex
										].indexOf( section.id ) > 0,
									canMoveDown:
										columnIndex !==
											displayColumns.length - 1 ||
										prefs.columnOrder[
											columnIndex
										].indexOf( section.id ) <
											prefs.columnOrder[ columnIndex ]
												.length -
												1,
									position:
										flattenDeckOrder(
											prefs.columnOrder
										).indexOf( section.id ) + 1,
									total: normalIds.length,
									onToggle: () => {
										const collapsed =
											prefs.collapsed.includes(
												section.id
											)
												? prefs.collapsed.filter(
														( id ) =>
															id !== section.id
												  )
												: prefs.collapsed.concat( [
														section.id,
												  ] );
										persist(
											Object.assign( {}, prefs, {
												collapsed,
											} )
										);
									},
									onMoveUp: () => move( section.id, -1 ),
									onMoveDown: () => move( section.id, 1 ),
								},
								typeof section.render === 'function'
									? section.render()
									: section.children
							)
						)
					)
				)
			),
			children
		);
	}

	function DashboardNoticeCenter( {
		core = '',
		screen = '',
		notices = [],
		onDismiss,
	} ) {
		const [ expanded, setExpanded ] = useState( false );
		const [ , setVersion ] = useState( 0 );
		useEffect(
			() =>
				core && window.MdsExtensionRegistry
					? window.MdsExtensionRegistry.subscribeDashboardNotices(
							core,
							screen,
							() => setVersion( ( value ) => value + 1 )
					  )
					: undefined,
			[ core, screen ]
		);
		const registered =
			core && window.MdsExtensionRegistry
				? window.MdsExtensionRegistry.getDashboardNotices(
						core,
						screen
				  )
				: [];
		const list = ( Array.isArray( notices ) ? notices : [] )
			.concat( registered )
			.filter( Boolean );
		const priority = { error: 4, warning: 3, info: 2, success: 1 };
		const sorted = list
			.slice()
			.sort(
				( a, b ) =>
					( priority[ b.status ] || 0 ) -
					( priority[ a.status ] || 0 )
			);
		const visible = expanded ? sorted : sorted.slice( 0, 1 );
		if ( ! visible.length ) {
			return null;
		}
		return el(
			'section',
			{
				className: 'mds-ui-dashboard-notice-center',
				'aria-label': __( 'Dashboard notifications', 'mds-admin-ui' ),
			},
			visible.map( ( notice, index ) => {
				const status = [ 'error', 'warning', 'success' ].includes(
					notice.status
				)
					? notice.status
					: 'info';
				return el(
					'div',
					{
						key: notice.id || index,
						className: 'mds-ui-dashboard-notice is-' + status,
						role: 'error' === status ? 'alert' : 'status',
					},
					el(
						'span',
						{
							className: 'mds-ui-dashboard-notice-status',
							'aria-hidden': 'true',
						},
						'error' === status
							? '!'
							: 'warning' === status
							? '!'
							: 'success' === status
							? '✓'
							: 'i'
					),
					el(
						'div',
						{ className: 'mds-ui-dashboard-notice-copy' },
						notice.title && el( 'strong', null, notice.title ),
						( notice.message || notice.children ) &&
							el(
								'span',
								null,
								notice.message || notice.children
							)
					),
					notice.action &&
						notice.action.url &&
						el(
							'a',
							{
								className: 'button button-small',
								href: notice.action.url,
							},
							notice.action.label ||
								__( 'Review', 'mds-admin-ui' )
						),
					notice.action &&
						'function' === typeof notice.action.onClick &&
						el(
							'button',
							{
								type: 'button',
								className: 'button button-small',
								onClick: notice.action.onClick,
							},
							notice.action.label ||
								__( 'Review', 'mds-admin-ui' )
						),
					false !== notice.dismissible &&
						onDismiss &&
						el(
							'button',
							{
								type: 'button',
								className: 'mds-ui-dashboard-notice-dismiss',
								'aria-label': __(
									'Dismiss notification',
									'mds-admin-ui'
								),
								onClick: () => onDismiss( notice ),
							},
							'×'
						)
				);
			} ),
			sorted.length > 1 &&
				el(
					'button',
					{
						type: 'button',
						className: 'button-link mds-ui-dashboard-notice-toggle',
						'aria-expanded': expanded ? 'true' : 'false',
						onClick: () => setExpanded( ! expanded ),
					},
					expanded
						? __( 'Show fewer notifications', 'mds-admin-ui' )
						: __( 'View all notifications', 'mds-admin-ui' ) +
								' (' +
								sorted.length +
								')'
				)
		);
	}

	/**
	 * Shared dashboard content frame.
	 *
	 * Hosts provide notifications, semantic KPIs, and dashboard-specific
	 * movable-card content while the SDK owns ordering and contained spacing.
	 * @param {Object} root0
	 * @param {*}      root0.notices
	 * @param {*}      root0.noticeCore
	 * @param {*}      root0.noticeScreen
	 * @param {*}      root0.onNoticeDismiss
	 * @param {*}      root0.kpis
	 * @param {*}      root0.kpiClassName
	 * @param {*}      root0.children
	 * @param {*}      root0.className
	 */
	function DashboardFrame( {
		notices = [],
		noticeCore = '',
		noticeScreen = '',
		onNoticeDismiss,
		kpis = [],
		kpiClassName = '',
		children,
		className = '',
	} ) {
		return el(
			'section',
			{
				className:
					'mds-ui-dashboard-frame' +
					( className ? ' ' + className : '' ),
			},
			el( DashboardNoticeCenter, {
				core: noticeCore,
				screen: noticeScreen,
				notices,
				onDismiss: onNoticeDismiss,
			} ),
			Array.isArray( kpis ) &&
				kpis.length > 0 &&
				el( KpiGrid, { items: kpis, className: kpiClassName } ),
			children
		);
	}

	function normalizeKpiTone( tone ) {
		const value = String( tone || 'default' ).toLowerCase();
		if ( [ 'success', 'ok', 'active' ].includes( value ) ) {
			return 'success';
		}
		if ( [ 'warn', 'warning' ].includes( value ) ) {
			return 'warn';
		}
		if ( [ 'error', 'critical' ].includes( value ) ) {
			return 'error';
		}
		return 'default';
	}

	/**
	 * Shared semantic KPI card. Hosts control the content and state.
	 *
	 * Supported tones: default, success, warn, error.
	 * @param {Object} root0
	 * @param {*}      root0.id
	 * @param {*}      root0.label
	 * @param {*}      root0.value
	 * @param {*}      root0.sub
	 * @param {*}      root0.tone
	 * @param {*}      root0.status
	 * @param {*}      root0.className
	 * @param {*}      root0.onClick
	 */
	function KpiCard( {
		id,
		label,
		value,
		sub,
		tone = 'default',
		status,
		className = '',
		onClick,
	} ) {
		const resolvedTone = normalizeKpiTone( tone || status );
		const CardTag = onClick ? 'button' : 'div';
		return el(
			CardTag,
			{
				key: id,
				type: onClick ? 'button' : undefined,
				className:
					'mds-ui-kpi is-' +
					resolvedTone +
					( className ? ' ' + className : '' ) +
					( onClick ? ' is-interactive' : '' ),
				onClick,
			},
			el( 'span', { className: 'mds-ui-kpi-label' }, label ),
			el( 'strong', { className: 'mds-ui-kpi-value' }, value ),
			sub && el( 'span', { className: 'mds-ui-kpi-sub' }, sub )
		);
	}

	function KpiGrid( { items, className = '' } ) {
		return el(
			'div',
			{
				className:
					'mds-ui-kpi-grid' + ( className ? ' ' + className : '' ),
			},
			( items || [] ).map( ( k, idx ) =>
				el(
					KpiCard,
					Object.assign( {}, k, {
						key: k.id || idx,
						id: k.id || idx,
					} )
				)
			)
		);
	}

	function LockedBanner( { tier, label, message, ctaLabel, onCta } ) {
		return el(
			'div',
			{ className: 'mds-ui-locked-banner' },
			el(
				'span',
				null,
				tier && el( TierBadge, { tier, alwaysShow: true } ),
				tier && ' ',
				label && el( 'strong', null, label ),
				label && ' — ',
				message ||
					__(
						'Additional extension required to enable this feature.',
						'mds-admin-ui'
					)
			),
			onCta &&
				el(
					'button',
					{
						type: 'button',
						className: 'button button-small button-primary',
						onClick: onCta,
					},
					ctaLabel || __( 'Configure', 'mds-admin-ui' )
				)
		);
	}

	/* ==========================================================================
	   Unified WordPress #screen-meta / #screen-meta-links Tray Coordinator (v2.9.0)
	   ========================================================================== */
	const screenMetaTrays = ( () => {
		let activeId = null;
		let hosts = null;
		let bridgeBound = false;
		let escapeBound = false;
		let activeContext = {
			context: '',
			label: '',
			activeTab: '',
			title: '',
		};
		let imperativeTrays = [];
		let imperativeHostMounted = false;
		const listeners = new Set();
		const imperativeListeners = new Set();
		const toggleRefs = new Map();
		const mountedIds = new Set();

		function notify() {
			listeners.forEach( ( fn ) => {
				try {
					fn( activeId );
				} catch ( e ) {
					/* noop */
				}
			} );
		}

		function notifyImperative() {
			imperativeListeners.forEach( ( fn ) => {
				try {
					fn( imperativeTrays.slice() );
				} catch ( e ) {
					/* noop */
				}
			} );
		}

		function restoreSiblingVisibility() {
			const links = document.getElementById( 'screen-meta-links' );
			if ( ! links ) {
				return;
			}
			links
				.querySelectorAll( '.screen-meta-toggle' )
				.forEach( ( node ) => {
					if ( node.style && node.style.visibility === 'hidden' ) {
						node.style.visibility = '';
					}
				} );
		}

		function closeNativeHelp() {
			const helpWrap = document.getElementById( 'contextual-help-wrap' );
			const helpLink = document.getElementById( 'contextual-help-link' );
			if ( helpWrap ) {
				helpWrap.style.display = 'none';
				helpWrap.classList.add( 'hidden' );
			}
			if ( helpLink ) {
				helpLink.classList.remove( 'screen-meta-active' );
				helpLink.setAttribute( 'aria-expanded', 'false' );
			}
			restoreSiblingVisibility();
		}

		function isNativeHelpVisible() {
			const helpWrap = document.getElementById( 'contextual-help-wrap' );
			if ( ! helpWrap ) {
				return false;
			}
			return (
				! helpWrap.classList.contains( 'hidden' ) &&
				helpWrap.style.display !== 'none'
			);
		}

		function syncMetaDisplay() {
			const meta = document.getElementById( 'screen-meta' );
			if ( ! meta ) {
				return;
			}
			if ( activeId && activeId !== 'wp-help' ) {
				meta.style.display = 'block';
			} else if ( ! activeId && ! isNativeHelpVisible() ) {
				meta.style.display = '';
			}
		}

		function bindWpBridge() {
			if ( bridgeBound || typeof document === 'undefined' ) {
				return;
			}
			bridgeBound = true;

			// Capture click on native WordPress #contextual-help-link so any open MDS tray unmounts cleanly first.
			document.addEventListener(
				'click',
				( e ) => {
					const target =
						e.target && e.target.closest
							? e.target.closest( '#contextual-help-link' )
							: null;
					if ( ! target ) {
						return;
					}
					if ( activeId && activeId !== 'wp-help' ) {
						activeId = 'wp-help';
						notify();
					}
					window.setTimeout( restoreSiblingVisibility, 0 );
				},
				true
			);

			// Listen to WP Core common.js jQuery events for native Help open/close.
			if ( window.jQuery ) {
				window.jQuery( document ).on( 'screen:options:open', () => {
					const helpLink = document.getElementById(
						'contextual-help-link'
					);
					const helpWrap = document.getElementById(
						'contextual-help-wrap'
					);
					const helpOpening =
						( helpLink &&
							helpLink.classList.contains(
								'screen-meta-active'
							) ) ||
						( helpWrap &&
							! helpWrap.classList.contains( 'hidden' ) ) ||
						activeId === 'wp-help';
					if ( helpOpening ) {
						activeId = 'wp-help';
						notify();
					}
					restoreSiblingVisibility();
					window.setTimeout( restoreSiblingVisibility, 50 );
				} );
				window.jQuery( document ).on( 'screen:options:close', () => {
					if ( activeId === 'wp-help' ) {
						activeId = null;
						notify();
					}
					restoreSiblingVisibility();
				} );
			}
		}

		function bindEscapeKey() {
			if ( escapeBound || typeof document === 'undefined' ) {
				return;
			}
			escapeBound = true;
			document.addEventListener( 'keydown', ( e ) => {
				if ( e.key !== 'Escape' || ! activeId ) {
					return;
				}
				const closingId = activeId;
				if ( closingId === 'wp-help' ) {
					closeNativeHelp();
					activeId = null;
					syncMetaDisplay();
					notify();
					const helpLink = document.getElementById(
						'contextual-help-link'
					);
					if ( helpLink && typeof helpLink.focus === 'function' ) {
						helpLink.focus();
					}
					return;
				}
				close( closingId );
				const btn = toggleRefs.get( closingId );
				if ( btn && typeof btn.focus === 'function' ) {
					btn.focus();
				}
			} );
		}

		function ensureHosts() {
			if ( typeof document === 'undefined' ) {
				return null;
			}
			const wpbodyContent = document.getElementById( 'wpbody-content' );
			if ( ! wpbodyContent ) {
				return null;
			}

			let screenMeta = document.getElementById( 'screen-meta' );
			let screenMetaLinks =
				document.getElementById( 'screen-meta-links' );

			if ( ! screenMeta ) {
				screenMeta = document.createElement( 'div' );
				screenMeta.id = 'screen-meta';
				screenMeta.className = 'metabox-prefs';
				screenMeta.setAttribute( 'data-mds-screen-meta', '1' );
				wpbodyContent.insertBefore(
					screenMeta,
					wpbodyContent.firstChild
				);
			}

			if ( ! screenMetaLinks ) {
				screenMetaLinks = document.createElement( 'div' );
				screenMetaLinks.id = 'screen-meta-links';
				screenMetaLinks.setAttribute( 'data-mds-screen-meta', '1' );
				screenMeta.parentNode.insertBefore(
					screenMetaLinks,
					screenMeta.nextSibling
				);
			}

			screenMetaLinks.classList.add( 'mds-screen-meta-bar' );
			bindWpBridge();
			bindEscapeKey();

			hosts = { meta: screenMeta, links: screenMetaLinks };
			return hosts;
		}

		function open( id ) {
			if ( ! id ) {
				return;
			}
			ensureHosts();
			if ( id !== 'wp-help' ) {
				closeNativeHelp();
			}
			activeId = id;
			syncMetaDisplay();
			restoreSiblingVisibility();
			notify();
		}

		function close( id ) {
			if ( id && activeId !== id ) {
				return;
			}
			if ( activeId === 'wp-help' ) {
				closeNativeHelp();
			}
			activeId = null;
			syncMetaDisplay();
			restoreSiblingVisibility();
			notify();
		}

		function toggle( id ) {
			if ( activeId === id ) {
				close( id );
			} else {
				open( id );
			}
		}

		function setActiveContext( ctx ) {
			activeContext = Object.assign( {}, activeContext, ctx || {} );
			if (
				typeof window !== 'undefined' &&
				typeof window.dispatchEvent === 'function'
			) {
				try {
					window.dispatchEvent(
						new window.CustomEvent( 'mds:screen-context-change', {
							detail: activeContext,
						} )
					);
				} catch ( e ) {
					/* noop */
				}
			}
		}

		function mountImperativeHost() {
			if ( imperativeHostMounted || typeof document === 'undefined' ) {
				return;
			}
			const wpbody = document.getElementById( 'wpbody-content' );
			if ( ! wpbody ) {
				return;
			}
			imperativeHostMounted = true;
			const hostEl = document.createElement( 'div' );
			hostEl.setAttribute( 'data-mds-screen-meta-host', '1' );
			hostEl.style.display = 'none';
			wpbody.appendChild( hostEl );
			if ( typeof wp.element.createRoot === 'function' ) {
				wp.element
					.createRoot( hostEl )
					.render( el( ImperativeScreenMetaHost ) );
			} else if ( typeof wp.element.render === 'function' ) {
				wp.element.render( el( ImperativeScreenMetaHost ), hostEl );
			}
		}

		function registerImperative( cfg ) {
			if ( ! cfg || ! cfg.id || ! cfg.label ) {
				return function () {};
			}
			imperativeTrays = imperativeTrays
				.filter( ( t ) => t.id !== cfg.id )
				.concat( [ cfg ] );
			notifyImperative();
			if ( document.readyState === 'loading' ) {
				document.addEventListener(
					'DOMContentLoaded',
					mountImperativeHost,
					{ once: true }
				);
			} else {
				mountImperativeHost();
			}
			return function unregister() {
				imperativeTrays = imperativeTrays.filter(
					( t ) => t.id !== cfg.id
				);
				if ( activeId === cfg.id ) {
					close( cfg.id );
				}
				notifyImperative();
			};
		}

		return {
			ensureHosts,
			open,
			close,
			toggle,
			getActiveId: () => activeId,
			subscribe: ( fn ) => {
				listeners.add( fn );
				return () => listeners.delete( fn );
			},
			registerMount: ( id, btnEl ) => {
				mountedIds.add( id );
				if ( btnEl ) {
					toggleRefs.set( id, btnEl );
				}
			},
			unregisterMount: ( id ) => {
				mountedIds.delete( id );
				toggleRefs.delete( id );
				if ( activeId === id ) {
					close( id );
				}
			},
			setActiveContext,
			getActiveContext: () => Object.assign( {}, activeContext ),
			registerImperative,
			getImperativeTrays: () => imperativeTrays.slice(),
			subscribeImperative: ( fn ) => {
				imperativeListeners.add( fn );
				return () => imperativeListeners.delete( fn );
			},
			mountImperativeHost,
		};
	} )();

	/**
	 * Reusable WordPress `#screen-meta` / `#screen-meta-links` Dropdown Tray component.
	 *
	 * Ensures single horizontal right-aligned bar with deterministic ordering:
	 * Custom Trays (priority 10–79) -> Screen Options (90) -> WP Core Help (100).
	 * @param {Object} root0
	 * @param {*}      root0.id
	 * @param {*}      root0.label
	 * @param {*}      root0.icon
	 * @param {*}      root0.priority
	 * @param {*}      root0.linkWrapId
	 * @param {*}      root0.toggleId
	 * @param {*}      root0.panelId
	 * @param {*}      root0.buttonClassName
	 * @param {*}      root0.panelClassName
	 * @param {*}      root0.panelAriaLabel
	 * @param {*}      root0.onOpen
	 * @param {*}      root0.onClose
	 * @param {*}      root0.fallbackInline
	 * @param {*}      root0.children
	 */
	function ScreenMetaTray( {
		id,
		label,
		icon,
		priority = 50,
		linkWrapId,
		toggleId,
		panelId,
		buttonClassName = '',
		panelClassName = '',
		panelAriaLabel = '',
		onOpen,
		onClose,
		fallbackInline = false,
		children,
	} ) {
		const [ targets, setTargets ] = useState( null );
		const [ activeId, setActiveId ] = useState( () =>
			screenMetaTrays.getActiveId()
		);
		const btnRef = useRef( null );
		const prevOpenRef = useRef( false );

		const isOpen = activeId === id;
		const resolvedOrder =
			id === 'screen-options'
				? 90
				: Math.max(
						10,
						Math.min( 79, parseInt( priority, 10 ) || 50 )
				  );

		useEffect( () => {
			const h = screenMetaTrays.ensureHosts();
			setTargets( h );
			const unsub = screenMetaTrays.subscribe( ( nextId ) =>
				setActiveId( nextId )
			);
			return () => {
				unsub();
				screenMetaTrays.unregisterMount( id );
			};
		}, [ id ] );

		useEffect( () => {
			if ( btnRef.current ) {
				screenMetaTrays.registerMount( id, btnRef.current );
			}
		}, [ id, targets ] );

		useEffect( () => {
			if (
				isOpen &&
				! prevOpenRef.current &&
				typeof onOpen === 'function'
			) {
				onOpen();
			} else if (
				! isOpen &&
				prevOpenRef.current &&
				typeof onClose === 'function'
			) {
				onClose();
			}
			prevOpenRef.current = isOpen;
		}, [ isOpen, onOpen, onClose ] );

		const resolvedPanelId = panelId || 'mds-tray-panel-' + id;
		const resolvedWrapId = linkWrapId || 'mds-tray-link-wrap-' + id;
		const resolvedToggleId = toggleId || 'mds-tray-toggle-' + id;

		if (
			targets &&
			targets.links &&
			targets.meta &&
			typeof createPortal === 'function'
		) {
			const togglePortal = createPortal(
				el(
					'div',
					{
						id: resolvedWrapId,
						className: 'hide-if-no-js screen-meta-toggle',
						style: { order: resolvedOrder },
					},
					el(
						'button',
						{
							ref: btnRef,
							type: 'button',
							id: resolvedToggleId,
							className:
								'button button-compact show-settings' +
								( buttonClassName
									? ' ' + buttonClassName
									: '' ) +
								( isOpen ? ' screen-meta-active' : '' ),
							'aria-controls': resolvedPanelId,
							'aria-expanded': isOpen ? 'true' : 'false',
							onClick: () => screenMetaTrays.toggle( id ),
						},
						icon || null,
						label
					)
				),
				targets.links
			);

			const panelPortal =
				isOpen &&
				createPortal(
					el(
						'div',
						{
							id: resolvedPanelId,
							className:
								panelClassName || 'mds-ui-wp-screen-options',
							tabIndex: -1,
							'aria-label': panelAriaLabel || label + ' Tab',
						},
						children
					),
					targets.meta
				);

			return el( Fragment, null, togglePortal, panelPortal );
		}

		if ( ! fallbackInline ) {
			return null;
		}

		return el(
			Fragment,
			null,
			el(
				'div',
				{ className: 'mds-ui-dash-toolbar' },
				el(
					'button',
					{
						ref: btnRef,
						type: 'button',
						className:
							'button button-secondary button-small ' +
							buttonClassName,
						'aria-expanded': isOpen ? 'true' : 'false',
						'aria-controls': resolvedPanelId,
						onClick: () => screenMetaTrays.toggle( id ),
					},
					icon || null,
					el( 'span', null, label )
				)
			),
			isOpen &&
				el(
					'div',
					{
						id: resolvedPanelId,
						className:
							'mds-ui-card mds-ui-screen-options-drawer ' +
							panelClassName,
						role: 'region',
						'aria-label': panelAriaLabel || label,
					},
					children
				)
		);
	}

	function ImperativeScreenMetaHost() {
		const [ trays, setTrays ] = useState( () =>
			screenMetaTrays.getImperativeTrays()
		);
		useEffect( () => screenMetaTrays.subscribeImperative( setTrays ), [] );
		return el(
			Fragment,
			null,
			trays.map( ( t ) =>
				el(
					ScreenMetaTray,
					{
						key: t.id,
						id: t.id,
						label: t.label,
						icon: t.icon || null,
						priority: t.priority || 50,
						buttonClassName: t.buttonClass || '',
						panelClassName:
							t.panelClass || 'mds-ui-wp-screen-options',
						panelAriaLabel: t.panelAriaLabel || t.label + ' Tab',
						onOpen: t.onOpen,
						onClose: t.onClose,
					},
					typeof t.renderPanel === 'function'
						? t.renderPanel()
						: el( 'div', {
								dangerouslySetInnerHTML: {
									__html: t.html || '',
								},
						  } )
				)
			)
		);
	}

	// Auto-hydrate any PHP-registered trays from ScreenMetaRegistry::output_boot_payload().
	if (
		typeof window !== 'undefined' &&
		Array.isArray( window.mdsScreenMetaTraysBoot ) &&
		window.mdsScreenMetaTraysBoot.length > 0
	) {
		window.mdsScreenMetaTraysBoot.forEach( ( cfg ) =>
			screenMetaTrays.registerImperative( cfg )
		);
	}

	function PageShell( {
		title,
		subtitle,
		version,
		env,
		iconSvg,
		iconUrl,
		meta,
		tabs,
		activeTab,
		onTabChange,
		footerLeft,
		footerRight,
		style,
		density = 'comfortable',
		contentClassName = '',
		aiContext,
		aiContextLabel,
		aiEntityContext,
		onAiApplyResult,
		children,
	} ) {
		const brand = window.mdsAdminBrand || {};
		const resolvedLogo =
			brand.is_whitelabel && brand.logo_url ? brand.logo_url : iconUrl;
		const resolvedFooter =
			footerLeft ||
			( brand.is_whitelabel && brand.footer_text
				? brand.footer_text
				: '\u00A9 2026 Musty Dungeon Studios' );
		const resolvedFooterRight =
			footerRight || ( version ? title + ' v' + version : null );
		const normEnv = env ? String( env ).toLowerCase() : '';
		const envLabel =
			'dev' === normEnv
				? 'DEV'
				: 'sqa' === normEnv || 'staging' === normEnv
				? 'SQA'
				: normEnv
				? 'PRODUCTION'
				: '';
		const envClass =
			'dev' === normEnv
				? 'is-dev'
				: 'sqa' === normEnv || 'staging' === normEnv
				? 'is-sqa'
				: 'is-prod';

		useEffect( () => {
			const activeTabObj = Array.isArray( tabs )
				? tabs.find( ( t ) => t.id === activeTab )
				: null;
			const tabLabel =
				activeTabObj && activeTabObj.label
					? activeTabObj.label
					: activeTab || '';
			const label =
				aiContextLabel ||
				( title
					? tabLabel
						? title + ' · ' + tabLabel
						: title
					: tabLabel );
			screenMetaTrays.setActiveContext( {
				context: aiContext || '',
				label,
				activeTab: activeTab || '',
				tabLabel,
				title: title || '',
			} );
		}, [ title, activeTab, aiContext, aiContextLabel ] );

		return el(
			'div',
			{
				className: 'mds-ui-wrap has-connected-content',
				style: style || undefined,
				'data-mds-density':
					'compact' === density ? 'compact' : 'comfortable',
			},
			el(
				'div',
				{ className: 'mds-ui-header' },
				el(
					'div',
					{ className: 'mds-ui-header-brand' },
					brand.is_whitelabel && brand.logo_url
						? el(
								'span',
								{
									className: 'mds-ui-brand-icon',
									'aria-hidden': 'true',
								},
								el( 'img', { src: brand.logo_url, alt: '' } )
						  )
						: iconSvg
						? el( 'span', {
								className: 'mds-ui-brand-icon',
								'aria-hidden': 'true',
								dangerouslySetInnerHTML: { __html: iconSvg },
						  } )
						: resolvedLogo &&
						  el(
								'span',
								{
									className: 'mds-ui-brand-icon',
									'aria-hidden': 'true',
								},
								el( 'img', { src: resolvedLogo, alt: '' } )
						  ),
					el(
						'div',
						null,
						el(
							'div',
							{ className: 'mds-ui-header-title-row' },
							el(
								'h1',
								{ className: 'mds-ui-header-title' },
								title
							),
							version &&
								el(
									'span',
									{ className: 'mds-ui-header-pill is-ver' },
									'v' + version
								)
						),
						subtitle &&
							el(
								'p',
								{ className: 'mds-ui-header-sub' },
								subtitle
							)
					)
				),
				el(
					'div',
					{ className: 'mds-ui-header-meta' },
					envLabel &&
						el(
							'span',
							{ className: 'mds-ui-header-pill ' + envClass },
							envLabel
						),
					meta
				)
			),
			Array.isArray( tabs ) &&
				tabs.length > 0 &&
				el(
					'nav',
					{
						className: 'mds-ui-tabs',
						role: 'tablist',
						onKeyDown: ( e ) => {
							if (
								! [
									'ArrowRight',
									'ArrowLeft',
									'Home',
									'End',
								].includes( e.key )
							) {
								return;
							}
							const idx = tabs.findIndex(
								( x ) => x.id === activeTab
							);
							if ( idx < 0 ) {
								return;
							}
							e.preventDefault();
							let nextIdx = idx;
							if ( 'ArrowRight' === e.key ) {
								nextIdx = ( idx + 1 ) % tabs.length;
							} else if ( 'ArrowLeft' === e.key ) {
								nextIdx =
									( idx - 1 + tabs.length ) % tabs.length;
							} else if ( 'Home' === e.key ) {
								nextIdx = 0;
							} else if ( 'End' === e.key ) {
								nextIdx = tabs.length - 1;
							}
							if ( onTabChange ) {
								onTabChange( tabs[ nextIdx ].id );
							}
						},
					},
					tabs.map( ( t ) =>
						el(
							'button',
							{
								key: t.id,
								type: 'button',
								role: 'tab',
								tabIndex: activeTab === t.id ? 0 : -1,
								'aria-selected':
									activeTab === t.id ? 'true' : 'false',
								className:
									'mds-ui-tab' +
									( activeTab === t.id ? ' is-active' : '' ),
								onClick: () =>
									onTabChange && onTabChange( t.id ),
							},
							el( 'span', null, t.label ),
							t.tier &&
								el( TierBadge, {
									tier: t.tier,
									unlocked: t.unlocked,
								} )
						)
					)
				),
			el(
				'div',
				{
					className:
						'mds-ui-page-content' +
						( contentClassName ? ' ' + contentClassName : '' ),
				},
				aiContext &&
					el( AiStudioDrawer, {
						context: aiContext,
						contextLabel: aiContextLabel || title || '',
						entityContext: aiEntityContext || {},
						onApplyResult: onAiApplyResult,
					} ),
				children
			),
			el(
				'div',
				{ className: 'mds-ui-footer' },
				el( 'span', null, resolvedFooter ),
				resolvedFooterRight && el( 'span', null, resolvedFooterRight )
			)
		);
	}

	/**
	 * Grouped Left Navigation Rail (`NavRail`) for multi-domain SPAs (e.g. MDS Backstage).
	 *
	 * @param {Object}                                                                                                              props
	 * @param {Array<{group: string, items: Array<{id: string, label: string, icon?: string, tier?: string, unlocked?: boolean}>}>} props.groups
	 * @param {string}                                                                                                              props.activeId
	 * @param {Function}                                                                                                            props.onSelect
	 * @param {Object}                                                                                                              props.children Active panel content.
	 */
	function NavRail( { groups, activeId, onSelect, children } ) {
		const flatItems = ( groups || [] ).reduce(
			( acc, g ) => acc.concat( g.items || [] ),
			[]
		);
		return el(
			'div',
			{ className: 'mds-ui-rail-layout' },
			el(
				'aside',
				{
					className: 'mds-ui-rail',
					role: 'tablist',
					'aria-orientation': 'vertical',
					onKeyDown: ( e ) => {
						if (
							! [
								'ArrowDown',
								'ArrowUp',
								'Home',
								'End',
							].includes( e.key ) ||
							! flatItems.length
						) {
							return;
						}
						const idx = flatItems.findIndex(
							( x ) => x.id === activeId
						);
						if ( idx < 0 ) {
							return;
						}
						e.preventDefault();
						let nextIdx = idx;
						if ( 'ArrowDown' === e.key ) {
							nextIdx = ( idx + 1 ) % flatItems.length;
						} else if ( 'ArrowUp' === e.key ) {
							nextIdx =
								( idx - 1 + flatItems.length ) %
								flatItems.length;
						} else if ( 'Home' === e.key ) {
							nextIdx = 0;
						} else if ( 'End' === e.key ) {
							nextIdx = flatItems.length - 1;
						}
						if ( onSelect ) {
							onSelect( flatItems[ nextIdx ].id );
						}
					},
				},
				( groups || [] ).map( ( g ) =>
					el(
						'div',
						{ key: g.group, className: 'mds-ui-rail-group' },
						el(
							'div',
							{ className: 'mds-ui-rail-group-label' },
							g.group
						),
						( g.items || [] ).map( ( item ) =>
							el(
								'button',
								{
									key: item.id,
									type: 'button',
									role: 'tab',
									tabIndex: activeId === item.id ? 0 : -1,
									'aria-selected':
										activeId === item.id ? 'true' : 'false',
									className:
										'mds-ui-rail-item' +
										( activeId === item.id
											? ' is-active'
											: '' ),
									onClick: () =>
										onSelect && onSelect( item.id ),
								},
								item.ai && el( AiIcon, { size: 15 } ),
								! item.ai &&
									item.icon &&
									el( 'span', {
										className: 'dashicons ' + item.icon,
										'aria-hidden': 'true',
									} ),
								el(
									'span',
									{ className: 'mds-ui-rail-label' },
									item.label
								),
								item.tier &&
									el( TierBadge, {
										tier: item.tier,
										unlocked: item.unlocked,
									} )
							)
						)
					)
				)
			),
			el(
				'div',
				{ className: 'mds-ui-rail-canvas', role: 'tabpanel' },
				children
			)
		);
	}

	/**
	 * Shared cross-plugin registry for the unified `Backstage Studio` 92vw CPT App-Modal.
	 * Each active MDS plugin calls `window.MdsStudioRegistry.registerSection({...})`.
	 */
	const studioListeners = new Set();
	const studioSections = [];
	window.MdsStudioRegistry = window.MdsStudioRegistry || {
		registerSection( section ) {
			if ( ! section || ! section.id ) {
				return;
			}
			const idx = studioSections.findIndex(
				( s ) => s.id === section.id
			);
			if ( idx >= 0 ) {
				studioSections[ idx ] = section;
			} else {
				studioSections.push( section );
			}
			studioSections.sort(
				( a, b ) => ( a.order || 50 ) - ( b.order || 50 )
			);
			studioListeners.forEach( ( fn ) => fn( studioSections.slice() ) );
		},
		getSections( postType ) {
			return studioSections.filter(
				( s ) =>
					! postType ||
					! Array.isArray( s.postTypes ) ||
					s.postTypes.includes( postType )
			);
		},
		subscribe( fn ) {
			studioListeners.add( fn );
			return () => studioListeners.delete( fn );
		},
	};

	function DetectedPluginsTable( {
		title,
		description,
		plugins,
		embedded = false,
	} ) {
		const list = Array.isArray( plugins ) ? plugins : [];
		const content = el(
			Fragment,
			null,
			embedded
				? description &&
						el(
							'p',
							{
								className:
									'description mds-ui-detected-plugins-description',
							},
							description
						)
				: el( InfoBox, {
						title:
							title || 'Detected Ecosystem & Companion Plugins',
						text:
							description ||
							'Live inventory of all detected MDS Core and AddOn plugins installed on this WordPress environment along with their active status and SemVer versions.',
				  } ),
			el(
				'table',
				{ className: 'widefat striped' },
				el(
					'thead',
					null,
					el(
						'tr',
						null,
						el( 'th', null, 'Plugin' ),
						el( 'th', null, 'Slug' ),
						el( 'th', null, 'Role' ),
						el( 'th', null, 'Version' ),
						el( 'th', null, 'Status' )
					)
				),
				el(
					'tbody',
					null,
					list.length === 0
						? el(
								'tr',
								null,
								el(
									'td',
									{ colSpan: 5 },
									'No companion plugins detected yet.'
								)
						  )
						: list.map( ( p ) =>
								el(
									'tr',
									{ key: p.slug },
									el(
										'td',
										null,
										el( 'strong', null, p.name || p.slug )
									),
									el(
										'td',
										null,
										el( 'code', null, p.slug )
									),
									el( 'td', null, p.role || 'AddOn' ),
									el(
										'td',
										null,
										el(
											'code',
											null,
											'v' + ( p.version || '0.0.0' )
										)
									),
									el(
										'td',
										null,
										el(
											'span',
											{
												style: {
													display: 'inline-block',
													padding: '2px 8px',
													borderRadius: '999px',
													fontSize: '11.5px',
													fontWeight: 700,
													background: p.active
														? '#edfaef'
														: '#f0f0f1',
													color: p.active
														? '#005c12'
														: '#50575e',
													border:
														'1px solid ' +
														( p.active
															? '#b8e6bf'
															: '#c3c4c7' ),
												},
											},
											p.active ? 'Active' : 'Inactive'
										)
									)
								)
						  )
				)
			)
		);
		return embedded
			? content
			: el( 'div', { className: 'mds-ui-card' }, content );
	}

	/**
	 * Unified Cross-Plugin Extension Registry (`window.MdsExtensionRegistry`) for all 3 Core plugins
	 * (`release-studio`, `backstage`, `cloud-gateway`).
	 *
	 * Canonical methods:
	 * - `registerDashboardWidget( core, { id, title, icon, order, render } )`
	 * - `registerDashboardAction( core, { id, label, href, iconSvg, order, render } )`
	 * - `getDashboardActions( core )`
	 * - `registerSettingsTab( core, { id, label, order, render } )`
	 * - `registerCptModal( core, { id, label, icon, order, postTypes, group, render } )`
	 * - `registerToolkitConfig( core, { title, triggerLabel, iconSvg, contexts } )`
	 * - `getToolkitConfig( core )`
	 * - `registerEditorTab( core, { id, label, title, order, priority, postTypes, render } )`
	 * - `getEditorTabs( core, postType )`
	 * - `subscribeEditorTabs( core, postType, fn )`
	 */
	const extStore = {
		dashboard: {},
		dashboardActions: {},
		settings: {},
		cpt: {},
		editor: {},
		notices: {},
		contributions: {},
		toolkit: {},
		collections: {},
	};
	const extListeners = new Set();
	function notifyExt() {
		extListeners.forEach( ( fn ) => fn() );
	}
	function upsertExt( bucket, core, item ) {
		if ( ! core || ! item || ! item.id ) {
			return;
		}
		if ( ! extStore[ bucket ][ core ] ) {
			extStore[ bucket ][ core ] = [];
		}
		const list = extStore[ bucket ][ core ];
		const idx = list.findIndex( ( x ) => x.id === item.id );
		if ( idx >= 0 ) {
			list[ idx ] = item;
		} else {
			list.push( item );
		}
		list.sort( ( a, b ) => ( a.order || 50 ) - ( b.order || 50 ) );
		notifyExt();
	}
	function readExt( bucket, core ) {
		return ( extStore[ bucket ][ core ] || [] ).slice();
	}

	function registerToolkitConfig( core, config ) {
		if ( ! core || ! config || 'object' !== typeof config ) {
			return;
		}
		extStore.toolkit[ String( core ) ] = Object.assign(
			{},
			extStore.toolkit[ String( core ) ] || {},
			config,
			{
				contexts: Array.isArray( config.contexts )
					? config.contexts.slice()
					: config.contexts && 'object' === typeof config.contexts
					? Object.assign( {}, config.contexts )
					: {},
			}
		);
		notifyExt();
	}

	function getToolkitConfig( core ) {
		const config = extStore.toolkit[ String( core || '' ) ] || null;
		return config ? Object.assign( {}, config ) : {};
	}

	function normalizeContribution( contribution ) {
		if ( ! contribution || ! contribution.id || ! contribution.title ) {
			return null;
		}
		const audiences = [
			'artist',
			'manager',
			'administrator',
			'vendor',
			'support',
		];
		const scopes = [
			'roster',
			'artist',
			'release',
			'site',
			'network',
			'vendor',
		];
		const severities = [ 'info', 'attention', 'warning', 'critical' ];
		return Object.assign( {}, contribution, {
			schema_version: 1,
			id: String( contribution.id ),
			audience: audiences.includes( contribution.audience )
				? contribution.audience
				: 'artist',
			scope: scopes.includes( contribution.scope )
				? contribution.scope
				: 'release',
			severity: severities.includes( contribution.severity )
				? contribution.severity
				: 'info',
			is_healthy: !! contribution.is_healthy,
			primary_action: contribution.primary_action || null,
			secondary_actions: Array.isArray( contribution.secondary_actions )
				? contribution.secondary_actions
				: [],
		} );
	}

	function registerContribution( core, contribution ) {
		const normalized = normalizeContribution( contribution );
		if ( normalized ) {
			upsertExt( 'contributions', core, normalized );
		}
	}

	function normalizeEditorTab( tab ) {
		if ( ! tab || ! tab.id ) {
			return null;
		}
		const rawOrder = undefined !== tab.priority ? tab.priority : tab.order;
		const order = Number( rawOrder );
		const normalizedOrder = Number.isFinite( order ) ? order : 50;
		return Object.assign( {}, tab, {
			id: String( tab.id ),
			name: String( tab.id ),
			label: tab.label || tab.title || String( tab.id ),
			title: tab.title || tab.label || String( tab.id ),
			order: normalizedOrder,
			priority: normalizedOrder,
			postTypes: Array.isArray( tab.postTypes )
				? tab.postTypes.map( ( postType ) => String( postType ) )
				: undefined,
		} );
	}

	function registerEditorTab( core, tab ) {
		const normalized = normalizeEditorTab( tab );
		if ( normalized ) {
			upsertExt( 'editor', core, normalized );
		}
	}

	function getEditorTabs( core, postType ) {
		return readExt( 'editor', core ).filter(
			( tab ) =>
				! postType ||
				! Array.isArray( tab.postTypes ) ||
				tab.postTypes.includes( postType )
		);
	}

	function subscribeEditorTabs( core, postType, fn ) {
		if ( 'function' !== typeof fn ) {
			return () => undefined;
		}
		const listener = () => fn( getEditorTabs( core, postType ) );
		extListeners.add( listener );
		return () => extListeners.delete( listener );
	}

	function registerDashboardNotice( core, notice ) {
		if ( notice && notice.id ) {
			upsertExt(
				'notices',
				core,
				Object.assign(
					{
						status: 'info',
						priority: 0,
						dismissible: true,
					},
					notice,
					{
						id: String( notice.id ),
						status: [
							'error',
							'warning',
							'success',
							'info',
						].includes( notice.status )
							? notice.status
							: 'info',
					}
				)
			);
		}
	}

	function getDashboardNotices( core, screen ) {
		return readExt( 'notices', core )
			.filter(
				( notice ) =>
					! screen || ! notice.screen || notice.screen === screen
			)
			.sort(
				( a, b ) =>
					( Number( b.priority ) || 0 ) -
					( Number( a.priority ) || 0 )
			);
	}

	function subscribeDashboardNotices( core, screen, fn ) {
		if ( 'function' !== typeof fn ) {
			return () => undefined;
		}
		const listener = () => fn( getDashboardNotices( core, screen ) );
		extListeners.add( listener );
		return () => extListeners.delete( listener );
	}

	const extensionRegistry = window.MdsExtensionRegistry || {};
	Object.assign( extensionRegistry, {
		registerDashboardWidget: ( core, widget ) =>
			upsertExt( 'dashboard', core, widget ),
		getDashboardWidgets: ( core ) => readExt( 'dashboard', core ),
		registerDashboardAction: ( core, action ) =>
			upsertExt( 'dashboardActions', core, action ),
		getDashboardActions: ( core ) => readExt( 'dashboardActions', core ),
		registerSettingsTab: ( core, tab ) =>
			upsertExt( 'settings', core, tab ),
		getSettingsTabs: ( core ) => readExt( 'settings', core ),
		registerBackplaneTab: ( tab ) =>
			upsertExt( 'settings', 'system-manager', tab ),
		getBackplaneTabs: () => readExt( 'settings', 'system-manager' ),
		registerCptModal: ( core, modal ) => upsertExt( 'cpt', core, modal ),
		getCptModals: ( core, postType ) =>
			readExt( 'cpt', core ).filter(
				( m ) =>
					! postType ||
					! Array.isArray( m.postTypes ) ||
					m.postTypes.includes( postType )
			),
		registerToolkitConfig,
		getToolkitConfig,
		registerEditorTab,
		getEditorTabs,
		subscribeEditorTabs,
		registerDashboardNotice,
		getDashboardNotices,
		subscribeDashboardNotices,
		registerPortalContribution: registerContribution,
		registerCollectionExtension: ( collection, extension ) => {
			if ( ! collection || ! extension || ! extension.id ) {
				return () => undefined;
			}
			upsertExt( 'collections', collection, extension );
			return () => {
				const list = extStore.collections[ collection ] || [];
				extStore.collections[ collection ] = list.filter(
					( item ) => item.id !== extension.id
				);
				notifyExt();
			};
		},
		getCollectionExtensions: ( collection ) => {
			const contributions = readExt( 'collections', collection );
			return {
				fields: contributions.flatMap( ( item ) =>
					Array.isArray( item.fields ) ? item.fields : []
				),
				filters: contributions.flatMap( ( item ) =>
					Array.isArray( item.filters ) ? item.filters : []
				),
				bulkActions: contributions.flatMap( ( item ) =>
					Array.isArray( item.bulkActions ) ? item.bulkActions : []
				),
			};
		},
		getPortalContributions: ( core, filters ) => {
			const list = readExt( 'contributions', core );
			if ( ! filters ) {
				return list;
			}
			return list.filter(
				( item ) =>
					( ! filters.audience ||
						item.audience === filters.audience ) &&
					( ! filters.scope || item.scope === filters.scope ) &&
					( ! filters.artistId ||
						Number( item.artist_id || 0 ) ===
							Number( filters.artistId ) ) &&
					( ! filters.entityId ||
						Number( item.entity_id || 0 ) ===
							Number( filters.entityId ) )
			);
		},
		subscribe( fn ) {
			extListeners.add( fn );
			return () => extListeners.delete( fn );
		},
	} );
	window.MdsExtensionRegistry = extensionRegistry;

	/**
	 * Shared editor tab host. Core tabs keep precedence on id collisions; registry
	 * tabs participate in the same ordered WordPress TabPanel.
	 * @param {Object} root0
	 * @param {*}      root0.core
	 * @param {*}      root0.postType
	 * @param {*}      root0.coreTabs
	 * @param {*}      root0.initialTabName
	 * @param {*}      root0.className
	 * @param {*}      root0.activeClass
	 * @param {*}      root0.renderContext
	 * @param {*}      root0.onSelect
	 * @param {*}      root0.renderTab
	 * @param {*}      root0.children
	 */
	function EditorTabs( {
		core,
		postType,
		coreTabs = [],
		initialTabName = '',
		className = '',
		activeClass = '',
		renderContext = {},
		onSelect,
		renderTab,
		children,
	} ) {
		const TabPanel = wp.components && wp.components.TabPanel;
		const [ registryVersion, setRegistryVersion ] = useState( 0 );
		useEffect( () => {
			if ( ! core ) {
				return undefined;
			}
			return subscribeEditorTabs( core, postType, () =>
				setRegistryVersion( ( value ) => value + 1 )
			);
		}, [ core, postType ] );

		const tabs = useMemo( () => {
			const seen = new Set();
			const merged = [];
			( Array.isArray( coreTabs ) ? coreTabs : [] ).forEach(
				( tab, index ) => {
					const id = tab && ( tab.id || tab.name );
					if ( ! id || seen.has( String( id ) ) ) {
						return;
					}
					seen.add( String( id ) );
					const normalized = Object.assign( {}, tab, {
						id: String( id ),
						name: String( id ),
						label: tab.label || tab.title || String( id ),
						title: tab.title || tab.label || String( id ),
						order:
							undefined !== tab.priority
								? Number( tab.priority )
								: undefined !== tab.order
								? Number( tab.order )
								: index * 10,
					} );
					merged.push( {
						id: normalized.id,
						item: normalized,
						isExtension: false,
					} );
				}
			);
			getEditorTabs( core, postType ).forEach( ( tab ) => {
				if ( ! seen.has( tab.id ) ) {
					seen.add( tab.id );
					merged.push( { id: tab.id, item: tab, isExtension: true } );
				}
			} );
			merged.sort(
				( a, b ) =>
					( Number.isFinite( Number( a.item.order ) )
						? Number( a.item.order )
						: 50 ) -
					( Number.isFinite( Number( b.item.order ) )
						? Number( b.item.order )
						: 50 )
			);
			return merged;
		}, [ core, coreTabs, postType, registryVersion ] );

		const render = typeof renderTab === 'function' ? renderTab : children;
		if ( ! TabPanel || 'function' !== typeof render ) {
			return null;
		}
		return el(
			TabPanel,
			{
				className,
				activeClass,
				initialTabName,
				onSelect,
				tabs: tabs.map( ( entry ) => entry.item ),
			},
			( wpTab ) => {
				const id = wpTab && ( wpTab.id || wpTab.name );
				const entry = tabs.find( ( item ) => item.id === String( id ) );
				if (
					entry &&
					entry.isExtension &&
					'function' === typeof entry.item.render
				) {
					return entry.item.render( {
						core,
						postType,
						tab: entry.item,
						renderContext,
					} );
				}
				return render( entry ? entry.item : wpTab, {
					core,
					postType,
					isExtension: !! ( entry && entry.isExtension ),
					renderContext,
				} );
			}
		);
	}

	/**
	 * Page-shell extension adapter. Hosts remain product-neutral; a registry
	 * namespace supplies optional companion tabs.
	 * @param {Object} root0
	 * @param {*}      root0.title
	 * @param {*}      root0.subtitle
	 * @param {*}      root0.version
	 * @param {*}      root0.env
	 * @param {*}      root0.iconSvg
	 * @param {*}      root0.iconUrl
	 * @param {*}      root0.meta
	 * @param {*}      root0.coreTabs
	 * @param {*}      root0.defaultTab
	 * @param {*}      root0.renderCoreTab
	 * @param {*}      root0.headerActions
	 * @param {*}      root0.children
	 * @param          root0.extensionCore
	 */
	function ExtensionPageShell( {
		title = '',
		subtitle = '',
		version = '',
		env = '',
		iconSvg = '',
		iconUrl = '',
		meta = null,
		coreTabs = [],
		defaultTab = '',
		renderCoreTab = null,
		headerActions = null,
		children = null,
		extensionCore = '',
	} ) {
		const [ extVersion, setExtVersion ] = useState( 0 );
		useEffect( () => {
			if (
				! window.MdsExtensionRegistry ||
				typeof window.MdsExtensionRegistry.subscribe !== 'function'
			) {
				return undefined;
			}
			return window.MdsExtensionRegistry.subscribe( () =>
				setExtVersion( ( v ) => v + 1 )
			);
		}, [] );

		const extTabs = useMemo( () => {
			if (
				! window.MdsExtensionRegistry ||
				typeof window.MdsExtensionRegistry.getSettingsTabs !==
					'function'
			) {
				return [];
			}
			return extensionCore
				? window.MdsExtensionRegistry.getSettingsTabs( extensionCore )
				: [];
		}, [ extVersion, extensionCore ] );

		const mergedTabs = useMemo( () => {
			const seen = new Set();
			const out = [];
			( Array.isArray( coreTabs ) ? coreTabs : [] ).forEach( ( t ) => {
				if ( t && t.id && ! seen.has( t.id ) ) {
					seen.add( t.id );
					out.push( {
						id: t.id,
						label: t.label || t.id,
						badge: t.badge || null,
						isExt: false,
						item: t,
					} );
				}
			} );
			extTabs.forEach( ( t ) => {
				if ( t && t.id && ! seen.has( t.id ) ) {
					seen.add( t.id );
					out.push( {
						id: t.id,
						label: t.label || t.id,
						badge: t.badge || null,
						isExt: true,
						item: t,
					} );
				}
			} );
			return out;
		}, [ coreTabs, extTabs ] );

		const initialTab = () => {
			try {
				const params = new URLSearchParams( window.location.search );
				const q = params.get( 'tab' ) || params.get( 'section' ) || '';
				if ( q && mergedTabs.some( ( t ) => t.id === q ) ) {
					return q;
				}
			} catch ( _e ) {
				// Ignore URLSearchParams errors.
			}
			return defaultTab || ( mergedTabs[ 0 ] ? mergedTabs[ 0 ].id : '' );
		};

		const [ activeTab, setActiveTab ] = useState( initialTab );

		useEffect( () => {
			if ( ! activeTab && mergedTabs[ 0 ] ) {
				setActiveTab( mergedTabs[ 0 ].id );
			}
		}, [ activeTab, mergedTabs ] );

		const handleTabChange = ( nextId ) => {
			setActiveTab( nextId );
			try {
				const url = new URL( window.location.href );
				url.searchParams.set( 'tab', nextId );
				window.history.replaceState( {}, '', url.toString() );
			} catch ( _e ) {
				// Ignore history errors.
			}
		};

		const activeEntry =
			mergedTabs.find( ( t ) => t.id === activeTab ) ||
			mergedTabs[ 0 ] ||
			null;
		let content = children;
		if ( activeEntry ) {
			if (
				activeEntry.isExt &&
				typeof activeEntry.item.render === 'function'
			) {
				content = activeEntry.item.render( {
					activeTab: activeEntry.id,
					setActiveTab: handleTabChange,
				} );
			} else if (
				! activeEntry.isExt &&
				typeof renderCoreTab === 'function'
			) {
				content = renderCoreTab( activeEntry.id, handleTabChange );
			}
		}

		return el(
			PageShell,
			{
				title,
				subtitle,
				version,
				env,
				iconSvg,
				iconUrl,
				meta,
				tabs: mergedTabs.map( ( t ) => ( {
					id: t.id,
					label: t.label,
					badge: t.badge,
				} ) ),
				activeTab: activeEntry ? activeEntry.id : activeTab,
				onTabChange: handleTabChange,
				headerActions,
			},
			content
		);
	}

	/**
	 * Compatibility alias for the original System Manager page contract.
	 * @param props
	 */
	function BackplanePageShell( props ) {
		return el(
			ExtensionPageShell,
			Object.assign(
				{
					title: 'System Manager',
					extensionCore: 'system-manager',
				},
				props || {}
			)
		);
	}

	/**
	 * Canonical Font Awesome 6 Free SVG icon map (mirrored from `sdk/ui/studio-icons.json`).
	 * Zero runtime external CDN calls; renders crisp `currentColor` icons across Studio trigger buttons,
	 * modal headers, and docked sidebar navigation items.
	 */
	const STUDIO_ICONS = {
		catalog: {
			fa: 'fa-solid fa-compact-disc',
			viewBox: '0 0 512 512',
			path: 'M256 512A256 256 0 1 0 256 0a256 256 0 1 0 0 512zm0-352a96 96 0 1 1 0 192 96 96 0 1 1 0-192zm0 128a32 32 0 1 0 0-64 32 32 0 1 0 0 64z',
		},
		commerce: {
			fa: 'fa-solid fa-store',
			viewBox: '0 0 576 512',
			path: 'M547.6 103.8L490.3 13.1C485.2 5 476.1 0 466.4 0H109.6C99.9 0 90.8 5 85.7 13.1L28.3 103.8c-29.6 46.8-3.4 111.9 51.9 119.4c4 .5 8.1 .8 12.1 .8c26.1 0 49.3-11.4 65.2-29c15.9 17.6 39.1 29 65.2 29c26.1 0 49.3-11.4 65.2-29c15.9 17.6 39.1 29 65.2 29c26.2 0 49.3-11.4 65.2-29c16 17.6 39.1 29 65.2 29c4.1 0 8.1-.3 12.1-.8c55.5-7.4 81.8-72.5 52.1-119.4zM499.7 254.9l-.1 0c-5.3 .7-10.7 1.1-16.2 1.1c-12.4 0-24.3-1.9-35.4-5.3V384H128V250.6c-11.2 3.5-23.2 5.4-35.6 5.4c-5.5 0-11-.4-16.4-1.1l0 .1c-4.4-.6-8.7-1.4-12.9-2.4V448c0 35.3 28.7 64 64 64H448c35.3 0 64-28.7 64-64V252.6c-4.1 1-8.4 1.8-12.3 2.3z',
		},
		frontstage: {
			fa: 'fa-solid fa-id-badge',
			viewBox: '0 0 384 512',
			path: 'M64 0C28.7 0 0 28.7 0 64V448c0 35.3 28.7 64 64 64H320c35.3 0 64-28.7 64-64V64c0-35.3-28.7-64-64-64H64zm96 320h64c44.2 0 80 35.8 80 80c0 8.8-7.2 16-16 16H96c-8.8 0-16-7.2-16-16c0-44.2 35.8-80 80-80zm-32-96a64 64 0 1 1 128 0 64 64 0 1 1 -128 0zM144 64h96c8.8 0 16 7.2 16 16s-7.2 16-16 16H144c-8.8 0-16-7.2-16-16s7.2-16 16-16z',
		},
		promote: {
			fa: 'fa-solid fa-bullhorn',
			viewBox: '0 0 512 512',
			path: 'M480 32c0-12.9-7.8-24.6-19.8-29.6s-25.7-2.2-34.9 6.9L381.7 53c-48 48-113.1 75-181 75H192 160 64c-35.3 0-64 28.7-64 64v96c0 35.3 28.7 64 64 64l0 128c0 17.7 14.3 32 32 32h64c17.7 0 32-14.3 32-32V352l8.7 0c67.9 0 133 27 181 75l43.6 43.6c9.2 9.2 22.9 11.9 34.9 6.9s19.8-16.6 19.8-29.6V32z',
		},
		backstage: {
			fa: 'fa-solid fa-sliders',
			viewBox: '0 0 512 512',
			path: 'M0 416c0 17.7 14.3 32 32 32l54.7 0c12.3 28.3 40.5 48 73.3 48s61-19.7 73.3-48L480 448c17.7 0 32-14.3 32-32s-14.3-32-32-32l-246.7 0c-12.3-28.3-40.5-48-73.3-48s-61 19.7-73.3 48L32 384c-17.7 0-32 14.3-32 32zm128 0a32 32 0 1 1 64 0 32 32 0 1 1 -64 0zM320 256a32 32 0 1 1 64 0 32 32 0 1 1 -64 0zm32-80c-32.8 0-61 19.7-73.3 48L32 224c-17.7 0-32 14.3-32 32s14.3 32 32 32l246.7 0c12.3 28.3 40.5 48 73.3 48s61-19.7 73.3-48l54.7 0c17.7 0 32-14.3 32-32s-14.3-32-32-32l-54.7 0c-12.3-28.3-40.5-48-73.3-48zM192 128a32 32 0 1 1 0-64 32 32 0 1 1 0 64zm73.3-64C253 35.7 224.8 16 192 16s-61 19.7-73.3 48L32 64C14.3 64 0 78.3 0 96s14.3 32 32 32l86.7 0c12.3 28.3 40.5 48 73.3 48s61-19.7 73.3-48L480 128c17.7 0 32-14.3 32-32s-14.3-32-32-32L265.3 64z',
		},
		audio: {
			fa: 'fa-solid fa-headphones',
			viewBox: '0 0 512 512',
			path: 'M256 80C149.9 80 62.4 159.4 49.6 262c9.4-3.8 19.6-6 30.4-6c26.5 0 48 21.5 48 48V432c0 26.5-21.5 48-48 48c-44.2 0-80-35.8-80-80V384 336 288C0 146.6 114.6 32 256 32s256 114.6 256 256v48 48 16c0 44.2-35.8 80-80 80c-26.5 0-48-21.5-48-48V304c0-26.5 21.5-48 48-48c10.8 0 21 2.1 30.4 6C449.6 159.4 362.1 80 256 80z',
		},
		dashboard: {
			fa: 'fa-solid fa-gauge-high',
			viewBox: '0 0 512 512',
			path: 'M0 256a256 256 0 1 1 512 0A256 256 0 1 1 0 256zM288 96a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zM256 416c35.3 0 64-28.7 64-64c0-17.4-6.9-33.1-18.1-44.6L366 161.7c5.3-12.1-.2-26.3-12.3-31.6s-26.3 .2-31.6 12.3L257.9 288c-.6 0-1.3 0-1.9 0c-35.3 0-64 28.7-64 64s28.7 64 64 64zM176 144a32 32 0 1 0 -64 0 32 32 0 1 0 64 0zM96 288a32 32 0 1 0 0-64 32 32 0 1 0 0 64zm352-32a32 32 0 1 0 -64 0 32 32 0 1 0 64 0z',
		},
		links: {
			fa: 'fa-solid fa-link',
			viewBox: '0 0 640 512',
			path: 'M579.8 267.7c56.5-56.5 56.5-148 0-204.5c-50-50-128.8-56.5-186.3-15.4l-1.6 1.1c-14.4 10.3-17.7 30.3-7.4 44.6s30.3 17.7 44.6 7.4l1.6-1.1c32.1-22.9 76-19.3 103.8 8.6c31.5 31.5 31.5 82.5 0 114L422.3 334.8c-31.5 31.5-82.5 31.5-114 0c-27.9-27.9-31.5-71.8-8.6-103.8l1.1-1.6c10.3-14.4 6.9-34.4-7.4-44.6s-34.4-6.9-44.6 7.4l-1.1 1.6C206.5 251.2 213 330 263 380c56.5 56.5 148 56.5 204.5 0L579.8 267.7zM60.2 244.3c-56.5 56.5-56.5 148 0 204.5c50 50 128.8 56.5 186.3 15.4l1.6-1.1c14.4-10.3 17.7-30.3 7.4-44.6s-30.3-17.7-44.6-7.4l-1.6 1.1c-32.1 22.9-76 19.3-103.8-8.6C74 372 74 321 105.5 289.5L217.7 177.2c31.5-31.5 82.5-31.5 114 0c27.9 27.9 31.5 71.8 8.6 103.9l-1.1 1.6c-10.3 14.4-6.9 34.4 7.4 44.6s34.4 6.9 44.6-7.4l1.1-1.6C433.5 260.8 427 182 377 132c-56.5-56.5-148-56.5-204.5 0L60.2 244.3z',
		},
		press_kit: {
			fa: 'fa-solid fa-newspaper',
			viewBox: '0 0 512 512',
			path: 'M96 96c0-35.3 28.7-64 64-64H448c35.3 0 64 28.7 64 64V416c0 35.3-28.7 64-64 64H80c-44.2 0-80-35.8-80-80V128c0-17.7 14.3-32 32-32s32 14.3 32 32V400c0 8.8 7.2 16 16 16s16-7.2 16-16V96zm64 24v80c0 13.3 10.7 24 24 24H296c13.3 0 24-10.7 24-24V120c0-13.3-10.7-24-24-24H184c-13.3 0-24 10.7-24 24zm208-8c0 8.8 7.2 16 16 16h48c8.8 0 16-7.2 16-16s-7.2-16-16-16H384c-8.8 0-16 7.2-16 16zm0 96c0 8.8 7.2 16 16 16h48c8.8 0 16-7.2 16-16s-7.2-16-16-16H384c-8.8 0-16 7.2-16 16zM160 304c0 8.8 7.2 16 16 16H432c8.8 0 16-7.2 16-16s-7.2-16-16-16H176c-8.8 0-16 7.2-16 16zm0 96c0 8.8 7.2 16 16 16H432c8.8 0 16-7.2 16-16s-7.2-16-16-16H176c-8.8 0-16 7.2-16 16z',
		},
		share: {
			fa: 'fa-solid fa-share-nodes',
			viewBox: '0 0 448 512',
			path: 'M352 224c53 0 96-43 96-96s-43-96-96-96s-96 43-96 96c0 4 .2 8 .7 11.9l-94.1 47C145.4 170.2 121.9 160 96 160c-53 0-96 43-96 96s43 96 96 96c25.9 0 49.4-10.2 66.6-26.9l94.1 47c-.5 3.9-.7 7.8-.7 11.9c0 53 43 96 96 96s96-43 96-96s-43-96-96-96c-25.9 0-49.4 10.2-66.6 26.9l-94.1-47c.5-3.9 .7-7.8 .7-11.9s-.2-8-.7-11.9l94.1-47C302.6 213.8 326.1 224 352 224z',
		},
		import_export: {
			fa: 'fa-solid fa-file-import',
			viewBox: '0 0 512 512',
			path: 'M128 64c0-35.3 28.7-64 64-64H352V128c0 17.7 14.3 32 32 32H512V448c0 35.3-28.7 64-64 64H192c-35.3 0-64-28.7-64-64V336H302.1l-39 39c-9.4 9.4-9.4 24.6 0 33.9s24.6 9.4 33.9 0l80-80c9.4-9.4 9.4-24.6 0-33.9l-80-80c-9.4-9.4-24.6-9.4-33.9 0s-9.4 24.6 0 33.9l39 39H128V64zm0 224v48H24c-13.3 0-24-10.7-24-24s10.7-24 24-24H128zM512 128H384V0L512 128z',
		},
		stores: {
			fa: 'fa-solid fa-shop',
			viewBox: '0 0 640 512',
			path: 'M36.8 192H603.2c20.3 0 36.8-16.5 36.8-36.8c0-7.3-2.2-14.4-6.2-20.4L558.2 21.4C549.3 8 534.4 0 518.3 0H121.7c-16 0-31 8-39.9 21.4L6.2 134.7c-4 6.1-6.2 13.2-6.2 20.4C0 175.5 16.5 192 36.8 192zM64 224V384v80c0 26.5 21.5 48 48 48H336c26.5 0 48-21.5 48-48V384 224H320V384H128V224H64zm448 0V480c0 17.7 14.3 32 32 32s32-14.3 32-32V224H512z',
		},
		pod: {
			fa: 'fa-solid fa-box-open',
			viewBox: '0 0 640 512',
			path: 'M58.9 42.1c3-6.1 9.6-9.6 16.3-8.7L320 64 564.8 33.4c6.7-.8 13.3 2.7 16.3 8.7l41.7 83.4c9 17.9-.6 39.6-19.8 45.1L439.6 217.3c-13.9 4-28.8-1.9-36.2-14.3L320 64 236.6 203c-7.4 12.4-22.3 18.3-36.2 14.3L37.1 170.6c-19.3-5.5-28.8-27.2-19.8-45.1L58.9 42.1zM321.1 128l54.9 91.4c14.9 24.8 44.6 36.6 72.5 28.6L576 211.6v167c0 22-15 41.2-36.4 46.6l-204.1 51c-10.2 2.6-20.9 2.6-31 0l-204.1-51C79 419.7 64 400.5 64 378.5v-167L191.6 248c27.8 8 57.6-3.8 72.5-28.6L318.9 128h2.2z',
		},
		promos: {
			fa: 'fa-solid fa-tags',
			viewBox: '0 0 512 512',
			path: 'M345 39.1L472.8 168.4c52.4 53 52.4 138.2 0 191.2L360.8 472.9c-9.3 9.4-24.5 9.5-33.9 .2s-9.5-24.5-.2-33.9L438.6 325.9c33.9-34.3 33.9-89.4 0-123.7L310.9 72.9c-9.3-9.4-9.2-24.6 .2-33.9s24.6-9.2 33.9 .2zM0 229.5V80C0 53.5 21.5 32 48 32H197.5c17 0 33.3 6.7 45.3 18.7l168 168c25 25 25 65.5 0 90.5L277.3 442.7c-25 25-65.5 25-90.5 0l-168-168C6.7 262.7 0 246.5 0 229.5zM144 144a32 32 0 1 0 -64 0 32 32 0 1 0 64 0z',
		},
		sync: {
			fa: 'fa-solid fa-arrows-rotate',
			viewBox: '0 0 512 512',
			path: 'M105.1 202.6c7.7-21.8 20.2-42.3 37.8-59.8c62.5-62.5 163.8-62.5 226.3 0L386.3 160H336c-17.7 0-32 14.3-32 32s14.3 32 32 32H463.5h.4c17.7 0 32-14.3 32-32V64c0-17.7-14.3-32-32-32s-32 14.3-32 32v51.2L414.4 97.6c-87.5-87.5-229.3-87.5-316.8 0C73.2 122 55.6 150.7 44.8 181.4c-5.9 16.7 2.9 34.9 19.5 40.8s34.9-2.9 40.8-19.5zM39 289.3c-5 1.5-9.8 4.2-13.7 8.2c-4 4-6.7 8.8-8.1 14c-.3 1.2-.6 2.5-.8 3.8c-.3 1.7-.4 3.4-.4 5.1V448c0 17.7 14.3 32 32 32s32-14.3 32-32V396.9l17.6 17.5c87.5 87.4 229.3 87.4 316.7 0c24.4-24.4 42.1-53.1 52.9-83.7c5.9-16.7-2.9-34.9-19.5-40.8s-34.9 2.9-40.8 19.5c-7.7 21.8-20.2 42.3-37.8 59.8c-62.5 62.5-163.8 62.5-226.3 0l-.1-.1L125.6 352H176c17.7 0 32-14.3 32-32s-14.3-32-32-32H48.4c-1.6 0-3.2 .1-4.8 .3s-3.1 .5-4.6 1z',
		},
		tracks: {
			fa: 'fa-solid fa-music',
			viewBox: '0 0 512 512',
			path: 'M499.1 6.3c8.1 6 12.9 15.6 12.9 25.7v72V368c0 44.2-43 80-96 80s-96-35.8-96-80s43-80 96-80c11.2 0 22 1.6 32 4.6V147L192 223.8V432c0 44.2-43 80-96 80s-96-35.8-96-80s43-80 96-80c11.2 0 22 1.6 32 4.6V200 128c0-14.1 9.3-26.6 22.8-30.7l320-96c9.7-2.9 20.2-1.1 28.3 5z',
		},
		artwork: {
			fa: 'fa-solid fa-image',
			viewBox: '0 0 512 512',
			path: 'M0 96C0 60.7 28.7 32 64 32H448c35.3 0 64 28.7 64 64V416c0 35.3-28.7 64-64 64H64c-35.3 0-64-28.7-64-64V96zM323.8 202.5c-4.5-6.6-11.9-10.5-19.8-10.5s-15.4 3.9-19.8 10.5l-87 127.6L170.7 297c-4.6-5.7-11.5-9-18.7-9s-14.2 3.3-18.7 9l-64 80c-5.8 7.2-6.9 17.1-2.9 25.4s12.4 13.6 21.6 13.6h96 32H424c8.9 0 17.1-4.9 21.2-12.8s3.6-17.4-1.4-24.7l-120-176zM112 192a48 48 0 1 0 0-96 48 48 0 1 0 0 96z',
		},
		lyrics: {
			fa: 'fa-solid fa-align-left',
			viewBox: '0 0 448 512',
			path: 'M288 64c0 17.7-14.3 32-32 32H32C14.3 96 0 81.7 0 64S14.3 32 32 32H256c17.7 0 32 14.3 32 32zm0 256c0 17.7-14.3 32-32 32H32c-17.7 0-32-14.3-32-32s14.3-32 32-32H256c17.7 0 32 14.3 32 32zM0 192c0-17.7 14.3-32 32-32H416c17.7 0 32 14.3 32 32s-14.3 32-32 32H32c-17.7 0-32-14.3-32-32zM448 448c0 17.7-14.3 32-32 32H32c-17.7 0-32-14.3-32-32s14.3-32 32-32H416c17.7 0 32 14.3 32 32z',
		},
		rights: {
			fa: 'fa-solid fa-scale-balanced',
			viewBox: '0 0 640 512',
			path: 'M384 32H512c17.7 0 32 14.3 32 32s-14.3 32-32 32H398.4c-5.2 25.8-22.9 47.1-46.4 57.3V448H512c17.7 0 32 14.3 32 32s-14.3 32-32 32H320 128c-17.7 0-32-14.3-32-32s14.3-32 32-32H288V153.3c-23.5-10.3-41.2-31.6-46.4-57.3H128c-17.7 0-32-14.3-32-32s14.3-32 32-32H256c14.6-19.4 37.8-32 64-32s49.4 12.6 64 32zm55.6 288H584.4L512 195.8 439.6 320zM512 416c-62.9 0-115.2-34-126-78.9c-2.6-11 1-22.3 6.7-32.1l95.2-163.2c5-8.6 14.2-13.8 24.1-13.8s19.1 5.3 24.1 13.8l95.2 163.2c5.7 9.8 9.3 21.1 6.7 32.1C627.2 382 574.9 416 512 416zM126.8 195.8L54.4 320H199.3L126.8 195.8zM.9 337.1c-2.6-11 1-22.3 6.7-32.1l95.2-163.2c5-8.6 14.2-13.8 24.1-13.8s19.1 5.3 24.1 13.8l95.2 163.2c5.7 9.8 9.3 21.1 6.7 32.1C242 382 189.7 416 126.8 416S11.7 382 .9 337.1z',
		},
		publish: {
			fa: 'fa-solid fa-paper-plane',
			viewBox: '0 0 512 512',
			path: 'M498.1 5.6c10.1 7 15.4 19.1 13.5 31.2l-64 416c-1.5 9.7-7.4 18.2-16 23s-18.9 5.4-28 1.6L284 427.7l-68.5 74.1c-8.9 9.7-22.9 12.9-35.2 8.1S160 493.2 160 480V396.4c0-4 1.5-7.8 4.2-10.7L331.8 202.8c5.8-6.3 5.6-16-.4-22s-15.7-6.4-22-.7L106 360.8 17.7 316.6C7.1 311.3 .3 300.7 0 288.9s5.9-22.8 16.1-28.7l448-256c10.7-6.1 23.9-5.5 34 1.4z',
		},
		history: {
			fa: 'fa-solid fa-clock-rotate-left',
			viewBox: '0 0 512 512',
			path: 'M75 75L41 41C25.9 25.9 0 36.6 0 57.9V168c0 13.3 10.7 24 24 24H134.1c21.4 0 32.1-25.9 17-41l-30.8-30.8C155 85.5 203 64 256 64c106 0 192 86 192 192s-86 192-192 192c-40.8 0-78.6-12.7-109.7-34.4c-14.5-10.1-34.4-6.6-44.6 7.9s-6.6 34.4 7.9 44.6C151.2 495 201.7 512 256 512c141.4 0 256-114.6 256-256S397.4 0 256 0C185.3 0 121.3 28.7 75 75zm181 53c-13.3 0-24 10.7-24 24V256c0 6.4 2.5 12.5 7 17l72 72c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9l-65-65V152c0-13.3-10.7-24-24-24z',
		},
		audiogram: {
			fa: 'fa-solid fa-film',
			viewBox: '0 0 512 512',
			path: 'M0 96C0 60.7 28.7 32 64 32H448c35.3 0 64 28.7 64 64V416c0 35.3-28.7 64-64 64H64c-35.3 0-64-28.7-64-64V96zM48 368v32c0 8.8 7.2 16 16 16H96c8.8 0 16-7.2 16-16V368c0-8.8-7.2-16-16-16H64c-8.8 0-16 7.2-16 16zm368-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V368c0-8.8-7.2-16-16-16H416zM48 240v32c0 8.8 7.2 16 16 16H96c8.8 0 16-7.2 16-16V240c0-8.8-7.2-16-16-16H64c-8.8 0-16 7.2-16 16zm368-16c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V240c0-8.8-7.2-16-16-16H416zM48 112v32c0 8.8 7.2 16 16 16H96c8.8 0 16-7.2 16-16V112c0-8.8-7.2-16-16-16H64c-8.8 0-16 7.2-16 16zM416 96c-8.8 0-16 7.2-16 16v32c0 8.8 7.2 16 16 16h32c8.8 0 16-7.2 16-16V112c0-8.8-7.2-16-16-16H416zM160 128v64c0 17.7 14.3 32 32 32H320c17.7 0 32-14.3 32-32V128c0-17.7-14.3-32-32-32H192c-17.7 0-32 14.3-32 32zm32 160c-17.7 0-32 14.3-32 32v64c0 17.7 14.3 32 32 32H320c17.7 0 32-14.3 32-32V320c0-17.7-14.3-32-32-32H192z',
		},
		ads: {
			fa: 'fa-solid fa-chart-line',
			viewBox: '0 0 512 512',
			path: 'M64 64c0-17.7-14.3-32-32-32S0 46.3 0 64V400c0 44.2 35.8 80 80 80H480c17.7 0 32-14.3 32-32s-14.3-32-32-32H80c-8.8 0-16-7.2-16-16V64zm406.6 86.6c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L320 210.7l-57.4-57.4c-12.5-12.5-32.8-12.5-45.3 0l-112 112c-12.5 12.5-12.5 32.8 0 45.3s32.8 12.5 45.3 0L240 221.3l57.4 57.4c12.5 12.5 32.8 12.5 45.3 0l128-128z',
		},
		checklist: {
			fa: 'fa-solid fa-list-check',
			viewBox: '0 0 512 512',
			path: 'M152.1 38.2c9.9 8.9 10.7 24 1.8 33.9l-72 80c-4.4 4.9-10.6 7.8-17.2 7.9s-12.9-2.4-17.6-7L7 113C-2.3 103.6-2.3 88.4 7 79s24.6-9.4 33.9 0l22.1 22.1 55.1-61.2c8.9-9.9 24-10.7 33.9-1.8zm0 160c9.9 8.9 10.7 24 1.8 33.9l-72 80c-4.4 4.9-10.6 7.8-17.2 7.9s-12.9-2.4-17.6-7L7 273c-9.4-9.4-9.4-24.6 0-33.9s24.6-9.4 33.9 0l22.1 22.1 55.1-61.2c8.9-9.9 24-10.7 33.9-1.8zM224 96c0-17.7 14.3-32 32-32H480c17.7 0 32 14.3 32 32s-14.3 32-32 32H256c-17.7 0-32-14.3-32-32zm0 160c0-17.7 14.3-32 32-32H480c17.7 0 32 14.3 32 32s-14.3 32-32 32H256c-17.7 0-32-14.3-32-32zM160 416c0-17.7 14.3-32 32-32H480c17.7 0 32 14.3 32 32s-14.3 32-32 32H192c-17.7 0-32-14.3-32-32zM48 368a48 48 0 1 1 0 96 48 48 0 1 1 0-96z',
		},
		search: {
			fa: 'fa-solid fa-magnifying-glass',
			viewBox: '0 0 512 512',
			path: 'M416 208c0 45.9-14.9 88.3-40 122.7L502.6 457.4c12.5 12.5 12.5 32.8 0 45.3s-32.8 12.5-45.3 0L330.7 376c-34.4 25.2-76.8 40-122.7 40C93.1 416 0 322.9 0 208S93.1 0 208 0S416 93.1 416 208zM208 352a144 144 0 1 0 0-288 144 144 0 1 0 0 288z',
		},
	};
	STUDIO_ICONS.sliders = STUDIO_ICONS.backstage;
	STUDIO_ICONS[ 'scale-balanced' ] = STUDIO_ICONS.rights;
	STUDIO_ICONS[ 'list-check' ] = STUDIO_ICONS.checklist;
	STUDIO_ICONS[ 'layer-group' ] = STUDIO_ICONS.catalog;
	STUDIO_ICONS.store = STUDIO_ICONS.commerce;
	STUDIO_ICONS.bullhorn = STUDIO_ICONS.promote;
	STUDIO_ICONS.globe = STUDIO_ICONS.frontstage;
	STUDIO_ICONS.display = STUDIO_ICONS.frontstage;
	STUDIO_ICONS.settings = STUDIO_ICONS.sliders;
	STUDIO_ICONS.tools = STUDIO_ICONS.sliders;
	STUDIO_ICONS.package = STUDIO_ICONS.pod;
	STUDIO_ICONS.shield = STUDIO_ICONS.rights;
	STUDIO_ICONS.artist = STUDIO_ICONS.frontstage;
	STUDIO_ICONS.release = STUDIO_ICONS.catalog;
	STUDIO_ICONS.transfer = STUDIO_ICONS.import_export;

	function StudioIcon( { name, size, style } ) {
		const def = STUDIO_ICONS[ String( name || '' ).toLowerCase() ];
		if ( ! def ) {
			return null;
		}
		const px = Number( size || 15 );
		return el(
			'span',
			{
				className: 'mds-ui-studio-fa-icon',
				'data-fa-icon': def.fa,
				'aria-hidden': 'true',
				style: Object.assign(
					{
						display: 'inline-flex',
						alignItems: 'center',
						justifyContent: 'center',
						width: px + 'px',
						height: px + 'px',
						flexShrink: 0,
					},
					style || {}
				),
			},
			el(
				'svg',
				{
					viewBox: def.viewBox,
					width: px,
					height: px,
					fill: 'currentColor',
					focusable: 'false',
					'aria-hidden': 'true',
				},
				el( 'path', { d: def.path } )
			)
		);
	}

	/**
	 * Canonical Accessible Goals + Progress Bar Card (shared across all 3 Core Dashboards & StudioOverview).
	 * Complies with WCAG 2.2 AA (role="progressbar", aria-label, aria-valuetext, >=4.5:1 contrast, never color alone).
	 * @param {Object} root0
	 * @param {*}      root0.title
	 * @param {*}      root0.subtitle
	 * @param {*}      root0.goals
	 * @param {*}      root0.impactText
	 * @param {*}      root0.style
	 */
	function GoalsCard( { title, subtitle, goals, impactText, style } ) {
		const list = Array.isArray( goals ) ? goals : [];
		const doneCount = list.filter(
			( g ) => g.done || 'pass' === g.status
		).length;
		const pct =
			list.length > 0
				? Math.round( ( doneCount / list.length ) * 100 )
				: 0;
		const heading = title || __( 'Priority Goals', 'mds-admin-ui' );
		const valueText =
			doneCount + ' of ' + list.length + ' goals complete (' + pct + '%)';

		return el(
			'div',
			{
				className: 'mds-ui-card mds-ui-dash-card',
				style: style || undefined,
			},
			el(
				'div',
				{ className: 'mds-ui-dash-card-head' },
				el(
					'div',
					null,
					el(
						'h2',
						{ className: 'mds-ui-dash-card-title' },
						heading
					),
					subtitle &&
						el(
							'p',
							{ className: 'mds-ui-dash-card-sub' },
							subtitle
						)
				),
				el(
					'span',
					{
						className:
							'mds-ui-goals-pct' +
							( pct === 100 ? ' is-complete' : '' ),
						'aria-live': 'polite',
					},
					doneCount + ' / ' + list.length + ' (' + pct + '%)'
				)
			),
			el(
				'div',
				{
					className: 'mds-ui-progress-track',
					role: 'progressbar',
					'aria-label': heading,
					'aria-valuenow': pct,
					'aria-valuemin': 0,
					'aria-valuemax': 100,
					'aria-valuetext': valueText,
				},
				el( 'div', {
					className:
						'mds-ui-progress-fill' +
						( pct === 100 ? ' is-complete' : '' ),
					style: { width: pct + '%' },
				} )
			),
			el(
				'ul',
				{ className: 'mds-ui-goal-list' },
				list.map( ( g, idx ) => {
					const isDone = !! g.done || 'pass' === g.status;
					const isWarn = ! isDone && 'warn' === g.status;
					const statusWord = isDone
						? __( 'Complete', 'mds-admin-ui' )
						: isWarn
						? __( 'Attention', 'mds-admin-ui' )
						: __( 'Pending', 'mds-admin-ui' );
					const detailText = g.hint || g.detail || '';
					return el(
						'li',
						{
							key: g.id || idx,
							className:
								'mds-ui-goal-item' +
								( isDone
									? ' is-done'
									: isWarn
									? ' is-warn'
									: '' ),
						},
						el(
							'span',
							{
								className: 'mds-ui-goal-check',
								'aria-hidden': 'true',
							},
							isDone ? '✓' : isWarn ? '!' : '○'
						),
						el(
							'div',
							{ className: 'mds-ui-goal-text' },
							el(
								'strong',
								null,
								g.label,
								el(
									'span',
									{ className: 'screen-reader-text' },
									' — ' + statusWord
								)
							),
							detailText &&
								el(
									'span',
									{ className: 'mds-ui-goal-hint' },
									detailText
								)
						),
						g.href &&
							el(
								'a',
								{
									href: g.href,
									className:
										'button button-small ' +
										( isDone
											? 'button-secondary'
											: 'button-primary' ),
								},
								g.actionLabel ||
									( isDone
										? __( 'Review', 'mds-admin-ui' )
										: __( 'Fix', 'mds-admin-ui' ) )
							),
						! g.href &&
							g.onAction &&
							el(
								'button',
								{
									type: 'button',
									className:
										'button button-small ' +
										( isDone
											? 'button-secondary'
											: 'button-primary' ),
									onClick: g.onAction,
								},
								g.actionLabel ||
									( isDone
										? __( 'Review', 'mds-admin-ui' )
										: __( 'Open', 'mds-admin-ui' ) )
							)
					);
				} )
			),
			impactText &&
				el(
					'div',
					{ style: { marginTop: 'auto', paddingTop: '12px' } },
					el( ImpactBox, { text: impactText } )
				)
		);
	}

	/**
	 * Compact 2-up or 4-up Mini KPI Strip designed specifically for inside Dashboard Widgets.
	 * @param {Object} root0
	 * @param {*}      root0.items
	 */
	function MiniKpiRow( { items } ) {
		const list = Array.isArray( items ) ? items : [];
		if ( list.length === 0 ) {
			return null;
		}
		return el(
			'div',
			{ className: 'mds-ui-mini-kpi-row' },
			list.map( ( item, idx ) =>
				el(
					'div',
					{ key: item.id || idx, className: 'mds-ui-mini-kpi' },
					el(
						'strong',
						{ className: 'mds-ui-mini-kpi-val' },
						String( item.value ?? '0' )
					),
					el(
						'span',
						{ className: 'mds-ui-mini-kpi-lbl' },
						item.label || ''
					)
				)
			)
		);
	}

	/**
	 * Standardized Equal-Height Dashboard Widget Card for Core & AddOn Widgets.
	 * Uses canonical Font Awesome StudioIcon, optional TierBadge, MiniKpiRow, and pinned bottom actions.
	 * @param {Object} root0
	 * @param {*}      root0.title
	 * @param {*}      root0.faIcon
	 * @param {*}      root0.icon
	 * @param {*}      root0.tier
	 * @param {*}      root0.unlocked
	 * @param {*}      root0.description
	 * @param {*}      root0.kpis
	 * @param {*}      root0.actions
	 * @param {*}      root0.children
	 * @param {*}      root0.controls
	 * @param {*}      root0.embedded
	 */
	function DashboardWidgetCard( {
		title,
		faIcon,
		icon,
		tier,
		unlocked,
		description,
		kpis,
		actions,
		children,
		controls,
		embedded = false,
	} ) {
		const actionList = Array.isArray( actions ) ? actions : [];
		return el(
			'section',
			{
				className:
					'mds-ui-card mds-ui-dash-card' +
					( embedded ? ' is-embedded' : '' ),
			},
			! embedded &&
				el(
					'div',
					{ className: 'mds-ui-dash-card-head' },
					el(
						'h2',
						{ className: 'mds-ui-dash-card-title' },
						faIcon &&
							el( StudioIcon, {
								name: faIcon,
								size: 16,
								style: {
									color: 'var(--mds-ui-accent, #2271b1)',
								},
							} ),
						! faIcon &&
							icon &&
							el( 'span', {
								className: 'dashicons ' + icon,
								'aria-hidden': 'true',
							} ),
						el( 'span', null, title )
					),
					el(
						'div',
						{ className: 'mds-ui-dash-card-meta' },
						tier &&
							el( TierBadge, {
								tier: String( tier ).toLowerCase(),
								unlocked: !! unlocked,
								alwaysShow: true,
							} ),
						controls || null
					)
				),
			description &&
				el( 'p', { className: 'mds-ui-dash-card-desc' }, description ),
			Array.isArray( kpis ) &&
				kpis.length > 0 &&
				el( MiniKpiRow, { items: kpis } ),
			children &&
				el( 'div', { className: 'mds-ui-dash-card-body' }, children ),
			actionList.length > 0 &&
				el(
					'div',
					{ className: 'mds-ui-dash-card-footer' },
					actionList.map( ( act, idx ) =>
						act.href
							? el(
									'a',
									{
										key: idx,
										href: act.href,
										className:
											'button button-small ' +
											( act.primary
												? 'button-primary'
												: 'button-secondary' ),
									},
									act.label
							  )
							: el(
									'button',
									{
										key: idx,
										type: 'button',
										className:
											'button button-small ' +
											( act.primary
												? 'button-primary'
												: 'button-secondary' ),
										onClick: act.onClick,
										disabled: !! act.disabled,
									},
									act.label
							  )
					)
				)
		);
	}

	/**
	 * WordPress-Style Accessible Dashboard Layout Manager with Screen Options Drawer.
	 * Enforces canonical Core Dashboard vertical order:
	 *   1. Top Screen Options button + drawer
	 *   2. 4-up KPI Grid (`kpis`)
	 *   3. Blue InfoBox (`infoBox`)
	 *   4. Optional AI Cards band (`aiCards`)
	 *   5. Content-sized Masonry Grid (`widgets`, default 2 columns, configurable 1–4 columns)
	 * Supports per-user visibility toggles, 1–4 column masonry, and WCAG 2.2 SC 2.5.7 Up/Down reordering.
	 */

	function PortalAction( { action, defaultLabel } ) {
		if ( ! action ) {
			return null;
		}
		const label =
			action.label || defaultLabel || __( 'Open', 'mds-admin-ui' );
		const className =
			'button button-small ' +
			( action.primary ? 'button-primary' : 'button-secondary' );
		if ( action.href || action.url ) {
			return el(
				'a',
				{ href: action.href || action.url, className },
				label
			);
		}
		return el(
			'button',
			{
				type: 'button',
				className,
				disabled: !! action.disabled,
				onClick: action.onClick,
			},
			label
		);
	}

	/**
	 * Shared audience-aware portal body. Hosts provide the chrome and data.
	 * @param {Object} root0
	 * @param {*}      root0.title
	 * @param {*}      root0.items
	 * @param {*}      root0.emptyTitle
	 * @param {*}      root0.emptyText
	 * @param {*}      root0.onItemOpen
	 */
	function PortalQueue( {
		title,
		items = [],
		emptyTitle = __( 'Nothing needs attention', 'mds-admin-ui' ),
		emptyText = __(
			'New actions will appear here when there is work to complete.',
			'mds-admin-ui'
		),
		onItemOpen,
	} ) {
		const visible = ( Array.isArray( items ) ? items : [] ).filter(
			Boolean
		);
		return el(
			'section',
			{ className: 'mds-ui-portal-section' },
			title &&
				el(
					'div',
					{ className: 'mds-ui-portal-section-head' },
					el( 'h2', null, title )
				),
			visible.length === 0
				? el(
						'div',
						{ className: 'mds-ui-portal-empty', role: 'status' },
						el( 'strong', null, emptyTitle ),
						' ' + emptyText
				  )
				: el(
						'ul',
						{ className: 'mds-ui-portal-queue' },
						visible.map( ( item, index ) => {
							const severity = [
								'info',
								'attention',
								'warning',
								'critical',
							].includes( item.severity )
								? item.severity
								: 'attention';
							return el(
								'li',
								{
									key: item.id || index,
									className:
										'mds-ui-portal-queue-item is-' +
										severity,
								},
								el(
									'div',
									{ className: 'mds-ui-portal-queue-copy' },
									el( 'strong', null, item.title ),
									( item.description || item.detail ) &&
										el(
											'span',
											null,
											item.description || item.detail
										)
								),
								el(
									'div',
									{
										className:
											'mds-ui-portal-queue-actions',
									},
									item.dueLabel &&
										el(
											'span',
											{ className: 'mds-ui-portal-due' },
											item.dueLabel
										),
									el( PortalAction, {
										action: item.primary_action
											? Object.assign(
													{},
													item.primary_action,
													{
														onClick: () => {
															const action =
																item.primary_action;
															if (
																action.event
															) {
																window.dispatchEvent(
																	new CustomEvent(
																		action.event,
																		{
																			detail: item,
																		}
																	)
																);
															} else if (
																typeof action.onClick ===
																'function'
															) {
																action.onClick(
																	item,
																	action
																);
															} else if (
																onItemOpen
															) {
																onItemOpen(
																	item,
																	action
																);
															}
														},
													}
											  )
											: null,
										defaultLabel: item.actionLabel,
									} )
								)
							);
						} )
				  )
		);
	}

	function NextActionCard( {
		item,
		eyebrow = __( 'Next best action', 'mds-admin-ui' ),
	} ) {
		if ( ! item ) {
			return null;
		}
		return el(
			'section',
			{ className: 'mds-ui-next-action' },
			el(
				'div',
				{ className: 'mds-ui-next-action-copy' },
				el( 'span', { className: 'mds-ui-portal-eyebrow' }, eyebrow ),
				el( 'h2', null, item.title ),
				item.description && el( 'p', null, item.description )
			),
			el( PortalAction, {
				action: item.primary_action,
				defaultLabel: __( 'Continue', 'mds-admin-ui' ),
			} )
		);
	}

	function HealthyCompletedSection( {
		items = [],
		label = __( 'Healthy / Completed', 'mds-admin-ui' ),
	} ) {
		const healthy = ( Array.isArray( items ) ? items : [] ).filter(
			( item ) => item && item.is_healthy
		);
		return el(
			'details',
			{ className: 'mds-ui-healthy-completed' },
			el( 'summary', null, label + ' (' + healthy.length + ')' ),
			healthy.length === 0
				? el(
						'p',
						{ className: 'description' },
						__( 'No completed items to show yet.', 'mds-admin-ui' )
				  )
				: el(
						'ul',
						null,
						healthy.map( ( item, index ) =>
							el( 'li', { key: item.id || index }, item.title )
						)
				  )
		);
	}

	function ArtistHomeView( {
		artistOptions = [],
		artistId = 0,
		onArtistChange,
		nextAction = null,
		activeRecord = null,
		upcoming = [],
		attention = [],
		recent = [],
		healthy = [],
		deckProps = null,
		leadSections = [],
		children = null,
	} ) {
		const artistFilter =
			Array.isArray( artistOptions ) &&
			artistOptions.length > 0 &&
			el(
				'div',
				{ className: 'mds-ui-portal-filter-row' },
				el(
					'label',
					{ htmlFor: 'mds-studio-home-artist' },
					__( 'Artist or roster', 'mds-admin-ui' )
				),
				el(
					'select',
					{
						id: 'mds-studio-home-artist',
						value: String( artistId || 0 ),
						onChange: ( event ) =>
							onArtistChange &&
							onArtistChange( Number( event.target.value ) ),
					},
					el(
						'option',
						{ value: '0' },
						__( 'All artists', 'mds-admin-ui' )
					),
					artistOptions.map( ( artist ) =>
						el(
							'option',
							{ key: artist.id, value: String( artist.id ) },
							artist.name
						)
					)
				)
			);
		const activeWork =
			activeRecord &&
			el(
				Fragment,
				null,
				el(
					'span',
					{ className: 'mds-ui-portal-eyebrow' },
					__( 'Active work', 'mds-admin-ui' )
				),
				el( 'h2', null, activeRecord.title ),
				activeRecord.description &&
					el( 'p', null, activeRecord.description ),
				el( PortalAction, {
					action: activeRecord.primary_action,
					defaultLabel: __( 'Continue', 'mds-admin-ui' ),
				} )
			);
		const upcomingWork = el(
			Fragment,
			null,
			( Array.isArray( upcoming ) ? upcoming : [] ).length === 0
				? el(
						'p',
						{ className: 'description' },
						__( 'No dated items are coming up.', 'mds-admin-ui' )
				  )
				: el(
						'ul',
						{ className: 'mds-ui-upcoming-list' },
						upcoming
							.slice( 0, 5 )
							.map( ( item, index ) =>
								el(
									'li',
									{ key: item.id || index },
									el( 'strong', null, item.title ),
									item.dueLabel &&
										el( 'span', null, item.dueLabel )
								)
							)
				  )
		);
		const recentWork = el(
			Fragment,
			null,
			( Array.isArray( recent ) ? recent : [] ).length === 0
				? el(
						'p',
						{ className: 'description' },
						__(
							'Your recently edited releases and artists will appear here.',
							'mds-admin-ui'
						)
				  )
				: el(
						'ul',
						{ className: 'mds-ui-recent-list' },
						recent.slice( 0, 5 ).map( ( item, index ) =>
							el(
								'li',
								{ key: item.id || index },
								el( PortalAction, {
									action: Object.assign(
										{},
										item.primary_action || {},
										{
											label: item.title,
											primary: false,
										}
									),
								} )
							)
						)
				  )
		);
		if ( deckProps ) {
			const deckSections = (
				Array.isArray( leadSections ) ? leadSections : []
			).concat(
				[
					nextAction && {
						id: 'next-action',
						title: __( 'Next Best Action', 'mds-admin-ui' ),
						span: 'full',
						tone: nextAction.severity || 'default',
						render: () =>
							el( NextActionCard, { item: nextAction } ),
					},
					activeRecord && {
						id: 'active-work',
						title: __( 'Active Work', 'mds-admin-ui' ),
						render: () => activeWork,
					},
					{
						id: 'upcoming',
						title: __( 'Upcoming', 'mds-admin-ui' ),
						render: () => upcomingWork,
					},
					{
						id: 'needs-attention',
						title: __( 'Needs Attention', 'mds-admin-ui' ),
						span: 'full',
						tone: attention.length > 0 ? 'warn' : 'default',
						render: () =>
							el( PortalQueue, {
								title: null,
								items: attention,
							} ),
					},
					{
						id: 'recent-work',
						title: __( 'Recent Work', 'mds-admin-ui' ),
						render: () => recentWork,
					},
					{
						id: 'healthy-completed',
						title: __( 'Healthy / Completed', 'mds-admin-ui' ),
						render: () =>
							el( HealthyCompletedSection, {
								items: healthy,
								label: __( 'Completed', 'mds-admin-ui' ),
							} ),
					},
				].filter( Boolean )
			);
			return el(
				'div',
				{ className: 'mds-ui-studio-home is-deck' },
				artistFilter,
				el(
					DashboardDeck,
					Object.assign( { columns: 2, maxColumns: 2 }, deckProps, {
						sections: deckSections,
					} )
				),
				children
			);
		}
		return el(
			'div',
			{ className: 'mds-ui-studio-home' },
			artistFilter,
			nextAction && el( NextActionCard, { item: nextAction } ),
			el(
				'div',
				{ className: 'mds-ui-portal-split' },
				activeRecord &&
					el(
						'section',
						{
							className:
								'mds-ui-portal-section mds-ui-active-record',
						},
						el(
							'span',
							{ className: 'mds-ui-portal-eyebrow' },
							__( 'Active work', 'mds-admin-ui' )
						),
						el( 'h2', null, activeRecord.title ),
						activeRecord.description &&
							el( 'p', null, activeRecord.description ),
						el( PortalAction, {
							action: activeRecord.primary_action,
							defaultLabel: __( 'Continue', 'mds-admin-ui' ),
						} )
					),
				el(
					'section',
					{ className: 'mds-ui-portal-section' },
					el( 'h2', null, __( 'Upcoming', 'mds-admin-ui' ) ),
					( Array.isArray( upcoming ) ? upcoming : [] ).length === 0
						? el(
								'p',
								{ className: 'description' },
								__(
									'No dated items are coming up.',
									'mds-admin-ui'
								)
						  )
						: el(
								'ul',
								{ className: 'mds-ui-upcoming-list' },
								upcoming
									.slice( 0, 5 )
									.map( ( item, index ) =>
										el(
											'li',
											{ key: item.id || index },
											el( 'strong', null, item.title ),
											item.dueLabel &&
												el(
													'span',
													null,
													item.dueLabel
												)
										)
									)
						  )
				)
			),
			el( PortalQueue, {
				title: __( 'Needs attention', 'mds-admin-ui' ),
				items: attention,
			} ),
			el(
				'section',
				{ className: 'mds-ui-portal-section' },
				el( 'h2', null, __( 'Recent work', 'mds-admin-ui' ) ),
				( Array.isArray( recent ) ? recent : [] ).length === 0
					? el(
							'p',
							{ className: 'description' },
							__(
								'Your recently edited releases and artists will appear here.',
								'mds-admin-ui'
							)
					  )
					: el(
							'ul',
							{ className: 'mds-ui-recent-list' },
							recent.slice( 0, 5 ).map( ( item, index ) =>
								el(
									'li',
									{ key: item.id || index },
									el( PortalAction, {
										action: Object.assign(
											{},
											item.primary_action || {},
											{
												label: item.title,
												primary: false,
											}
										),
									} )
								)
							)
					  )
			),
			el( HealthyCompletedSection, { items: healthy } ),
			children
		);
	}

	function ControlCenterView( {
		health = [],
		problems = [],
		affected = [],
		activity = [],
		healthy = [],
		children = null,
	} ) {
		const criticalCount = (
			Array.isArray( problems ) ? problems : []
		).filter( ( item ) => 'critical' === item.severity ).length;
		return el(
			'div',
			{ className: 'mds-ui-control-center' },
			el(
				'section',
				{ className: 'mds-ui-service-health' },
				el(
					'h2',
					null,
					criticalCount > 0
						? __( 'Critical issues need attention', 'mds-admin-ui' )
						: __( 'Suite health', 'mds-admin-ui' )
				),
				el(
					'div',
					{ className: 'mds-ui-service-health-grid' },
					( Array.isArray( health ) ? health : [] )
						.slice( 0, 4 )
						.map( ( item, index ) =>
							el( KpiCard, {
								key: item.id || index,
								id: item.id || index,
								label: item.label || item.title,
								value:
									item.value ||
									item.status ||
									__( 'Healthy', 'mds-admin-ui' ),
								sub: item.sub,
								tone: item.tone || item.status,
								className: 'mds-ui-service-health-item',
							} )
						)
				)
			),
			el(
				'div',
				{ className: 'mds-ui-portal-split' },
				el( PortalQueue, {
					title: __( 'Problem queue', 'mds-admin-ui' ),
					items: problems,
				} ),
				el(
					'section',
					{ className: 'mds-ui-portal-section' },
					el( 'h2', null, __( 'Affected areas', 'mds-admin-ui' ) ),
					( Array.isArray( affected ) ? affected : [] ).length === 0
						? el(
								'p',
								{ className: 'description' },
								__(
									'No affected services are currently reported.',
									'mds-admin-ui'
								)
						  )
						: el(
								'ul',
								{ className: 'mds-ui-affected-list' },
								affected.map( ( item, index ) =>
									el(
										'li',
										{ key: item.id || index },
										item.title || item.label
									)
								)
						  )
				)
			),
			el(
				'section',
				{ className: 'mds-ui-portal-section' },
				el(
					'h2',
					null,
					__( 'Recent administrative activity', 'mds-admin-ui' )
				),
				( Array.isArray( activity ) ? activity : [] ).length === 0
					? el(
							'p',
							{ className: 'description' },
							__(
								'Administrative activity will appear here.',
								'mds-admin-ui'
							)
					  )
					: el(
							'ul',
							{ className: 'mds-ui-recent-list' },
							activity
								.slice( 0, 5 )
								.map( ( item, index ) =>
									el(
										'li',
										{ key: item.id || index },
										item.title || item.label
									)
								)
					  )
			),
			el( HealthyCompletedSection, { items: healthy } ),
			children
		);
	}

	/**
	 * Instant-Render Studio Modal Dashboard (zero blocking "Loading..." screen, zero external plugin widget hooks).
	 * Provides immediate KPI overview, prioritized next-step Goals checklist, and 1-click jump actions.
	 * @param {Object} root0
	 * @param {*}      root0.title
	 * @param {*}      root0.subtitle
	 * @param {*}      root0.refreshing
	 * @param {*}      root0.kpis
	 * @param {*}      root0.goals
	 * @param {*}      root0.impactText
	 * @param {*}      root0.children
	 */
	function StudioOverview( {
		title,
		subtitle,
		refreshing,
		kpis,
		goals,
		impactText,
		children,
	} ) {
		const goalList = Array.isArray( goals ) ? goals : [];
		const doneCount = goalList.filter( ( g ) => !! g.done ).length;
		const pct =
			goalList.length > 0
				? Math.round( ( doneCount / goalList.length ) * 100 )
				: 100;
		const valueText =
			doneCount +
			' of ' +
			goalList.length +
			' goals complete (' +
			pct +
			'%)';

		return el(
			'div',
			{ className: 'mds-ui-studio-dashboard' },
			el(
				'div',
				{ className: 'mds-ui-card', style: { marginBottom: '16px' } },
				el(
					'div',
					{
						style: {
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'center',
							gap: '12px',
							flexWrap: 'wrap',
							marginBottom: '12px',
						},
					},
					el(
						'div',
						null,
						el(
							'h3',
							{ style: { margin: '0 0 4px', fontSize: '15px' } },
							title ||
								__( 'Overview & Next Steps', 'mds-admin-ui' )
						),
						subtitle &&
							el(
								'p',
								{
									style: {
										margin: 0,
										color: '#50575e',
										fontSize: '13px',
									},
								},
								subtitle
							)
					),
					refreshing &&
						el(
							'span',
							{
								className: 'mds-ui-sync-pill',
								'aria-live': 'polite',
							},
							__( 'Updating live stats…', 'mds-admin-ui' )
						)
				),
				Array.isArray( kpis ) &&
					kpis.length > 0 &&
					el( KpiGrid, { items: kpis } )
			),
			goalList.length > 0 &&
				el(
					'div',
					{
						className: 'mds-ui-card',
						style: { marginBottom: '16px' },
					},
					el(
						'div',
						{
							style: {
								display: 'flex',
								justifyContent: 'space-between',
								alignItems: 'center',
								marginBottom: '10px',
								gap: '12px',
							},
						},
						el(
							'strong',
							{ style: { fontSize: '14px' } },
							__( 'Priority Goals', 'mds-admin-ui' )
						),
						el(
							'span',
							{
								style: {
									fontSize: '12px',
									fontWeight: 600,
									color: pct === 100 ? '#006b24' : '#2271b1',
								},
							},
							doneCount +
								' / ' +
								goalList.length +
								' (' +
								pct +
								'%)'
						)
					),
					el(
						'div',
						{
							className: 'mds-ui-progress-track',
							role: 'progressbar',
							'aria-label': __(
								'Priority Goals',
								'mds-admin-ui'
							),
							'aria-valuenow': pct,
							'aria-valuemin': 0,
							'aria-valuemax': 100,
							'aria-valuetext': valueText,
						},
						el( 'div', {
							className: 'mds-ui-progress-fill',
							style: { width: pct + '%' },
						} )
					),
					el(
						'ul',
						{ className: 'mds-ui-goal-list' },
						goalList.map( ( g, idx ) =>
							el(
								'li',
								{
									key: g.id || idx,
									className:
										'mds-ui-goal-item' +
										( g.done ? ' is-done' : '' ),
								},
								el(
									'span',
									{
										className: 'mds-ui-goal-check',
										'aria-hidden': 'true',
									},
									g.done ? '✓' : '○'
								),
								el(
									'div',
									{ className: 'mds-ui-goal-text' },
									el( 'strong', null, g.label ),
									g.hint &&
										el(
											'span',
											{ className: 'mds-ui-goal-hint' },
											g.hint
										)
								),
								g.onAction &&
									el(
										'button',
										{
											type: 'button',
											className:
												'button button-small ' +
												( g.done
													? 'button-secondary'
													: 'button-primary' ),
											onClick: g.onAction,
										},
										g.actionLabel ||
											( g.done
												? __( 'Review', 'mds-admin-ui' )
												: __( 'Open', 'mds-admin-ui' ) )
									)
							)
						)
					)
				),
			children || null,
			impactText && el( ImpactBox, { text: impactText } )
		);
	}

	/**
	 * Canonical 92vw x 86vh White-Label Tokenized CPT App-Modal Shell (sdk/ui v2.4.0).
	 *
	 * Enforces wp-admin-ui.md + wp-accessibility-508.md:
	 * - Semantic <header>, optional <nav role="tablist">, <main>, and <footer>
	 * - Inline currentColor MDS SVG logo (zero <img> + filter:invert)
	 * - SemVer version badge, WCAG AA environment pill, approved tier pill, ghost header actions
	 * - Built-in WCAG 2.4.7 Tab/Shift+Tab focus trap, Escape close, and return-focus on close
	 * @param {Object} groupIds
	 * @param {Object} requestedOrder
	 */
	function normalizeToolkitGroupOrder( groupIds, requestedOrder = [] ) {
		const available = Array.from(
			new Set(
				( Array.isArray( groupIds ) ? groupIds : [] )
					.filter( Boolean )
					.map( String )
			)
		);
		const requested = Array.isArray( requestedOrder )
			? requestedOrder.map( String )
			: [];
		return requested
			.filter(
				( id, index ) =>
					available.includes( id ) &&
					requested.indexOf( id ) === index
			)
			.concat( available.filter( ( id ) => ! requested.includes( id ) ) );
	}

	function moveToolkitGroupOrder( order, groupId, targetOrDirection ) {
		const next = ( Array.isArray( order ) ? order : [] ).slice();
		const from = next.indexOf( groupId );
		if ( from < 0 ) {
			return next;
		}
		let to =
			typeof targetOrDirection === 'number'
				? Math.max(
						0,
						Math.min( next.length - 1, from + targetOrDirection )
				  )
				: next.indexOf( String( targetOrDirection ) );
		if ( 'home' === targetOrDirection ) {
			to = 0;
		} else if ( 'end' === targetOrDirection ) {
			to = next.length - 1;
		}
		if ( to < 0 || to === from ) {
			return next;
		}
		next.splice( from, 1 );
		next.splice( to, 0, groupId );
		return next;
	}

	function isToolkitSettingsItem( item ) {
		return /settings|configuration|preferences/i.test(
			String( ( item && item.id ) || '' ) +
				' ' +
				String( ( item && item.label ) || '' )
		);
	}

	function sortToolkitItems( left, right ) {
		const leftSettings = isToolkitSettingsItem( left );
		const rightSettings = isToolkitSettingsItem( right );
		return leftSettings === rightSettings
			? String( left.label || '' ).localeCompare(
					String( right.label || '' ),
					undefined,
					{ sensitivity: 'base' }
			  )
			: leftSettings
			? 1
			: -1;
	}

	function ToolkitNavigation( {
		title = 'Toolkit',
		navItems = [],
		navGroups = [],
		activeNav,
		onNavChange,
	} ) {
		const hasItems = Array.isArray( navItems ) && navItems.length > 0;
		const hasGroups = Array.isArray( navGroups ) && navGroups.length > 0;
		if ( ! hasItems && ! hasGroups ) {
			return null;
		}
		const renderNavButton = ( item ) =>
			el(
				'li',
				{ key: item.id, className: 'mds-ui-app-modal-nav-item' },
				el(
					item.href ? 'a' : 'button',
					{
						type: item.href ? undefined : 'button',
						href: item.href || undefined,
						'aria-current':
							item.href && activeNav === item.id
								? 'page'
								: undefined,
						'aria-pressed': ! item.href
							? activeNav === item.id
								? 'true'
								: 'false'
							: undefined,
						className:
							'mds-ui-app-modal-nav-btn' +
							( activeNav === item.id ? ' is-active' : '' ),
						onClick: item.href
							? undefined
							: () => onNavChange && onNavChange( item.id ),
					},
					el(
						'span',
						{
							className: 'mds-ui-app-modal-nav-icon',
							'aria-hidden': 'true',
						},
						item.ai && el( AiIcon, { size: 16 } ),
						! item.ai &&
							item.faIcon &&
							el( StudioIcon, { name: item.faIcon, size: 16 } ),
						! item.ai &&
							! item.faIcon &&
							item.icon &&
							el( 'span', {
								className: 'dashicons ' + item.icon,
							} )
					),
					el(
						'span',
						{ className: 'mds-ui-app-modal-nav-label' },
						item.label
					),
					item.badge &&
						el(
							'span',
							{ className: 'mds-ui-nav-count' },
							item.badge
						),
					item.tier &&
						el( TierBadge, {
							tier: item.tier,
							unlocked: item.unlocked,
						} )
				)
			);
		return el(
			'nav',
			{
				className: 'mds-ui-app-modal-nav',
				'aria-label': title + ' sections',
			},
			hasItems &&
				el(
					'ul',
					{ className: 'mds-ui-app-modal-nav-fixed' },
					navItems.map( renderNavButton )
				),
			hasItems &&
				hasGroups &&
				el( 'div', {
					className: 'mds-ui-app-modal-nav-divider',
					'aria-hidden': 'true',
				} ),
			el(
				'ul',
				{ className: 'mds-ui-app-modal-nav-tree' },
				navGroups.map( ( group ) => {
					const id = group.id || group.heading || 'group';
					const collapsed = !! group.collapsed;
					return el(
						'li',
						{
							key: id,
							className:
								'mds-ui-app-modal-nav-group-wrap' +
								( group.dragging ? ' is-dragging' : '' ),
							'data-group-id': id,
							onDragOver: ( event ) => {
								if ( group.onDrop ) {
									event.preventDefault();
								}
							},
							onDrop: ( event ) => {
								event.preventDefault();
								const source =
									event.dataTransfer &&
									event.dataTransfer.getData( 'text/plain' );
								if ( source && group.onDrop ) {
									group.onDrop( source, id );
								}
							},
						},
						el(
							'div',
							{ className: 'mds-ui-app-modal-nav-group' },
							el(
								'button',
								{
									type: 'button',
									className:
										'mds-ui-app-modal-nav-group-toggle',
									'aria-expanded': collapsed
										? 'false'
										: 'true',
									'aria-controls': 'toolkit-group-' + id,
									onClick: () =>
										group.onToggle && group.onToggle( id ),
								},
								el(
									'span',
									{
										className:
											'mds-ui-app-modal-nav-chevron',
										'aria-hidden': 'true',
									},
									collapsed ? '▸' : '▾'
								),
								el(
									'span',
									{
										className:
											'mds-ui-app-modal-nav-group-identity',
									},
									group.brandIconSvg
										? el( 'span', {
												className:
													'mds-ui-app-modal-nav-group-brand',
												'aria-hidden': 'true',
												dangerouslySetInnerHTML: {
													__html: group.brandIconSvg,
												},
										  } )
										: group.faIcon &&
												el( StudioIcon, {
													name: group.faIcon,
													size: 17,
												} ),
									el(
										'span',
										{
											className:
												'mds-ui-app-modal-nav-group-name',
										},
										group.heading || group.group
									)
								),
								el(
									'span',
									{
										className:
											'mds-ui-app-modal-nav-group-count',
										'aria-label':
											( group.items || [] ).length +
											' items',
									},
									String( ( group.items || [] ).length )
								)
							),
							el(
								'button',
								{
									type: 'button',
									className:
										'mds-ui-app-modal-nav-group-handle',
									draggable: true,
									'aria-label':
										'Move ' +
										( group.heading ||
											group.group ||
											'group' ) +
										'. Use Up and Down arrow keys or drag.',
									onDragStart: ( event ) => {
										if ( event.dataTransfer ) {
											event.dataTransfer.effectAllowed =
												'move';
											event.dataTransfer.setData(
												'text/plain',
												id
											);
										}
										if ( group.onDragStart ) {
											group.onDragStart( id );
										}
									},
									onDragEnd: () =>
										group.onDragEnd && group.onDragEnd(),
									onKeyDown: ( event ) => {
										if ( ! group.onMove ) {
											return;
										}
										if (
											'ArrowUp' === event.key ||
											'ArrowDown' === event.key ||
											'Home' === event.key ||
											'End' === event.key
										) {
											event.preventDefault();
											group.onMove(
												id,
												'ArrowUp' === event.key
													? -1
													: 'ArrowDown' === event.key
													? 1
													: 'Home' === event.key
													? 'home'
													: 'end'
											);
										}
									},
								},
								'⠿'
							)
						),
						! collapsed &&
							el(
								'ul',
								{
									id: 'toolkit-group-' + id,
									className:
										'mds-ui-app-modal-nav-group-items',
								},
								( group.items || [] ).map( renderNavButton )
							)
					);
				} )
			)
		);
	}

	/**
	 * Accessible slide-out panel for record details and operational management.
	 * @param root0
	 * @param root0.isOpen
	 * @param root0.onClose
	 * @param root0.title
	 * @param root0.subtitle
	 * @param root0.icon
	 * @param root0.headerActions
	 * @param root0.footer
	 * @param root0.side
	 * @param root0.width
	 * @param root0.loading
	 * @param root0.loadingContent
	 * @param root0.closeLabel
	 * @param root0.ariaLabel
	 * @param root0.className
	 * @param root0.bodyClassName
	 * @param root0.children
	 */
	function DrawerShell( {
		isOpen,
		onClose,
		title,
		subtitle,
		icon,
		headerActions,
		footer,
		side = 'right',
		width = '860px',
		loading = false,
		loadingContent = null,
		closeLabel = __( 'Close panel', 'mds-admin-ui' ),
		ariaLabel = '',
		className = '',
		bodyClassName = '',
		children,
	} ) {
		const panelRef = useRef( null );
		const closeRef = useRef( null );
		const previousFocusRef = useRef( null );
		const previousOverflowRef = useRef( '' );
		const onCloseRef = useRef( onClose );
		onCloseRef.current = onClose;

		useEffect( () => {
			if ( ! isOpen ) {
				return undefined;
			}

			previousFocusRef.current =
				document.activeElement &&
				document.activeElement !== document.body
					? document.activeElement
					: null;
			previousOverflowRef.current = document.body.style.overflow;
			document.body.style.overflow = 'hidden';

			const focusTimer = window.setTimeout( () => {
				if (
					closeRef.current &&
					typeof closeRef.current.focus === 'function'
				) {
					closeRef.current.focus();
				}
			}, 0 );

			const onKeyDown = ( event ) => {
				if ( event.key === 'Escape' ) {
					event.preventDefault();
					if ( onCloseRef.current ) {
						onCloseRef.current();
					}
					return;
				}
				if ( event.key !== 'Tab' || ! panelRef.current ) {
					return;
				}
				const focusable = Array.from(
					panelRef.current.querySelectorAll(
						'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
					)
				).filter( ( node ) => node.offsetParent !== null );
				if ( ! focusable.length ) {
					return;
				}
				const first = focusable[ 0 ];
				const last = focusable[ focusable.length - 1 ];
				if ( event.shiftKey && document.activeElement === first ) {
					event.preventDefault();
					last.focus();
				} else if (
					! event.shiftKey &&
					document.activeElement === last
				) {
					event.preventDefault();
					first.focus();
				}
			};

			document.addEventListener( 'keydown', onKeyDown );
			return () => {
				window.clearTimeout( focusTimer );
				document.removeEventListener( 'keydown', onKeyDown );
				document.body.style.overflow = previousOverflowRef.current;
				const previousFocus = previousFocusRef.current;
				if (
					previousFocus &&
					typeof previousFocus.focus === 'function'
				) {
					previousFocus.focus();
				}
			};
		}, [ isOpen ] );

		if ( ! isOpen ) {
			return null;
		}

		const drawer = el(
			'div',
			{
				className:
					'mds-ui-drawer-backdrop' +
					( className ? ' ' + className : '' ),
				onClick: ( event ) => {
					if (
						event.target === event.currentTarget &&
						typeof onClose === 'function'
					) {
						onClose();
					}
				},
			},
			el(
				'aside',
				{
					ref: panelRef,
					className:
						'mds-ui-drawer is-' +
						( side === 'left' ? 'left' : 'right' ),
					style: { '--mds-ui-drawer-width': width },
					role: 'dialog',
					'aria-modal': 'true',
					'aria-label': ariaLabel || title || closeLabel,
					'aria-busy': loading ? 'true' : undefined,
				},
				el(
					'header',
					{ className: 'mds-ui-drawer__header' },
					el(
						'div',
						{ className: 'mds-ui-drawer__heading' },
						icon &&
							el(
								'span',
								{
									className: 'mds-ui-drawer__icon',
									'aria-hidden': 'true',
								},
								icon
							),
						el(
							'div',
							{ className: 'mds-ui-drawer__titles' },
							title &&
								el(
									'h2',
									{ className: 'mds-ui-drawer__title' },
									title
								),
							subtitle &&
								el(
									'p',
									{ className: 'mds-ui-drawer__subtitle' },
									subtitle
								)
						)
					),
					el(
						'div',
						{ className: 'mds-ui-drawer__header-actions' },
						headerActions,
						el(
							'button',
							{
								ref: closeRef,
								type: 'button',
								className: 'mds-ui-drawer__close',
								onClick: onClose,
								'aria-label': closeLabel,
							},
							'×'
						)
					)
				),
				el(
					'div',
					{
						className:
							'mds-ui-drawer__body' +
							( loading ? ' is-loading' : '' ) +
							( bodyClassName ? ' ' + bodyClassName : '' ),
					},
					loading ? loadingContent : children
				),
				footer &&
					el(
						'footer',
						{ className: 'mds-ui-drawer__footer' },
						footer
					)
			)
		);

		return createPortal && document.body
			? createPortal( drawer, document.body )
			: drawer;
	}

	function resolveUiVariant( registry, kind, family ) {
		const normalized = String( kind || '' ).toLowerCase();
		const Component = registry[ normalized ];
		if ( Component ) {
			return Component;
		}
		/* eslint-disable no-console */
		if ( 'undefined' !== typeof console && console.warn ) {
			console.warn(
				'MdsAdminUi.' +
					family +
					' received unsupported kind "' +
					kind +
					'".'
			);
		}
		/* eslint-enable no-console */
		return null;
	}

	function Shell( { kind = 'page', ...props } ) {
		const registry = {
			page:
				props.extensionCore || props.extensions
					? ExtensionPageShell
					: PageShell,
			settings: SettingsShell,
			workspace: WorkspaceShell,
			drawer: DrawerShell,
			studio: StudioModalShell,
		};
		const Component = resolveUiVariant( registry, kind, 'Shell' );
		return Component ? el( Component, props ) : null;
	}

	function Card( { kind = 'standard', ...props } ) {
		const registry = {
			standard: StandardCard,
			deck: DeckSectionCard,
			accordion: AccordionCard,
			dashboard: DashboardWidgetCard,
			provider: IntegrationProviderCard,
		};
		const Component = resolveUiVariant( registry, kind, 'Card' );
		return Component ? el( Component, props ) : null;
	}

	function Deck( { kind = 'dashboard', ...props } ) {
		const registry = {
			dashboard: DashboardDeck,
			settings: SettingsDeck,
		};
		const Component = resolveUiVariant( registry, kind, 'Deck' );
		return Component ? el( Component, props ) : null;
	}

	function StudioModalShell( {
		isOpen,
		onClose,
		title,
		recordTitle,
		upc,
		version,
		env,
		tier,
		tierLabel,
		iconSvg,
		faIcon,
		headerActions,
		navItems,
		navGroups,
		activeNav,
		onNavChange,
		footerLeft,
		footerRight,
		children,
	} ) {
		const frameRef = wp.element.useRef( null );
		const prevFocusRef = wp.element.useRef( null );

		useEffect( () => {
			if ( ! isOpen ) {
				return undefined;
			}
			const frame = frameRef.current;
			prevFocusRef.current = frame
				? frame.ownerDocument.activeElement
				: null;
			if ( frame ) {
				const focusable = frame.querySelectorAll(
					'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
				);
				if (
					focusable.length > 0 &&
					typeof focusable[ 0 ].focus === 'function'
				) {
					focusable[ 0 ].focus();
				}
			}

			const onKeyDown = ( e ) => {
				if ( 'Escape' === e.key ) {
					e.preventDefault();
					if ( onClose ) {
						onClose();
					}
					return;
				}
				if ( 'Tab' === e.key && frameRef.current ) {
					const nodes = Array.from(
						frameRef.current.querySelectorAll(
							'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
						)
					).filter( ( n ) => n.offsetParent !== null );
					if ( nodes.length === 0 ) {
						return;
					}
					const first = nodes[ 0 ];
					const last = nodes[ nodes.length - 1 ];
					const activeElement =
						frameRef.current.ownerDocument.activeElement;
					if ( e.shiftKey && activeElement === first ) {
						e.preventDefault();
						last.focus();
					} else if ( ! e.shiftKey && activeElement === last ) {
						e.preventDefault();
						first.focus();
					}
				}
			};
			window.addEventListener( 'keydown', onKeyDown );
			return () => {
				window.removeEventListener( 'keydown', onKeyDown );
				if (
					prevFocusRef.current &&
					typeof prevFocusRef.current.focus === 'function'
				) {
					prevFocusRef.current.focus();
				}
			};
		}, [ isOpen, onClose ] );

		if ( ! isOpen ) {
			return null;
		}

		const resolvedEnv = (
			env ||
			( function () {
				const h =
					window.location && window.location.hostname
						? window.location.hostname.toLowerCase()
						: '';
				if (
					h === 'localhost' ||
					h === '127.0.0.1' ||
					h.endsWith( '.local' ) ||
					h.endsWith( '.test' )
				) {
					return 'dev';
				}
				if ( h.startsWith( 'sqa.' ) || h.startsWith( 'staging.' ) ) {
					return 'sqa';
				}
				return 'prod';
			} )()
		).toLowerCase();
		const envLabel =
			'dev' === resolvedEnv
				? 'DEV'
				: 'sqa' === resolvedEnv
				? 'SQA'
				: 'PRODUCTION';
		const envClass =
			'dev' === resolvedEnv
				? 'is-dev'
				: 'sqa' === resolvedEnv
				? 'is-sqa'
				: 'is-prod';
		const normTier = String( tier || '' ).toLowerCase();
		const tierClass = normTier ? 'is-tier-' + normTier : 'is-tier-free';
		const displayTier =
			tierLabel || ( normTier ? normTier.toUpperCase() : '' );
		const verText = version
			? String( version ).startsWith( 'v' )
				? String( version )
				: 'v' + String( version )
			: '';
		const hasGroups = Array.isArray( navGroups ) && navGroups.length > 0;
		const hasNav =
			hasGroups || ( Array.isArray( navItems ) && navItems.length > 0 );

		return el(
			'div',
			{
				className: 'mds-ui-app-modal-backdrop',
				role: 'dialog',
				'aria-modal': 'true',
				'aria-label': title || 'Studio',
				onClick: ( e ) => {
					if ( e.target === e.currentTarget && onClose ) {
						onClose();
					}
				},
			},
			el(
				'div',
				{
					ref: frameRef,
					className: 'mds-ui-app-modal-frame',
				},
				el(
					'header',
					{ className: 'mds-ui-app-modal-header' },
					el(
						'div',
						{ className: 'mds-ui-app-modal-brand' },
						faIcon
							? el( StudioIcon, {
									name: faIcon,
									size: 20,
									style: {
										color: 'var(--mds-ui-header-text, #ffffff)',
									},
							  } )
							: iconSvg &&
									el( 'span', {
										className: 'mds-ui-app-modal-logo',
										'aria-hidden': 'true',
										dangerouslySetInnerHTML: {
											__html: iconSvg,
										},
									} ),
						el(
							'strong',
							{ className: 'mds-ui-app-modal-title' },
							title || 'Studio'
						),
						recordTitle &&
							el(
								'span',
								{
									className: 'mds-ui-app-modal-sep',
									'aria-hidden': 'true',
								},
								'/'
							),
						recordTitle &&
							el(
								'span',
								{ className: 'mds-ui-app-modal-record' },
								recordTitle
							),
						upc &&
							el(
								'code',
								{ className: 'mds-ui-app-modal-upc' },
								upc
							)
					),
					el(
						'div',
						{ className: 'mds-ui-app-modal-meta' },
						displayTier &&
							el(
								'span',
								{
									className:
										'mds-ui-header-pill ' + tierClass,
								},
								displayTier
							),
						verText &&
							el(
								'span',
								{ className: 'mds-ui-header-pill is-ver' },
								verText
							),
						el(
							'span',
							{ className: 'mds-ui-header-pill ' + envClass },
							envLabel
						),
						headerActions || null,
						el(
							'button',
							{
								type: 'button',
								className: 'mds-ui-app-modal-close',
								'aria-label': 'Close ' + ( title || 'Studio' ),
								onClick: onClose,
							},
							'✕'
						)
					)
				),
				el(
					'div',
					{ className: 'mds-ui-app-modal-body' },
					hasNav &&
						el( ToolkitNavigation, {
							title: title || 'Studio',
							navItems,
							navGroups,
							activeNav,
							onNavChange,
						} ),
					el(
						'div',
						{
							className: 'mds-ui-app-modal-main',
							role: 'tabpanel',
						},
						children
					)
				),
				el(
					'footer',
					{ className: 'mds-ui-app-modal-footer' },
					el(
						'span',
						null,
						footerLeft ||
							'© 2026 Musty Dungeon Studios (Walton International Business Group LLC)'
					),
					el(
						'span',
						null,
						footerRight ||
							( title || 'Studio' ) +
								( verText ? ' ' + verText : '' )
					)
				)
			)
		);
	}

	function ToolkitOverview( {
		postType,
		readiness = [],
		contributions = [],
		recent = [],
		onNavigate,
	} ) {
		const checks = Array.isArray( readiness ) ? readiness : [];
		const missing = checks.filter( ( check ) => ! check.done );
		const complete = checks.length - missing.length;
		const score = checks.length
			? Math.round( ( complete / checks.length ) * 100 )
			: 100;
		const goals = missing.map( ( check ) => ( {
			id: check.id || check.label,
			label: check.label,
			hint:
				check.hint ||
				__(
					'Complete this item on the record editor.',
					'mds-admin-ui'
				),
			done: false,
			actionLabel: __( 'Review Record', 'mds-admin-ui' ),
			onAction: check.onAction,
		} ) );
		const sections = [
			{
				id: 'readiness',
				title: __( 'Record Readiness', 'mds-admin-ui' ),
				span: 'full',
				render: () =>
					el(
						Fragment,
						null,
						el( KpiGrid, {
							items: [
								{
									id: 'score',
									label: __( 'Readiness', 'mds-admin-ui' ),
									value: score + '%',
									tone: 100 === score ? 'success' : 'warn',
								},
								{
									id: 'missing',
									label: __(
										'Needs Attention',
										'mds-admin-ui'
									),
									value: String( missing.length ),
									tone: missing.length ? 'warn' : 'success',
								},
								{
									id: 'tools',
									label: __(
										'Connected Tools',
										'mds-admin-ui'
									),
									value: String( contributions.length ),
								},
							],
						} ),
						goals.length > 0
							? el( GoalsCard, {
									title: __(
										'Missing or Invalid Fields',
										'mds-admin-ui'
									),
									goals,
							  } )
							: el(
									SettingsNotice,
									{ status: 'success' },
									__(
										'The core record fields are ready.',
										'mds-admin-ui'
									)
							  )
					),
			},
			missing.length > 0 && {
				id: 'next-action',
				title: __( 'Recommended Next Action', 'mds-admin-ui' ),
				tone: 'warn',
				render: () =>
					el( NextActionCard, {
						item: {
							title: missing[ 0 ].label,
							description:
								missing[ 0 ].hint ||
								__(
									'Complete this field before continuing the release workflow.',
									'mds-admin-ui'
								),
							primary_action: missing[ 0 ].onAction
								? {
										label: __(
											'Review Record',
											'mds-admin-ui'
										),
										onClick: missing[ 0 ].onAction,
								  }
								: null,
						},
					} ),
			},
		].filter( Boolean );
		( Array.isArray( contributions ) ? contributions : [] ).forEach(
			( contribution ) => {
				sections.push( {
					id: 'tool-' + contribution.id,
					title: contribution.label,
					render: () =>
						el(
							'div',
							{ className: 'mds-ui-toolkit-contribution' },
							contribution.description &&
								el( 'p', null, contribution.description ),
							contribution.firstItem &&
								el(
									'button',
									{
										type: 'button',
										className: 'button button-primary',
										onClick: () =>
											onNavigate &&
											onNavigate(
												contribution.firstItem.id
											),
									},
									__( 'Open', 'mds-admin-ui' ) +
										' ' +
										contribution.label
								)
						),
				} );
			}
		);
		if ( recent.length > 0 ) {
			sections.push( {
				id: 'recent',
				title: __( 'Recent Toolkit Activity', 'mds-admin-ui' ),
				span: 'full',
				render: () =>
					el(
						'ul',
						{ className: 'mds-ui-recent-list' },
						recent.slice( 0, 5 ).map( ( entry, index ) =>
							el(
								'li',
								{ key: entry.id || index },
								el(
									'button',
									{
										type: 'button',
										className: 'button-link',
										onClick: () =>
											onNavigate &&
											onNavigate( entry.id ),
									},
									entry.label
								),
								entry.visitedAt &&
									el( 'span', null, entry.visitedAt )
							)
						)
					),
			} );
		}
		return el(
			'div',
			{ className: 'mds-ui-toolkit-overview' },
			el( DashboardDeck, {
				screenId: 'toolkit-overview-' + ( postType || 'record' ),
				storageKey: 'toolkit-overview-' + ( postType || 'record' ),
				columns: 2,
				maxColumns: 2,
				sections,
			} ),
			complete > 0 &&
				complete === checks.length &&
				el( HealthyCompletedSection, {
					items: checks.map( ( check ) => ( {
						id: check.label,
						title: check.label,
						is_healthy: true,
					} ) ),
					label: __( 'Healthy / Completed', 'mds-admin-ui' ),
				} )
		);
	}

	/**
	 * Reusable modal/page Toolkit host for global and record contexts.
	 * @param {Object} root0
	 * @param {*}      root0.hostNamespaces
	 * @param {*}      root0.mode
	 * @param {*}      root0.postId
	 * @param {*}      root0.postType
	 * @param {*}      root0.postTitle
	 * @param {*}      root0.upc
	 * @param {*}      root0.context
	 * @param {*}      root0.title
	 * @param {*}      root0.triggerLabel
	 * @param {*}      root0.iconSvg
	 * @param {*}      root0.overview
	 * @param {*}      root0.initialSection
	 * @param {*}      root0.screenId
	 * @param {*}      root0.storageKey
	 * @param {*}      root0.preferencePath
	 * @param {*}      root0.preferenceGetPath
	 * @param {*}      root0.preferenceSavePath
	 */
	function RecordToolkit( {
		hostNamespaces = [ 'release-studio' ],
		mode = 'modal',
		postId,
		postType = 'global',
		postTitle,
		upc,
		context = {},
		title = '',
		triggerLabel = '',
		iconSvg,
		overview = null,
		initialSection = 'overview',
		screenId = '',
		storageKey = '',
		preferencePath = '',
		preferenceGetPath = '',
		preferenceSavePath = '',
	} ) {
		const [ revision, setRevision ] = useState( 0 );
		const [ isOpen, setIsOpen ] = useState( false );
		const [ draggingGroup, setDraggingGroup ] = useState( '' );
		const namespaces = Array.isArray( hostNamespaces )
			? hostNamespaces
			: [ hostNamespaces ];
		const activeStorageKey =
			storageKey ||
			'mds-toolkit-active-' +
				( postType || 'global' ) +
				'-' +
				( postId || 0 );
		const preferenceScreenId = screenId || activeStorageKey;
		const [ activeNav, setActiveNav ] = useState( initialSection || '' );
		const triggerRef = useRef( null );
		const renderMode = 'page' === mode ? 'page' : 'modal';

		const toolkitConfig =
			namespaces.reduce( ( found, namespace ) => {
				if ( found ) {
					return found;
				}
				const candidate =
					window.MdsExtensionRegistry &&
					typeof window.MdsExtensionRegistry.getToolkitConfig ===
						'function'
						? window.MdsExtensionRegistry.getToolkitConfig(
								namespace
						  )
						: {};
				return candidate && Object.keys( candidate ).length > 0
					? candidate
					: null;
			}, null ) || {};
		const contextConfigs = toolkitConfig.contexts || {};
		const contextConfig = Array.isArray( contextConfigs )
			? contextConfigs.find(
					( item ) =>
						item &&
						( item.id === postType ||
							item.postType === postType ||
							item.type === postType )
			  ) || {}
			: contextConfigs[ postType ] || {};
		const toolkitTitle =
			title || contextConfig.title || toolkitConfig.title || 'Toolkit';
		const toolkitTriggerLabel =
			triggerLabel ||
			contextConfig.triggerLabel ||
			toolkitConfig.triggerLabel ||
			toolkitTitle;
		const toolkitIconSvg =
			iconSvg || contextConfig.iconSvg || toolkitConfig.iconSvg || '';
		const toolkitPreferencePath =
			preferencePath || toolkitConfig.preferencePath || '';
		const toolkitPreferenceGetPath =
			preferenceGetPath || toolkitConfig.preferenceGetPath || '';
		const toolkitPreferenceSavePath =
			preferenceSavePath || toolkitConfig.preferenceSavePath || '';
		const toolkitContext = Object.assign( {}, context, {
			mode: renderMode,
			contextType: postType || 'global',
			contextId: postId || context.id || 0,
			postId: postId || 0,
			postType: postType || 'global',
			postTitle: postTitle || '',
			upc: upc || '',
		} );

		useEffect( () => {
			const unsubscribe = [];
			if (
				window.MdsExtensionRegistry &&
				typeof window.MdsExtensionRegistry.subscribe === 'function'
			) {
				unsubscribe.push(
					window.MdsExtensionRegistry.subscribe( () =>
						setRevision( ( value ) => value + 1 )
					)
				);
			}
			if (
				window.MdsStudioRegistry &&
				typeof window.MdsStudioRegistry.subscribe === 'function'
			) {
				unsubscribe.push(
					window.MdsStudioRegistry.subscribe( () =>
						setRevision( ( value ) => value + 1 )
					)
				);
			}
			return () => unsubscribe.forEach( ( fn ) => fn && fn() );
		}, [] );

		const modals = namespaces.reduce( ( list, namespace ) => {
			const registered = window.MdsExtensionRegistry
				? window.MdsExtensionRegistry.getCptModals(
						namespace,
						postType
				  )
				: [];
			return list.concat( registered || [] );
		}, [] );
		const legacySections = (
			'global' !== postType && window.MdsStudioRegistry
				? window.MdsStudioRegistry.getSections( postType )
				: []
		).filter( ( section ) => {
			const group = String(
				section.group || section.label || ''
			).toLowerCase();
			return ! modals.some( ( modal ) => {
				const label = String( modal.label || '' ).toLowerCase();
				return (
					group &&
					( label.includes( group ) ||
						group.includes( label.replace( /\s+studio$/, '' ) ) )
				);
			} );
		} );
		const seen = new Set();
		const contributions = modals
			.concat(
				legacySections.map( ( section ) => ( {
					id: section.id,
					label: section.group || section.label,
					faIcon: '',
					priority: section.order,
					navItems: [
						{
							id: section.id,
							label: section.label,
							icon: section.icon,
							legacyRender: section.render,
						},
					],
				} ) )
			)
			.filter( ( item ) => {
				if ( ! item || ! item.id || seen.has( item.id ) ) {
					return false;
				}
				seen.add( item.id );
				return true;
			} )
			.sort(
				( a, b ) =>
					( Number( a.priority || a.order ) || 50 ) -
					( Number( b.priority || b.order ) || 50 )
			);

		const grouped = new Map();
		let overviewContribution = null;
		contributions.forEach( ( contribution ) => {
			const rawItems =
				'function' === typeof contribution.getNavItems
					? contribution.getNavItems( toolkitContext )
					: Array.isArray( contribution.navItems )
					? contribution.navItems
					: [];
			const items = rawItems
				.filter( ( item ) => {
					if (
						[
							'dashboard',
							'overview',
							'artist-dashboard',
						].includes( item.id )
					) {
						if ( ! overviewContribution ) {
							overviewContribution = {
								contribution,
								item: Object.assign( {}, item, {
									id: 'overview',
								} ),
							};
						}
						return false;
					}
					return true;
				} )
				.map( ( item ) =>
					Object.assign( {}, item, {
						id: contribution.id + ':' + item.id,
						label: item.label,
						tier: undefined,
						tierLabel: undefined,
						unlocked: true,
					} )
				)
				.sort( sortToolkitItems );
			if ( 0 === items.length ) {
				return;
			}
			const groupId = String(
				contribution.groupId || contribution.group || contribution.id
			);
			const heading = String(
				contribution.groupLabel ||
					contribution.group ||
					contribution.label ||
					groupId
			);
			const current = grouped.get( groupId ) || {
				id: groupId,
				heading,
				items: [],
				contributions: [],
			};
			current.items = current.items.concat( items );
			current.contributions.push( contribution );
			grouped.set( groupId, current );
		} );
		const defaultGroups = Array.from( grouped.values() )
			.map( ( group ) =>
				Object.assign( {}, group, {
					items: group.items.sort( sortToolkitItems ),
				} )
			)
			.sort( ( left, right ) =>
				left.heading.localeCompare( right.heading, undefined, {
					sensitivity: 'base',
				} )
			);
		const groupIds = defaultGroups.map( ( group ) => group.id );
		const normalizePreferences = ( raw ) => {
			const input = raw && 'object' === typeof raw ? raw : {};
			return {
				groupOrder: normalizeToolkitGroupOrder(
					groupIds,
					input.groupOrder
				),
				collapsed: Array.from(
					new Set(
						( Array.isArray( input.collapsed )
							? input.collapsed
							: []
						).map( String )
					)
				).filter( ( id ) => groupIds.includes( id ) ),
			};
		};
		const defaultPreferences = normalizePreferences( {
			groupOrder: groupIds,
			collapsed: [],
		} );
		const preferenceState = useDeckPreferences( {
			screenId: preferenceScreenId,
			storageKey:
				toolkitPreferencePath || toolkitPreferenceGetPath
					? ''
					: activeStorageKey + '-layout',
			preferencePath: toolkitPreferencePath,
			preferenceGetPath: toolkitPreferenceGetPath,
			preferenceSavePath: toolkitPreferenceSavePath,
			normalize: normalizePreferences,
			defaults: defaultPreferences,
			loadError: __(
				'Could not load Toolkit navigation preferences.',
				'mds-admin-ui'
			),
			saveError: __(
				'Could not save Toolkit navigation preferences.',
				'mds-admin-ui'
			),
		} );
		const orderedGroupIds = normalizeToolkitGroupOrder(
			groupIds,
			preferenceState.prefs.groupOrder
		);
		const orderedGroups = orderedGroupIds
			.map( ( id ) => defaultGroups.find( ( group ) => group.id === id ) )
			.filter( Boolean );
		const overviewItem = {
			id: 'overview',
			label: __( 'Overview', 'mds-admin-ui' ),
			faIcon: 'overview',
		};
		const allNavItems = [ overviewItem ].concat(
			orderedGroups.reduce(
				( items, group ) => items.concat( group.items ),
				[]
			)
		);
		const defaultNav = 'overview';
		const validNav = new Set( allNavItems.map( ( item ) => item.id ) );
		const openToolkit = () => {
			let saved = initialSection || defaultNav;
			try {
				saved =
					window.localStorage &&
					window.localStorage.getItem( activeStorageKey )
						? window.localStorage.getItem( activeStorageKey )
						: saved;
			} catch ( error ) {
				saved = initialSection || defaultNav;
			}
			setActiveNav( validNav.has( saved ) ? saved : defaultNav );
			setIsOpen( true );
		};
		const navigate = ( id ) => {
			if ( ! validNav.has( id ) ) {
				return;
			}
			setActiveNav( id );
			try {
				if ( window.localStorage ) {
					window.localStorage.setItem( activeStorageKey, id );
				}
			} catch ( error ) {
				// Keep navigation usable when storage is unavailable.
			}
		};
		const activeGroup = orderedGroups.find( ( group ) =>
			group.items.some( ( item ) => item.id === activeNav )
		);
		const activeItem =
			activeGroup &&
			activeGroup.items.find( ( item ) => item.id === activeNav );
		const activeContribution = activeGroup
			? activeGroup.contributions.find(
					( contribution ) =>
						contribution.id + ':' ===
						activeItem.id.slice( 0, contribution.id.length + 1 )
			  ) || activeGroup.contributions[ 0 ]
			: null;
		const renderContribution = () => {
			if ( 'overview' === activeNav ) {
				const overviewContext = Object.assign( {}, toolkitContext, {
					contributions: contributions.map( ( contribution ) => ( {
						id: contribution.id,
						label: contribution.label,
						firstItem:
							contribution.navItems && contribution.navItems[ 0 ],
					} ) ),
					onNavigate: navigate,
				} );
				if ( 'function' === typeof overview ) {
					return overview( overviewContext );
				}
				if (
					overview &&
					wp.element.isValidElement &&
					wp.element.isValidElement( overview )
				) {
					return overview;
				}
				if (
					overviewContribution &&
					'function' === typeof overviewContribution.item.legacyRender
				) {
					return overviewContribution.item.legacyRender(
						toolkitContext
					);
				}
				if (
					overviewContribution &&
					'function' ===
						typeof overviewContribution.contribution.render
				) {
					return overviewContribution.contribution.render(
						Object.assign( {}, toolkitContext, {
							activeNav: 'overview',
							onNavChange: ( id ) =>
								navigate(
									overviewContribution.contribution.id +
										':' +
										id
								),
							close: () => setIsOpen( false ),
						} )
					);
				}
				return el(
					ToolkitOverview,
					Object.assign(
						{
							postType,
							postTitle,
							onNavigate: navigate,
							contributions: overviewContext.contributions,
						},
						overview && 'object' === typeof overview ? overview : {}
					)
				);
			}
			if ( activeItem && 'function' === typeof activeItem.legacyRender ) {
				return activeItem.legacyRender( toolkitContext );
			}
			if (
				activeContribution &&
				'function' === typeof activeContribution.render
			) {
				return activeContribution.render(
					Object.assign( {}, toolkitContext, {
						activeNav: activeItem
							? activeItem.id.split( ':' ).slice( 1 ).join( ':' )
							: 'overview',
						onNavChange: ( id ) =>
							navigate( activeContribution.id + ':' + id ),
						close: () => setIsOpen( false ),
					} )
				);
			}
			return null;
		};
		const recent = [];
		try {
			const recentRaw =
				window.localStorage &&
				window.localStorage.getItem( activeStorageKey + '-recent' );
			const parsed = recentRaw ? JSON.parse( recentRaw ) : [];
			recent.push.apply( recent, Array.isArray( parsed ) ? parsed : [] );
		} catch ( error ) {
			// Ignore corrupted navigation history.
		}
		useEffect( () => {
			if ( ! isOpen || ! validNav.has( activeNav ) ) {
				return;
			}
			const item = allNavItems.find(
				( candidate ) => candidate.id === activeNav
			);
			if ( ! item ) {
				return;
			}
			const next = [
				{
					id: activeNav,
					label: item.label,
					visitedAt: new Date().toLocaleString(),
				},
			]
				.concat( recent.filter( ( entry ) => entry.id !== activeNav ) )
				.slice( 0, 5 );
			try {
				if ( window.localStorage ) {
					window.localStorage.setItem(
						activeStorageKey + '-recent',
						JSON.stringify( next )
					);
				}
			} catch ( error ) {
				// Navigation remains usable without recent history.
			}
		}, [ isOpen, activeNav, revision ] );

		if ( 0 === contributions.length ) {
			return null;
		}
		const moveGroup = ( id, target ) => {
			const nextOrder = moveToolkitGroupOrder(
				orderedGroupIds,
				id,
				target
			);
			if ( nextOrder.join( '|' ) === orderedGroupIds.join( '|' ) ) {
				return;
			}
			preferenceState.persist(
				Object.assign( {}, preferenceState.prefs, {
					groupOrder: nextOrder,
				} ),
				__( 'Toolkit group order saved.', 'mds-admin-ui' )
			);
		};
		const navGroups = orderedGroups.map( ( group ) => ( {
			id: group.id,
			heading: group.heading,
			faIcon: group.contributions[ 0 ] && group.contributions[ 0 ].faIcon,
			brandIconSvg:
				group.contributions[ 0 ] &&
				group.contributions[ 0 ].brandIconSvg,
			items: group.items,
			collapsed: preferenceState.prefs.collapsed.includes( group.id ),
			dragging: draggingGroup === group.id,
			onToggle: ( id ) => {
				const collapsed = preferenceState.prefs.collapsed;
				preferenceState.persist(
					Object.assign( {}, preferenceState.prefs, {
						collapsed: collapsed.includes( id )
							? collapsed.filter( ( value ) => value !== id )
							: collapsed.concat( id ),
					} ),
					__( 'Toolkit group visibility saved.', 'mds-admin-ui' )
				);
			},
			onMove: moveGroup,
			onDragStart: setDraggingGroup,
			onDragEnd: () => setDraggingGroup( '' ),
			onDrop: ( source, target ) => {
				moveGroup( source, target );
				setDraggingGroup( '' );
			},
		} ) );
		const content = renderContribution();
		const navigation = {
			title: toolkitTitle,
			navItems: [ overviewItem ],
			navGroups,
			activeNav,
			onNavChange: navigate,
		};

		if ( 'page' === renderMode ) {
			return el(
				'div',
				{ className: 'mds-ui-toolkit-page' },
				el( ToolkitNavigation, navigation ),
				el(
					'main',
					{ className: 'mds-ui-toolkit-page-main', role: 'tabpanel' },
					preferenceState.persistenceError &&
						el(
							SettingsNotice,
							{ status: 'error' },
							preferenceState.persistenceError
						),
					content
				)
			);
		}

		return el(
			Fragment,
			null,
			el(
				'button',
				{
					ref: triggerRef,
					type: 'button',
					className: 'page-title-action mds-ui-toolkit-trigger',
					'aria-expanded': isOpen ? 'true' : 'false',
					onClick: openToolkit,
				},
				toolkitIconSvg &&
					el( 'span', {
						className: 'mds-ui-toolkit-trigger-logo',
						'aria-hidden': 'true',
						dangerouslySetInnerHTML: { __html: toolkitIconSvg },
					} ),
				toolkitTriggerLabel
			),
			isOpen &&
				el(
					StudioModalShell,
					Object.assign(
						{
							isOpen: true,
							onClose: () => {
								setIsOpen( false );
								if ( triggerRef.current ) {
									triggerRef.current.focus();
								}
							},
							title: toolkitTitle,
							recordTitle: postTitle,
							upc,
							iconSvg: toolkitIconSvg,
							footerLeft: preferenceState.persistenceError,
							footerRight: '',
						},
						navigation
					),
					content
				)
		);
	}

	/**
	 * Optional neutral REST API `?_envelope=1` inspector middleware for Query Monitor SPA telemetry.
	 * Only activates when explicitly invoked by a host admin SPA; strips the envelope transparently
	 * before returning `res.body` to callers so application code is unaffected.
	 *
	 * @param {Object} opts Configuration (`enabled`, `verbose`, `prefixes`).
	 * @return {boolean} Whether middleware is active.
	 */
	let restInspectorRegistered = false;
	function initRestEnvelopeInspector( opts ) {
		const cfg = opts || {};
		if (
			! cfg.enabled ||
			! window.wp ||
			! window.wp.apiFetch ||
			restInspectorRegistered
		) {
			return restInspectorRegistered;
		}
		const prefixes =
			Array.isArray( cfg.prefixes ) && cfg.prefixes.length
				? cfg.prefixes
				: [ '/mds-', '/mds/' ];
		window.MdsRestInspectorLog = window.MdsRestInspectorLog || [];
		restInspectorRegistered = true;

		window.wp.apiFetch.use( ( options, next ) => {
			const rawPath = String(
				( options && ( options.path || options.url ) ) || ''
			);
			const matches = prefixes.some(
				( p ) => rawPath.indexOf( p ) !== -1
			);
			if (
				! matches ||
				rawPath.indexOf( '_envelope=' ) !== -1 ||
				( options && options.parse === false )
			) {
				return next( options );
			}
			const sep = rawPath.indexOf( '?' ) === -1 ? '?' : '&';
			const nextOpts = Object.assign( {}, options );
			if ( nextOpts.path ) {
				nextOpts.path = nextOpts.path + sep + '_envelope=1';
			} else if ( nextOpts.url ) {
				nextOpts.url = nextOpts.url + sep + '_envelope=1';
			}

			return next( nextOpts ).then( ( res ) => {
				if (
					res &&
					typeof res === 'object' &&
					Object.prototype.hasOwnProperty.call( res, 'body' ) &&
					Object.prototype.hasOwnProperty.call( res, 'status' )
				) {
					if ( res.qm ) {
						const entry = {
							ts: new Date().toISOString(),
							method: ( options && options.method ) || 'GET',
							path: rawPath,
							status: res.status,
							qm: res.qm,
						};
						window.MdsRestInspectorLog.unshift( entry );
						if ( window.MdsRestInspectorLog.length > 50 ) {
							window.MdsRestInspectorLog.length = 50;
						}
						if ( window.console && window.console.groupCollapsed ) {
							const qCount =
								res.qm.db_queries && res.qm.db_queries.total_qs
									? res.qm.db_queries.total_qs
									: 0;
							const errCount =
								res.qm.php_errors && res.qm.php_errors.errors
									? Object.keys( res.qm.php_errors.errors )
											.length
									: 0;
							window.console.groupCollapsed(
								'[MDS QM REST] ' +
									entry.method +
									' ' +
									rawPath +
									' (' +
									res.status +
									') — ' +
									qCount +
									' queries' +
									( errCount
										? ', ' + errCount + ' PHP errors'
										: '' )
							);
							window.console.log( 'QM Telemetry:', res.qm );
							window.console.groupEnd();
						}
					}
					if ( res.status >= 400 ) {
						return Promise.reject( res.body );
					}
					return res.body;
				}
				return res;
			} );
		} );

		return true;
	}

	/**
	 * Neutral reusable Debug Flags & Safety Override management card.
	 *
	 * @param {Object} props Component props (`title`, `subtitle`, `state`, `busy`, `showTierSim`, `onSave`, `onReset`, `onArm`).
	 */
	function DebugFlagsCard( props ) {
		const {
			title,
			subtitle,
			state,
			busy,
			showTierSim,
			onSave,
			onReset,
			onArm,
		} = props || {};

		const [ localFlags, setLocalFlags ] = useState(
			( state && state.flags ) || {}
		);
		const [ simTier, setSimTier ] = useState(
			( state && state.sim_tier ) || ''
		);
		const [ armHours, setArmHours ] = useState( '4' );

		useEffect( () => {
			if ( state && state.flags ) {
				setLocalFlags( Object.assign( {}, state.flags ) );
			}
			if ( state && typeof state.sim_tier === 'string' ) {
				setSimTier( state.sim_tier );
			}
		}, [ state ] );

		if ( ! state || ! state.schema ) {
			return el(
				'div',
				{ className: 'mds-ui-card' },
				el(
					'p',
					{ className: 'description' },
					'Loading Diagnostics controls…'
				)
			);
		}

		const schema = state.schema || {};
		const keys = Object.keys( schema );
		const armed = !! state.armed;
		const isProd = !! state.is_prod;
		const activeCount = Number( state.active_count || 0 );

		const handleToggle = ( key, val ) => {
			setLocalFlags( ( prev ) =>
				Object.assign( {}, prev, { [ key ]: !! val } )
			);
		};

		const handleSubmit = () => {
			const payload = Object.assign( {}, localFlags );
			if ( showTierSim ) {
				payload.sim_tier = simTier;
			}
			if ( onSave ) {
				onSave( payload );
			}
		};

		return el(
			'div',
			{ className: 'mds-ui-card' },
			el(
				'div',
				{
					style: {
						display: 'flex',
						justifyContent: 'space-between',
						alignItems: 'flex-start',
						gap: '12px',
						flexWrap: 'wrap',
						marginBottom: '12px',
					},
				},
				el(
					'div',
					null,
					el(
						'h3',
						{ style: { margin: '0 0 4px' } },
						title || 'Unified Debug & Override Controls'
					),
					subtitle &&
						el(
							'p',
							{ className: 'description', style: { margin: 0 } },
							subtitle
						)
				),
				el(
					'div',
					{
						style: {
							display: 'flex',
							gap: '8px',
							alignItems: 'center',
							flexWrap: 'wrap',
						},
					},
					el(
						'span',
						{
							style: {
								padding: '3px 10px',
								borderRadius: '12px',
								fontSize: '11px',
								fontWeight: 600,
								background: state.qm_active
									? '#166534'
									: '#475569',
								color: '#ffffff',
							},
						},
						state.qm_active
							? 'Query Monitor: Active'
							: 'Query Monitor: Inactive'
					),
					activeCount > 0 &&
						el(
							'span',
							{
								style: {
									padding: '3px 10px',
									borderRadius: '12px',
									fontSize: '11px',
									fontWeight: 600,
									background: '#8a5300',
									color: '#ffffff',
								},
							},
							activeCount +
								' Active Override' +
								( activeCount === 1 ? '' : 's' )
						)
				)
			),
			isProd &&
				el(
					'div',
					{
						className:
							'notice ' +
							( armed ? 'notice-warning' : 'notice-info' ) +
							' inline',
						style: {
							margin: '0 0 14px',
							padding: '10px 12px',
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'center',
							gap: '12px',
							flexWrap: 'wrap',
						},
					},
					el(
						'span',
						null,
						armed
							? 'Production debug window is ARMED' +
									( state.armed_until
										? ' until ' +
										  new Date(
												state.armed_until * 1000
										  ).toLocaleString()
										: ' via MDS_DEBUG_PANEL' ) +
									'.'
							: 'Production safety lock is active: non-default overrides are disabled until you arm a temporary debug window.'
					),
					onArm &&
						el(
							'div',
							{
								style: {
									display: 'flex',
									gap: '6px',
									alignItems: 'center',
								},
							},
							! armed &&
								el(
									'select',
									{
										value: armHours,
										onChange: ( e ) =>
											setArmHours( e.target.value ),
										'aria-label': 'Debug window duration',
									},
									el( 'option', { value: '1' }, '1 hour' ),
									el( 'option', { value: '4' }, '4 hours' ),
									el( 'option', { value: '24' }, '24 hours' )
								),
							el(
								'button',
								{
									type: 'button',
									className:
										'button ' +
										( armed
											? 'button-secondary'
											: 'button-primary' ),
									disabled: !! busy,
									onClick: () =>
										onArm(
											armed ? 0 : parseInt( armHours, 10 )
										),
								},
								armed ? 'Disarm Window' : 'Arm Debug Window'
							)
						)
				),
			el(
				'div',
				{
					style: {
						display: 'grid',
						gap: '10px',
						marginBottom: '14px',
					},
				},
				keys.map( ( key ) => {
					const meta = schema[ key ] || {};
					const checked = !! localFlags[ key ];
					const isNonDefault = checked !== !! meta.default;
					return el(
						'div',
						{
							key,
							style: {
								display: 'flex',
								alignItems: 'center',
								justifyContent: 'space-between',
								gap: '12px',
								padding: '10px 12px',
								border:
									'1px solid ' +
									( isNonDefault && armed
										? '#8a5300'
										: '#dcdcde' ),
								borderRadius: '6px',
								background:
									isNonDefault && armed
										? '#fffbeb'
										: '#ffffff',
							},
						},
						el(
							'div',
							null,
							el(
								'div',
								{
									style: {
										fontWeight: 600,
										fontSize: '13px',
										color: armed ? '#1d2327' : '#50575e',
									},
								},
								meta.label || key,
								isNonDefault &&
									armed &&
									el(
										'span',
										{
											style: {
												marginLeft: '8px',
												fontSize: '11px',
												color: '#8a5300',
												fontWeight: 700,
											},
										},
										'(Override)'
									)
							),
							meta.desc &&
								el(
									'div',
									{
										style: {
											fontSize: '12px',
											color: '#50575e',
											marginTop: '2px',
										},
									},
									meta.desc
								)
						),
						ToggleControl
							? el( ToggleControl, {
									label: '',
									'aria-label': meta.label || key,
									checked,
									disabled: ! armed || !! busy,
									onChange: ( val ) =>
										handleToggle( key, !! val ),
									__nextHasNoMarginBottom: true,
							  } )
							: el( 'input', {
									type: 'checkbox',
									'aria-label': meta.label || key,
									checked,
									disabled: ! armed || !! busy,
									onChange: ( e ) =>
										handleToggle( key, e.target.checked ),
							  } )
					);
				} )
			),
			showTierSim &&
				! isProd &&
				el(
					'div',
					{
						style: {
							padding: '10px 12px',
							border: '1px solid #dcdcde',
							borderRadius: '6px',
							marginBottom: '14px',
							background: '#f6f7f7',
						},
					},
					el(
						'label',
						{
							htmlFor: 'mds-debug-sim-tier',
							style: {
								fontWeight: 600,
								display: 'block',
								marginBottom: '4px',
							},
						},
						'Session Tier Preview Simulator (Non-Prod Only)'
					),
					el(
						'select',
						{
							id: 'mds-debug-sim-tier',
							value: simTier,
							disabled: !! busy,
							onChange: ( e ) => setSimTier( e.target.value ),
						},
						el(
							'option',
							{ value: '' },
							'Off (Use Real Active Tier)'
						),
						el( 'option', { value: 'free' }, 'Simulate: Free' ),
						el( 'option', { value: 'pro' }, 'Simulate: Pro' ),
						el( 'option', { value: 'label' }, 'Simulate: Label' ),
						el( 'option', { value: 'agency' }, 'Simulate: Agency' ),
						el(
							'option',
							{ value: 'enterprise' },
							'Simulate: Enterprise'
						)
					),
					el(
						'p',
						{
							className: 'description',
							style: { margin: '4px 0 0' },
						},
						'Overrides tier preview strictly for your current admin user session without changing any stored license key.'
					)
				),
			el(
				'div',
				{ style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
				el(
					'button',
					{
						type: 'button',
						className: 'button button-primary',
						disabled: ! armed || !! busy,
						onClick: handleSubmit,
					},
					busy ? 'Saving…' : 'Save Debug Flags'
				),
				onReset &&
					el(
						'button',
						{
							type: 'button',
							className: 'button button-secondary',
							disabled: !! busy,
							onClick: onReset,
						},
						'Reset All to Safe Defaults'
					)
			)
		);
	}

	/**
	 * Human-in-the-loop side-by-side AI Diff Modal (never silently overwrites data).
	 *
	 * @param {Object}   props
	 * @param {boolean}  props.isOpen   Whether the modal is visible.
	 * @param {string}   props.title    Modal heading.
	 * @param {string}   props.before   Existing text/JSON before AI edit.
	 * @param {string}   props.after    Proposed AI draft text/JSON.
	 * @param {string}   props.provider Provider badge text (e.g. 'gemini', 'openrouter').
	 * @param {Function} props.onApply  Callback when editor clicks Apply Draft.
	 * @param {Function} props.onClose  Callback when editor discards or presses Escape.
	 */
	function AiDiffModal( {
		isOpen = false,
		title = __( 'Review AI Draft Before Applying', 'mds-admin-ui' ),
		before = '',
		after = '',
		provider = '',
		onApply,
		onClose,
	} ) {
		useEffect( () => {
			if ( ! isOpen ) {
				return;
			}
			const onKey = ( e ) => {
				if ( 'Escape' === e.key && onClose ) {
					onClose();
				}
			};
			document.addEventListener( 'keydown', onKey );
			return () => document.removeEventListener( 'keydown', onKey );
		}, [ isOpen, onClose ] );

		if ( ! isOpen ) {
			return null;
		}

		const formatVal = ( v ) =>
			'string' === typeof v ? v : JSON.stringify( v, null, 2 );

		return el(
			'div',
			{
				className: 'mds-ai-diff-backdrop',
				role: 'dialog',
				'aria-modal': 'true',
				'aria-label': title,
				onClick: ( e ) => {
					if ( e.target === e.currentTarget && onClose ) {
						onClose();
					}
				},
			},
			el(
				'div',
				{ className: 'mds-ai-diff-dialog' },
				el(
					'div',
					{ className: 'mds-ai-diff-header' },
					el(
						'div',
						{ className: 'mds-ai-diff-title-row' },
						el( AiIcon, { size: 18 } ),
						el( 'h2', { className: 'mds-ai-diff-title' }, title ),
						provider &&
							el(
								'span',
								{ className: 'mds-ai-provider-pill' },
								provider
							)
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button button-secondary',
							onClick: onClose,
							'aria-label': __(
								'Close AI diff preview',
								'mds-admin-ui'
							),
						},
						'×'
					)
				),
				el(
					'div',
					{ className: 'mds-ai-diff-grid' },
					el(
						'div',
						{ className: 'mds-ai-diff-col' },
						el( 'h3', null, __( 'Current Value', 'mds-admin-ui' ) ),
						el(
							'pre',
							{ className: 'mds-ai-diff-pre is-before' },
							formatVal( before ) ||
								__( '(Empty)', 'mds-admin-ui' )
						)
					),
					el(
						'div',
						{ className: 'mds-ai-diff-col' },
						el(
							'h3',
							null,
							__( 'Proposed AI Draft', 'mds-admin-ui' )
						),
						el(
							'pre',
							{ className: 'mds-ai-diff-pre is-after' },
							formatVal( after )
						)
					)
				),
				el(
					'div',
					{ className: 'mds-ai-diff-footer' },
					el(
						'button',
						{
							type: 'button',
							className: 'button button-secondary',
							onClick: onClose,
						},
						__( 'Discard', 'mds-admin-ui' )
					),
					onApply &&
						el(
							'button',
							{
								type: 'button',
								className: 'button button-primary',
								onClick: () => onApply( after ),
							},
							__( 'Apply Draft', 'mds-admin-ui' )
						)
				)
			)
		);
	}

	/**
	 * Native WordPress `#screen-meta` / `#screen-meta-links` AI Studio Slide-Down Drawer.
	 *
	 * Lazy-fetches the System Manager AI Hub only when opened so idle admin pages incur zero API overhead.
	 *
	  /**
	 * Reactive entity context store (`window.MdsAiContext`) so CPT Studio modals & tabs
	 * automatically bind `#screen-meta` AI Studio and `Ctrl+K` to the active Release/Artist/Campaign.
	 */
	const MdsAiContext = ( function () {
		let state = null;
		const listeners = new Set();
		const notify = () =>
			listeners.forEach( ( fn ) => {
				try {
					fn( state );
				} catch ( e ) {}
			} );
		return {
			get: () => state,
			set: ( next ) => {
				state =
					next && 'object' === typeof next
						? Object.assign( {}, next )
						: null;
				notify();
			},
			clear: () => {
				state = null;
				notify();
			},
			subscribe: ( fn ) => {
				if ( 'function' !== typeof fn ) {
					return () => {};
				}
				listeners.add( fn );
				return () => listeners.delete( fn );
			},
		};
	} )();
	window.MdsAiContext = MdsAiContext;
	const MDS_AI_CONFIG = Object.assign(
		{
			enabled: false,
			apiBase: '/mds-system-manager/v1/ai',
			settingsUrl: 'options-general.php?page=mds-system-manager&tab=ai',
		},
		window.mdsAiRouteConfig || {}
	);
	const MDS_AI_API_BASE = MDS_AI_CONFIG.apiBase;

	/**
	 * 0ms instant local pre-checks run in the browser before cloud AI steps complete.
	 *
	 * @param {Object} ctx Active entity context.
	 * @return {Array<{ok: boolean, label: string}>} Local pre-check results.
	 */
	function runInstantLocalPreChecks( ctx ) {
		const checks = [];
		const text = String(
			( ctx && ( ctx.lyrics || ctx.text || '' ) ) || ''
		);
		if ( text.trim() ) {
			const hasExplicit =
				/\b(fuck(?:ing|ed|er|s)?|shit(?:ty|ting|s)?|bitch(?:es)?|motherfucker|cunt)\b/i.test(
					text
				);
			checks.push( {
				ok: ! hasExplicit,
				label: hasExplicit
					? __(
							'0ms Local Check: Explicit language detected in lyrics',
							'mds-admin-ui'
					  )
					: __(
							'0ms Local Check: Lyrics look clean',
							'mds-admin-ui'
					  ),
			} );
		}
		const w = parseInt( ( ctx && ctx.artwork_width ) || 0, 10 );
		const h = parseInt( ( ctx && ctx.artwork_height ) || 0, 10 );
		if ( w > 0 && h > 0 ) {
			const dspReady = w >= 3000 && h >= 3000 && Math.abs( w - h ) <= 4;
			checks.push( {
				ok: dspReady,
				label: dspReady
					? __(
							'0ms Local Check: Artwork is 3000×3000px DSP-ready',
							'mds-admin-ui'
					  )
					: __(
							'0ms Local Check: Artwork below 3000×3000px square standard',
							'mds-admin-ui'
					  ),
			} );
		}
		return checks;
	}

	/**
	 * Unified Multi-Field Diff Checklist Modal for Studio Recipes (with selective checkbox apply).
	 * @param {Object} root0
	 * @param {*}      root0.isOpen
	 * @param {*}      root0.title
	 * @param {*}      root0.items
	 * @param {*}      root0.onApplySelected
	 * @param {*}      root0.onClose
	 */
	function AiRecipeDiffModal( {
		isOpen = false,
		title = __( 'Review Studio Recipe Results', 'mds-admin-ui' ),
		items = [],
		onApplySelected,
		onClose,
	} ) {
		const [ selected, setSelected ] = useState( {} );

		useEffect( () => {
			if ( ! isOpen ) {
				return;
			}
			const init = {};
			( items || [] ).forEach( ( it ) => {
				if ( it && it.ok ) {
					init[ it.key ] = true;
				}
			} );
			setSelected( init );
		}, [ isOpen, items ] );

		useEffect( () => {
			if ( ! isOpen ) {
				return;
			}
			const onKey = ( e ) => {
				if ( 'Escape' === e.key && onClose ) {
					onClose();
				}
			};
			document.addEventListener( 'keydown', onKey );
			return () => document.removeEventListener( 'keydown', onKey );
		}, [ isOpen, onClose ] );

		if ( ! isOpen ) {
			return null;
		}

		const formatVal = ( v ) =>
			'string' === typeof v ? v : JSON.stringify( v, null, 2 );
		const chosenCount = Object.keys( selected ).filter(
			( k ) => selected[ k ]
		).length;

		return el(
			'div',
			{
				className: 'mds-ai-diff-backdrop',
				role: 'dialog',
				'aria-modal': 'true',
				'aria-label': title,
				onClick: ( e ) => {
					if ( e.target === e.currentTarget && onClose ) {
						onClose();
					}
				},
			},
			el(
				'div',
				{ className: 'mds-ai-diff-dialog' },
				el(
					'div',
					{ className: 'mds-ai-diff-header' },
					el(
						'div',
						{ className: 'mds-ai-diff-title-row' },
						el( AiIcon, { size: 18 } ),
						el( 'h2', { className: 'mds-ai-diff-title' }, title )
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button button-secondary',
							onClick: onClose,
							'aria-label': __( 'Close', 'mds-admin-ui' ),
						},
						'×'
					)
				),
				el(
					'div',
					{ className: 'mds-ui-ai-recipe-checklist' },
					( items || [] ).map( ( it ) =>
						el(
							'div',
							{
								key: it.key,
								className:
									'mds-ui-ai-recipe-item ' +
									( it.ok ? 'is-ok' : 'is-err' ),
							},
							el(
								'label',
								{ className: 'mds-ui-ai-recipe-item-head' },
								it.ok &&
									el( 'input', {
										type: 'checkbox',
										checked: !! selected[ it.key ],
										onChange: ( e ) =>
											setSelected( ( prev ) =>
												Object.assign( {}, prev, {
													[ it.key ]:
														e.target.checked,
												} )
											),
									} ),
								el( 'strong', null, it.label ),
								it.provider &&
									el(
										'span',
										{ className: 'mds-ai-provider-pill' },
										it.provider
									),
								it.durationMs &&
									el(
										'span',
										{
											className:
												'mds-ui-ai-duration-pill',
										},
										( it.durationMs / 1000 ).toFixed( 1 ) +
											's'
									)
							),
							it.ok
								? el(
										'pre',
										{
											className:
												'mds-ai-diff-pre is-after',
										},
										formatVal( it.output )
								  )
								: el(
										'p',
										{ className: 'mds-ui-ai-recipe-err' },
										it.error ||
											__(
												'Step skipped or unavailable.',
												'mds-admin-ui'
											)
								  )
						)
					)
				),
				el(
					'div',
					{ className: 'mds-ai-diff-footer' },
					el(
						'button',
						{
							type: 'button',
							className: 'button button-secondary',
							onClick: onClose,
						},
						__( 'Discard All', 'mds-admin-ui' )
					),
					onApplySelected &&
						el(
							'button',
							{
								type: 'button',
								className: 'button button-primary',
								disabled: 0 === chosenCount,
								onClick: () => {
									const chosen = ( items || [] ).filter(
										( it ) => it.ok && selected[ it.key ]
									);
									onApplySelected( chosen );
								},
							},
							__( 'Apply Selected', 'mds-admin-ui' ) +
								' (' +
								chosenCount +
								')'
						)
				)
			)
		);
	}

	/**
	 * Focus-Only "Ghost Assist" wrapper for narrative textareas (0px AI clutter at rest).
	 *
	 * @param {Object}   props
	 * @param {string}   props.taskSlug   Primary AI Hub task slug (`draft_artist_bio`, `draft_release_notes`, `moderate_lyrics`).
	 * @param {string}   props.fieldLabel Human-readable label for the Diff modal.
	 * @param {string}   props.value      Current textarea value.
	 * @param {Object}   props.context    Grounded entity context.
	 * @param {Function} props.onApply    Callback `(newValue, prevValue)` when editor accepts a draft.
	 * @param {Object}   props.children   The wrapped textarea element.
	 */
	function AiGhostAssist( {
		taskSlug = 'draft_release_notes',
		fieldLabel = __( 'Field Draft', 'mds-admin-ui' ),
		value = '',
		context = {},
		onApply,
		children,
	} ) {
		const [ focused, setFocused ] = useState( false );
		const [ busy, setBusy ] = useState( false );
		const [ diff, setDiff ] = useState( null );
		const [ undoVal, setUndoVal ] = useState( null );
		const blurTimerRef = useRef( null );

		useEffect(
			() => () => {
				if ( blurTimerRef.current ) {
					clearTimeout( blurTimerRef.current );
				}
			},
			[]
		);

		const triggerAssist = ( slugOverride ) => {
			if ( ! wp.apiFetch || busy ) {
				return;
			}
			setBusy( true );
			wp.apiFetch( {
				path: MDS_AI_API_BASE + '/run',
				method: 'POST',
				data: {
					task: slugOverride || taskSlug,
					context: Object.assign( {}, context || {}, {
						current_value: value,
						text: value,
					} ),
				},
			} )
				.then( ( res ) => {
					if ( res && res.ok ) {
						const out = res.output || res;
						const nextText =
							'string' === typeof out
								? out
								: out.long_bio ||
								  out.short_bio ||
								  out.summary ||
								  out.translated_text ||
								  JSON.stringify( out, null, 2 );
						setDiff( {
							before: value,
							after: nextText,
							provider: res.provider || '',
						} );
					}
				} )
				.catch( () => {} )
				.finally( () => setBusy( false ) );
		};

		return el(
			'div',
			{
				className:
					'mds-ui-ai-ghost-wrap' + ( focused ? ' is-focused' : '' ),
				onFocus: () => {
					if ( blurTimerRef.current ) {
						clearTimeout( blurTimerRef.current );
					}
					setFocused( true );
				},
				onBlur: () => {
					blurTimerRef.current = setTimeout(
						() => setFocused( false ),
						180
					);
				},
			},
			children,
			focused &&
				el(
					'div',
					{
						className: 'mds-ui-ai-ghost-pill',
						role: 'toolbar',
						'aria-label': __( 'AI Writing Assist', 'mds-admin-ui' ),
					},
					el(
						'button',
						{
							type: 'button',
							className: 'mds-ui-ai-ghost-btn',
							'aria-busy': busy ? 'true' : undefined,
							disabled: busy,
							onMouseDown: ( e ) => e.preventDefault(),
							onClick: () => triggerAssist( taskSlug ),
						},
						el( AiIcon, { size: 12 } ),
						busy
							? __( 'Drafting…', 'mds-admin-ui' )
							: __( 'Assist', 'mds-admin-ui' )
					)
				),
			null !== undoVal &&
				el(
					'div',
					{
						className: 'mds-ui-ai-undo-toast',
						role: 'status',
						'aria-live': 'polite',
					},
					el(
						'span',
						null,
						__( 'AI draft applied.', 'mds-admin-ui' )
					),
					el(
						'button',
						{
							type: 'button',
							className: 'button-link',
							onClick: () => {
								if ( onApply ) {
									onApply( undoVal );
								}
								setUndoVal( null );
							},
						},
						__( 'Undo', 'mds-admin-ui' )
					)
				),
			el( AiDiffModal, {
				isOpen: !! diff,
				title: fieldLabel,
				before: diff ? diff.before : '',
				after: diff ? diff.after : '',
				provider: diff ? diff.provider : '',
				onApply: ( nextVal ) => {
					const prev = value;
					if ( onApply ) {
						onApply( nextVal, prev );
					}
					setDiff( null );
					setUndoVal( prev );
					setTimeout( () => setUndoVal( null ), 10000 );
				},
				onClose: () => setDiff( null ),
			} )
		);
	}

	/**
	 * Zero-overhead WordPress 7.0 Command Palette (`Ctrl+K` / `Cmd+K`) registration.
	 * Registers static entry points at 0ms without firing any REST requests on page load.
	 */
	let mdsAiCommandsRegistered = false;
	function registerMdsAiCommands() {
		if (
			! MDS_AI_CONFIG.enabled ||
			mdsAiCommandsRegistered ||
			! wp.data ||
			! wp.data.dispatch
		) {
			return;
		}
		const cmdDispatch = wp.data.dispatch( 'core/commands' );
		if (
			! cmdDispatch ||
			'function' !== typeof cmdDispatch.registerCommand
		) {
			return;
		}
		mdsAiCommandsRegistered = true;

		const openDrawer = () => {
			const btn = document.getElementById( 'mds-ai-studio-toggle-link' );
			if ( btn && 'true' !== btn.getAttribute( 'aria-expanded' ) ) {
				btn.click();
			}
		};

		[
			{
				name: 'mds/ai-open-studio',
				label: __(
					'MDS AI Studio: Open Producer Console',
					'mds-admin-ui'
				),
			},
			{
				name: 'mds/ai-release-launch',
				label: __(
					'MDS AI Studio: Run Release Launch-Prep Recipe',
					'mds-admin-ui'
				),
			},
			{
				name: 'mds/ai-sync-brief',
				label: __(
					'MDS AI Studio: Match Sync Supervisor Brief',
					'mds-admin-ui'
				),
			},
			{
				name: 'mds/ai-settings',
				label: __(
					'System Manager: Open AI Settings & Connectors',
					'mds-admin-ui'
				),
				url: 'options-general.php?page=mds-system-manager&tab=ai',
			},
		].forEach( ( cmd ) => {
			try {
				cmdDispatch.registerCommand( {
					name: cmd.name,
					label: cmd.label,
					category: 'mds-ai',
					callback: ( { close } ) => {
						if ( cmd.url ) {
							window.location.href = cmd.url;
						} else {
							openDrawer();
						}
						if ( 'function' === typeof close ) {
							close();
						}
					},
				} );
			} catch ( e ) {}
		} );
	}

	const MDS_BYOK_COST_HINTS = {
		extract_stems_demucs: '~$0.015 Replicate',
		transcribe_lyrics_assemblyai: '~$0.009 AssemblyAI',
		generate_pod_mockup_fal: '~$0.003 fal.ai',
		translate_epk_deepl: 'DeepL BYOK',
		semantic_sync_search: '~$0.00001 OpenAI',
		moderate_lyrics: '$0 Free',
	};

	const MDS_STUDIO_RECIPES = [
		{
			id: 'release_launch_prep',
			label: __( '▶ Release Launch-Prep', 'mds-admin-ui' ),
			contexts: [ 'release', 'backstage', 'commerce', 'global' ],
			steps: [
				{
					slug: 'moderate_lyrics',
					label: __(
						'Explicit Lyrics & Safety ($0)',
						'mds-admin-ui'
					),
				},
				{
					slug: 'draft_release_notes',
					label: __( 'Grounded Release Notes', 'mds-admin-ui' ),
				},
				{
					slug: 'catalog_health_audit',
					label: __( 'Catalog Health Triage', 'mds-admin-ui' ),
				},
			],
		},
		{
			id: 'press_bio_refresh',
			label: __( '▶ Press & Bio Refresh', 'mds-admin-ui' ),
			contexts: [ 'artist', 'frontstage', 'backstage', 'global' ],
			steps: [
				{
					slug: 'draft_artist_bio',
					label: __( 'Grounded Artist Bio', 'mds-admin-ui' ),
				},
				{
					slug: 'translate_epk_deepl',
					label: __(
						'Multilingual EPK Draft (DeepL)',
						'mds-admin-ui'
					),
				},
			],
		},
	];

	/**
	 * Native WordPress `#screen-meta` / `#screen-meta-links` AI Studio Slide-Down Drawer.
	 *
	 * Lazy-fetches the System Manager AI Hub only when opened so idle admin pages incur zero API overhead.
	 *
	 * @param {Object}   props
	 * @param {string}   props.context       Screen context slug (`global`, `release`, `artist`, `campaign`, `commerce`, `backstage`).
	 * @param {string}   props.contextLabel  Human-readable label for the active screen/entity.
	 * @param {Object}   props.entityContext Grounded metadata payload passed when running a quick action.
	 * @param {Function} props.onApplyResult Optional callback `(taskSlug, output)` when editor accepts a diff.
	 */
	function AiStudioDrawer( {
		context = 'global',
		contextLabel = '',
		entityContext = {},
		onApplyResult,
	} ) {
		const [ drawerOpen, setDrawerOpen ] = useState( false );
		const [ hubData, setHubData ] = useState( null );
		const [ loadedContext, setLoadedContext ] = useState( '' );
		const [ loading, setLoading ] = useState( false );
		const [ runningSlug, setRunningSlug ] = useState( '' );
		const [ recipeProgress, setRecipeProgress ] = useState( [] );
		const [ recipeDiff, setRecipeDiff ] = useState( null );
		const [ undoBanner, setUndoBanner ] = useState( null );
		const [ lastResult, setLastResult ] = useState( null );
		const [ statusNote, setStatusNote ] = useState( null );
		const [ diffState, setDiffState ] = useState( null );
		const [ syncBrief, setSyncBrief ] = useState( '' );
		const [ syncMatches, setSyncMatches ] = useState( null );
		const [ syncBusy, setSyncBusy ] = useState( false );
		const [ liveCtx, setLiveCtx ] = useState( () => MdsAiContext.get() );
		const [ screenActions, setScreenActions ] = useState( () =>
			MdsScreenAiActions.list()
		);

		useEffect( () => {
			registerMdsAiCommands();
			const unregDrawer = MdsScreenAiActions.registerDrawer();
			const unsubCtx = MdsAiContext.subscribe( ( next ) =>
				setLiveCtx( next )
			);
			const unsubActs = MdsScreenAiActions.subscribe( () =>
				setScreenActions( MdsScreenAiActions.list() )
			);
			return () => {
				unregDrawer();
				unsubCtx();
				unsubActs();
			};
		}, [] );

		const activeContextSlug =
			( liveCtx && liveCtx.context ) || context || 'global';
		const activeContextLabel =
			( liveCtx && liveCtx.label ) || contextLabel || '';
		const activeEntityPayload = Object.assign(
			{},
			entityContext || {},
			( liveCtx && liveCtx.payload ) || {},
			{ screen_label: activeContextLabel }
		);
		const localPreChecks = drawerOpen
			? runInstantLocalPreChecks( activeEntityPayload )
			: [];

		useEffect( () => {
			if ( ! drawerOpen || loading || ! wp.apiFetch ) {
				return;
			}
			if ( hubData && loadedContext === activeContextSlug ) {
				return;
			}
			setLoading( true );
			wp.apiFetch( {
				path:
					MDS_AI_API_BASE +
					'/hub?context=' +
					encodeURIComponent( activeContextSlug ),
			} )
				.then( ( res ) => {
					setHubData( res );
					setLoadedContext( activeContextSlug );
				} )
				.catch( () => {
					setHubData( {
						ok: false,
						enabled: true,
						tasks: [],
						provider_badge: { label: 'Offline' },
					} );
					setLoadedContext( activeContextSlug );
				} )
				.finally( () => setLoading( false ) );
		}, [ drawerOpen, hubData, loadedContext, loading, activeContextSlug ] );

		const runStudioRecipe = ( recipe ) => {
			if ( ! wp.apiFetch || runningSlug ) {
				return;
			}
			setRunningSlug( recipe.id );
			setLastResult( null );
			setStatusNote( null );
			setRecipeProgress(
				recipe.steps.map( ( s ) => ( {
					key: s.slug,
					label: s.label,
					state: 'running',
				} ) )
			);

			const promises = recipe.steps.map( ( step ) => {
				const t0 = Date.now();
				return wp
					.apiFetch( {
						path: MDS_AI_API_BASE + '/run',
						method: 'POST',
						data: { task: step.slug, context: activeEntityPayload },
					} )
					.then( ( res ) => {
						const ms = Date.now() - t0;
						const ok = !! ( res && res.ok );
						setRecipeProgress( ( prev ) =>
							prev.map( ( p ) =>
								p.key === step.slug
									? Object.assign( {}, p, {
											state: ok ? 'done' : 'err',
											ms,
									  } )
									: p
							)
						);
						return {
							key: step.slug,
							label: step.label,
							ok,
							output: res && ( res.output || res ),
							provider: ( res && res.provider ) || '',
							error: ( res && res.error ) || '',
							durationMs: ms,
						};
					} )
					.catch( ( err ) => {
						const ms = Date.now() - t0;
						setRecipeProgress( ( prev ) =>
							prev.map( ( p ) =>
								p.key === step.slug
									? Object.assign( {}, p, {
											state: 'err',
											ms,
									  } )
									: p
							)
						);
						return {
							key: step.slug,
							label: step.label,
							ok: false,
							error:
								( err && err.message ) ||
								__( 'Step failed.', 'mds-admin-ui' ),
							durationMs: ms,
						};
					} );
			} );

			Promise.all( promises ).then( ( items ) => {
				setRunningSlug( '' );
				setRecipeDiff( { title: recipe.label, items } );
				const okCount = items.filter( ( i ) => i.ok ).length;
				const msg =
					recipe.label +
					': ' +
					okCount +
					'/' +
					items.length +
					' ' +
					__( 'steps ready for review.', 'mds-admin-ui' );
				setStatusNote( { ok: okCount > 0, text: msg } );
				if ( wp.a11y && 'function' === typeof wp.a11y.speak ) {
					wp.a11y.speak( msg, 'polite' );
				}
			} );
		};

		const runSyncBriefMatch = () => {
			if ( ! wp.apiFetch || syncBusy || ! syncBrief.trim() ) {
				return;
			}
			setSyncBusy( true );
			setSyncMatches( null );
			setLastResult( null );
			wp.apiFetch( {
				path: '/mds-backstage/v1/ai/sync-search',
				method: 'POST',
				data: { brief: syncBrief.trim(), limit: 6 },
			} )
				.then( ( res ) => {
					if ( res && res.ok ) {
						setSyncMatches(
							Array.isArray( res.matches ) ? res.matches : []
						);
					} else {
						setLastResult(
							res || {
								ok: false,
								error: __(
									'Sync search failed.',
									'mds-admin-ui'
								),
							}
						);
					}
				} )
				.catch( ( err ) => {
					setLastResult( {
						ok: false,
						code: ( err && err.code ) || '',
						error:
							( err && err.message ) ||
							__( 'Sync search failed.', 'mds-admin-ui' ),
					} );
				} )
				.finally( () => setSyncBusy( false ) );
		};

		const runQuickTask = ( task ) => {
			if ( ! wp.apiFetch || runningSlug ) {
				return;
			}
			setRunningSlug( task.slug );
			setLastResult( null );
			setStatusNote( null );
			wp.apiFetch( {
				path: MDS_AI_API_BASE + '/run',
				method: 'POST',
				data: {
					task: task.slug,
					context: activeEntityPayload,
				},
			} )
				.then( ( res ) => {
					setLastResult( res );
					const okMsg =
						res && res.ok
							? task.label +
							  ' — ' +
							  __( 'completed.', 'mds-admin-ui' )
							: ( res && res.error ) ||
							  __( 'Task could not complete.', 'mds-admin-ui' );
					setStatusNote( { ok: !! ( res && res.ok ), text: okMsg } );
					if ( wp.a11y && typeof wp.a11y.speak === 'function' ) {
						wp.a11y.speak( okMsg, 'polite' );
					}
					if (
						res &&
						res.ok &&
						task.requires_diff &&
						onApplyResult
					) {
						setDiffState( {
							taskSlug: task.slug,
							title: task.label,
							before:
								activeEntityPayload &&
								activeEntityPayload.current_value
									? activeEntityPayload.current_value
									: '',
							after: res.output || res,
							provider: res.provider || '',
						} );
					}
				} )
				.catch( ( err ) => {
					const errMsg =
						( err && err.message ) ||
						__( 'AI request failed.', 'mds-admin-ui' );
					setLastResult( {
						ok: false,
						code: ( err && err.code ) || '',
						error: errMsg,
					} );
					setStatusNote( { ok: false, text: errMsg } );
					if ( wp.a11y && typeof wp.a11y.speak === 'function' ) {
						wp.a11y.speak( errMsg, 'assertive' );
					}
				} )
				.finally( () => setRunningSlug( '' ) );
		};

		if ( hubData && false === hubData.enabled ) {
			return null;
		}
		if ( ! MDS_AI_CONFIG.enabled ) {
			return null;
		}

		const matchingRecipes = MDS_STUDIO_RECIPES.filter(
			( r ) =>
				r.contexts.includes( activeContextSlug ) ||
				r.contexts.includes( 'global' )
		);
		const isByokPrompt =
			lastResult &&
			! lastResult.ok &&
			'byok_connector_required' === lastResult.code;

		const panelBody = el(
			Fragment,
			null,
			el(
				'div',
				{ className: 'mds-ai-studio-bar' },
				el(
					'div',
					{ className: 'mds-ai-studio-meta' },
					el( AiIcon, { size: 16 } ),
					el( 'strong', null, __( 'MDS AI Studio', 'mds-admin-ui' ) ),
					activeContextLabel &&
						el(
							'span',
							{ className: 'mds-ai-context-chip' },
							activeContextLabel
						),
					hubData &&
						hubData.provider_badge &&
						el(
							'span',
							{ className: 'mds-ai-provider-pill' },
							hubData.provider_badge.label
						)
				),
				el(
					'div',
					{ className: 'mds-ai-studio-links' },
					el( 'span', { className: 'mds-ui-ai-kbd-hint' }, 'Ctrl+K' ),
					el(
						'a',
						{
							href: MDS_AI_CONFIG.settingsUrl,
							className: 'button button-small',
						},
						__( 'AI Settings', 'mds-admin-ui' )
					)
				)
			),
			localPreChecks.length > 0 &&
				el(
					'div',
					{ className: 'mds-ui-ai-prechecks' },
					localPreChecks.map( ( c, idx ) =>
						el(
							'span',
							{
								key: idx,
								className:
									'mds-ui-ai-precheck-pill ' +
									( c.ok ? 'is-ok' : 'is-warn' ),
							},
							( c.ok ? '✓ ' : '⚠ ' ) + c.label
						)
					)
				),
			matchingRecipes.length > 0 &&
				el(
					'div',
					{ className: 'mds-ui-ai-recipes-row' },
					el(
						'span',
						{ className: 'mds-ui-ai-section-label' },
						__( 'Studio Recipes:', 'mds-admin-ui' )
					),
					matchingRecipes.map( ( r ) =>
						el(
							'button',
							{
								key: r.id,
								type: 'button',
								className:
									'button button-primary button-small mds-ui-ai-recipe-btn',
								disabled: '' !== runningSlug,
								onClick: () => runStudioRecipe( r ),
							},
							runningSlug === r.id
								? __( 'Running Recipe…', 'mds-admin-ui' )
								: r.label
						)
					),
					el(
						'div',
						{
							style: {
								display: 'inline-flex',
								gap: '6px',
								alignItems: 'center',
								marginLeft: 'auto',
								flexWrap: 'wrap',
							},
						},
						el( 'input', {
							type: 'search',
							'aria-label': __(
								'Match Sync Supervisor Brief',
								'mds-admin-ui'
							),
							value: syncBrief,
							placeholder: __(
								'Match sync brief (e.g. "moody synthwave night drive")…',
								'mds-admin-ui'
							),
							style: { minWidth: '260px', fontSize: '12px' },
							onChange: ( e ) => setSyncBrief( e.target.value ),
							onKeyDown: ( e ) => {
								if ( 'Enter' === e.key ) {
									e.preventDefault();
									runSyncBriefMatch();
								}
							},
						} ),
						el(
							'button',
							{
								type: 'button',
								className:
									'button button-secondary button-small',
								disabled: syncBusy || ! syncBrief.trim(),
								onClick: runSyncBriefMatch,
							},
							syncBusy
								? __( 'Matching…', 'mds-admin-ui' )
								: __( '▶ Match Brief', 'mds-admin-ui' )
						)
					)
				),
			Array.isArray( syncMatches ) &&
				el(
					'div',
					{
						className: 'mds-ai-studio-result is-ok',
						style: { marginBottom: '10px' },
					},
					syncMatches.length === 0
						? el(
								'span',
								null,
								__(
									'No indexed releases matched yet. Index releases via Sync Hub to populate the Int8 vector index.',
									'mds-admin-ui'
								)
						  )
						: el(
								'div',
								{
									style: {
										display: 'flex',
										flexWrap: 'wrap',
										gap: '8px',
									},
								},
								syncMatches.map( ( m ) =>
									el(
										'span',
										{
											key: m.post_id,
											className:
												'mds-ui-ai-precheck-pill is-ok',
										},
										m.title + ' — ' + m.match_pct + '%'
									)
								)
						  )
				),
			recipeProgress.length > 0 &&
				el(
					'div',
					{
						className: 'mds-ui-ai-progress-strip',
						role: 'status',
						'aria-live': 'polite',
					},
					recipeProgress.map( ( p ) =>
						el(
							'span',
							{
								key: p.key,
								className: 'mds-ui-ai-step-pill is-' + p.state,
							},
							( 'done' === p.state
								? '✓ '
								: 'err' === p.state
								? '⚠ '
								: '⟳ ' ) +
								p.label +
								( p.ms
									? ' (' + ( p.ms / 1000 ).toFixed( 1 ) + 's)'
									: '' )
						)
					)
				),
			loading &&
				el(
					'p',
					{
						className: 'mds-ai-studio-status',
						role: 'status',
						'aria-live': 'polite',
					},
					__( 'Loading AI Studio tasks…', 'mds-admin-ui' )
				),
			screenActions.length > 0 &&
				el(
					'div',
					{
						className: 'mds-ui-ai-recipes-row',
						style: { marginBottom: '10px' },
					},
					el(
						'span',
						{ className: 'mds-ui-ai-section-label' },
						__( 'This Screen:', 'mds-admin-ui' )
					),
					screenActions.map( ( act ) =>
						el(
							'button',
							{
								key: act.id,
								type: 'button',
								className:
									'button button-secondary button-small mds-ai-task-chip' +
									( act.busy ? ' is-busy' : '' ),
								disabled: !! act.disabled || !! act.busy,
								title: act.description || act.title,
								onClick: () => act.onAction && act.onAction(),
							},
							act.busy
								? act.busyLabel
								: act.actionLabel || act.title,
							act.creditLabel &&
								el(
									'span',
									{ className: 'mds-ui-ai-cost-pill' },
									act.creditLabel
								)
						)
					)
				),
			! loading &&
				hubData &&
				Array.isArray( hubData.tasks ) &&
				el(
					'div',
					{ className: 'mds-ai-studio-actions' },
					hubData.tasks.map( ( task ) => {
						const costHint = MDS_BYOK_COST_HINTS[ task.slug ] || '';
						return el(
							'button',
							{
								key: task.slug,
								type: 'button',
								className:
									'button button-secondary mds-ai-task-chip' +
									( runningSlug === task.slug
										? ' is-busy'
										: '' ),
								'aria-busy':
									runningSlug === task.slug
										? 'true'
										: 'false',
								'aria-disabled':
									'' !== runningSlug ? 'true' : 'false',
								title: task.description || task.label,
								onClick: () => runQuickTask( task ),
							},
							runningSlug === task.slug
								? __( 'Running…', 'mds-admin-ui' )
								: task.label,
							costHint &&
								el(
									'span',
									{ className: 'mds-ui-ai-cost-pill' },
									costHint
								)
						);
					} ),
					statusNote &&
						el(
							'span',
							{
								role: statusNote.ok ? 'status' : 'alert',
								'aria-live': statusNote.ok
									? 'polite'
									: 'assertive',
								className:
									'mds-ai-inline-feedback ' +
									( statusNote.ok ? 'is-ok' : 'is-err' ),
							},
							( statusNote.ok ? '✓ ' : '⚠ ' ) + statusNote.text
						)
				),
			undoBanner &&
				el(
					'div',
					{
						className: 'mds-ui-ai-undo-toast',
						role: 'status',
						'aria-live': 'polite',
					},
					el( 'span', null, undoBanner.message ),
					el(
						'button',
						{
							type: 'button',
							className: 'button-link',
							onClick: () => {
								if ( undoBanner.onUndo ) {
									undoBanner.onUndo();
								}
								setUndoBanner( null );
							},
						},
						__( 'Undo', 'mds-admin-ui' )
					)
				),
			lastResult &&
				el(
					'div',
					{
						className:
							'mds-ai-studio-result ' +
							( lastResult.ok
								? 'is-ok'
								: isByokPrompt
								? 'is-byok'
								: 'is-err' ),
					},
					lastResult.ok
						? el(
								'pre',
								{ className: 'mds-ai-studio-pre' },
								JSON.stringify(
									lastResult.output || lastResult,
									null,
									2
								)
						  )
						: isByokPrompt
						? el(
								'div',
								{ className: 'mds-ui-ai-byok-prompt' },
								el( 'span', null, lastResult.error ),
								el(
									'a',
									{
										href: MDS_AI_CONFIG.settingsUrl,
										className:
											'button button-small button-primary',
									},
									__(
										'Configure in AI Settings →',
										'mds-admin-ui'
									)
								)
						  )
						: el(
								'span',
								null,
								lastResult.error ||
									__(
										'Task could not complete.',
										'mds-admin-ui'
									)
						  )
				)
		);

		return el(
			Fragment,
			null,
			el(
				ScreenMetaTray,
				{
					id: 'ai-studio',
					linkWrapId: 'mds-ai-studio-link-wrap',
					toggleId: 'mds-ai-studio-toggle-link',
					panelId: 'mds-ai-studio-wrap',
					label:
						screenActions.length > 0
							? __( 'AI Studio', 'mds-admin-ui' ) +
							  ' (' +
							  screenActions.length +
							  ')'
							: __( 'AI Studio', 'mds-admin-ui' ),
					icon: el( AiIcon, {
						size: 13,
						style: { marginRight: '5px', verticalAlign: '-2px' },
					} ),
					priority: 20,
					buttonClassName: 'mds-ai-studio-toggle-btn',
					panelClassName: 'mds-ai-studio-tray',
					panelAriaLabel: __(
						'MDS AI Studio Drawer',
						'mds-admin-ui'
					),
					onOpen: () => setDrawerOpen( true ),
					onClose: () => setDrawerOpen( false ),
				},
				panelBody
			),
			el( AiDiffModal, {
				isOpen: !! diffState,
				title: diffState ? diffState.title : '',
				before: diffState ? diffState.before : '',
				after: diffState ? diffState.after : '',
				provider: diffState ? diffState.provider : '',
				onApply: ( val ) => {
					const prev = diffState ? diffState.before : '';
					const slug = diffState ? diffState.taskSlug : '';
					if ( onApplyResult && diffState ) {
						onApplyResult( slug, val );
						setUndoBanner( {
							message: __( 'Applied AI draft.', 'mds-admin-ui' ),
							onUndo: () => onApplyResult( slug, prev ),
						} );
						setTimeout( () => setUndoBanner( null ), 10000 );
					}
					setDiffState( null );
				},
				onClose: () => setDiffState( null ),
			} ),
			el( AiRecipeDiffModal, {
				isOpen: !! recipeDiff,
				title: recipeDiff ? recipeDiff.title : '',
				items: recipeDiff ? recipeDiff.items : [],
				onApplySelected: ( chosen ) => {
					if ( onApplyResult && Array.isArray( chosen ) ) {
						chosen.forEach( ( item ) =>
							onApplyResult( item.key, item.output )
						);
						setUndoBanner( {
							message:
								__( 'Applied', 'mds-admin-ui' ) +
								' ' +
								chosen.length +
								' ' +
								__( 'recipe fields.', 'mds-admin-ui' ),
							onUndo: null,
						} );
						setTimeout( () => setUndoBanner( null ), 10000 );
					}
					setRecipeDiff( null );
				},
				onClose: () => setRecipeDiff( null ),
			} )
		);
	}

	window.MdsAdminUi = {
		version: '2.31.0',
		ScreenMetaTray,
		screenMetaTrays,
		registerScreenMetaTray: screenMetaTrays.registerImperative,
		MdsAiContext,
		registerMdsAiCommands,
		AI_ICON_SVG,
		AiIcon,
		AiActionCard,
		AiDiagnosticCard,
		AiDiffModal,
		AiRecipeDiffModal,
		AiGhostAssist,
		AiStudioDrawer,
		STUDIO_ICONS,
		StudioIcon,
		StudioOverview,
		GoalsCard,
		MiniKpiRow,
		DashboardWidgetCard,
		ArtistHomeView,
		ControlCenterView,
		NextActionCard,
		PortalQueue,
		HealthyCompletedSection,
		Shell,
		ExtensionPageShell,
		PageShell,
		BackplanePageShell,
		SubTabs,
		NavRail,
		DrawerShell,
		StudioModalShell,
		Deck,
		Card,
		uiPatterns: {
			shells: [ 'page', 'settings', 'workspace', 'drawer', 'studio' ],
			decks: [ 'dashboard', 'settings' ],
			cards: [ 'standard', 'deck', 'accordion', 'dashboard', 'provider' ],
		},
		ToolkitNavigation,
		ToolkitOverview,
		RecordToolkit,
		normalizeToolkitGroupOrder,
		moveToolkitGroupOrder,
		sortToolkitItems,
		DetectedPluginsTable,
		ExtensionRegistry: window.MdsExtensionRegistry,
		InfoBox,
		ImpactBox,
		FieldLabel,
		SaveBar,
		SettingsShell,
		WorkspaceShell,
		StandardCard,
		DataViewWorkspace,
		CollectionView,
		DataViewActionMenu,
		IntegrationProviderCard,
		IntegrationProviderModal,
		SettingsSection,
		FieldGroup,
		SettingsNotice,
		AccordionCard,
		DeckSectionCard,
		SettingsSectionCard,
		SettingsDeck,
		useDeckPreferences,
		DashboardDeck,
		DashboardNoticeCenter,
		DashboardFrame,
		EditorTabs,
		KpiGrid,
		KpiCard,
		TierBadge,
		LockedBanner,
		contrastRatio,
		ContrastBadge,
		ColorField,
		THEME_PRESETS,
		PresetPicker,
		initRestEnvelopeInspector,
		DebugFlagsCard,
	};
} )( window.wp );
