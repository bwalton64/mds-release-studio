/**
 * Thin Release/Artist Toolkit adapter.
 *
 * Generic registry, trigger, modal, navigation, decks, and persistence behavior
 * are owned by window.MdsAdminUi.RecordToolkit.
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
	const cfg = window.mdsRsCptHost;
	const RecordToolkit = window.MdsAdminUi.RecordToolkit;
	const registry = window.MdsExtensionRegistry;
	let root;
	let unsubscribe;

	function toolkitConfig() {
		const registered =
			registry && typeof registry.getToolkitConfig === 'function'
				? registry.getToolkitConfig( 'release-studio' )
				: null;
		return registered && Object.keys( registered ).length
			? registered
			: null;
	}

	function mount() {
		const toolkit = toolkitConfig();
		if ( ! RecordToolkit || ! toolkit ) {
			return;
		}
		const anchor =
			document.querySelector( '.wrap .page-title-action' ) ||
			document.querySelector( '.wrap h1' );
		if ( anchor && ! document.getElementById( 'mds-rs-cpt-host-mount' ) ) {
			const host = document.createElement( 'span' );
			host.id = 'mds-rs-cpt-host-mount';
			anchor.insertAdjacentElement( 'afterend', host );
			root = wp.element.createRoot ? wp.element.createRoot( host ) : null;
		}
		if ( root || document.getElementById( 'mds-rs-cpt-host-mount' ) ) {
			const app = el( RecordToolkit, {
				hostNamespaces:
					Array.isArray( cfg.modalHosts ) && cfg.modalHosts.length
						? cfg.modalHosts
						: [ 'release-studio' ],
				mode: 'modal',
				postId: cfg.postId,
				postType: cfg.postType,
				postTitle: cfg.postTitle,
				upc: cfg.upc,
				iconSvg: toolkit.iconSvg || '',
				overview: cfg.overview,
				triggerLabel:
					toolkit.triggerLabel || toolkit.title || 'Toolkit',
				screenId: ( toolkit.id || 'toolkit' ) + '-' + cfg.postType,
				preferencePath:
					toolkit.preferencePath || cfg.preferencePath || '',
			} );
			if ( root ) {
				root.render( app );
			} else {
				wp.element.render(
					app,
					document.getElementById( 'mds-rs-cpt-host-mount' )
				);
			}
		}

		const moveChecklistInline = () => {
			const strip = document.getElementById(
				'mds-editor-readiness-strip'
			);
			const wrap = document.querySelector( '.wrap' );
			const headerEnd = wrap && wrap.querySelector( '.wp-header-end' );
			if ( strip && headerEnd && strip.parentNode !== wrap ) {
				wrap.insertBefore( strip, headerEnd );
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
							title:
								toolkit.triggerLabel ||
								toolkit.title ||
								'Toolkit',
							className: 'mds-rs-studio-doc-panel',
						},
						el( RecordToolkit, {
							hostNamespaces:
								Array.isArray( cfg.modalHosts ) &&
								cfg.modalHosts.length
									? cfg.modalHosts
									: [ 'release-studio' ],
							postId: cfg.postId,
							postType: cfg.postType,
							postTitle: cfg.postTitle,
							upc: cfg.upc,
							iconSvg: toolkit.iconSvg || '',
							overview: cfg.overview,
							triggerLabel:
								toolkit.triggerLabel ||
								toolkit.title ||
								'Toolkit',
							screenId:
								( toolkit.id || 'toolkit' ) +
								'-' +
								cfg.postType,
							preferencePath:
								toolkit.preferencePath ||
								cfg.preferencePath ||
								'',
						} )
					),
			} );
		}
	}

	const boot = () => {
		mount();
		if (
			! toolkitConfig() &&
			registry &&
			typeof registry.subscribe === 'function'
		) {
			unsubscribe = registry.subscribe( () => {
				if ( toolkitConfig() ) {
					if ( unsubscribe ) {
						unsubscribe();
					}
					mount();
				}
			} );
		}
	};
	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', boot );
	} else {
		boot();
	}
} )( window.wp );
