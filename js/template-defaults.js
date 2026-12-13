( function ( wp ) {
	const { createElement: el, useState } = wp.element;
	const { BlockEditorProvider, useSettings } = wp.blockEditor;
	const {
		Button,
		PanelBody,
		RangeControl,
		SelectControl,
		TextControl,
		ToggleControl,
		__experimentalToggleGroupControl: ToggleGroupControl,
		__experimentalToggleGroupControlOption: ToggleGroupControlOption,
	} = wp.components;
	const { __, sprintf } = wp.i18n;
	const speak =
		wp.a11y && typeof wp.a11y.speak === 'function'
			? wp.a11y.speak
			: () => {};

	const config = window.mdsRsTemplateDefaultsData;
	const target = document.getElementById( 'mds-default-templates-root' );
	const hiddenInput = document.getElementById( 'mds-rs-template-defaults' );
	if (
		! config ||
		! target ||
		! hiddenInput ||
		! window.mdsRsStylePrimitives
	) {
		return;
	}

	const { SectionInfo, ControlGroup, AccordionToolbar, ThemeSchemeBar } =
		window.mdsRsStylePrimitives;
	const emptyBlocks = [];

	const SHADOW_MAP = {
		release: {
			none: 'none',
			subtle: '0 2px 6px rgba(0, 0, 0, .08)',
			default: '0 4px 12px rgba(0, 0, 0, .12)',
			elevated: '0 12px 28px rgba(0, 0, 0, .18)',
		},
		artist: {
			none: 'none',
			subtle: '0 2px 6px rgba(0, 0, 0, .08)',
			default: '0 4px 12px rgba(0, 0, 0, .1)',
			elevated: '0 12px 28px rgba(0, 0, 0, .18)',
		},
	};

	const RELEASE_PANELS = [ 'layout', 'image', 'components', 'typography' ];
	const ARTIST_PANELS = [
		'layout',
		'portrait',
		'biography',
		'discography',
		'contact',
	];
	const ARCHIVE_PANELS = [ 'routing', 'grid', 'cards', 'modules' ];
	const CANONICAL_RELEASE_SLOTS = [ 'meta', 'player', 'body', 'links' ];

	function normalizeReleaseSlots( order ) {
		if ( typeof order === 'string' ) {
			const legacyMap = {
				meta_body_links: [ 'meta', 'player', 'body', 'links' ],
				meta_links_body: [ 'meta', 'player', 'links', 'body' ],
				links_meta_body: [ 'links', 'meta', 'player', 'body' ],
				body_meta_links: [ 'body', 'meta', 'player', 'links' ],
			};
			return legacyMap[ order ]
				? legacyMap[ order ].slice()
				: CANONICAL_RELEASE_SLOTS.slice();
		}
		if ( ! Array.isArray( order ) ) {
			return CANONICAL_RELEASE_SLOTS.slice();
		}
		const clean = [];
		order.forEach( ( slot ) => {
			if (
				CANONICAL_RELEASE_SLOTS.includes( slot ) &&
				! clean.includes( slot )
			) {
				clean.push( slot );
			}
		} );
		CANONICAL_RELEASE_SLOTS.forEach( ( slot ) => {
			if ( ! clean.includes( slot ) ) {
				clean.push( slot );
			}
		} );
		return clean;
	}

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

	function SegmentedControl( { label, help, value, options, onChange } ) {
		if ( ToggleGroupControl && ToggleGroupControlOption ) {
			return el(
				'div',
				{ className: 'mds-style-field' },
				el(
					ToggleGroupControl,
					{
						label,
						help,
						value,
						isBlock: true,
						__next40pxDefaultSize: true,
						__nextHasNoMarginBottom: true,
						onChange: ( next ) => {
							if ( next !== undefined && next !== null ) {
								onChange( String( next ) );
							}
						},
					},
					options.map( ( opt ) =>
						el( ToggleGroupControlOption, {
							key: opt.value,
							value: opt.value,
							label: opt.label,
						} )
					)
				)
			);
		}
		return el(
			'div',
			{ className: 'mds-style-field' },
			el( SelectControl, {
				label,
				help,
				value,
				options,
				onChange,
			} )
		);
	}

	function ColorField( {
		label,
		help,
		value,
		onChange,
		palette,
		customColor,
		fallbackHint,
	} ) {
		return el(
			'div',
			{ className: 'mds-style-field mds-style-field--color' },
			el( 'span', { className: 'mds-style-field__label' }, label ),
			customColor !== false &&
				window.mdsRsColorControl &&
				el( window.mdsRsColorControl, {
					label,
					value: value || '',
					palette,
					fallbackHint,
					onChange: ( next ) => onChange( next || '' ),
				} ),
			help && el( 'p', { className: 'mds-style-field__help' }, help )
		);
	}

	function resolveCanvasPalette( canvasMode, scheme ) {
		if ( canvasMode === 'dark' ) {
			return {
				isDark: true,
				bg: '#111827',
				text: '#f3f4f6',
				surface: '#1f2937',
				border: '#374151',
				accent: '#7dd3fc',
			};
		}
		if ( canvasMode === 'light' ) {
			return {
				isDark: false,
				bg: '#ffffff',
				text: '#1d2327',
				surface: '#f4f4f0',
				border: '#e2e4e7',
				accent: '#2271b1',
			};
		}
		return {
			isDark: Boolean( scheme.isDark ),
			bg: scheme.background || '#ffffff',
			text: scheme.text || '#1d2327',
			surface: scheme.surface || '#f4f4f0',
			border: scheme.border || '#e2e4e7',
			accent: scheme.accent || '#2271b1',
		};
	}

	function ReleaseLivePreview( { s, canvasMode, scheme } ) {
		const theme = resolveCanvasPalette( canvasMode, scheme );
		const ratioMap = {
			'40_60': [ '1fr', '1.4fr' ],
			'50_50': [ '1fr', '1fr' ],
			'35_65': [ '1fr', '1.85fr' ],
		};
		const cols = ratioMap[ s.split_ratio ] || ratioMap[ '40_60' ];
		const gridCols =
			s.image_position === 'right'
				? `${ cols[ 1 ] } ${ cols[ 0 ] }`
				: `${ cols[ 0 ] } ${ cols[ 1 ] }`;
		const shadow =
			SHADOW_MAP.release[ s.image_shadow ] || SHADOW_MAP.release.default;

		const containerStyle = {
			padding: `${ Math.min(
				24,
				Math.round( s.padding_vertical * 0.4 )
			) }px ${ Math.min(
				24,
				Math.round( s.padding_horizontal * 0.4 )
			) }px`,
			background: s.container_bg || theme.bg,
			color: s.content_color || theme.text,
			border: s.container_border
				? `1px solid ${ s.container_border }`
				: `1px solid ${ theme.border }`,
			borderRadius: `${ s.container_radius || 0 }px`,
		};

		const gridStyle =
			s.layout === 'split' && s.show_image
				? {
						display: 'grid',
						gridTemplateColumns: gridCols,
						gap: `${ Math.max(
							8,
							Math.round( s.column_gap * 0.45 )
						) }px`,
						alignItems: 'start',
				  }
				: {
						display: 'flex',
						flexDirection: 'column',
						gap: `${ Math.max(
							8,
							Math.round( s.component_gap * 0.5 )
						) }px`,
				  };

		const coverStyle = {
			borderRadius: `${ s.image_radius }px`,
			boxShadow: shadow,
			border: s.image_border_color
				? `1px solid ${ s.image_border_color }`
				: 'none',
			aspectRatio: s.image_aspect === 'auto' ? '1 / 1' : s.image_aspect,
			order: s.layout === 'split' && s.image_position === 'right' ? 2 : 1,
		};

		const mainStyle = {
			display: 'flex',
			flexDirection: 'column',
			gap: `${ Math.max( 6, Math.round( s.component_gap * 0.45 ) ) }px`,
			order: s.layout === 'split' && s.image_position === 'right' ? 1 : 2,
		};

		const bodyStyle = {
			color: s.content_color || theme.text,
			fontFamily: s.content_font_family || 'inherit',
			fontSize: `${ Math.max(
				10,
				Math.round( s.content_font_size * 0.78 )
			) }px`,
			lineHeight: s.content_line_height / 100,
			textAlign: s.content_align || 'left',
		};

		const slots = normalizeReleaseSlots( s.component_order );

		return el(
			'div',
			{ className: 'mds-tpl-preview-stage', style: containerStyle },
			el(
				'div',
				{ style: gridStyle },
				s.show_image &&
					el(
						'div',
						{
							className: 'mds-tpl-preview-cover',
							style: coverStyle,
						},
						el( 'span', {
							className: 'mds-brand-icon',
							'aria-hidden': true,
						} ),
						s.sticky_image &&
							s.layout === 'split' &&
							el(
								'span',
								{ className: 'mds-tpl-preview-badge' },
								__( 'Sticky', 'mds-release-studio' )
							)
					),
				el(
					'div',
					{ style: mainStyle },
					slots.map( ( slot ) => {
						if ( slot === 'meta' && s.show_meta ) {
							const pillStyle = {
								background: theme.surface,
								color: theme.text,
								border: `1px solid ${ theme.border }`,
							};
							return el(
								'div',
								{
									key: 'meta',
									className: 'mds-tpl-preview-meta',
								},
								el( 'span', { style: pillStyle }, '2026' ),
								el(
									'span',
									{ style: pillStyle },
									'Midnight Records'
								),
								el( 'span', { style: pillStyle }, 'Album' )
							);
						}
						if ( slot === 'player' && s.show_player !== false ) {
							return el(
								'div',
								{
									key: 'player',
									className: 'mds-tpl-preview-player',
									style: {
										background: theme.surface,
										color: theme.text,
										border: `1px solid ${ theme.border }`,
									},
								},
								el(
									'span',
									{
										className:
											'mds-tpl-preview-player__play',
										style: {
											background: theme.accent,
											color: '#fff',
										},
										'aria-hidden': true,
									},
									'▶'
								),
								el(
									'div',
									{
										className:
											'mds-tpl-preview-player__info',
									},
									el(
										'span',
										{
											className:
												'mds-tpl-preview-player__title',
										},
										__(
											'01. Neon Horizons (Preview)',
											'mds-release-studio'
										)
									),
									el(
										'span',
										{
											className:
												'mds-tpl-preview-player__bar',
											style: { background: theme.border },
										},
										el( 'span', {
											className:
												'mds-tpl-preview-player__progress',
											style: { background: theme.accent },
										} )
									)
								),
								el(
									'span',
									{
										className:
											'mds-tpl-preview-player__time',
									},
									'0:30'
								)
							);
						}
						if ( slot === 'body' ) {
							return el(
								'div',
								{
									key: 'body',
									className: 'mds-tpl-preview-body',
									style: bodyStyle,
								},
								__(
									'Recorded live in Seattle, this release blends analog warmth with cinematic percussion and layered vocal harmonies.',
									'mds-release-studio'
								)
							);
						}
						if ( slot === 'links' && s.show_links ) {
							return el(
								'div',
								{
									key: 'links',
									className: 'mds-tpl-preview-links',
								},
								el(
									'span',
									{ className: 'mds-tpl-preview-pill' },
									'Spotify'
								),
								el(
									'span',
									{ className: 'mds-tpl-preview-pill' },
									'Apple'
								),
								el(
									'span',
									{
										className:
											'mds-tpl-preview-pill is-primary',
										style: { background: theme.accent },
									},
									__( 'Buy Now', 'mds-release-studio' )
								)
							);
						}
						return null;
					} )
				)
			)
		);
	}

	function ArtistLivePreview( { s, canvasMode, scheme } ) {
		const theme = resolveCanvasPalette( canvasMode, scheme );
		const shadow =
			SHADOW_MAP.artist[ s.image_shadow ] || SHADOW_MAP.artist.default;
		const scaledGap = `${ Math.max( 8, Math.round( s.gap * 0.5 ) ) }px`;

		const containerStyle = {
			padding: `${ Math.min(
				24,
				Math.round( s.padding_vertical * 0.4 )
			) }px ${ Math.min(
				24,
				Math.round( s.padding_horizontal * 0.4 )
			) }px`,
			background: s.container_bg || theme.bg,
			color: s.body_color || theme.text,
			border: s.container_border
				? `1px solid ${ s.container_border }`
				: `1px solid ${ theme.border }`,
			borderRadius: `${ s.container_radius || 0 }px`,
			display: 'flex',
			flexDirection: 'column',
			gap: scaledGap,
		};

		const portraitBoxSize = Math.max(
			48,
			Math.min( 110, Math.round( s.image_size * 0.32 ) )
		);
		const portraitStyle = {
			width: `${ portraitBoxSize }px`,
			aspectRatio: s.image_aspect === 'auto' ? '1 / 1' : s.image_aspect,
			borderRadius: `${ s.image_radius }%`,
			boxShadow: shadow,
			border: s.image_border_color
				? `2px solid ${ s.image_border_color }`
				: 'none',
		};

		const bioStyle = {
			color: s.body_color || theme.text,
			fontFamily: s.body_font_family || 'inherit',
			fontSize:
				s.body_font_size > 0
					? `${ Math.max(
							10,
							Math.round( s.body_font_size * 0.78 )
					  ) }px`
					: '12px',
			lineHeight: s.body_line_height / 100,
			textAlign: s.body_align || 'left',
		};

		const contactStyle = {
			padding: `${ Math.max(
				8,
				Math.round( s.contact_padding * 0.5 )
			) }px`,
			borderRadius: `${ s.contact_radius }px`,
			background: s.contact_background || theme.surface,
			color: s.contact_color || theme.text,
			border:
				s.contact_border_color && s.contact_border_width > 0
					? `${ s.contact_border_width }px solid ${ s.contact_border_color }`
					: `1px solid ${ theme.border }`,
		};

		const heroEl =
			s.layout === 'split' && s.show_portrait
				? el(
						'div',
						{
							className: 'mds-tpl-preview-artist-hero',
							style: {
								display: 'grid',
								gridTemplateColumns: `${ portraitBoxSize }px minmax(0, 1fr)`,
								gap: scaledGap,
								alignItems: 'start',
							},
						},
						el(
							'div',
							{
								className: 'mds-tpl-preview-portrait',
								style: portraitStyle,
							},
							el( 'span', {
								className: 'dashicons dashicons-admin-users',
								'aria-hidden': true,
							} )
						),
						el(
							'div',
							{ style: bioStyle },
							__(
								'Multi-instrumentalist and producer crafting atmospheric folk and electronic records since 2018.',
								'mds-release-studio'
							)
						)
				  )
				: el(
						'div',
						{
							style: {
								display: 'flex',
								flexDirection: 'column',
								gap: scaledGap,
							},
						},
						s.show_portrait &&
							el(
								'div',
								{
									style: {
										textAlign: s.portrait_align || 'center',
									},
								},
								el(
									'div',
									{
										className:
											'mds-tpl-preview-portrait is-inline',
										style: portraitStyle,
									},
									el( 'span', {
										className:
											'dashicons dashicons-admin-users',
										'aria-hidden': true,
									} )
								)
							),
						el(
							'div',
							{ style: bioStyle },
							__(
								'Multi-instrumentalist and producer crafting atmospheric folk and electronic records since 2018.',
								'mds-release-studio'
							)
						)
				  );

		const discographyEl =
			s.show_discography &&
			el(
				'div',
				{ className: 'mds-tpl-preview-discog' },
				s.discography_heading &&
					el(
						'h4',
						{
							className: 'mds-tpl-preview-heading',
							style: { color: theme.text },
						},
						s.discography_heading
					),
				el(
					'div',
					{
						className: 'mds-tpl-preview-table',
						style: { borderColor: theme.border },
					},
					el(
						'div',
						{
							className: 'mds-tpl-preview-row is-head',
							style: {
								background: theme.surface,
								color: theme.text,
							},
						},
						el( 'span', null, __( 'Title', 'mds-release-studio' ) ),
						el( 'span', null, __( 'Year', 'mds-release-studio' ) )
					),
					el(
						'div',
						{
							className: 'mds-tpl-preview-row',
							style: { borderTopColor: theme.border },
						},
						el( 'span', null, 'Neon Horizons' ),
						el( 'span', null, '2026' )
					),
					el(
						'div',
						{
							className: 'mds-tpl-preview-row',
							style: { borderTopColor: theme.border },
						},
						el( 'span', null, 'Northern Lights' ),
						el( 'span', null, '2024' )
					)
				)
			);

		const contactEl =
			s.show_contact &&
			el(
				'div',
				{ className: 'mds-tpl-preview-contact', style: contactStyle },
				s.contact_heading &&
					el(
						'h4',
						{ className: 'mds-tpl-preview-heading' },
						s.contact_heading
					),
				el(
					'p',
					{ style: { margin: 0, fontSize: '11px' } },
					'booking@artist-example.com'
				)
			);

		return el(
			'div',
			{ className: 'mds-tpl-preview-stage', style: containerStyle },
			heroEl,
			s.section_order === 'contact_first' ? contactEl : discographyEl,
			s.section_order === 'contact_first' ? discographyEl : contactEl
		);
	}

	function ArchiveLivePreview( { s, canvasMode, scheme } ) {
		const theme = resolveCanvasPalette( canvasMode, scheme );
		const cols = Math.max( 2, Math.min( 5, Number( s.columns ) || 3 ) );
		const gap = `${ Math.max(
			6,
			Math.round( ( Number( s.grid_gap ) || 24 ) * 0.45 )
		) }px`;
		const radius = `${ Math.min(
			18,
			Math.round( ( Number( s.card_radius ) || 8 ) * 0.85 )
		) }px`;
		const borderW = `${ Math.max(
			0,
			Number( s.card_border_width ) || 0
		) }px`;
		const shadow = SHADOW_MAP.release[ s.card_shadow ] || 'none';
		const selectedPage = ( config.archivePages || [] ).find(
			( p ) => Number( p.id ) === Number( s.page_id )
		);
		const headingText = selectedPage
			? selectedPage.title
			: __( 'Releases', 'mds-release-studio' );
		const sampleCards = [
			{
				title: 'Neon Horizons',
				artist: 'The Midnight Drive',
				year: '2026',
			},
			{ title: 'Echoes of Glass', artist: 'Solaris', year: '2025' },
			{
				title: 'Velvet Static',
				artist: 'The Midnight Drive',
				year: '2024',
			},
			{ title: 'Northbound EP', artist: 'Clara Vance', year: '2023' },
			{ title: 'Analog Dreams', artist: 'Solaris', year: '2022' },
		].slice( 0, Math.max( cols, 3 ) );

		return el(
			'div',
			{
				className: 'mds-tpl-preview-stage',
				style: {
					background: s.container_bg || theme.bg,
					color: theme.text,
					padding: `${ Math.max(
						10,
						Math.round(
							( Number( s.padding_vertical ) || 0 ) * 0.35
						)
					) }px ${ Math.max(
						10,
						Math.round(
							( Number( s.padding_horizontal ) || 0 ) * 0.45
						)
					) }px`,
					borderRadius: '6px',
				},
			},
			s.show_page_title &&
				el(
					'div',
					{
						style: {
							fontWeight: 700,
							fontSize: '15px',
							marginBottom: '8px',
							color: theme.text,
						},
					},
					headingText
				),
			( s.show_search ||
				s.show_artist_filter ||
				s.show_type_filter ||
				s.show_sort ) &&
				el(
					'div',
					{
						style: {
							display: 'flex',
							flexWrap: 'wrap',
							gap: '6px',
							marginBottom: '10px',
							fontSize: '10px',
						},
					},
					s.show_search &&
						el(
							'span',
							{
								style: {
									padding: '3px 8px',
									borderRadius: '4px',
									border: `1px solid ${ theme.border }`,
									background: theme.surface,
									color: theme.muted,
								},
							},
							__( 'Search releases…', 'mds-release-studio' )
						),
					s.show_artist_filter &&
						el(
							'span',
							{
								style: {
									padding: '3px 6px',
									borderRadius: '4px',
									border: `1px solid ${ theme.border }`,
									background: theme.surface,
								},
							},
							__( 'All Artists ▾', 'mds-release-studio' )
						),
					s.show_type_filter &&
						el(
							'span',
							{
								style: {
									padding: '3px 6px',
									borderRadius: '4px',
									border: `1px solid ${ theme.border }`,
									background: theme.surface,
								},
							},
							__( 'All Types ▾', 'mds-release-studio' )
						),
					s.show_sort &&
						el(
							'span',
							{
								style: {
									marginLeft: 'auto',
									padding: '3px 6px',
									borderRadius: '4px',
									border: `1px solid ${ theme.border }`,
									background: theme.surface,
								},
							},
							__( 'Newest ▾', 'mds-release-studio' )
						)
				),
			el(
				'div',
				{
					style: {
						display: 'grid',
						gridTemplateColumns: `repeat(${ cols }, minmax(0, 1fr))`,
						gap,
					},
				},
				sampleCards.map( ( card, idx ) =>
					el(
						'div',
						{
							key: idx,
							style: {
								background: s.card_bg || theme.surface,
								border:
									borderW !== '0px'
										? `${ borderW } solid ${
												s.card_border_color ||
												theme.border
										  }`
										: 'none',
								borderRadius: radius,
								boxShadow: shadow,
								overflow: 'hidden',
								display: 'flex',
								flexDirection: 'column',
							},
						},
						el(
							'div',
							{
								style: {
									aspectRatio:
										s.cover_aspect === 'auto'
											? '1 / 1'
											: s.cover_aspect || '1/1',
									background: theme.border,
									display: 'flex',
									alignItems: 'center',
									justifyContent: 'center',
									position: 'relative',
								},
							},
							el( 'span', {
								className: 'mds-brand-icon',
								style: { fontSize: '20px', opacity: 0.55 },
								'aria-hidden': true,
							} ),
							s.show_audio &&
								el(
									'span',
									{
										style: {
											position: 'absolute',
											right: '5px',
											bottom: '5px',
											width: '18px',
											height: '18px',
											borderRadius: '50%',
											background: theme.accent,
											color: '#fff',
											display: 'flex',
											alignItems: 'center',
											justifyContent: 'center',
											fontSize: '8px',
										},
										'aria-hidden': true,
									},
									'▶'
								)
						),
						el(
							'div',
							{
								style: {
									padding: '6px',
									fontSize: '10px',
									lineHeight: 1.3,
								},
							},
							el(
								'div',
								{
									style: {
										fontWeight: 600,
										whiteSpace: 'nowrap',
										overflow: 'hidden',
										textOverflow: 'ellipsis',
									},
								},
								card.title
							),
							el(
								'div',
								{
									style: {
										color: theme.muted,
										fontSize: '9px',
									},
								},
								`${ card.artist } · ${ card.year }`
							),
							s.show_links &&
								el(
									'div',
									{
										style: {
											marginTop: '4px',
											display: 'flex',
											gap: '4px',
										},
									},
									el(
										'span',
										{
											style: {
												padding: '1px 5px',
												borderRadius: '3px',
												background: theme.accent,
												color: '#fff',
												fontSize: '8px',
												fontWeight: 600,
											},
										},
										__( 'Buy', 'mds-release-studio' )
									),
									el(
										'span',
										{
											style: {
												padding: '1px 5px',
												borderRadius: '3px',
												border: `1px solid ${ theme.border }`,
												fontSize: '8px',
											},
										},
										__( 'Listen', 'mds-release-studio' )
									)
								)
						)
					)
				)
			),
			s.pagination !== 'none' &&
				el(
					'div',
					{
						style: {
							display: 'flex',
							justifyContent: 'center',
							gap: '4px',
							marginTop: '10px',
							fontSize: '10px',
						},
					},
					s.pagination === 'load_more'
						? el(
								'span',
								{
									style: {
										padding: '3px 10px',
										borderRadius: '4px',
										border: `1px solid ${ theme.border }`,
										background: theme.surface,
									},
								},
								__( 'Load More', 'mds-release-studio' )
						  )
						: [ 1, 2, 3 ].map( ( n ) =>
								el(
									'span',
									{
										key: n,
										style: {
											padding: '2px 7px',
											borderRadius: '4px',
											border: `1px solid ${ theme.border }`,
											background:
												n === 1
													? theme.accent
													: theme.surface,
											color:
												n === 1 ? '#fff' : theme.text,
										},
									},
									String( n )
								)
						  )
				)
		);
	}

	function TemplateDefaultsEditor() {
		const [ palette, customColor, families ] = useSettings(
			'color.palette',
			'color.custom',
			'typography.fontFamilies'
		);
		const scheme = config.themeScheme || {};

		const [ all, setAll ] = useState( () => ( {
			release: {
				...config.defaults.release,
				...( config.values?.release || {} ),
			},
			artist: {
				...config.defaults.artist,
				...( config.values?.artist || {} ),
			},
			archive: {
				...config.defaults.archive,
				...( config.values?.archive || {} ),
			},
		} ) );
		const [ activeTemplate, setActiveTemplate ] = useState( 'release' );
		const [ isPreviewOpen, setIsPreviewOpen ] = useState( true );
		const [ canvasMode, setCanvasMode ] = useState( 'theme' );
		const [ openPanels, setOpenPanels ] = useState( {
			release: {
				layout: true,
				image: false,
				components: false,
				typography: false,
			},
			artist: {
				layout: true,
				portrait: false,
				biography: false,
				discography: false,
				contact: false,
			},
			archive: {
				routing: true,
				grid: false,
				cards: false,
				modules: false,
			},
		} );

		const fontFamilyOptions = [
			{ label: __( 'Theme / default', 'mds-release-studio' ), value: '' },
			...presetChoices( families, 'font-family' ),
		];

		const shadowOptions = [
			{ label: __( 'None', 'mds-release-studio' ), value: 'none' },
			{ label: __( 'Subtle', 'mds-release-studio' ), value: 'subtle' },
			{ label: __( 'Default', 'mds-release-studio' ), value: 'default' },
			{
				label: __( 'Elevated', 'mds-release-studio' ),
				value: 'elevated',
			},
		];

		function persist( nextAll ) {
			setAll( nextAll );
			hiddenInput.value = JSON.stringify( nextAll );
			hiddenInput.dispatchEvent(
				new Event( 'change', { bubbles: true } )
			);
		}

		function updateField( section, key, val ) {
			persist( {
				...all,
				[ section ]: {
					...all[ section ],
					[ key ]: val,
				},
			} );
		}

		function resetSection( section ) {
			persist( {
				...all,
				[ section ]: { ...config.defaults[ section ] },
			} );
			speak(
				section === 'release'
					? __(
							'Release Fallback Template settings reset to defaults.',
							'mds-release-studio'
					  )
					: __(
							'Artist Fallback Template settings reset to defaults.',
							'mds-release-studio'
					  ),
				'polite'
			);
		}

		function togglePreview() {
			const next = ! isPreviewOpen;
			setIsPreviewOpen( next );
			speak(
				next
					? __(
							'Live template preview opened.',
							'mds-release-studio'
					  )
					: __(
							'Live template preview closed.',
							'mds-release-studio'
					  ),
				'polite'
			);
		}

		let panelIds = ARCHIVE_PANELS;
		if ( activeTemplate === 'release' ) {
			panelIds = RELEASE_PANELS;
		} else if ( activeTemplate === 'artist' ) {
			panelIds = ARTIST_PANELS;
		}
		const currentOpen = openPanels[ activeTemplate ];
		const openCount = panelIds.filter( ( id ) => currentOpen[ id ] ).length;

		function togglePanel( id ) {
			setOpenPanels( ( prev ) => ( {
				...prev,
				[ activeTemplate ]: {
					...prev[ activeTemplate ],
					[ id ]: ! prev[ activeTemplate ][ id ],
				},
			} ) );
		}

		function setAllPanels( state ) {
			setOpenPanels( ( prev ) => ( {
				...prev,
				[ activeTemplate ]: Object.fromEntries(
					panelIds.map( ( id ) => [ id, state ] )
				),
			} ) );
		}

		const r = all.release;
		const a = all.artist;
		const ar = all.archive;

		const releaseControls = el(
			'div',
			{ className: 'mds-tpl-accordions' },
			el(
				PanelBody,
				{
					title: __(
						'Layout & Page Container',
						'mds-release-studio'
					),
					opened: Boolean( currentOpen.layout ),
					onToggle: () => togglePanel( 'layout' ),
				},
				el( SectionInfo, {
					title: __(
						'About Release Page Layout',
						'mds-release-studio'
					),
					summary: __(
						'Controls the overall column structure, container width, padding, and spacing for automatic Release pages when no page builder is active.',
						'mds-release-studio'
					),
					inheritance: __(
						'Release Meta and Release Links internal styling are configured separately under their respective Block tabs.',
						'mds-release-studio'
					),
				} ),
				el(
					ControlGroup,
					{
						title: __( 'Structure', 'mds-release-studio' ),
						twoCol: true,
					},
					el( SegmentedControl, {
						label: __( 'Page Layout', 'mds-release-studio' ),
						help: __(
							'Split places cover art beside details on desktop; Stacked places cover art above.',
							'mds-release-studio'
						),
						value: r.layout,
						options: [
							{
								label: __( 'Split', 'mds-release-studio' ),
								value: 'split',
							},
							{
								label: __( 'Stacked', 'mds-release-studio' ),
								value: 'stacked',
							},
						],
						onChange: ( val ) =>
							updateField( 'release', 'layout', val ),
					} ),
					r.layout === 'split' &&
						el( SelectControl, {
							label: __(
								'Split Column Ratio',
								'mds-release-studio'
							),
							help: __(
								'Adjusts the relative width of the cover art column versus the details column.',
								'mds-release-studio'
							),
							value: r.split_ratio,
							options: [
								{
									label: __(
										'40 / 60 (Default)',
										'mds-release-studio'
									),
									value: '40_60',
								},
								{
									label: __(
										'50 / 50 (Balanced)',
										'mds-release-studio'
									),
									value: '50_50',
								},
								{
									label: __(
										'35 / 65 (Content-focused)',
										'mds-release-studio'
									),
									value: '35_65',
								},
							],
							onChange: ( val ) =>
								updateField( 'release', 'split_ratio', val ),
						} ),
					r.layout === 'split' &&
						el( SegmentedControl, {
							label: __( 'Cover Art Side', 'mds-release-studio' ),
							help: __(
								'Choose which side displays the cover artwork on desktop screens.',
								'mds-release-studio'
							),
							value: r.image_position,
							options: [
								{
									label: __( 'Left', 'mds-release-studio' ),
									value: 'left',
								},
								{
									label: __( 'Right', 'mds-release-studio' ),
									value: 'right',
								},
							],
							onChange: ( val ) =>
								updateField( 'release', 'image_position', val ),
						} ),
					r.layout === 'split' &&
						el(
							'div',
							{ className: 'mds-style-field' },
							el( ToggleControl, {
								label: __(
									'Sticky cover art while scrolling',
									'mds-release-studio'
								),
								help: __(
									'Keeps the artwork visible on desktop as visitors read long tracklists or liner notes.',
									'mds-release-studio'
								),
								checked: Boolean( r.sticky_image ),
								onChange: ( val ) =>
									updateField(
										'release',
										'sticky_image',
										Boolean( val )
									),
								__nextHasNoMarginBottom: true,
							} )
						),
					el( SegmentedControl, {
						label: __(
							'Mobile Stacking Order',
							'mds-release-studio'
						),
						help: __(
							'Determines whether artwork or release details appear first on small screens.',
							'mds-release-studio'
						),
						value: r.mobile_order,
						options: [
							{
								label: __(
									'Cover Art First',
									'mds-release-studio'
								),
								value: 'image_first',
							},
							{
								label: __(
									'Content First',
									'mds-release-studio'
								),
								value: 'content_first',
							},
						],
						onChange: ( val ) =>
							updateField( 'release', 'mobile_order', val ),
					} )
				),
				el(
					ControlGroup,
					{
						title: __( 'Width & Spacing', 'mds-release-studio' ),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							/* translators: The percent sign is a literal unit marker. */
							label: __(
								'Maximum Content Width (px)',
								'mds-release-studio'
							),
							help: __(
								'Caps the total width of the release template container.',
								'mds-release-studio'
							),
							min: 480,
							max: 2000,
							step: 40,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.max_width,
							value: r.max_width,
							onChange: ( val ) =>
								updateField(
									'release',
									'max_width',
									val ?? config.defaults.release.max_width
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Column Gap (px)',
								'mds-release-studio'
							),
							help: __(
								'Horizontal space between cover art and release details in Split layout.',
								'mds-release-studio'
							),
							min: 0,
							max: 120,
							step: 4,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.column_gap,
							value: r.column_gap,
							onChange: ( val ) =>
								updateField(
									'release',
									'column_gap',
									val ?? config.defaults.release.column_gap
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Section Spacing (px)',
								'mds-release-studio'
							),
							help: __(
								'Vertical space between Release Meta, Description, and Release Links.',
								'mds-release-studio'
							),
							min: 0,
							max: 100,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.component_gap,
							value: r.component_gap,
							onChange: ( val ) =>
								updateField(
									'release',
									'component_gap',
									val ?? config.defaults.release.component_gap
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Page Vertical Padding (px)',
								'mds-release-studio'
							),
							help: __(
								'Top and bottom inner breathing room around the template container.',
								'mds-release-studio'
							),
							min: 0,
							max: 120,
							step: 4,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.padding_vertical,
							value: r.padding_vertical,
							onChange: ( val ) =>
								updateField(
									'release',
									'padding_vertical',
									val ??
										config.defaults.release.padding_vertical
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Page Horizontal Padding (px)',
								'mds-release-studio'
							),
							help: __(
								'Left and right inner padding—helpful on full-width themes.',
								'mds-release-studio'
							),
							min: 0,
							max: 120,
							step: 4,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.padding_horizontal,
							value: r.padding_horizontal,
							onChange: ( val ) =>
								updateField(
									'release',
									'padding_horizontal',
									val ??
										config.defaults.release
											.padding_horizontal
								),
						} )
					)
				),
				el(
					ControlGroup,
					{
						title: __(
							'Container Surface (Optional)',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el( ColorField, {
						label: __( 'Background Color', 'mds-release-studio' ),
						help: __(
							'Leave unset to inherit the page background.',
							'mds-release-studio'
						),
						value: r.container_bg,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'release', 'container_bg', val ),
					} ),
					el( ColorField, {
						label: __( 'Border Color', 'mds-release-studio' ),
						help: __(
							'Adds a subtle 1px frame around the release container when set.',
							'mds-release-studio'
						),
						value: r.container_border,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'release', 'container_border', val ),
					} ),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Container Corner Radius (px)',
								'mds-release-studio'
							),
							help: __(
								'Rounds the corners of the outer container when a background or border is set.',
								'mds-release-studio'
							),
							min: 0,
							max: 48,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.container_radius,
							value: r.container_radius,
							onChange: ( val ) =>
								updateField(
									'release',
									'container_radius',
									val ??
										config.defaults.release.container_radius
								),
						} )
					)
				)
			),
			el(
				PanelBody,
				{
					title: __(
						'Cover Art / Featured Image',
						'mds-release-studio'
					),
					opened: Boolean( currentOpen.image ),
					onToggle: () => togglePanel( 'image' ),
				},
				el(
					ControlGroup,
					{
						title: __( 'Artwork Display', 'mds-release-studio' ),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( ToggleControl, {
							label: __(
								'Show Cover Art in Template',
								'mds-release-studio'
							),
							help: __(
								'Disable if your active theme already renders a featured image hero.',
								'mds-release-studio'
							),
							checked: Boolean( r.show_image ),
							onChange: ( val ) =>
								updateField(
									'release',
									'show_image',
									Boolean( val )
								),
							__nextHasNoMarginBottom: true,
						} )
					),
					el( SelectControl, {
						label: __( 'Aspect Ratio', 'mds-release-studio' ),
						help: __(
							'Crops cover artwork consistently across releases or preserves original dimensions.',
							'mds-release-studio'
						),
						value: r.image_aspect,
						options: [
							{
								label: __(
									'Original / Auto',
									'mds-release-studio'
								),
								value: 'auto',
							},
							{
								label: __(
									'Square (1:1)',
									'mds-release-studio'
								),
								value: '1/1',
							},
							{
								label: __(
									'Portrait (4:5)',
									'mds-release-studio'
								),
								value: '4/5',
							},
							{
								label: __(
									'Landscape (16:9)',
									'mds-release-studio'
								),
								value: '16/9',
							},
						],
						onChange: ( val ) =>
							updateField( 'release', 'image_aspect', val ),
					} ),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Corner Radius (px)',
								'mds-release-studio'
							),
							help: __(
								'Rounds the corners of the release artwork.',
								'mds-release-studio'
							),
							min: 0,
							max: 100,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.image_radius,
							value: r.image_radius,
							onChange: ( val ) =>
								updateField(
									'release',
									'image_radius',
									val ?? config.defaults.release.image_radius
								),
						} )
					),
					el( SelectControl, {
						label: __( 'Drop Shadow', 'mds-release-studio' ),
						help: __(
							'Controls depth elevation behind the release artwork.',
							'mds-release-studio'
						),
						value: r.image_shadow,
						options: shadowOptions,
						onChange: ( val ) =>
							updateField( 'release', 'image_shadow', val ),
					} ),
					el( ColorField, {
						label: __(
							'Artwork Border Color',
							'mds-release-studio'
						),
						help: __(
							'Optional 1px outline—useful for white album covers on light backgrounds.',
							'mds-release-studio'
						),
						value: r.image_border_color,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'release', 'image_border_color', val ),
					} )
				)
			),
			el(
				PanelBody,
				{
					title: __(
						'Component Visibility & Order',
						'mds-release-studio'
					),
					opened: Boolean( currentOpen.components ),
					onToggle: () => togglePanel( 'components' ),
				},
				el( SectionInfo, {
					title: __(
						'Automatic Block Composition',
						'mds-release-studio'
					),
					summary: __(
						'Reorder and toggle the automatic basic metadata, standard audio preview, description, and streaming links inside the details column.',
						'mds-release-studio'
					),
					inheritance: __(
						'Manually inserted baseline blocks or client-provided Frontstage enhancements in post content always take precedence.',
						'mds-release-studio'
					),
				} ),
				( () => {
					const orderedSlots = normalizeReleaseSlots(
						r.component_order
					);
					const slotMeta = {
						meta: {
							label: __( 'Release Meta', 'mds-release-studio' ),
							description: __(
								'Displays release year, label, distributor, format, and UPC/EAN automatically.',
								'mds-release-studio'
							),
							icon: 'dashicons-tag',
							toggleKey: 'show_meta',
						},
						player: {
							label: __( 'Audio Preview', 'mds-release-studio' ),
							description: __(
								'Displays the mobile-first audio preview player and tracklist automatically.',
								'mds-release-studio'
							),
							icon: 'dashicons-controls-play',
							toggleKey: 'show_player',
						},
						body: {
							label: __(
								'Description / Content',
								'mds-release-studio'
							),
							description: __(
								'Post body content and liner notes (automatically rendered when non-empty).',
								'mds-release-studio'
							),
							icon: 'dashicons-editor-alignleft',
							toggleKey: null,
						},
						links: {
							label: __( 'Release Links', 'mds-release-studio' ),
							description: __(
								'Displays streaming platform buttons and the Buy Now modal/link automatically.',
								'mds-release-studio'
							),
							icon: 'dashicons-admin-links',
							toggleKey: 'show_links',
						},
					};

					const moveSlot = ( index, delta ) => {
						const nextIndex = index + delta;
						if (
							nextIndex < 0 ||
							nextIndex >= orderedSlots.length
						) {
							return;
						}
						const nextOrder = orderedSlots.slice();
						const [ moved ] = nextOrder.splice( index, 1 );
						nextOrder.splice( nextIndex, 0, moved );
						updateField( 'release', 'component_order', nextOrder );
						const movedLabel = slotMeta[ moved ]?.label || moved;
						speak(
							// translators: 1: Component name, 2: New 1-based position.
							sprintf(
								/* translators: %1$s: Dynamic value.; %2$d: Dynamic value. */
								__(
									'Moved %1$s to position %2$d.',
									'mds-release-studio'
								),
								movedLabel,
								nextIndex + 1
							),
							'polite'
						);
					};

					return el(
						ControlGroup,
						{
							title: __(
								'Component Stack Order',
								'mds-release-studio'
							),
							description: __(
								'Use the up and down arrows to arrange how components stack vertically on Release pages, and toggle automatic components on or off.',
								'mds-release-studio'
							),
						},
						el(
							'div',
							{ className: 'mds-tpl-order-list', role: 'list' },
							orderedSlots.map( ( slotKey, index ) => {
								const info = slotMeta[ slotKey ];
								if ( ! info ) {
									return null;
								}
								const isEnabled = info.toggleKey
									? r[ info.toggleKey ] !== false
									: true;
								return el(
									'div',
									{
										key: slotKey,
										role: 'listitem',
										className: `mds-tpl-order-item${
											isEnabled ? '' : ' is-disabled'
										}`,
									},
									el(
										'div',
										{
											className:
												'mds-tpl-order-item__main',
										},
										el(
											'span',
											{
												className:
													'mds-tpl-order-item__pos',
												'aria-hidden': true,
											},
											String( index + 1 )
										),
										el( 'span', {
											className: `dashicons ${ info.icon } mds-tpl-order-item__icon`,
											'aria-hidden': true,
										} ),
										el(
											'div',
											{
												className:
													'mds-tpl-order-item__text',
											},
											el(
												'strong',
												{
													className:
														'mds-tpl-order-item__title',
												},
												info.label
											),
											el(
												'span',
												{
													className:
														'mds-tpl-order-item__desc',
												},
												info.description
											)
										)
									),
									el(
										'div',
										{
											className:
												'mds-tpl-order-item__controls',
										},
										info.toggleKey
											? el( ToggleControl, {
													label: sprintf(
														/* translators: %s: Component name. */
														__(
															'Show %s',
															'mds-release-studio'
														),
														info.label
													),
													hideLabelFromVision: true,
													checked: isEnabled,
													onChange: ( val ) =>
														updateField(
															'release',
															info.toggleKey,
															Boolean( val )
														),
													__nextHasNoMarginBottom: true,
											  } )
											: el(
													'span',
													{
														className:
															'mds-tpl-order-item__badge',
													},
													__(
														'Post Content',
														'mds-release-studio'
													)
											  ),
										el(
											'div',
											{
												className:
													'mds-tpl-order-item__arrows',
											},
											el( Button, {
												icon: 'arrow-up-alt2',
												size: 'small',
												variant: 'secondary',
												disabled: index === 0,
												label: sprintf(
													/* translators: %s: Component name. */
													__(
														'Move %s up',
														'mds-release-studio'
													),
													info.label
												),
												onClick: () =>
													moveSlot( index, -1 ),
											} ),
											el( Button, {
												icon: 'arrow-down-alt2',
												size: 'small',
												variant: 'secondary',
												disabled:
													index ===
													orderedSlots.length - 1,
												label: sprintf(
													/* translators: %s: Component name. */
													__(
														'Move %s down',
														'mds-release-studio'
													),
													info.label
												),
												onClick: () =>
													moveSlot( index, 1 ),
											} )
										)
									)
								);
							} )
						)
					);
				} )()
			),
			el(
				PanelBody,
				{
					title: __( 'Description Typography', 'mds-release-studio' ),
					opened: Boolean( currentOpen.typography ),
					onToggle: () => togglePanel( 'typography' ),
				},
				el(
					ControlGroup,
					{
						title: __( 'Text Appearance', 'mds-release-studio' ),
						twoCol: true,
					},
					el( SelectControl, {
						label: __( 'Font Family', 'mds-release-studio' ),
						help: __(
							'Select a theme font preset or inherit the active theme body font.',
							'mds-release-studio'
						),
						value: r.content_font_family,
						options: fontFamilyOptions,
						onChange: ( val ) =>
							updateField(
								'release',
								'content_font_family',
								val
							),
					} ),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __( 'Font Size (px)', 'mds-release-studio' ),
							help: __(
								'Base text size for release descriptions and liner notes.',
								'mds-release-studio'
							),
							min: 12,
							max: 32,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.content_font_size,
							value: r.content_font_size,
							onChange: ( val ) =>
								updateField(
									'release',
									'content_font_size',
									val ??
										config.defaults.release
											.content_font_size
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Line Height (%)',
								'mds-release-studio'
							),
							help: __(
								'Vertical line spacing for readability (160% = 1.6).',
								'mds-release-studio'
							),
							min: 80,
							max: 300,
							step: 10,
							allowReset: true,
							resetFallbackValue:
								config.defaults.release.content_line_height,
							value: r.content_line_height,
							onChange: ( val ) =>
								updateField(
									'release',
									'content_line_height',
									val ??
										config.defaults.release
											.content_line_height
								),
						} )
					),
					el( SegmentedControl, {
						label: __( 'Text Alignment', 'mds-release-studio' ),
						help: __(
							'Horizontal alignment for the release description text.',
							'mds-release-studio'
						),
						value: r.content_align,
						options: [
							{
								label: __( 'Left', 'mds-release-studio' ),
								value: 'left',
							},
							{
								label: __( 'Center', 'mds-release-studio' ),
								value: 'center',
							},
							{
								label: __( 'Right', 'mds-release-studio' ),
								value: 'right',
							},
						],
						onChange: ( val ) =>
							updateField( 'release', 'content_align', val ),
					} ),
					el( ColorField, {
						label: __( 'Text Color', 'mds-release-studio' ),
						help: __(
							'Leave unset to inherit your theme text color.',
							'mds-release-studio'
						),
						value: r.content_color,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'release', 'content_color', val ),
					} )
				)
			)
		);

		const artistControls = el(
			'div',
			{ className: 'mds-tpl-accordions' },
			el(
				PanelBody,
				{
					title: __(
						'Layout & Page Container',
						'mds-release-studio'
					),
					opened: Boolean( currentOpen.layout ),
					onToggle: () => togglePanel( 'layout' ),
				},
				el( SectionInfo, {
					title: __(
						'About Artist Page Layout',
						'mds-release-studio'
					),
					summary: __(
						'Controls the structure, section order, container width, and spacing for automatic Artist profile pages.',
						'mds-release-studio'
					),
					inheritance: __(
						'Table colors and typography for the discography are configured under the Artist Discography Block tab.',
						'mds-release-studio'
					),
				} ),
				el(
					ControlGroup,
					{
						title: __( 'Structure', 'mds-release-studio' ),
						twoCol: true,
					},
					el( SegmentedControl, {
						label: __( 'Header Layout', 'mds-release-studio' ),
						help: __(
							'Stacked centers the portrait above the bio; Split places portrait and bio side-by-side.',
							'mds-release-studio'
						),
						value: a.layout,
						options: [
							{
								label: __(
									'Centered Stacked',
									'mds-release-studio'
								),
								value: 'stacked',
							},
							{
								label: __(
									'Split (Portrait + Bio)',
									'mds-release-studio'
								),
								value: 'split',
							},
						],
						onChange: ( val ) =>
							updateField( 'artist', 'layout', val ),
					} ),
					a.layout === 'stacked' &&
						el( SegmentedControl, {
							label: __(
								'Portrait Alignment',
								'mds-release-studio'
							),
							help: __(
								'Horizontal alignment of the artist portrait in Stacked layout.',
								'mds-release-studio'
							),
							value: a.portrait_align,
							options: [
								{
									label: __( 'Left', 'mds-release-studio' ),
									value: 'left',
								},
								{
									label: __( 'Center', 'mds-release-studio' ),
									value: 'center',
								},
								{
									label: __( 'Right', 'mds-release-studio' ),
									value: 'right',
								},
							],
							onChange: ( val ) =>
								updateField( 'artist', 'portrait_align', val ),
						} ),
					el( SegmentedControl, {
						label: __( 'Section Order', 'mds-release-studio' ),
						help: __(
							'Choose whether the Discography or Contact card appears first below the biography.',
							'mds-release-studio'
						),
						value: a.section_order,
						options: [
							{
								label: __(
									'Discography First',
									'mds-release-studio'
								),
								value: 'discography_first',
							},
							{
								label: __(
									'Contact First',
									'mds-release-studio'
								),
								value: 'contact_first',
							},
						],
						onChange: ( val ) =>
							updateField( 'artist', 'section_order', val ),
					} )
				),
				el(
					ControlGroup,
					{
						title: __( 'Width & Spacing', 'mds-release-studio' ),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Maximum Content Width (px)',
								'mds-release-studio'
							),
							help: __(
								'Caps the total width of the artist profile layout.',
								'mds-release-studio'
							),
							min: 320,
							max: 2000,
							step: 10,
							allowReset: true,
							resetFallbackValue: config.defaults.artist.width,
							value: a.width,
							onChange: ( val ) =>
								updateField(
									'artist',
									'width',
									val ?? config.defaults.artist.width
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Section Spacing (px)',
								'mds-release-studio'
							),
							help: __(
								'Vertical gap between portrait, biography, discography, and contact card.',
								'mds-release-studio'
							),
							min: 0,
							max: 100,
							step: 1,
							allowReset: true,
							resetFallbackValue: config.defaults.artist.gap,
							value: a.gap,
							onChange: ( val ) =>
								updateField(
									'artist',
									'gap',
									val ?? config.defaults.artist.gap
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Page Vertical Padding (px)',
								'mds-release-studio'
							),
							help: __(
								'Top and bottom inner padding for the artist container.',
								'mds-release-studio'
							),
							min: 0,
							max: 120,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.padding_vertical,
							value: a.padding_vertical,
							onChange: ( val ) =>
								updateField(
									'artist',
									'padding_vertical',
									val ??
										config.defaults.artist.padding_vertical
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Page Horizontal Padding (px)',
								'mds-release-studio'
							),
							help: __(
								'Left and right inner padding for the artist container.',
								'mds-release-studio'
							),
							min: 0,
							max: 120,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.padding_horizontal,
							value: a.padding_horizontal,
							onChange: ( val ) =>
								updateField(
									'artist',
									'padding_horizontal',
									val ??
										config.defaults.artist
											.padding_horizontal
								),
						} )
					)
				),
				el(
					ControlGroup,
					{
						title: __(
							'Container Surface (Optional)',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el( ColorField, {
						label: __( 'Background Color', 'mds-release-studio' ),
						help: __(
							'Leave unset to inherit the page background.',
							'mds-release-studio'
						),
						value: a.container_bg,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'artist', 'container_bg', val ),
					} ),
					el( ColorField, {
						label: __( 'Border Color', 'mds-release-studio' ),
						help: __(
							'Adds a subtle 1px frame around the artist container when set.',
							'mds-release-studio'
						),
						value: a.container_border,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'artist', 'container_border', val ),
					} ),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Container Corner Radius (px)',
								'mds-release-studio'
							),
							help: __(
								'Rounds the outer container corners when a background or border is set.',
								'mds-release-studio'
							),
							min: 0,
							max: 48,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.container_radius,
							value: a.container_radius,
							onChange: ( val ) =>
								updateField(
									'artist',
									'container_radius',
									val ??
										config.defaults.artist.container_radius
								),
						} )
					)
				)
			),
			el(
				PanelBody,
				{
					title: __( 'Artist Portrait', 'mds-release-studio' ),
					opened: Boolean( currentOpen.portrait ),
					onToggle: () => togglePanel( 'portrait' ),
				},
				el(
					ControlGroup,
					{
						title: __( 'Portrait Display', 'mds-release-studio' ),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( ToggleControl, {
							label: __(
								'Show Artist Portrait',
								'mds-release-studio'
							),
							help: __(
								'Disable if your theme already displays the Artist featured image.',
								'mds-release-studio'
							),
							checked: Boolean( a.show_portrait ),
							onChange: ( val ) =>
								updateField(
									'artist',
									'show_portrait',
									Boolean( val )
								),
							__nextHasNoMarginBottom: true,
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Portrait Size (px)',
								'mds-release-studio'
							),
							help: __(
								'Maximum width of the artist portrait image.',
								'mds-release-studio'
							),
							min: 80,
							max: 800,
							step: 10,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.image_size,
							value: a.image_size,
							onChange: ( val ) =>
								updateField(
									'artist',
									'image_size',
									val ?? config.defaults.artist.image_size
								),
						} )
					),
					el( SelectControl, {
						label: __( 'Aspect Ratio', 'mds-release-studio' ),
						help: __(
							'Square (1:1) pairs with 50% radius for circular portraits.',
							'mds-release-studio'
						),
						value: a.image_aspect,
						options: [
							{
								label: __(
									'Square / Circle (1:1)',
									'mds-release-studio'
								),
								value: '1/1',
							},
							{
								label: __(
									'Portrait (3:4)',
									'mds-release-studio'
								),
								value: '3/4',
							},
							{
								label: __(
									'Landscape (4:3)',
									'mds-release-studio'
								),
								value: '4/3',
							},
							{
								label: __(
									'Original / Auto',
									'mds-release-studio'
								),
								value: 'auto',
							},
						],
						onChange: ( val ) =>
							updateField( 'artist', 'image_aspect', val ),
					} ),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Portrait Corner Radius (%)',
								'mds-release-studio'
							),
							help: sprintf(
								/* translators: %1$d: Circular radius; %2$d: Square-corner radius. */
								__(
									'Use %1$d%% for a circular portrait or %2$d%% for sharp corners.',
									'mds-release-studio'
								),
								50,
								0
							),
							min: 0,
							max: 50,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.image_radius,
							value: a.image_radius,
							onChange: ( val ) =>
								updateField(
									'artist',
									'image_radius',
									val ?? config.defaults.artist.image_radius
								),
						} )
					),
					el( SelectControl, {
						label: __( 'Portrait Shadow', 'mds-release-studio' ),
						help: __(
							'Elevation shadow displayed behind the artist portrait.',
							'mds-release-studio'
						),
						value: a.image_shadow,
						options: shadowOptions,
						onChange: ( val ) =>
							updateField( 'artist', 'image_shadow', val ),
					} ),
					el( ColorField, {
						label: __(
							'Portrait Border Color',
							'mds-release-studio'
						),
						help: __(
							'Optional 2px ring/border around the artist portrait.',
							'mds-release-studio'
						),
						value: a.image_border_color,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'artist', 'image_border_color', val ),
					} )
				)
			),
			el(
				PanelBody,
				{
					title: __( 'Biography Typography', 'mds-release-studio' ),
					opened: Boolean( currentOpen.biography ),
					onToggle: () => togglePanel( 'biography' ),
				},
				el(
					ControlGroup,
					{
						title: __( 'Text Appearance', 'mds-release-studio' ),
						twoCol: true,
					},
					el( SelectControl, {
						label: __( 'Font Family', 'mds-release-studio' ),
						help: __(
							'Select a theme font preset or inherit the active theme body font.',
							'mds-release-studio'
						),
						value: a.body_font_family,
						options: fontFamilyOptions,
						onChange: ( val ) =>
							updateField( 'artist', 'body_font_family', val ),
					} ),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Font Size (px — 0 inherits theme)',
								'mds-release-studio'
							),
							help: __(
								'Set to 0 to inherit your theme’s default paragraph size.',
								'mds-release-studio'
							),
							min: 0,
							max: 32,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.body_font_size,
							value: a.body_font_size,
							onChange: ( val ) =>
								updateField(
									'artist',
									'body_font_size',
									val ?? config.defaults.artist.body_font_size
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Line Height (%)',
								'mds-release-studio'
							),
							help: __(
								'Vertical line spacing for the artist biography (160% = 1.6).',
								'mds-release-studio'
							),
							min: 80,
							max: 300,
							step: 10,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.body_line_height,
							value: a.body_line_height,
							onChange: ( val ) =>
								updateField(
									'artist',
									'body_line_height',
									val ??
										config.defaults.artist.body_line_height
								),
						} )
					),
					el( SegmentedControl, {
						label: __(
							'Biography Alignment',
							'mds-release-studio'
						),
						help: __(
							'Horizontal alignment for the artist biography copy.',
							'mds-release-studio'
						),
						value: a.body_align,
						options: [
							{
								label: __( 'Left', 'mds-release-studio' ),
								value: 'left',
							},
							{
								label: __( 'Center', 'mds-release-studio' ),
								value: 'center',
							},
						],
						onChange: ( val ) =>
							updateField( 'artist', 'body_align', val ),
					} ),
					el( ColorField, {
						label: __(
							'Biography Text Color',
							'mds-release-studio'
						),
						help: __(
							'Leave unset to inherit your theme text color.',
							'mds-release-studio'
						),
						value: a.body_color,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'artist', 'body_color', val ),
					} )
				)
			),
			el(
				PanelBody,
				{
					title: __( 'Discography Section', 'mds-release-studio' ),
					opened: Boolean( currentOpen.discography ),
					onToggle: () => togglePanel( 'discography' ),
				},
				el(
					ControlGroup,
					{
						title: __(
							'Automatic Discography',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( ToggleControl, {
							label: __(
								'Show Automatic Discography',
								'mds-release-studio'
							),
							help: __(
								'Renders the artist’s releases table automatically unless a Discography block/shortcode is already in the bio.',
								'mds-release-studio'
							),
							checked: Boolean( a.show_discography ),
							onChange: ( val ) =>
								updateField(
									'artist',
									'show_discography',
									Boolean( val )
								),
							__nextHasNoMarginBottom: true,
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( TextControl, {
							label: __(
								'Section Heading (Optional)',
								'mds-release-studio'
							),
							help: __(
								'Displayed as an H2 above the discography table (e.g. "Discography"). Leave blank to omit.',
								'mds-release-studio'
							),
							value: a.discography_heading,
							onChange: ( val ) =>
								updateField(
									'artist',
									'discography_heading',
									val
								),
						} )
					)
				)
			),
			el(
				PanelBody,
				{
					title: __(
						'Contact Information Card',
						'mds-release-studio'
					),
					opened: Boolean( currentOpen.contact ),
					onToggle: () => togglePanel( 'contact' ),
				},
				el(
					ControlGroup,
					{
						title: __(
							'Visibility & Heading',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( ToggleControl, {
							label: __(
								'Show Contact Information Card',
								'mds-release-studio'
							),
							help: __(
								'Displays the artist’s Contact / Booking details when populated on their profile.',
								'mds-release-studio'
							),
							checked: Boolean( a.show_contact ),
							onChange: ( val ) =>
								updateField(
									'artist',
									'show_contact',
									Boolean( val )
								),
							__nextHasNoMarginBottom: true,
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( TextControl, {
							label: __(
								'Contact Heading',
								'mds-release-studio'
							),
							help: __(
								'Heading displayed inside the contact card (e.g. "Booking & Press"). Leave blank to hide heading.',
								'mds-release-studio'
							),
							value: a.contact_heading,
							onChange: ( val ) =>
								updateField( 'artist', 'contact_heading', val ),
						} )
					)
				),
				el(
					ControlGroup,
					{
						title: __( 'Card Styling', 'mds-release-studio' ),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Inner Padding (px)',
								'mds-release-studio'
							),
							help: __(
								'Space inside the contact card.',
								'mds-release-studio'
							),
							min: 0,
							max: 100,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.contact_padding,
							value: a.contact_padding,
							onChange: ( val ) =>
								updateField(
									'artist',
									'contact_padding',
									val ??
										config.defaults.artist.contact_padding
								),
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Corner Radius (px)',
								'mds-release-studio'
							),
							help: __(
								'Rounds the corners of the contact card.',
								'mds-release-studio'
							),
							min: 0,
							max: 100,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.contact_radius,
							value: a.contact_radius,
							onChange: ( val ) =>
								updateField(
									'artist',
									'contact_radius',
									val ?? config.defaults.artist.contact_radius
								),
						} )
					),
					el( ColorField, {
						label: __( 'Card Background', 'mds-release-studio' ),
						help: __(
							'Leave unset to automatically adapt to your active theme surface color (light or dark).',
							'mds-release-studio'
						),
						value: a.contact_background,
						palette,
						customColor,
						fallbackHint: scheme.surface
							? sprintf(
									/* translators: %s: Dynamic value. */
									__( 'Auto (%s)', 'mds-release-studio' ),
									scheme.surface
							  )
							: undefined,
						onChange: ( val ) =>
							updateField( 'artist', 'contact_background', val ),
					} ),
					el( ColorField, {
						label: __( 'Card Text Color', 'mds-release-studio' ),
						help: __(
							'Ensure accessible contrast against the card background.',
							'mds-release-studio'
						),
						value: a.contact_color,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'artist', 'contact_color', val ),
					} ),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( RangeControl, {
							label: __(
								'Border Width (px)',
								'mds-release-studio'
							),
							help: __(
								'Set above 0 and choose a border color to outline the contact card.',
								'mds-release-studio'
							),
							min: 0,
							max: 8,
							step: 1,
							allowReset: true,
							resetFallbackValue:
								config.defaults.artist.contact_border_width,
							value: a.contact_border_width,
							onChange: ( val ) =>
								updateField(
									'artist',
									'contact_border_width',
									val ??
										config.defaults.artist
											.contact_border_width
								),
						} )
					),
					el( ColorField, {
						label: __( 'Border Color', 'mds-release-studio' ),
						help: __(
							'Color of the contact card border when border width is greater than 0.',
							'mds-release-studio'
						),
						value: a.contact_border_color,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField(
								'artist',
								'contact_border_color',
								val
							),
					} )
				)
			)
		);

		const archivePages = Array.isArray( config.archivePages )
			? config.archivePages
			: [];
		const selectedArchivePage = archivePages.find(
			( p ) => Number( p.id ) === Number( ar.page_id )
		);
		const archivePageOptions = [
			{
				label: __(
					'None — use default /release/ archive',
					'mds-release-studio'
				),
				value: '0',
			},
			...archivePages.map( ( p ) => ( {
				label: `${ p.title } (/${ p.uri }/)`,
				value: String( p.id ),
			} ) ),
		];

		const archiveControls = el(
			'div',
			{ className: 'mds-tpl-accordions' },
			el(
				PanelBody,
				{
					title: __(
						'Archive Routing & Page Assignment',
						'mds-release-studio'
					),
					opened: Boolean( currentOpen.routing ),
					onToggle: () => togglePanel( 'routing' ),
				},
				el( SectionInfo, {
					title: __(
						'About the Release Archive Page',
						'mds-release-studio'
					),
					summary: __(
						'Assign any published WordPress Page (in any language, with any title or slug) as your Release Archive Page. It automatically inherits the page’s URL slug, title, and navigation menu highlighting while keeping individual releases at /release/…',
						'mds-release-studio'
					),
					inheritance: __(
						'On Block Themes (WordPress 7.x), the native "Release Archive" block template is also registered in Appearance → Editor → Templates.',
						'mds-release-studio'
					),
				} ),
				el(
					ControlGroup,
					{
						title: __(
							'Catalog Archive Activation',
							'mds-release-studio'
						),
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( ToggleControl, {
							label: __(
								'Enable Release Archive Catalog View',
								'mds-release-studio'
							),
							help: __(
								'Renders the searchable, filterable Catalog Explorer grid on your Release Archive URL.',
								'mds-release-studio'
							),
							checked: Boolean( ar.enabled ),
							onChange: ( val ) =>
								updateField(
									'archive',
									'enabled',
									Boolean( val )
								),
							__nextHasNoMarginBottom: true,
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( SelectControl, {
							label: __(
								'Designated Archive Page',
								'mds-release-studio'
							),
							help: __(
								'Choose any published WordPress Page to host the Release Archive URL, title, and navigation menu item. Permalinks refresh automatically on save.',
								'mds-release-studio'
							),
							value: String( ar.page_id || 0 ),
							options: archivePageOptions,
							onChange: ( val ) =>
								updateField(
									'archive',
									'page_id',
									parseInt( val, 10 ) || 0
								),
							__next40pxDefaultSize: true,
							__nextHasNoMarginBottom: true,
						} )
					),
					el(
						'div',
						{
							className: 'mds-style-field',
							style: {
								display: 'flex',
								flexWrap: 'wrap',
								gap: '8px',
								marginTop: '4px',
							},
						},
						config.createPageUrl &&
							el(
								Button,
								{
									variant: 'secondary',
									size: 'compact',
									href: config.createPageUrl,
									target: '_blank',
								},
								__( 'Create New Page', 'mds-release-studio' )
							),
						selectedArchivePage &&
							selectedArchivePage.editUrl &&
							el(
								Button,
								{
									variant: 'tertiary',
									size: 'compact',
									href: selectedArchivePage.editUrl,
									target: '_blank',
								},
								__( 'Edit Assigned Page', 'mds-release-studio' )
							),
						( selectedArchivePage?.viewUrl ||
							config.defaultArchiveUrl ) &&
							el(
								Button,
								{
									variant: 'tertiary',
									size: 'compact',
									href: selectedArchivePage
										? selectedArchivePage.viewUrl
										: config.defaultArchiveUrl,
									target: '_blank',
								},
								__( 'View Archive', 'mds-release-studio' )
							),
						config.siteEditorUrl &&
							el(
								Button,
								{
									variant: 'tertiary',
									size: 'compact',
									href: config.siteEditorUrl,
									target: '_blank',
								},
								__(
									'Open in Site Editor',
									'mds-release-studio'
								)
							)
					)
				),
				el(
					ControlGroup,
					{
						title: __(
							'Heading & Intro Content',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el(
						'div',
						{ className: 'mds-style-field' },
						el( ToggleControl, {
							label: __(
								'Show Page / Archive Title',
								'mds-release-studio'
							),
							checked: Boolean( ar.show_page_title ),
							onChange: ( val ) =>
								updateField(
									'archive',
									'show_page_title',
									Boolean( val )
								),
							__nextHasNoMarginBottom: true,
						} )
					),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( ToggleControl, {
							label: __(
								'Show Assigned Page Intro Content',
								'mds-release-studio'
							),
							help: __(
								'Displays any content added in the assigned WordPress Page editor above the catalog grid.',
								'mds-release-studio'
							),
							checked: Boolean( ar.show_page_intro ),
							onChange: ( val ) =>
								updateField(
									'archive',
									'show_page_intro',
									Boolean( val )
								),
							__nextHasNoMarginBottom: true,
						} )
					)
				)
			),
			el(
				PanelBody,
				{
					title: __(
						'Grid, Query & Container',
						'mds-release-studio'
					),
					opened: Boolean( currentOpen.grid ),
					onToggle: () => togglePanel( 'grid' ),
				},
				el(
					ControlGroup,
					{
						title: __(
							'Grid & Query Defaults',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el( RangeControl, {
						label: __( 'Desktop Columns', 'mds-release-studio' ),
						min: 2,
						max: 5,
						step: 1,
						value: ar.columns,
						onChange: ( val ) =>
							updateField(
								'archive',
								'columns',
								val ?? config.defaults.archive.columns
							),
					} ),
					el( RangeControl, {
						label: __( 'Releases Per Page', 'mds-release-studio' ),
						min: 6,
						max: 48,
						step: 3,
						value: ar.per_page,
						onChange: ( val ) =>
							updateField(
								'archive',
								'per_page',
								val ?? config.defaults.archive.per_page
							),
					} ),
					el( SelectControl, {
						label: __( 'Default Sort Order', 'mds-release-studio' ),
						value: ar.default_sort,
						options: [
							{
								label: __(
									'Newest First',
									'mds-release-studio'
								),
								value: 'date_desc',
							},
							{
								label: __(
									'Oldest First',
									'mds-release-studio'
								),
								value: 'date_asc',
							},
							{
								label: __(
									'Title (A–Z)',
									'mds-release-studio'
								),
								value: 'title_asc',
							},
							{
								label: __(
									'Title (Z–A)',
									'mds-release-studio'
								),
								value: 'title_desc',
							},
						],
						onChange: ( val ) =>
							updateField( 'archive', 'default_sort', val ),
						__next40pxDefaultSize: true,
						__nextHasNoMarginBottom: true,
					} ),
					el( SelectControl, {
						label: __( 'Pagination Style', 'mds-release-studio' ),
						value: ar.pagination,
						options: [
							{
								label: __(
									'Numbered Pages',
									'mds-release-studio'
								),
								value: 'numbered',
							},
							{
								label: __(
									'Load More Button',
									'mds-release-studio'
								),
								value: 'load_more',
							},
							{
								label: __(
									'None (Single Page)',
									'mds-release-studio'
								),
								value: 'none',
							},
						],
						onChange: ( val ) =>
							updateField( 'archive', 'pagination', val ),
						__next40pxDefaultSize: true,
						__nextHasNoMarginBottom: true,
					} )
				),
				el(
					ControlGroup,
					{
						title: __(
							'Container & Spacing',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el( RangeControl, {
						label: __( 'Max Width (px)', 'mds-release-studio' ),
						min: 600,
						max: 2000,
						step: 20,
						value: ar.max_width,
						onChange: ( val ) =>
							updateField(
								'archive',
								'max_width',
								val ?? config.defaults.archive.max_width
							),
					} ),
					el( RangeControl, {
						label: __( 'Grid Gap (px)', 'mds-release-studio' ),
						min: 8,
						max: 64,
						step: 2,
						value: ar.grid_gap,
						onChange: ( val ) =>
							updateField(
								'archive',
								'grid_gap',
								val ?? config.defaults.archive.grid_gap
							),
					} ),
					el( RangeControl, {
						label: __(
							'Vertical Padding (px)',
							'mds-release-studio'
						),
						min: 0,
						max: 120,
						step: 4,
						value: ar.padding_vertical,
						onChange: ( val ) =>
							updateField(
								'archive',
								'padding_vertical',
								val ?? config.defaults.archive.padding_vertical
							),
					} ),
					el( RangeControl, {
						label: __(
							'Horizontal Padding (px)',
							'mds-release-studio'
						),
						min: 0,
						max: 120,
						step: 4,
						value: ar.padding_horizontal,
						onChange: ( val ) =>
							updateField(
								'archive',
								'padding_horizontal',
								val ??
									config.defaults.archive.padding_horizontal
							),
					} ),
					el( ColorField, {
						label: __(
							'Container Background',
							'mds-release-studio'
						),
						help: __(
							'Leave blank to inherit the detected theme background.',
							'mds-release-studio'
						),
						value: ar.container_bg,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'archive', 'container_bg', val ),
					} )
				)
			),
			el(
				PanelBody,
				{
					title: __( 'Card Styling', 'mds-release-studio' ),
					opened: Boolean( currentOpen.cards ),
					onToggle: () => togglePanel( 'cards' ),
				},
				el(
					ControlGroup,
					{
						title: __(
							'Card Surface & Borders',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el( ColorField, {
						label: __( 'Card Background', 'mds-release-studio' ),
						help: __(
							'Leave blank to inherit the detected theme surface.',
							'mds-release-studio'
						),
						value: ar.card_bg,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'archive', 'card_bg', val ),
					} ),
					el( ColorField, {
						label: __( 'Card Border Color', 'mds-release-studio' ),
						help: __(
							'Leave blank to inherit the detected theme border.',
							'mds-release-studio'
						),
						value: ar.card_border_color,
						palette,
						customColor,
						onChange: ( val ) =>
							updateField( 'archive', 'card_border_color', val ),
					} ),
					el( RangeControl, {
						label: __(
							'Card Border Width (px)',
							'mds-release-studio'
						),
						min: 0,
						max: 4,
						step: 1,
						value: ar.card_border_width,
						onChange: ( val ) =>
							updateField(
								'archive',
								'card_border_width',
								val ?? config.defaults.archive.card_border_width
							),
					} ),
					el( RangeControl, {
						label: __(
							'Card Corner Radius (px)',
							'mds-release-studio'
						),
						min: 0,
						max: 32,
						step: 1,
						value: ar.card_radius,
						onChange: ( val ) =>
							updateField(
								'archive',
								'card_radius',
								val ?? config.defaults.archive.card_radius
							),
					} ),
					el( SegmentedControl, {
						label: __( 'Cover Aspect Ratio', 'mds-release-studio' ),
						value: ar.cover_aspect,
						options: [
							{
								label: __( '1:1 Square', 'mds-release-studio' ),
								value: '1/1',
							},
							{
								label: __(
									'4:3 Landscape',
									'mds-release-studio'
								),
								value: '4/3',
							},
							{
								label: __( 'Auto', 'mds-release-studio' ),
								value: 'auto',
							},
						],
						onChange: ( val ) =>
							updateField( 'archive', 'cover_aspect', val ),
					} ),
					el( SegmentedControl, {
						label: __( 'Card Shadow', 'mds-release-studio' ),
						value: ar.card_shadow,
						options: [
							{
								label: __( 'None', 'mds-release-studio' ),
								value: 'none',
							},
							{
								label: __( 'Subtle', 'mds-release-studio' ),
								value: 'subtle',
							},
							{
								label: __( 'Elevated', 'mds-release-studio' ),
								value: 'elevated',
							},
						],
						onChange: ( val ) =>
							updateField( 'archive', 'card_shadow', val ),
					} ),
					el(
						'div',
						{ className: 'mds-style-field' },
						el( ToggleControl, {
							label: __(
								'Subtle Hover Lift Effect',
								'mds-release-studio'
							),
							checked: Boolean( ar.hover_lift ),
							onChange: ( val ) =>
								updateField(
									'archive',
									'hover_lift',
									Boolean( val )
								),
							__nextHasNoMarginBottom: true,
						} )
					)
				)
			),
			el(
				PanelBody,
				{
					title: __( 'Toolbar & Card Modules', 'mds-release-studio' ),
					opened: Boolean( currentOpen.modules ),
					onToggle: () => togglePanel( 'modules' ),
				},
				el(
					ControlGroup,
					{
						title: __(
							'Visible Controls & Card Actions',
							'mds-release-studio'
						),
						twoCol: true,
					},
					el( ToggleControl, {
						label: __( 'Show Search Input', 'mds-release-studio' ),
						checked: Boolean( ar.show_search ),
						onChange: ( val ) =>
							updateField(
								'archive',
								'show_search',
								Boolean( val )
							),
						__nextHasNoMarginBottom: true,
					} ),
					el( ToggleControl, {
						label: __( 'Show Artist Filter', 'mds-release-studio' ),
						checked: Boolean( ar.show_artist_filter ),
						onChange: ( val ) =>
							updateField(
								'archive',
								'show_artist_filter',
								Boolean( val )
							),
						__nextHasNoMarginBottom: true,
					} ),
					el( ToggleControl, {
						label: __(
							'Show Release Type Filter',
							'mds-release-studio'
						),
						checked: Boolean( ar.show_type_filter ),
						onChange: ( val ) =>
							updateField(
								'archive',
								'show_type_filter',
								Boolean( val )
							),
						__nextHasNoMarginBottom: true,
					} ),
					el( ToggleControl, {
						label: __(
							'Show Media Format Filter',
							'mds-release-studio'
						),
						checked: Boolean( ar.show_format_filter ),
						onChange: ( val ) =>
							updateField(
								'archive',
								'show_format_filter',
								Boolean( val )
							),
						__nextHasNoMarginBottom: true,
					} ),
					el( ToggleControl, {
						label: __( 'Show Year Filter', 'mds-release-studio' ),
						checked: Boolean( ar.show_year_filter ),
						onChange: ( val ) =>
							updateField(
								'archive',
								'show_year_filter',
								Boolean( val )
							),
						__nextHasNoMarginBottom: true,
					} ),
					el( ToggleControl, {
						label: __( 'Show Sort Selector', 'mds-release-studio' ),
						checked: Boolean( ar.show_sort ),
						onChange: ( val ) =>
							updateField(
								'archive',
								'show_sort',
								Boolean( val )
							),
						__nextHasNoMarginBottom: true,
					} ),
					el( ToggleControl, {
						label: __(
							'Show Inline Audio Preview Button',
							'mds-release-studio'
						),
						checked: Boolean( ar.show_audio ),
						onChange: ( val ) =>
							updateField(
								'archive',
								'show_audio',
								Boolean( val )
							),
						__nextHasNoMarginBottom: true,
					} ),
					el( ToggleControl, {
						label: __(
							'Show Quick Buy / Listen Links',
							'mds-release-studio'
						),
						checked: Boolean( ar.show_links ),
						onChange: ( val ) =>
							updateField(
								'archive',
								'show_links',
								Boolean( val )
							),
						__nextHasNoMarginBottom: true,
					} )
				)
			)
		);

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
			persist( {
				release: {
					...all.release,
					container_bg: '',
					container_border: '',
					image_border_color: '',
					content_color: '',
				},
				artist: {
					...all.artist,
					container_bg: '',
					container_border: '',
					image_border_color: '',
					body_color: '',
					contact_background: '',
					contact_color: '',
					contact_border_color: '',
				},
				archive: {
					...all.archive,
					container_bg: '',
					card_bg: '',
					card_border_color: '',
				},
			} );
			setCanvasMode( 'theme' );
			speak(
				__(
					'Reset template color overrides to the detected theme baseline. Click Save Settings to persist.',
					'mds-release-studio'
				),
				'polite'
			);
		}

		let canvasBtnLabel = __( 'Canvas: Light', 'mds-release-studio' );
		if ( canvasMode === 'theme' ) {
			canvasBtnLabel = __( 'Canvas: Active Theme', 'mds-release-studio' );
		} else if ( canvasMode === 'dark' ) {
			canvasBtnLabel = __( 'Canvas: Dark', 'mds-release-studio' );
		}

		let canvasHint;
		if ( canvasMode === 'theme' ) {
			const themeLabel =
				scheme.themeName ||
				( scheme.isDark
					? __( 'Dark', 'mds-release-studio' )
					: __( 'Light', 'mds-release-studio' ) );
			canvasHint = sprintf(
				/* translators: %s: Active theme name. */
				__( 'Active Theme (%s)', 'mds-release-studio' ),
				themeLabel
			);
		} else {
			canvasHint =
				canvasMode === 'dark'
					? __( 'Dark canvas', 'mds-release-studio' )
					: __( 'Light canvas', 'mds-release-studio' );
		}

		let activeControls = archiveControls;
		let activePreviewLabel = __(
			'Live Preview — Release Archive',
			'mds-release-studio'
		);
		let activeResetLabel = __(
			'Reset Archive Template',
			'mds-release-studio'
		);
		if ( activeTemplate === 'release' ) {
			activeControls = releaseControls;
			activePreviewLabel = __(
				'Live Preview — Release Page',
				'mds-release-studio'
			);
			activeResetLabel = __(
				'Reset Release Template',
				'mds-release-studio'
			);
		} else if ( activeTemplate === 'artist' ) {
			activeControls = artistControls;
			activePreviewLabel = __(
				'Live Preview — Artist Page',
				'mds-release-studio'
			);
			activeResetLabel = __(
				'Reset Artist Template',
				'mds-release-studio'
			);
		}

		let activePreview = el( ArchiveLivePreview, {
			s: ar,
			canvasMode,
			scheme,
		} );
		if ( activeTemplate === 'release' ) {
			activePreview = el( ReleaseLivePreview, {
				s: r,
				canvasMode,
				scheme,
			} );
		} else if ( activeTemplate === 'artist' ) {
			activePreview = el( ArtistLivePreview, {
				s: a,
				canvasMode,
				scheme,
			} );
		}

		return el(
			'div',
			{ className: 'mds-tpl-workspace' },
			el( ThemeSchemeBar, {
				scheme,
				onResetColors: resetColorOverrides,
			} ),
			el(
				'div',
				{ className: 'mds-tpl-header-bar' },
				el(
					'div',
					{ className: 'mds-tpl-switcher' },
					el( SegmentedControl, {
						label: __(
							'Template to Customize',
							'mds-release-studio'
						),
						value: activeTemplate,
						options: [
							{
								label: __(
									'Release Page Template',
									'mds-release-studio'
								),
								value: 'release',
							},
							{
								label: __(
									'Artist Page Template',
									'mds-release-studio'
								),
								value: 'artist',
							},
							{
								label: __(
									'Release Archive Template',
									'mds-release-studio'
								),
								value: 'archive',
							},
						],
						onChange: ( val ) => setActiveTemplate( val ),
					} )
				),
				el(
					'div',
					{ className: 'mds-tpl-header-actions' },
					isPreviewOpen &&
						el(
							Button,
							{
								variant: 'tertiary',
								size: 'compact',
								onClick: cycleCanvas,
							},
							canvasBtnLabel
						),
					el(
						Button,
						{
							variant: 'secondary',
							size: 'compact',
							'aria-expanded': isPreviewOpen,
							'aria-controls': 'mds-tpl-live-preview-pane',
							onClick: togglePreview,
						},
						isPreviewOpen
							? __( 'Hide Live Preview', 'mds-release-studio' )
							: __( 'Show Live Preview', 'mds-release-studio' )
					),
					el(
						Button,
						{
							variant: 'tertiary',
							size: 'compact',
							isDestructive: true,
							onClick: () => resetSection( activeTemplate ),
						},
						activeResetLabel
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
					{ className: 'mds-tpl-controls-col' },
					el( AccordionToolbar, {
						openCount,
						totalCount: panelIds.length,
						onExpandAll: () => setAllPanels( true ),
						onCollapseAll: () => setAllPanels( false ),
					} ),
					activeControls
				),
				isPreviewOpen &&
					el(
						'aside',
						{
							id: 'mds-tpl-live-preview-pane',
							className: 'mds-tpl-preview-col',
							role: 'region',
							'aria-label': activePreviewLabel,
						},
						el(
							'div',
							{ className: 'mds-tpl-preview-card' },
							el(
								'div',
								{ className: 'mds-tpl-preview-card__header' },
								el( 'strong', null, activePreviewLabel ),
								el(
									'span',
									{ className: 'mds-tpl-preview-card__hint' },
									canvasHint
								)
							),
							activePreview,
							el(
								'p',
								{ className: 'mds-bd-preview-caption' },
								__(
									'Updates in real time as you adjust controls. Click Save Settings to apply site-wide.',
									'mds-release-studio'
								)
							)
						)
					)
			)
		);
	}

	const app = el(
		BlockEditorProvider,
		{
			settings: config.editorSettings,
			value: emptyBlocks,
			onInput: () => {},
			onChange: () => {},
		},
		el( TemplateDefaultsEditor )
	);

	if ( wp.element.createRoot ) {
		wp.element.createRoot( target ).render( app );
	} else {
		wp.element.render( app, target );
	}
} )( window.wp );
