/**
 * MDS Release Studio — Non-Destructive AJAX Save for Release, Artist & Label CPT Editors.
 *
 * Intercepts WordPress's Publish / Update / Save Draft submit on Release, Artist, and Label
 * edit screens, flushes TinyMCE and any React tabs listening on `mds:before-cpt-save`, posts
 * the full `#post` form via `fetch()`, syncs refreshed nonces, permalink slug box, status,
 * and notices in-place, and displays validation / `wp_die()` errors inline without losing
 * unsaved edits or resetting the active tab.
 */
( function () {
	'use strict';

	function ready( fn ) {
		if ( document.readyState === 'loading' ) {
			document.addEventListener( 'DOMContentLoaded', fn );
		} else {
			fn();
		}
	}

	function showInlineNotice( type, htmlOrText, isHtml ) {
		const anchor =
			document.querySelector( '.wrap > .wp-header-end' ) ||
			document.querySelector( '.wrap > h1' ) ||
			document.querySelector( '#wpbody-content .wrap' );
		if ( ! anchor ) {
			return;
		}
		const existing = document.getElementById( 'mds-cpt-ajax-notice' );
		if ( existing ) {
			existing.remove();
		}
		// Remove stale WP server-rendered #message banner so notices don't stack.
		const oldMsg = document.querySelector( '.wrap > #message' );
		if ( oldMsg ) {
			oldMsg.remove();
		}

		const box = document.createElement( 'div' );
		box.id = 'mds-cpt-ajax-notice';
		box.className =
			'notice ' +
			( type === 'error' ? 'notice-error' : 'notice-success' ) +
			' is-dismissible';
		box.setAttribute( 'role', type === 'error' ? 'alert' : 'status' );
		box.setAttribute( 'aria-live', 'polite' );

		const p = document.createElement( 'p' );
		if ( isHtml ) {
			p.innerHTML = htmlOrText;
		} else {
			p.textContent = htmlOrText;
		}
		box.appendChild( p );

		const dismiss = document.createElement( 'button' );
		dismiss.type = 'button';
		dismiss.className = 'notice-dismiss';
		dismiss.innerHTML =
			'<span class="screen-reader-text">Dismiss this notice.</span>';
		dismiss.addEventListener( 'click', function () {
			box.remove();
		} );
		box.appendChild( dismiss );

		if ( anchor.parentNode && anchor.classList.contains( 'wp-header-end' ) ) {
			anchor.parentNode.insertBefore( box, anchor.nextSibling );
		} else if ( anchor.parentNode && anchor.tagName === 'H1' ) {
			anchor.parentNode.insertBefore( box, anchor.nextSibling );
		} else {
			anchor.insertBefore( box, anchor.firstChild );
		}

		if ( window.wp && window.wp.a11y && window.wp.a11y.speak ) {
			window.wp.a11y.speak( box.textContent.trim(), 'polite' );
		}
	}

	function clearUnsavedWarning() {
		window.onbeforeunload = null;
		if ( window.jQuery ) {
			window.jQuery( window ).off( 'beforeunload.edit-post' );
		}
		if (
			window.wp &&
			window.wp.autosave &&
			window.wp.autosave.server &&
			typeof window.wp.autosave.server.postChanged === 'function'
		) {
			try {
				window.wp.autosave.server.postChanged = function () {
					return false;
				};
			} catch ( _e ) {
				// Ignore read-only autosave handles.
			}
		}
	}

	ready( function () {
		const form = document.getElementById( 'post' );
		if ( ! form ) {
			return;
		}

		const postTypeInput = form.querySelector( 'input[name="post_type"]' );
		const postType = postTypeInput ? postTypeInput.value : '';
		if ( ! [ 'release', 'artist', 'label' ].includes( postType ) ) {
			return;
		}

		let inFlight = false;
		let activeSubmitter = null;

		[ 'publish', 'save-post' ].forEach( function ( btnId ) {
			const btn = document.getElementById( btnId );
			if ( ! btn ) {
				return;
			}
			btn.addEventListener( 'click', function () {
				activeSubmitter = btn;
			} );
		} );

		form.addEventListener( 'submit', async function ( event ) {
			// Allow native browser submission for Preview or Trash actions.
			const submitter = event.submitter || activeSubmitter;
			if ( submitter && submitter.id === 'post-preview' ) {
				return;
			}
			if ( form.target && form.target !== '_self' ) {
				return;
			}
			if ( inFlight ) {
				event.preventDefault();
				return;
			}

			event.preventDefault();
			inFlight = true;

			const publishBtn = document.getElementById( 'publish' );
			const saveDraftBtn = document.getElementById( 'save-post' );
			const spinner = document.querySelector( '#publishing-action .spinner' );
			if ( spinner ) {
				spinner.classList.add( 'is-active' );
			}
			if ( publishBtn ) {
				publishBtn.disabled = true;
			}
			if ( saveDraftBtn ) {
				saveDraftBtn.disabled = true;
			}

			try {
				// 1. Flush TinyMCE visual editor content if active.
				if ( window.tinyMCE && typeof window.tinyMCE.triggerSave === 'function' ) {
					window.tinyMCE.triggerSave();
				}

				// 2. Allow React tabs & companion plugins to flush pending state before serializing.
				const hookDetail = { form: form, postType: postType, promises: [] };
				window.dispatchEvent( new CustomEvent( 'mds:before-cpt-save', { detail: hookDetail } ) );
				if ( hookDetail.promises.length > 0 ) {
					await Promise.allSettled( hookDetail.promises );
				}

				// 3. Serialize the entire form (including clicked submit button name/value).
				const formData = new FormData( form );
				if ( submitter && submitter.name ) {
					formData.set( submitter.name, submitter.value || '1' );
				} else if ( publishBtn && publishBtn.name ) {
					formData.set( publishBtn.name, publishBtn.value || 'Update' );
				}

				const actionUrl = form.getAttribute( 'action' ) || 'post.php';
				const response = await fetch( actionUrl, {
					method: 'POST',
					body: formData,
					credentials: 'same-origin',
				} );

				const html = await response.text();
				const parser = new DOMParser();
				const doc = parser.parseFromString( html, 'text/html' );

				// 4. Detect wp_die() / validation error page without losing form state.
				const dieMsg = doc.querySelector( '.wp-die-message' );
				if ( ! response.ok || dieMsg || doc.body.id === 'error-page' ) {
					const errText = dieMsg
						? dieMsg.textContent.trim()
						: 'Could not save changes (HTTP ' + response.status + '). Please review your entries and try again.';
					showInlineNotice( 'error', errText, false );
					return;
				}

				// 5. Sync refreshed hidden fields & nonces from WordPress's returned edit screen.
				const nextForm = doc.getElementById( 'post' );
				if ( nextForm ) {
					[
						'_wpnonce',
						'_wp_http_referer',
						'original_post_status',
						'hidden_post_status',
						'post_status',
						'post_ID',
						'post_name',
						'original_publish',
						'auto_draft',
					].forEach( function ( fieldName ) {
						const src = nextForm.querySelector( '[name="' + fieldName + '"]' );
						const dst = form.querySelector( '[name="' + fieldName + '"]' );
						if ( src && dst ) {
							dst.value = src.value;
						}
					} );
				}

				// 6. Sync permalink slug box & publish button label (e.g. Publish -> Update).
				const nextSlugBox = doc.getElementById( 'edit-slug-box' );
				const curSlugBox = document.getElementById( 'edit-slug-box' );
				if ( nextSlugBox && curSlugBox ) {
					curSlugBox.innerHTML = nextSlugBox.innerHTML;
				}

				const nextPublish = doc.getElementById( 'publish' );
				if ( nextPublish && publishBtn ) {
					publishBtn.name = nextPublish.name;
					publishBtn.value = nextPublish.value;
				}

				const nextStatusDisp = doc.getElementById( 'post-status-display' );
				const curStatusDisp = document.getElementById( 'post-status-display' );
				if ( nextStatusDisp && curStatusDisp ) {
					curStatusDisp.textContent = nextStatusDisp.textContent;
				}

				// 7. Update browser URL if post-new.php transitioned to post.php?post=ID&action=edit.
				if ( response.url && response.url.includes( 'post.php' ) && window.history && window.history.replaceState ) {
					window.history.replaceState( null, '', response.url );
				}

				clearUnsavedWarning();

				// 8. Surface WordPress's own confirmation banner inline.
				const nextMsg = doc.querySelector( '.wrap > #message p' ) || doc.querySelector( '#message p' );
				if ( nextMsg ) {
					showInlineNotice( 'success', nextMsg.innerHTML, true );
				} else {
					const label = postType.charAt( 0 ).toUpperCase() + postType.slice( 1 );
					showInlineNotice( 'success', label + ' saved.', false );
				}

				const postIdEl = form.querySelector( 'input[name="post_ID"]' );
				window.dispatchEvent(
					new CustomEvent( 'mds:after-cpt-save', {
						detail: {
							postId: postIdEl ? parseInt( postIdEl.value, 10 ) : 0,
							postType: postType,
							ok: true,
						},
					} )
				);
			} catch ( err ) {
				showInlineNotice(
					'error',
					( err && err.message ) || 'Network error while saving. Your unsaved edits are still intact — please try again.',
					false
				);
			} finally {
				inFlight = false;
				activeSubmitter = null;
				if ( spinner ) {
					spinner.classList.remove( 'is-active' );
				}
				if ( publishBtn ) {
					publishBtn.disabled = false;
				}
				if ( saveDraftBtn ) {
					saveDraftBtn.disabled = false;
				}
			}
		} );
	} );
} )();
