/**
 * Release Studio grouped-navigation launchers.
 */
( function ( wp ) {
	'use strict';

	const { createElement: el } = wp.element || {};
	const ui = window.MdsAdminUi || {};
	const { PageShell, StandardCard, LinkButton } = ui;
	const config = window.mdsRsNavigationConfig || {};
	const navigation = window.mdsAdminNavigation || {};
	const { __ } = wp.i18n || { __: ( value ) => value };

	if ( ! el || ! PageShell || ! StandardCard || ! LinkButton ) {
		return;
	}

	function NavigationLauncher( { group } ) {
		const nodes = navigation[ 'release-studio' ] || [];
		const node = nodes.find( ( item ) => item.id === group );
		const items = node && Array.isArray( node.items ) ? node.items : [];
		const title =
			'manage' === group
				? __( 'Manage', 'mds-release-studio' )
				: __( 'Add-ons', 'mds-release-studio' );
		return el(
			PageShell,
			{
				title,
				version: config.version,
				env: config.env,
				iconSvg: config.iconSvg,
				navigationScope: 'release-studio',
				navigationActiveSlug:
					'manage' === group
						? 'mds-release-manage'
						: 'mds-release-addons',
			},
			el(
				'div',
				{ className: 'mds-ui-kpi-grid is-auto' },
				items.map( ( item ) =>
					el(
						StandardCard,
						{ key: item.id, title: item.label },
						el(
							'p',
							null,
							__(
								'Open this Release Studio area.',
								'mds-release-studio'
							)
						),
						el(
							LinkButton,
							{
								href: item.url,
								intent: 'secondary',
								label: item.label,
							},
							__( 'Open', 'mds-release-studio' )
						)
					)
				)
			)
		);
	}

	const root = document.getElementById( 'mds-rs-navigation-root' );
	if ( root ) {
		const app = el( NavigationLauncher, {
			group: root.dataset.group || 'manage',
		} );
		wp.element.createRoot
			? wp.element.createRoot( root ).render( app )
			: wp.element.render( app, root );
	}
} )( window.wp );
