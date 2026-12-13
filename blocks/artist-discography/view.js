( function () {
	'use strict';

	document.querySelectorAll( '[data-mds-discography]' ).forEach( ( root ) => {
		const buttons = root.querySelectorAll( '[data-view]' );
		const views = root.querySelectorAll( '[data-mds-discography-view]' );
		const storageKey = 'mds-discography-view';

		const setView = ( view, persist ) => {
			views.forEach( ( panel ) => {
				panel.hidden = panel.dataset.mdsDiscographyView !== view;
			} );
			buttons.forEach( ( button ) => {
				button.setAttribute(
					'aria-pressed',
					button.dataset.view === view ? 'true' : 'false'
				);
			} );
			if ( persist ) {
				try {
					window.localStorage.setItem( storageKey, view );
				} catch ( error ) {
					// Storage is optional; the current view remains usable.
				}
			}
		};

		buttons.forEach( ( button ) => {
			button.addEventListener( 'click', () =>
				setView( button.dataset.view, true )
			);
		} );

		let stored = '';
		try {
			stored = window.localStorage.getItem( storageKey ) || '';
		} catch ( error ) {
			stored = '';
		}
		setView(
			[ 'cards', 'list' ].includes( stored )
				? stored
				: root.dataset.defaultView,
			false
		);
	} );
} )();
