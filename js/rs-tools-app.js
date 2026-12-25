/**
 * Release Studio's companion-extensible Tools page.
 * @param {Object} wp WordPress APIs.
 */
( function ( wp ) {
	'use strict';

	if (
		! wp ||
		! wp.element ||
		! window.MdsAdminUi ||
		! window.MdsExtensionRegistry
	) {
		return;
	}

	const { createElement: el, useEffect, useState } = wp.element;
	const { __ } = wp.i18n;
	const registry = window.MdsExtensionRegistry;
	const cfg = window.mdsRsToolsConfig || {};
	const hasToolsRegistry =
		'function' === typeof registry.getToolsTabs &&
		'function' === typeof registry.subscribe;

	function ToolsApp() {
		const requestedTab = new URLSearchParams( window.location.search ).get(
			'tab'
		);
		const [ selected, setSelected ] = useState( requestedTab || '' );
		const [ tabs, setTabs ] = useState( () =>
			hasToolsRegistry ? registry.getToolsTabs( 'release-studio' ) : []
		);

		useEffect( () => {
			if ( ! hasToolsRegistry ) {
				return undefined;
			}
			return registry.subscribe( () =>
				setTabs( registry.getToolsTabs( 'release-studio' ) )
			);
		}, [] );

		const available = tabs.filter(
			( tab ) => tab.id && tab.label && 'function' === typeof tab.render
		);
		const active =
			available.find( ( tab ) => tab.id === selected ) || available[ 0 ];
		let content = el(
			'p',
			null,
			__(
				'No bulk tools are available from active plugins.',
				'mds-release-studio'
			)
		);
		if ( ! hasToolsRegistry ) {
			content = el(
				window.MdsAdminUi.SettingsNotice,
				{ status: 'error' },
				__(
					'The shared admin UI is out of date. Update the MDS plugins to use Tools.',
					'mds-release-studio'
				)
			);
		} else if ( active ) {
			content = active.render();
		}

		return el(
			window.MdsAdminUi.PageShell,
			{
				title: __( 'Tools', 'mds-release-studio' ),
				version: cfg.version,
				env: cfg.env,
				iconSvg: cfg.iconSvg,
				navigationScope: 'release-studio',
				navigationActiveSlug: active
					? 'admin.php?page=mds-release-tools&tab=' + active.id
					: 'mds-release-tools',
				tabs: available.map( ( tab ) => ( {
					id: tab.id,
					label: tab.label,
				} ) ),
				activeTab: active ? active.id : '',
				onTabChange: ( tab ) => {
					setSelected( tab );
					if ( window.history && window.history.replaceState ) {
						const params = new URLSearchParams( window.location.search );
						params.set( 'tab', tab );
						window.history.replaceState(
							window.history.state,
							'',
							window.location.pathname + '?' + params.toString() +
								( window.location.hash || '' )
						);
					}
				},
			},
			content
		);
	}

	const mount = () => {
		const root = document.getElementById( 'mds-rs-tools-root' );
		if ( root ) {
			if ( wp.element.createRoot ) {
				wp.element.createRoot( root ).render( el( ToolsApp ) );
			} else {
				wp.element.render( el( ToolsApp ), root );
			}
		}
	};
	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', mount );
	} else {
		mount();
	}
} )( window.wp );
