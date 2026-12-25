/**
 * Links record editors to companion workspaces.
 * @param {Object} wp WordPress global APIs.
 */
( function ( wp ) {
	'use strict';

	if (
		! wp ||
		! wp.element ||
		! window.MdsAdminUi ||
		! window.mdsRsCptHost
	) {
		return;
	}

	const { createElement: el } = wp.element;
	const __ = wp.i18n && wp.i18n.__ ? wp.i18n.__ : ( text ) => text;
	const cfg = window.mdsRsCptHost;
	const registry = window.MdsExtensionRegistry;
	let root;

	function workspaceLinks() {
		const toolkit =
			registry && typeof registry.getToolkitConfig === 'function'
				? registry.getToolkitConfig( 'release-studio' )
				: null;
		if ( ! toolkit || ! Object.keys( toolkit ).length ) {
			return [];
		}

		const namespaces =
			Array.isArray( cfg.modalHosts ) && cfg.modalHosts.length
				? cfg.modalHosts
				: [ 'release-studio' ];
		const canReadModals =
			registry && typeof registry.getCptModals === 'function';
		const modals = canReadModals
			? namespaces.reduce(
					( list, namespace ) =>
						list.concat(
							registry.getCptModals( namespace, cfg.postType ) || []
						),
					[]
			  )
			: [];
		const links = [];
		let needsCompatibility = ! canReadModals;
		modals.forEach( ( modal, index ) => {
			let href = modal && modal.workspaceUrl;
			if ( typeof href === 'function' ) {
				try {
					href = href( {
						postId: cfg.postId,
						postType: cfg.postType,
						postTitle: cfg.postTitle,
					} );
				} catch ( error ) {
					if (
						window.console &&
						typeof window.console.error === 'function'
					) {
						window.console.error(
							'MDS record workspace URL failed:',
							modal.id,
							error
						);
					}
					links.push( {
						key: 'workspace-error-' + index,
						error: true,
						message:
							( modal.label ||
								modal.id ||
								__( 'Workspace', 'mds-release-studio' ) ) +
							': ' +
							__(
								'Could not open this workspace. Use the Toolkit link if available, or contact the plugin provider.',
								'mds-release-studio'
							),
					} );
					href = '';
				}
			}
			if ( typeof href !== 'string' || ! href ) {
				needsCompatibility = true;
				return;
			}
			if ( ! links.some( ( link ) => link.href === href ) ) {
				links.push( {
					href,
					label:
						modal.label ||
						modal.group ||
						__( 'Workspace', 'mds-release-studio' ),
				} );
			}
		} );

		const legacy = window.MdsStudioRegistry;
		if (
			legacy &&
			typeof legacy.getSections === 'function' &&
			legacy.getSections( cfg.postType ).length
		) {
			needsCompatibility = true;
		}
		if ( needsCompatibility ) {
			if ( toolkit.recordWorkspaceUrl ) {
				if (
					! links.some(
						( link ) => link.href === toolkit.recordWorkspaceUrl
					)
				) {
					links.push( {
						href: toolkit.recordWorkspaceUrl,
						label:
							toolkit.triggerLabel ||
							toolkit.title ||
							__( 'Toolkit', 'mds-release-studio' ),
					} );
				}
			} else {
				links.push( {
					message: cfg.postId
						? __(
								'Update the Toolkit provider to access legacy record workspaces.',
								'mds-release-studio'
						  )
						: __(
								'Save this record to access its workspaces.',
								'mds-release-studio'
						  ),
				} );
			}
		}
		return links;
	}

	function linkElements( links, className ) {
		return links.map( ( link ) =>
			link.message
				? el(
						'span',
						{
							key: link.key || 'workspace-notice',
							role: link.error ? 'alert' : undefined,
						},
						link.message
				  )
				: el(
						'a',
						{ key: link.href, className, href: link.href },
						link.label
				  )
		);
	}

	function renderHeader() {
		const links = workspaceLinks();
		const anchor =
			document.querySelector( '.wrap .page-title-action' ) ||
			document.querySelector( '.wrap h1' );
		if ( ! anchor ) {
			return;
		}
		let host = document.getElementById( 'mds-rs-cpt-host-mount' );
		if ( ! host ) {
			host = document.createElement( 'span' );
			host.id = 'mds-rs-cpt-host-mount';
			anchor.insertAdjacentElement( 'afterend', host );
			root = wp.element.createRoot ? wp.element.createRoot( host ) : null;
		}
		const app = el(
			'span',
			null,
			linkElements( links, 'page-title-action' )
		);
		if ( root ) {
			root.render( app );
		} else {
			wp.element.render( app, host );
		}
	}

	function subscribe( callback ) {
		const unsubscribers = [];
		[ registry, window.MdsStudioRegistry ].forEach( ( source ) => {
			if ( source && typeof source.subscribe === 'function' ) {
				unsubscribers.push( source.subscribe( callback ) );
			}
		} );
		return () =>
			unsubscribers.forEach(
				( unsubscribe ) => unsubscribe && unsubscribe()
			);
	}

	function WorkspacePanel() {
		const { useEffect, useState } = wp.element;
		const [ links, setLinks ] = useState( workspaceLinks );
		useEffect( () => subscribe( () => setLinks( workspaceLinks() ) ), [] );
		return el( 'div', null, linkElements( links, 'button' ) );
	}

	function boot() {
		renderHeader();
		subscribe( renderHeader );

		const moveChecklistInline = () => {
			const strip = document.getElementById(
				'mds-editor-readiness-strip'
			);
			const wrap = document.querySelector( '.wrap' );
			const headerEnd = wrap && wrap.querySelector( '.wp-header-end' );
			const addAction = wrap && wrap.querySelector( '.page-title-action' );
			if ( strip && headerEnd && strip.parentNode !== wrap ) {
				wrap.insertBefore( strip, headerEnd );
			}
			if ( strip && addAction ) {
				strip.classList.add( 'is-on-title-row' );
			}
		};
		window.requestAnimationFrame( () =>
			window.setTimeout( moveChecklistInline, 50 )
		);

		const pluginsApi = wp.plugins;
		const editorApi = wp.editor || wp.editPost;
		const Panel = editorApi && editorApi.PluginDocumentSettingPanel;
		if (
			pluginsApi &&
			pluginsApi.registerPlugin &&
			Panel &&
			! pluginsApi.getPlugin( 'mds-rs-studio-panel' )
		) {
			pluginsApi.registerPlugin( 'mds-rs-studio-panel', {
				render: () =>
					el(
						Panel,
						{
							name: 'mds-rs-studio-panel',
							title: __( 'Workspaces', 'mds-release-studio' ),
						},
						el( WorkspacePanel )
					),
			} );
		}
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', boot );
	} else {
		boot();
	}
} )( window.wp );
