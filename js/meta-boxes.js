window.jQuery( document ).ready( function ( $ ) {
	const speak =
		window.wp &&
		window.wp.a11y &&
		typeof window.wp.a11y.speak === 'function'
			? window.wp.a11y.speak
			: function () {};

	// Shortcode copy helper
	$( '.mds-shortcode-copy' ).on( 'click', function ( e ) {
		e.preventDefault();
		const $el = $( this );
		const shortcode = $el.text();

		function showCopyError( error ) {
			window.console.error( 'Could not copy shortcode:', error );
			$el.text( 'Copy failed' );
			setTimeout( function () {
				$el.text( shortcode );
			}, 2000 );
		}

		try {
			if (
				! window.navigator.clipboard ||
				typeof window.navigator.clipboard.writeText !== 'function'
			) {
				throw new Error( 'Clipboard API is unavailable.' );
			}
			window.navigator.clipboard
				.writeText( shortcode )
				.then( function () {
					$el.text( 'Copied!' );
					speak( 'Shortcode copied to clipboard.', 'polite' );
					setTimeout( function () {
						$el.text( shortcode );
					}, 2000 );
				} )
				.catch( showCopyError );
		} catch ( error ) {
			showCopyError( error );
		}
	} );

	// Live UPC/EAN digit counter & format badge
	function updateUpcBadge() {
		const $input = $( '#upc_ean' );
		const $badge = $( '#mds-upc-badge' );
		if ( ! $input.length || ! $badge.length ) {
			return;
		}
		const digits = String( $input.val() || '' ).replace( /\D+/g, '' );
		const len = digits.length;
		$badge.removeClass( 'is-valid is-warn' );
		if ( len === 0 ) {
			$badge.text( '' );
		} else if ( len === 12 ) {
			$badge.text( '12 digits (UPC-A)' ).addClass( 'is-valid' );
		} else if ( len === 13 ) {
			$badge.text( '13 digits (EAN-13)' ).addClass( 'is-valid' );
		} else {
			$badge
				.text( len + ( len === 1 ? ' digit' : ' digits' ) )
				.addClass( 'is-warn' );
		}
	}
	$( '#upc_ean' ).on( 'input change', updateUpcBadge );
	updateUpcBadge();

	// Audio preview uploader + inline player sync
	let audioUploader;
	function syncAudioPreview() {
		const $wrap = $( '#mds-audio-player-preview' );
		if ( ! $wrap.length ) {
			return;
		}
		const url = String( $( '#audio_preview_url' ).val() || '' ).trim();
		const $audio = $( '#mds-audio-preview-el' );
		const $clear = $( '#mds_clear_audio_btn' );
		if ( url && /^https?:\/\//i.test( url ) ) {
			$audio.attr( 'src', url );
			$wrap.prop( 'hidden', false );
			$clear.prop( 'hidden', false );
		} else {
			$audio.attr( 'src', '' );
			$wrap.prop( 'hidden', true );
			$clear.prop( 'hidden', url === '' );
		}
	}

	$( '#mds_upload_audio_btn' ).on( 'click', function ( e ) {
		e.preventDefault();
		if ( audioUploader ) {
			audioUploader.open();
			return;
		}
		audioUploader = wp.media( {
			title: 'Choose Audio Preview',
			library: { type: 'audio' },
			multiple: false,
		} );
		audioUploader.on( 'select', function () {
			const attachment = audioUploader
				.state()
				.get( 'selection' )
				.first()
				.toJSON();
			$( '#audio_preview_url' ).val( attachment.url ).trigger( 'change' );
			speak( 'Audio preview selected.', 'polite' );
		} );
		audioUploader.open();
	} );

	$( '#mds_clear_audio_btn' ).on( 'click', function ( e ) {
		e.preventDefault();
		$( '#audio_preview_url' ).val( '' ).trigger( 'change' ).focus();
		speak( 'Audio preview cleared.', 'polite' );
	} );

	$( '#audio_preview_url' ).on( 'input change', syncAudioPreview );

	// Sync inline "Test URL" anchor buttons for both Streaming and Buy Now rows
	function syncTestUrlButton( $input ) {
		const $btn = $input.siblings( '.mds-test-url-btn' );
		if ( ! $btn.length ) {
			return;
		}
		const val = String( $input.val() || '' ).trim();
		if ( val && /^https?:\/\//i.test( val ) ) {
			$btn.attr( 'href', val ).prop( 'hidden', false );
		} else {
			$btn.attr( 'href', '#' ).prop( 'hidden', true );
		}
	}
	$( document ).on(
		'input change',
		'input[name="mds_streaming_url[]"], input[name="mds_buy_now_url[]"]',
		function () {
			syncTestUrlButton( $( this ) );
			updateRoutingPreview();
		}
	);

	// Streaming links repeater
	function updateStreamingEmptyState() {
		const count = $(
			'#mds_streaming_links_wrapper .mds-streaming-row'
		).length;
		$( '#mds-streaming-empty' ).prop( 'hidden', count > 0 );
	}

	$( '#mds_add_streaming_row' ).on( 'click', function ( e ) {
		e.preventDefault();
		const row =
			'<div class="mds-streaming-row">' +
			'<select name="mds_streaming_provider[]" aria-label="Streaming provider">' +
			( window.mds_global_providers_html || '' ) +
			'</select>' +
			'<input type="url" name="mds_streaming_url[]" value="" placeholder="https://..." aria-label="Streaming URL" />' +
			'<a class="button button-secondary mds-test-url-btn" href="#" target="_blank" rel="noopener noreferrer" hidden aria-label="Open streaming URL in a new tab">' +
			'<span class="dashicons dashicons-external" aria-hidden="true"></span><span class="screen-reader-text">Test link</span></a>' +
			'<button type="button" class="button mds-remove-row" aria-label="Remove streaming link">Remove</button>' +
			'</div>';
		const $row = $( row );
		$( '#mds_streaming_links_wrapper' ).append( $row );
		updateStreamingEmptyState();
		$row.find( 'select' ).focus();
		speak( 'Streaming link row added.', 'polite' );
	} );

	$( document ).on( 'click', '.mds-remove-row', function ( e ) {
		e.preventDefault();
		$( this ).closest( '.mds-streaming-row' ).remove();
		updateStreamingEmptyState();
		speak( 'Streaming link removed.', 'polite' );
	} );

	// Buy Now multi-format repeater
	function reindexBuyNowPrimary() {
		const $rows = $( '#mds_buy_now_links_wrapper .mds-buy-now-row' );
		let hasChecked = false;
		$rows.each( function ( index ) {
			const $row = $( this );
			const $radio = $row.find( 'input[name="mds_buy_now_primary"]' );
			$radio.val( String( index ) );
			const checked = $radio.prop( 'checked' );
			if ( checked ) {
				hasChecked = true;
			}
			$row.toggleClass( 'is-primary', checked );
		} );
		if ( ! hasChecked && $rows.length ) {
			$rows
				.first()
				.find( 'input[name="mds_buy_now_primary"]' )
				.prop( 'checked', true );
			$rows.first().addClass( 'is-primary' );
		}
		updateRoutingPreview();
	}

	$( document ).on(
		'change',
		'input[name="mds_buy_now_primary"]',
		reindexBuyNowPrimary
	);

	$( '#mds_add_buy_now_row' ).on( 'click', function ( e ) {
		e.preventDefault();
		const tpl = document.getElementById( 'mds_buy_now_row_template' );
		if ( ! tpl ) {
			return;
		}
		const index = $( '#mds_buy_now_links_wrapper .mds-buy-now-row' ).length;
		const html = tpl.innerHTML.replace( /__INDEX__/g, String( index ) );
		const $row = $( html );
		$( '#mds_buy_now_links_wrapper' ).append( $row );
		reindexBuyNowPrimary();
		$row.find( 'select' ).focus();
		speak( 'Media format row added.', 'polite' );
	} );

	$( document ).on( 'click', '.mds-remove-buy-now-row', function ( e ) {
		e.preventDefault();
		$( this ).closest( '.mds-buy-now-row' ).remove();
		reindexBuyNowPrimary();
		speak( 'Media format row removed.', 'polite' );
	} );

	// Live Page Routing destination preview
	function getPrimaryBuyNowUrl() {
		let url = '';
		$( '#mds_buy_now_links_wrapper .mds-buy-now-row' ).each( function () {
			if (
				$( this )
					.find( 'input[name="mds_buy_now_primary"]' )
					.prop( 'checked' )
			) {
				url = String(
					$( this ).find( 'input[name="mds_buy_now_url[]"]' ).val() ||
						''
				).trim();
			}
		} );
		if ( ! url ) {
			url = String(
				$(
					'#mds_buy_now_links_wrapper input[name="mds_buy_now_url[]"]'
				)
					.first()
					.val() || ''
			).trim();
		}
		return url;
	}

	function updateRoutingPreview() {
		const $select = $( '#mds_release_routing_mode' );
		const $label = $( '#mds-routing-resolved-label' );
		if ( ! $select.length || ! $label.length ) {
			return;
		}
		const $status = $( '#mds-routing-destination-status' );
		const mode = String( $select.val() || 'inherit' );
		$( '#mds_release_routing_url_wrap' ).prop(
			'hidden',
			mode !== 'custom_url'
		);

		const artistHome = String(
			$select.closest( '.mds-editor-box' ).data( 'artist-homepage' ) || ''
		).trim();
		if ( mode === 'fallback' ) {
			$label.text( 'Release Fallback Page' );
		} else if ( mode === 'custom_url' ) {
			const customUrl = String(
				$( '#mds_release_routing_url' ).val() || ''
			).trim();
			$label.text(
				customUrl
					? 'Custom URL (' + customUrl + ')'
					: 'Custom URL (enter a valid URL above)'
			);
		} else if ( mode === 'buy_now' ) {
			const buyNow = getPrimaryBuyNowUrl();
			$label.text(
				buyNow
					? 'Primary Buy Now URL (' + buyNow + ')'
					: 'Release Fallback Page (no Buy Now URL configured)'
			);
		} else if ( mode === 'artist_website' ) {
			$label.text(
				artistHome
					? 'Artist Website (' + artistHome + ')'
					: 'Release Fallback Page (Artist has no website configured)'
			);
		} else if ( mode === 'inherit' ) {
			$label.text(
				$status.data( 'initial-label' ) || 'Inherit Artist Policy'
			);
		} else {
			$label.text( $select.find( 'option:selected' ).text() );
		}
	}

	$( '#mds_release_routing_mode' ).on( 'change', updateRoutingPreview );
	$( '#mds_release_routing_url' ).on( 'input change', updateRoutingPreview );
} );
