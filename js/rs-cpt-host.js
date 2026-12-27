/**
 * Ensures the Readiness Checklist stays at the end of the CPT preamble row
 * and registers core Release, Artist, and Label checklist goals for the
 * guided Readiness Drawer.
 */
( function ( wp ) {
	'use strict';

	const __ = wp && wp.i18n && wp.i18n.__ ? wp.i18n.__ : ( text ) => text;

	function placeReadinessInPreamble() {
		const strip = document.getElementById( 'mds-editor-readiness-strip' );
		const wrap = document.querySelector( '#wpbody-content > .wrap' );
		if ( ! strip || ! wrap ) {
			return;
		}
		const preamble = wrap.querySelector(
			'.mds-ui-post-type-preamble-actions'
		);
		const addNew = wrap.querySelector( '.page-title-action' );
		const anchor = preamble || addNew;
		if ( anchor ) {
			strip.classList.add( 'is-on-title-row' );
			anchor.insertAdjacentElement( 'afterend', strip );
		}
	}

	function readEditorContent() {
		if ( window.tinymce && window.tinymce.get( 'content' ) ) {
			return String( window.tinymce.get( 'content' ).getContent( { format: 'text' } ) || '' ).trim();
		}
		const ta = document.getElementById( 'content' );
		return ta ? String( ta.value || '' ).replace( /<[^>]*>/g, '' ).trim() : '';
	}

	function hasFeaturedImage() {
		const thumb = document.getElementById( '_thumbnail_id' );
		return Boolean( thumb && parseInt( thumb.value, 10 ) > 0 );
	}

	function hasTitle() {
		const titleEl = document.getElementById( 'title' );
		return Boolean( titleEl && String( titleEl.value || '' ).trim() );
	}

	function focusElement( id, closeDrawer ) {
		if ( typeof closeDrawer === 'function' ) {
			closeDrawer();
		}
		window.setTimeout( () => {
			const el = document.getElementById( id );
			if ( el ) {
				if ( typeof el.scrollIntoView === 'function' ) {
					el.scrollIntoView( { behavior: 'smooth', block: 'center' } );
				}
				if ( typeof el.focus === 'function' ) {
					el.focus();
				}
			}
		}, 60 );
	}

	function registerCoreChecklists() {
		const registry =
			( window.MdsAdminUi && window.MdsAdminUi.ExtensionRegistry ) ||
			window.MdsExtensionRegistry;
		if (
			! registry ||
			typeof registry.registerChecklistProvider !== 'function'
		) {
			return;
		}

		registry.registerChecklistProvider( 'release-studio', {
			id: 'rs-core-release-goals',
			owner: 'release-studio',
			postTypes: [ 'release' ],
			order: 10,
			getGoals: ( { selectTab, closeDrawer } ) => {
				const upcInput = document.querySelector( 'input[name="upc_ean"]' );
				const artistInput = document.querySelector( 'input[name="artist_id"]' );
				const tracklistInput = document.querySelector( 'input[name="mds_rs_tracklist_json"]' );
				const streamInputs = Array.from( document.querySelectorAll( 'input[name="mds_streaming_url[]"]' ) );
				const buyInputs = Array.from( document.querySelectorAll( 'input[name="mds_buy_now_url[]"]' ) );
				let trackCount = 0;
				if ( tracklistInput && tracklistInput.value ) {
					try {
						const parsed = JSON.parse( tracklistInput.value );
						if ( Array.isArray( parsed ) ) {
							trackCount = parsed.filter( ( row ) => row && String( row.title || '' ).trim() ).length;
						}
					} catch ( e ) {
						trackCount = 0;
					}
				}
				return [
					{
						id: 'rs-release-title',
						label: __( 'Add a release title', 'mds-release-studio' ),
						hint: __( 'The album, EP, or single title shown on streaming platforms and fan pages.', 'mds-release-studio' ),
						done: hasTitle(),
						required: true,
						actionLabel: __( 'Edit Title', 'mds-release-studio' ),
						onAction: () => focusElement( 'title', closeDrawer ),
					},
					{
						id: 'rs-release-artwork',
						label: __( 'Upload cover artwork', 'mds-release-studio' ),
						hint: __( 'Square cover art is required by streaming platforms and your release page.', 'mds-release-studio' ),
						done: hasFeaturedImage(),
						required: true,
						actionLabel: __( 'Set Artwork', 'mds-release-studio' ),
						onAction: () => focusElement( 'postimagediv', closeDrawer ),
					},
					{
						id: 'rs-release-upc',
						label: __( 'Enter barcode (UPC / EAN)', 'mds-release-studio' ),
						hint: __( 'Uniquely identifies your release across stores, charts, and music databases.', 'mds-release-studio' ),
						done: Boolean( upcInput && String( upcInput.value || '' ).trim() ),
						required: true,
						actionLabel: __( 'Open Info', 'mds-release-studio' ),
						onAction: () => selectTab( 'info' ),
					},
					{
						id: 'rs-release-artist',
						label: __( 'Link a Primary Artist', 'mds-release-studio' ),
						hint: __( 'Connects this release to its Artist profile and discography.', 'mds-release-studio' ),
						done: Boolean( artistInput && String( artistInput.value || '' ).trim() ),
						required: true,
						actionLabel: __( 'Open Info', 'mds-release-studio' ),
						onAction: () => selectTab( 'info' ),
					},
					{
						id: 'rs-release-tracklist',
						label: __( 'Add your tracklist', 'mds-release-studio' ),
						hint: __( 'Lists every track, duration, and ISRC for fans and catalog feeds.', 'mds-release-studio' ),
						done: trackCount > 0,
						required: true,
						actionLabel: __( 'Open Tracklist', 'mds-release-studio' ),
						onAction: () => selectTab( 'tracklist' ),
					},
					{
						id: 'rs-release-about',
						label: __( 'Write an About description', 'mds-release-studio' ),
						hint: __( 'Gives press, fans, and search engines context about this release.', 'mds-release-studio' ),
						done: readEditorContent().length > 0,
						required: false,
						actionLabel: __( 'Open Info', 'mds-release-studio' ),
						onAction: () => selectTab( 'info' ),
					},
					{
						id: 'rs-release-streaming',
						label: __( 'Add streaming platform links', 'mds-release-studio' ),
						hint: __( 'Lets fans listen on Spotify, Apple Music, YouTube, and other DSPs.', 'mds-release-studio' ),
						done: streamInputs.some( ( el ) => String( el.value || '' ).trim().length > 0 ),
						required: false,
						actionLabel: __( 'Open Streaming', 'mds-release-studio' ),
						onAction: () => selectTab( 'streaming' ),
					},
					{
						id: 'rs-release-store-links',
						label: __( 'Add Store / Buy Now links', 'mds-release-studio' ),
						hint: __( 'Gives fans a direct way to buy your music or merch.', 'mds-release-studio' ),
						done: buyInputs.some( ( el ) => String( el.value || '' ).trim().length > 0 ),
						required: false,
						actionLabel: __( 'Open Store Links', 'mds-release-studio' ),
						onAction: () => selectTab( 'commerce' ),
					},
				];
			},
		} );

		registry.registerChecklistProvider( 'release-studio', {
			id: 'rs-core-artist-goals',
			owner: 'release-studio',
			postTypes: [ 'artist' ],
			order: 10,
			getGoals: ( { selectTab, closeDrawer } ) => {
				const homepage = document.querySelector( 'input[name="artist_homepage_url"]' );
				const booking = document.querySelector( 'input[name="artist_booking_email"]' );
				return [
					{
						id: 'rs-artist-title',
						label: __( 'Add artist name', 'mds-release-studio' ),
						hint: __( 'Your canonical Artist name shown across releases and fan pages.', 'mds-release-studio' ),
						done: hasTitle(),
						required: true,
						actionLabel: __( 'Edit Name', 'mds-release-studio' ),
						onAction: () => focusElement( 'title', closeDrawer ),
					},
					{
						id: 'rs-artist-photo',
						label: __( 'Upload artist portrait', 'mds-release-studio' ),
						hint: __( 'Square artist photo used on profiles, press kits, and release pages.', 'mds-release-studio' ),
						done: hasFeaturedImage(),
						required: true,
						actionLabel: __( 'Set Photo', 'mds-release-studio' ),
						onAction: () => focusElement( 'postimagediv', closeDrawer ),
					},
					{
						id: 'rs-artist-bio',
						label: __( 'Write artist biography', 'mds-release-studio' ),
						hint: __( 'Introduces the artist to fans, venues, and press.', 'mds-release-studio' ),
						done: readEditorContent().length > 0,
						required: true,
						actionLabel: __( 'Open Info', 'mds-release-studio' ),
						onAction: () => selectTab( 'info' ),
					},
					{
						id: 'rs-artist-website',
						label: __( 'Add official website URL', 'mds-release-studio' ),
						hint: __( 'Links fans directly to your primary website.', 'mds-release-studio' ),
						done: Boolean( homepage && String( homepage.value || '' ).trim() ),
						required: false,
						actionLabel: __( 'Open Info', 'mds-release-studio' ),
						onAction: () => selectTab( 'info' ),
					},
					{
						id: 'rs-artist-booking',
						label: __( 'Add booking / press email', 'mds-release-studio' ),
						hint: __( 'Makes it easy for promoters, press, and sync supervisors to contact you.', 'mds-release-studio' ),
						done: Boolean( booking && String( booking.value || '' ).trim() ),
						required: false,
						actionLabel: __( 'Open Info', 'mds-release-studio' ),
						onAction: () => selectTab( 'info' ),
					},
				];
			},
		} );

		registry.registerChecklistProvider( 'release-studio', {
			id: 'rs-core-label-goals',
			owner: 'release-studio',
			postTypes: [ 'label' ],
			order: 10,
			getGoals: ( { selectTab, closeDrawer } ) => [
				{
					id: 'rs-label-title',
					label: __( 'Add label name', 'mds-release-studio' ),
					hint: __( 'The record label or imprint name attached to releases.', 'mds-release-studio' ),
					done: hasTitle(),
					required: true,
					actionLabel: __( 'Edit Name', 'mds-release-studio' ),
					onAction: () => focusElement( 'title', closeDrawer ),
				},
				{
					id: 'rs-label-artwork',
					label: __( 'Upload label logo / artwork', 'mds-release-studio' ),
					hint: __( 'Displayed on label pages and press materials.', 'mds-release-studio' ),
					done: hasFeaturedImage(),
					required: true,
					actionLabel: __( 'Set Artwork', 'mds-release-studio' ),
					onAction: () => focusElement( 'postimagediv', closeDrawer ),
				},
				{
					id: 'rs-label-bio',
					label: __( 'Write label biography', 'mds-release-studio' ),
					hint: __( 'Describes the label’s roster, genres, and history.', 'mds-release-studio' ),
					done: readEditorContent().length > 0,
					required: false,
					actionLabel: __( 'Open Info', 'mds-release-studio' ),
					onAction: () => selectTab( 'info' ),
				},
			],
		} );
	}

	function boot() {
		placeReadinessInPreamble();
		registerCoreChecklists();
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', boot );
	} else {
		boot();
	}
} )( window.wp );
