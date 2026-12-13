window.jQuery( document ).ready( function ( $ ) {
	const settingsData = window.mds_rs_data;
	const showAlert = ( message ) =>
		Reflect.apply( window.alert, window, [ message ] );
	const confirmAction = ( message ) =>
		Reflect.apply( window.confirm, window, [ message ] );
	let changes = 0;
	let savedChanges = 0;
	$( '#mds-settings-form' ).on( 'input change', ':input', function () {
		changes++;
	} );
	$( window ).on( 'beforeunload', function ( event ) {
		if ( changes !== savedChanges ) {
			event.preventDefault();
			event.originalEvent.returnValue = '';
		}
	} );

	// Save Settings Form
	$( '#mds-settings-form' ).on( 'submit', function ( e ) {
		e.preventDefault();
		const $btn = $( this ).find( '.mds-save-settings-btn' );
		const submittedChanges = changes;
		$btn.prop( 'disabled', true ).text( settingsData.saving );
		$.ajax( {
			url: settingsData.rest_url,
			method: 'POST',
			beforeSend( xhr ) {
				xhr.setRequestHeader( 'X-WP-Nonce', settingsData.nonce );
			},
			data: new FormData( $( '#mds-settings-form' )[ 0 ] ),
			processData: false,
			contentType: false,
			success( res ) {
				$btn.prop( 'disabled', false ).text(
					settingsData.save_settings
				);
				if ( res.success ) {
					savedChanges = submittedChanges;
					$( '.mds-tab-pane.active .mds-save-status' )
						.fadeIn()
						.delay( 3000 )
						.fadeOut();
					if ( changes !== savedChanges ) {
						showAlert( settingsData.unsaved_after_save );
					}
				} else {
					showAlert( settingsData.save_error );
				}
			},
			error( xhr ) {
				$btn.prop( 'disabled', false ).text(
					settingsData.save_settings
				);
				showAlert(
					xhr.responseJSON && xhr.responseJSON.message
						? xhr.responseJSON.message
						: settingsData.save_error
				);
			},
		} );
	} );

	// Manual Purge Cache / Object Cache / Reset Cache Settings Handlers
	function runCacheAction( $btn, mode, workingText ) {
		const $status = $( '#mds-purge-cache-status' );
		const originalText = $btn.text();
		$btn.prop( 'disabled', true ).text( workingText );
		$status.text( '' ).hide();

		const purgeUrl = settingsData.rest_url.replace(
			'/settings',
			'/purge-cache'
		);
		$.ajax( {
			url: purgeUrl,
			method: 'POST',
			data: { mode },
			beforeSend( xhr ) {
				xhr.setRequestHeader( 'X-WP-Nonce', settingsData.nonce );
			},
			success( res ) {
				$btn.prop( 'disabled', false ).text( originalText );
				const msg =
					res && res.message
						? res.message
						: 'Cache action completed.';
				$status.css( 'color', '#007017' ).text( msg ).fadeIn();
				if (
					window.wp &&
					window.wp.a11y &&
					typeof window.wp.a11y.speak === 'function'
				) {
					window.wp.a11y.speak( msg, 'polite' );
				}
				if ( mode === 'reset' ) {
					window.setTimeout( function () {
						window.location.reload();
					}, 600 );
				}
			},
			error( xhr ) {
				$btn.prop( 'disabled', false ).text( originalText );
				const msg =
					xhr.responseJSON && xhr.responseJSON.message
						? xhr.responseJSON.message
						: 'Failed to execute cache action.';
				$status.css( 'color', '#d63638' ).text( msg ).fadeIn();
			},
		} );
	}

	$( '#mds-purge-cache-now-btn' ).on( 'click', function ( e ) {
		e.preventDefault();
		runCacheAction( $( this ), 'all', 'Purging...' );
	} );

	$( '#mds-purge-object-cache-btn' ).on( 'click', function ( e ) {
		e.preventDefault();
		runCacheAction( $( this ), 'object', 'Clearing...' );
	} );

	$( '#mds-reset-cache-settings-btn' ).on( 'click', function ( e ) {
		e.preventDefault();
		if (
			! confirmAction(
				'Reset all MDS cache management settings back to defaults?'
			)
		) {
			return;
		}
		runCacheAction( $( this ), 'reset', 'Resetting...' );
	} );

	// Manual Sync Handler
	$( '#mds-run-manual-sync-btn' ).on( 'click', function ( e ) {
		e.preventDefault();
		const $btn = $( this );
		const $status = $( '#mds-manual-sync-status' );
		$btn.prop( 'disabled', true ).text( 'Syncing...' );
		$status.hide();

		const syncUrl = settingsData.rest_url.replace(
			'/settings',
			'/sync-network'
		);
		let jobId = '';

		function runSyncBatch() {
			$.ajax( {
				url: syncUrl,
				method: 'POST',
				data: { job_id: jobId },
				beforeSend( xhr ) {
					xhr.setRequestHeader( 'X-WP-Nonce', settingsData.nonce );
				},
				success( res ) {
					if ( res.done === false && res.job_id ) {
						jobId = res.job_id;
						$status.text( res.message ).show();
						window.setTimeout( runSyncBatch, 50 );
						return;
					}

					$btn.prop( 'disabled', false ).text( 'Run Manual Sync' );
					let message = res.message || 'Synchronization finished.';
					if ( res.errors && res.errors.length ) {
						message += ' ' + res.errors.slice( 0, 3 ).join( ' ' );
					}
					$status.text( message ).fadeIn();
				},
				error( xhr ) {
					$btn.prop( 'disabled', false ).text( 'Run Manual Sync' );
					const msg =
						xhr.responseJSON && xhr.responseJSON.message
							? xhr.responseJSON.message
							: 'Sync encountered an error. Check if you are on the Hub site.';
					$status
						.text( 'Sync stopped. Run it again to resume.' )
						.show();
					showAlert( msg );
				},
			} );
		}

		runSyncBatch();
	} );
} );
