/* eslint-disable no-nested-ternary */
/**
 * Canonical MDS admin transport.
 *
 * @param {Object} wp WordPress globals.
 */
( function ( wp ) {
	'use strict';

	if ( ! wp || 'function' !== typeof wp.apiFetch ) {
		return;
	}

	const descriptors = new Map();
	const resourceOwners = new Map();
	const responseCache = new Map();
	const inFlight = new Map();
	const latestRequests = new Map();
	const DEFAULT_TIMEOUT = 30000;

	const canonicalize = ( value ) => {
		const raw = String( value || '' );
		const question = raw.indexOf( '?' );
		if ( -1 === question ) {
			return raw;
		}
		const base = raw.slice( 0, question );
		const query = new URLSearchParams( raw.slice( question + 1 ) );
		query.delete( '_locale' );
		query.delete( '_' );
		query.sort();
		const normalized = query.toString();
		return normalized ? base + '?' + normalized : base;
	};

	const routeKey = ( path ) => {
		const value = canonicalize( path );
		const matches = Array.from( descriptors.keys() )
			.filter(
				( pattern ) => pattern === value || value.startsWith( pattern )
			)
			.sort( ( a, b ) => b.length - a.length );
		return matches[ 0 ] || '';
	};

	const asError = ( error, code, message ) => {
		const normalized =
			error && typeof error === 'object' ? error : new Error( message );
		normalized.code = code;
		normalized.message = message;
		return normalized;
	};

	const mergeAbortSignal = ( controller, externalSignal ) => {
		if ( ! externalSignal ) {
			return;
		}
		if ( externalSignal.aborted ) {
			controller.abort();
			return;
		}
		externalSignal.addEventListener( 'abort', () => controller.abort(), {
			once: true,
		} );
	};

	const resolveDescriptor = ( options ) => {
		const path = String( options.path || options.url || '' );
		const method = String( options.method || 'GET' ).toUpperCase();
		const key = routeKey( path );
		const descriptor = Object.assign(
			{
				key,
				path,
				method,
				timeout: DEFAULT_TIMEOUT,
				dedupe: 'GET' === method,
				cacheTtl: 0,
				tags: [],
				resource: '',
				latestWins: false,
			},
			key ? descriptors.get( key ) : {},
			options.mdsTransport || {}
		);
		if (
			'GET' !== descriptor.method &&
			! descriptor.invalidate &&
			descriptor.tags.length
		) {
			descriptor.invalidate = descriptor.tags;
		}
		return descriptor;
	};

	const invalidate = ( tags ) => {
		const selectors = Array.isArray( tags ) ? tags : [ tags ];
		const selected = selectors.map( String ).filter( Boolean );
		Array.from( resourceOwners.entries() ).forEach( ( entry ) => {
			const key = entry[ 0 ];
			const owned = entry[ 1 ];
			if (
				! selected.length ||
				selected.some( ( tag ) => owned.includes( tag ) )
			) {
				responseCache.delete( key );
			}
		} );
		if (
			window &&
			'function' === typeof window.dispatchEvent &&
			'function' === typeof window.CustomEvent
		) {
			window.dispatchEvent(
				new window.CustomEvent( 'mds:transport-invalidated', {
					detail: { tags: selected },
				} )
			);
		}
	};

	const register = ( path, options ) => {
		descriptors.set( canonicalize( path ), Object.assign( {}, options ) );
		return path;
	};

	const run = ( options, next ) => {
		const descriptor = resolveDescriptor( options );
		const canonical = canonicalize( descriptor.path );
		const cacheKey =
			descriptor.method +
			' ' +
			canonical +
			' ' +
			String( options.data ? JSON.stringify( options.data ) : '' );
		const requestOptions = Object.assign( {}, options );
		delete requestOptions.mdsTransport;

		if (
			'GET' === descriptor.method &&
			descriptor.cacheTtl > 0 &&
			! descriptor.forceRefresh
		) {
			const cached = responseCache.get( cacheKey );
			if ( cached && cached.expiresAt > Date.now() ) {
				return Promise.resolve( cached.value );
			}
		}

		if (
			descriptor.dedupe &&
			! requestOptions.signal &&
			inFlight.has( cacheKey )
		) {
			return inFlight.get( cacheKey );
		}

		const controller = new AbortController();
		mergeAbortSignal( controller, requestOptions.signal );
		requestOptions.signal = controller.signal;
		const timeoutMs = Number( descriptor.timeout );
		let deadlineExpired = false;
		const timer =
			timeoutMs > 0
				? window.setTimeout( () => {
						deadlineExpired = true;
						controller.abort();
				  }, timeoutMs )
				: 0;
		const latestKey =
			descriptor.latestWins &&
			'GET' === descriptor.method &&
			descriptor.resource
				? descriptor.resource + ' ' + canonical.split( '?' )[ 0 ]
				: '';
		const sequence = ( latestRequests.get( latestKey ) || 0 ) + 1;
		if ( latestKey ) {
			latestRequests.set( latestKey, sequence );
		}

		const pending = next( requestOptions )
			.then( ( value ) => {
				if (
					latestKey &&
					latestRequests.get( latestKey ) !== sequence
				) {
					throw asError(
						new Error( 'Superseded response.' ),
						'mds_request_superseded',
						'This request was superseded by newer UI state.'
					);
				}
				if ( 'GET' === descriptor.method && descriptor.cacheTtl > 0 ) {
					responseCache.set( cacheKey, {
						value,
						expiresAt: Date.now() + descriptor.cacheTtl,
					} );
					resourceOwners.set( cacheKey, descriptor.tags.slice() );
				}
				if ( 'GET' !== descriptor.method && descriptor.invalidate ) {
					invalidate( descriptor.invalidate );
				}
				return value;
			} )
			.catch( ( error ) => {
				if ( controller.signal.aborted ) {
					throw asError(
						error,
						deadlineExpired
							? 'mds_request_timeout'
							: 'mds_request_aborted',
						deadlineExpired
							? 'The request exceeded its deadline.'
							: 'The request was cancelled.'
					);
				}
				throw error;
			} )
			.finally( () => {
				if ( timer ) {
					window.clearTimeout( timer );
				}
				if ( inFlight.get( cacheKey ) === pending ) {
					inFlight.delete( cacheKey );
				}
			} );

		if ( descriptor.dedupe ) {
			inFlight.set( cacheKey, pending );
		}
		return pending;
	};

	const request = ( options ) => wp.apiFetch( options );

	const external = ( url, options ) => {
		const controller = new AbortController();
		mergeAbortSignal( controller, options && options.signal );
		const timeout = Number(
			( options && options.timeout ) || DEFAULT_TIMEOUT
		);
		let deadlineExpired = false;
		const timer =
			timeout > 0
				? window.setTimeout( () => {
						deadlineExpired = true;
						controller.abort();
				  }, timeout )
				: 0;
		return window
			.fetch(
				url,
				Object.assign( {}, options, { signal: controller.signal } )
			)
			.then( ( response ) => {
				if ( ! response.ok ) {
					throw asError(
						new Error( 'External request failed.' ),
						'mds_external_request_failed',
						'The external request failed with HTTP ' +
							response.status +
							'.'
					);
				}
				return response;
			} )
			.catch( ( error ) => {
				if ( controller.signal.aborted ) {
					throw asError(
						error,
						deadlineExpired
							? 'mds_request_timeout'
							: 'mds_request_aborted',
						deadlineExpired
							? 'The request exceeded its deadline.'
							: 'The request was cancelled.'
					);
				}
				throw error;
			} )
			.finally( () => {
				if ( timer ) {
					window.clearTimeout( timer );
				}
			} );
	};

	wp.apiFetch.use( ( options, next ) => {
		const raw = String(
			( options && ( options.path || options.url ) ) || ''
		);
		if ( -1 === raw.indexOf( '/mds-' ) && -1 === raw.indexOf( '/mds/' ) ) {
			return next( options );
		}
		if ( options && false === options.parse ) {
			return next( options );
		}
		return run( options, next );
	} );

	window.MdsAdminTransport = Object.freeze( {
		version: '1.0.0',
		register,
		request,
		external,
		invalidate,
		clear: () => {
			responseCache.clear();
			resourceOwners.clear();
			inFlight.clear();
			latestRequests.clear();
		},
		canonicalize,
		getCached: ( path ) => {
			const method = 'GET ';
			const keyPrefix = method + canonicalize( path );
			const entry = Array.from( responseCache.entries() )
				.filter( ( item ) => item[ 0 ].startsWith( keyPrefix + ' ' ) )
				.map( ( item ) => item[ 1 ] )
				.find( ( item ) => item.expiresAt > Date.now() );
			return entry ? entry.value : null;
		},
		getDescriptor: ( path ) =>
			Object.assign( {}, descriptors.get( routeKey( path ) ) ),
	} );
} )( window.wp );
