( function () {
	'use strict';

	const config = window.MdsDocsHelpConfig || {};
	let modalEl = null;
	let lastTrigger = null;
	let liveContextLabel = config.screenLabel || '';

	function syncContextLabel( ctx ) {
		if ( ctx && ctx.label ) {
			liveContextLabel = String( ctx.label );
		}
		const el = document.getElementById( 'mds-docs-tray-screen-label' );
		if ( el && liveContextLabel ) {
			el.textContent = liveContextLabel;
		}
	}

	function announce( message ) {
		if (
			window.wp &&
			window.wp.a11y &&
			typeof window.wp.a11y.speak === 'function'
		) {
			window.wp.a11y.speak( message, 'polite' );
		}
	}

	function escapeHtml( str ) {
		const div = document.createElement( 'div' );
		div.textContent = str == null ? '' : String( str );
		return div.innerHTML;
	}

	function ensureMermaid( container ) {
		const nodes = container.querySelectorAll(
			'pre.mermaid:not([data-processed="true"])'
		);
		if ( ! nodes.length ) {
			return;
		}
		function run() {
			if ( ! window.mermaid ) {
				return;
			}
			window.mermaid.initialize( {
				startOnLoad: false,
				theme: 'default',
				securityLevel: 'strict',
			} );
			window.mermaid
				.run( { nodes: Array.from( nodes ) } )
				.catch( function () {} );
		}
		if ( window.mermaid ) {
			run();
			return;
		}
		if ( ! config.mermaidUrl ) {
			return;
		}
		const existing = document.querySelector(
			'script[data-mds-docs-mermaid="1"]'
		);
		if ( existing ) {
			existing.addEventListener( 'load', run, { once: true } );
			return;
		}
		const s = document.createElement( 'script' );
		s.src = config.mermaidUrl;
		s.defer = true;
		s.dataset.mdsDocsMermaid = '1';
		s.addEventListener( 'load', run, { once: true } );
		document.head.appendChild( s );
	}

	function getFocusable( root ) {
		return Array.from(
			root.querySelectorAll(
				'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
			)
		).filter( function ( el ) {
			return el.offsetParent !== null;
		} );
	}

	function closeModal() {
		if ( ! modalEl ) {
			return;
		}
		modalEl.hidden = true;
		document.body.classList.remove( 'mds-docs-modal-open' );
		if ( lastTrigger && typeof lastTrigger.focus === 'function' ) {
			lastTrigger.focus();
		}
		lastTrigger = null;
	}

	function ensureModal() {
		if ( modalEl ) {
			return modalEl;
		}
		modalEl = document.createElement( 'div' );
		modalEl.className = 'mds-docs-help-modal';
		modalEl.setAttribute( 'role', 'dialog' );
		modalEl.setAttribute( 'aria-modal', 'true' );
		modalEl.setAttribute( 'aria-labelledby', 'mds-docs-help-modal-title' );
		modalEl.hidden = true;
		modalEl.innerHTML =
			'<div class="mds-docs-help-modal__backdrop" data-close="1"></div>' +
			'<div class="mds-docs-help-modal__dialog">' +
			'  <header class="mds-docs-help-modal__header">' +
			'    <h2 id="mds-docs-help-modal-title" class="mds-docs-help-modal__title">Documentation</h2>' +
			'    <div class="mds-docs-help-modal__actions">' +
			'      <a id="mds-docs-help-modal-ext" class="button button-secondary" href="#" target="_blank" rel="noopener noreferrer" hidden>Open Full Docs ↗</a>' +
			'      <button type="button" class="button mds-docs-help-modal__close" data-close="1" aria-label="Close documentation modal">✕ Close</button>' +
			'    </div>' +
			'  </header>' +
			'  <div id="mds-docs-help-modal-body" class="mds-docs-help-modal__body" tabindex="0"></div>' +
			'</div>';

		modalEl.addEventListener( 'click', function ( e ) {
			if ( e.target && e.target.getAttribute( 'data-close' ) === '1' ) {
				closeModal();
			}
		} );

		modalEl.addEventListener( 'keydown', function ( e ) {
			if ( e.key === 'Escape' ) {
				e.preventDefault();
				closeModal();
				return;
			}
			if ( e.key === 'Tab' ) {
				const focusables = getFocusable( modalEl );
				if ( ! focusables.length ) {
					return;
				}
				const first = focusables[ 0 ];
				const last = focusables[ focusables.length - 1 ];
				if ( e.shiftKey && document.activeElement === first ) {
					e.preventDefault();
					last.focus();
				} else if ( ! e.shiftKey && document.activeElement === last ) {
					e.preventDefault();
					first.focus();
				}
			}
		} );

		document.body.appendChild( modalEl );
		return modalEl;
	}

	function openTopicModal( params, trigger ) {
		lastTrigger = trigger || document.activeElement;
		const modal = ensureModal();
		const titleEl = modal.querySelector( '#mds-docs-help-modal-title' );
		const bodyEl = modal.querySelector( '#mds-docs-help-modal-body' );
		const extEl = modal.querySelector( '#mds-docs-help-modal-ext' );

		titleEl.textContent = 'Loading documentation…';
		bodyEl.innerHTML =
			'<p class="mds-docs-tray__loading">Fetching guide…</p>';
		extEl.hidden = true;
		modal.hidden = false;
		document.body.classList.add( 'mds-docs-modal-open' );

		const closeBtn = modal.querySelector( '.mds-docs-help-modal__close' );
		if ( closeBtn ) {
			closeBtn.focus();
		}

		const qs = new URLSearchParams();
		qs.set( 'plugin', params.plugin || '' );
		if ( params.tab ) {
			qs.set( 'tab', params.tab );
		}
		if ( params.section ) {
			qs.set( 'section', params.section );
		}
		if ( params.heading ) {
			qs.set( 'heading', params.heading );
		}
		qs.set( 'format', 'html' );

		window.wp
			.apiFetch( {
				path:
					( config.queryEndpoint || '/mds-docs/v1/query' ) +
					'?' +
					qs.toString(),
			} )
			.then( function ( data ) {
				titleEl.textContent =
					( data.name ? data.name + ' — ' : '' ) +
					( data.title || 'Documentation' );
				bodyEl.innerHTML =
					'<div class="mds-docs-prose">' +
					( data.content || '<p>No content available.</p>' ) +
					'</div>';
				if ( data.url ) {
					extEl.href = data.url;
					extEl.hidden = false;
				}
				ensureMermaid( bodyEl );
				announce( 'Loaded documentation: ' + titleEl.textContent );
			} )
			.catch( function ( err ) {
				titleEl.textContent = 'Documentation Unavailable';
				bodyEl.innerHTML =
					'<p>' +
					escapeHtml(
						err && err.message
							? err.message
							: 'Unable to load documentation section.'
					) +
					'</p>';
				announce( 'Unable to load documentation section.' );
			} );
	}

	function bindHelpTray() {
		// Sync live SPA tab context from MdsAdminUi.screenMetaTrays when present.
		if (
			window.MdsAdminUi &&
			window.MdsAdminUi.screenMetaTrays &&
			typeof window.MdsAdminUi.screenMetaTrays.getActiveContext ===
				'function'
		) {
			syncContextLabel(
				window.MdsAdminUi.screenMetaTrays.getActiveContext()
			);
		}
		window.addEventListener( 'mds:screen-context-change', function ( e ) {
			if ( e && e.detail ) {
				syncContextLabel( e.detail );
			}
		} );

		document.addEventListener( 'click', function ( e ) {
			const btn =
				e.target && e.target.closest
					? e.target.closest( '.mds-docs-help-open' )
					: null;
			if ( ! btn ) {
				return;
			}
			e.preventDefault();
			openTopicModal(
				{
					plugin: btn.dataset.plugin || '',
					tab: btn.dataset.tab || 'manual',
					section: btn.dataset.section || '',
					heading: btn.dataset.heading || '',
				},
				btn
			);
		} );

		document
			.querySelectorAll( '[data-mds-docs-excerpt="1"]' )
			.forEach( function ( excerptEl ) {
				const qs = new URLSearchParams();
				qs.set( 'plugin', excerptEl.dataset.plugin || '' );
				qs.set( 'tab', 'manual' );
				qs.set( 'section', excerptEl.dataset.section || '' );
				qs.set( 'paragraphs', '1' );
				qs.set( 'format', 'text' );

				window.wp
					.apiFetch( {
						path:
							( config.queryEndpoint || '/mds-docs/v1/query' ) +
							'?' +
							qs.toString(),
					} )
					.then( function ( data ) {
						const excerpt =
							data && data.excerpt
								? String( data.excerpt ).trim()
								: '';
						if ( ! excerpt ) {
							excerptEl.dataset.loadState = 'fallback';
							return;
						}
						excerptEl.textContent = excerpt;
						excerptEl.dataset.loadState = 'docs';
					} )
					.catch( function () {
						excerptEl.dataset.loadState = 'fallback';
					} );
			} );

		const form = document.getElementById( 'mds-docs-tray-ai-form' );
		if ( ! form ) {
			return;
		}
		form.addEventListener( 'submit', function ( e ) {
			e.preventDefault();
			const input = document.getElementById( 'mds-docs-tray-question' );
			const scopeAll = document.getElementById(
				'mds-docs-tray-scope-all'
			);
			const resultsEl = document.getElementById(
				'mds-docs-tray-results'
			);
			if ( ! input || ! resultsEl ) {
				return;
			}
			const question = ( input.value || '' ).trim();
			if ( question.length < 2 ) {
				return;
			}

			const submitBtn = form.querySelector( '.mds-docs-tray__submit' );
			const submitSpan = submitBtn
				? submitBtn.querySelector( 'span' )
				: null;
			const origLabel = submitSpan ? submitSpan.textContent : 'Ask Docs';
			if ( submitBtn ) {
				if ( submitBtn.getAttribute( 'aria-busy' ) === 'true' ) {
					return;
				}
				submitBtn.setAttribute( 'aria-busy', 'true' );
				submitBtn.setAttribute( 'aria-disabled', 'true' );
				if ( submitSpan ) {
					submitSpan.textContent = 'Searching…';
				}
			}

			resultsEl.innerHTML =
				'<p class="mds-docs-tray__loading">Searching documentation…</p>';
			announce( 'Searching documentation…' );

			const activeHash = window.location.hash
				? ' (' + window.location.hash + ')'
				: '';
			const effectiveLabel = liveContextLabel || config.screenLabel || '';
			window.wp
				.apiFetch( {
					path: config.askEndpoint || '/mds-docs/v1/ask',
					method: 'POST',
					data: {
						question,
						plugin:
							scopeAll && scopeAll.checked
								? ''
								: config.defaultPlugin || '',
						screen_context: effectiveLabel + activeHash,
					},
				} )
				.then( function ( data ) {
					const badgeLabel =
						data.mode === 'ai' ? 'AI Answer' : 'Instant Match';
					let html =
						'<div class="mds-docs-tray__answer">' +
						'  <div class="mds-docs-tray__answer-head"><span class="mds-docs-tray__pill">✓ ' +
						escapeHtml( badgeLabel ) +
						'</span></div>' +
						'  <div class="mds-docs-tray__answer-body">' +
						( data.answer_html ||
							'<p>' +
								escapeHtml( data.answer_text || '' ) +
								'</p>' ) +
						'  </div>';

					if (
						Array.isArray( data.citations ) &&
						data.citations.length
					) {
						html += '<ul class="mds-docs-tray__citations">';
						data.citations.forEach( function ( c ) {
							html +=
								'<li><button type="button" class="button-link mds-docs-help-open" data-plugin="' +
								escapeHtml( c.plugin ) +
								'" data-tab="' +
								escapeHtml( c.tab ) +
								'" data-section="' +
								escapeHtml( c.section ) +
								'">' +
								escapeHtml( c.name + ' — ' + c.title ) +
								'</button></li>';
						} );
						html += '</ul>';
					}
					html += '</div>';
					resultsEl.innerHTML = html;
					announce( 'Documentation answer ready.' );
				} )
				.catch( function ( err ) {
					resultsEl.innerHTML =
						'<p class="mds-docs-tray__error" role="alert">⚠ ' +
						escapeHtml(
							err && err.message ? err.message : 'Search failed.'
						) +
						'</p>';
					announce( 'Documentation search failed.' );
				} )
				.finally( function () {
					if ( submitBtn ) {
						submitBtn.setAttribute( 'aria-busy', 'false' );
						submitBtn.setAttribute( 'aria-disabled', 'false' );
						if ( submitSpan ) {
							submitSpan.textContent = origLabel;
						}
					}
				} );
		} );
	}

	if ( document.readyState === 'loading' ) {
		document.addEventListener( 'DOMContentLoaded', bindHelpTray );
	} else {
		bindHelpTray();
	}
} )();
