( function () {
	'use strict';
	document.addEventListener( 'click', function ( event ) {
		const button = event.target.closest( '.mds-frontstage-player__load' );
		if ( ! button ) {
			return;
		}
		const player = button.closest( '.mds-frontstage-player' );
		const url = player && player.getAttribute( 'data-rest-url' );
		if ( ! url ) {
			return;
		}
		button.disabled = true;
		fetch( url, { credentials: 'same-origin' } )
			.then( function ( response ) {
				return response.json();
			} )
			.then( function ( manifest ) {
				const track =
					manifest && manifest.tracks && manifest.tracks[ 0 ];
				const source =
					manifest &&
					( manifest.preview_url ||
						( track && ( track.streamUrl || track.preview_url ) ) );
				if ( ! source ) {
					button.textContent = 'Audio preview unavailable.';
					return;
				}
				const audio = document.createElement( 'audio' );
				audio.className = 'mds-frontstage-player__audio';
				audio.controls = true;
				audio.preload = 'metadata';
				audio.src = source;
				button.replaceWith( audio );
				audio.play().catch( function () {} );
			} )
			.catch( function () {
				button.disabled = false;
			} );
	} );
} )();
