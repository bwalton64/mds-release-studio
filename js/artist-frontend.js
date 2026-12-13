( function () {
	'use strict';

	document.querySelectorAll( '[data-mds-artist-bio]' ).forEach( ( bio ) => {
		const toggle = bio.parentElement.querySelector(
			'[data-mds-artist-bio-toggle]'
		);
		if ( ! toggle || bio.scrollHeight <= 260 ) {
			return;
		}
		bio.classList.add( 'is-collapsed' );
		toggle.hidden = false;
		toggle.addEventListener( 'click', () => {
			const expanded = 'true' === toggle.getAttribute( 'aria-expanded' );
			toggle.setAttribute( 'aria-expanded', expanded ? 'false' : 'true' );
			toggle.textContent = expanded
				? toggle.dataset.more
				: toggle.dataset.less;
			bio.classList.toggle( 'is-collapsed', expanded );
		} );
	} );

	document
		.querySelectorAll( '[data-mds-artist-share]' )
		.forEach( ( button ) => {
			button.addEventListener( 'click', async () => {
				const data = {
					title: document.title,
					text: document.title,
					url: window.location.href,
				};
				try {
					if ( window.navigator.share ) {
						await window.navigator.share( data );
					} else if ( window.navigator.clipboard ) {
						await window.navigator.clipboard.writeText( data.url );
						button.textContent = button.dataset.copied;
						window.setTimeout( () => {
							button.textContent = button.dataset.label;
						}, 2000 );
					}
				} catch ( error ) {
					// User-cancelled share actions require no fallback.
				}
			} );
		} );
} )();
