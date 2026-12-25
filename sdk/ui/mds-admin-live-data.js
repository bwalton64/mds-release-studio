/**
 * Shared live-resource and bounded job-status coordinator for MDS admin pages.
 *
 * @param {Object} wp WordPress globals.
 */
( function ( wp ) {
	'use strict';

	if ( ! wp || 'function' !== typeof wp.apiFetch ) {
		return;
	}

	const resources = new Map();
	const DEFAULT_INTERVAL = 60000;
	const DEFAULT_MAX_INTERVAL = 300000;
	const DEFAULT_RETRY_INTERVAL = 5000;

	const number = ( value, fallback ) => {
		const parsed = Number( value );
		return Number.isFinite( parsed ) ? parsed : fallback;
	};

	const canRun = ( state ) =>
		state.subscribers.size > 0 &&
		false !== state.config.enabled &&
		( ! state.config.visibleOnly || ! document.hidden ) &&
		( ! state.config.onlineOnly || navigator.onLine !== false ) &&
		( 'function' !== typeof state.config.shouldRun ||
			false !== state.config.shouldRun() );

	const request = ( config, force ) => {
		if ( 'function' === typeof config.fetch ) {
			return Promise.resolve( config.fetch( { force } ) );
		}
		const path = 'function' === typeof config.path ? config.path() : config.path;
		if ( ! path ) {
			return Promise.reject(
				new Error( 'A live resource requires a path or fetch callback.' )
			);
		}
		const options = { path };
		if ( force ) {
			options.mdsTransport = { forceRefresh: true };
		}
		if (
			window.MdsAdminTransport &&
			'function' === typeof window.MdsAdminTransport.request
		) {
			return window.MdsAdminTransport.request( options );
		}
		return wp.apiFetch( options );
	};

	const notifyData = ( state, data, changed ) => {
		state.subscribers.forEach( ( subscriber ) => {
			if ( changed || false !== subscriber.notifyUnchanged ) {
				try {
					subscriber.onData( data, {
						changed,
						revision: state.revision,
						fetchedAt: state.fetchedAt,
					} );
				} catch ( error ) {
					/* Subscriber errors must not stop the shared resource. */
				}
			}
		} );
	};

	const notifyError = ( state, error ) => {
		state.subscribers.forEach( ( subscriber ) => {
			if ( 'function' === typeof subscriber.onError ) {
				try {
					subscriber.onError( error );
				} catch ( ignored ) {
					/* Subscriber errors must not stop the shared resource. */
				}
			}
		} );
	};

	const clearTimer = ( state ) => {
		if ( state.timer ) {
			window.clearTimeout( state.timer );
			state.timer = 0;
		}
	};

	const scheduleState = ( state, delay ) => {
		clearTimer( state );
		if ( ! canRun( state ) ) {
			return;
		}
		const parsed = number( delay, state.config.intervalMs );
		state.timer = window.setTimeout(
			() => refreshState( state, false ),
			Math.max( 250, parsed )
		);
	};

	const getSuccessDelay = ( state, data ) => {
		if ( 'function' === typeof state.config.getNextDelay ) {
			const custom = number(
				state.config.getNextDelay( data, state ),
				Math.max( 1, state.config.intervalMs )
			);
			if ( custom > 0 ) {
				return custom;
			}
		}
		return Math.max( 1, state.config.intervalMs );
	};

	const refreshState = ( state, force ) => {
		if ( state.promise ) {
			return state.promise;
		}
		if ( ! canRun( state ) ) {
			return Promise.resolve( state.data );
		}
		clearTimer( state );
		state.promise = request( state.config, force )
			.then( ( data ) => {
				const previousRevision = state.revision;
				state.data = data;
				state.fetchedAt = Date.now();
				state.errorCount = 0;
				state.lastError = null;
				state.revision =
					'function' === typeof state.config.getRevision
						? state.config.getRevision( data )
						: state.config.revision
						? data && data[ state.config.revision ]
						: state.fetchedAt;
				notifyData(
					state,
					data,
					previousRevision !== state.revision
				);
				scheduleState( state, getSuccessDelay( state, data ) );
				return data;
			} )
			.catch( ( error ) => {
				state.errorCount += 1;
				state.lastError = error;
				notifyError( state, error );
				const retry = Math.min(
					Math.max(
						state.config.retryIntervalMs,
						DEFAULT_RETRY_INTERVAL
					) *
						Math.pow( 2, Math.max( 0, state.errorCount - 1 ) ),
					state.config.maxIntervalMs
				);
				scheduleState( state, retry );
				return state.data;
			} )
			.finally( () => {
				state.promise = null;
			} );
		return state.promise;
	};

	const normalizeConfig = ( config ) => {
		const normalized = Object.assign(
			{
				intervalMs: DEFAULT_INTERVAL,
				maxIntervalMs: DEFAULT_MAX_INTERVAL,
				retryIntervalMs: DEFAULT_RETRY_INTERVAL,
				visibleOnly: true,
				onlineOnly: true,
				refreshOnVisible: true,
				immediate: true,
				enabled: true,
				notifyUnchanged: false,
			},
			config || {}
		);
		normalized.intervalMs = Math.max(
			1000,
			number( normalized.intervalMs, DEFAULT_INTERVAL )
		);
		normalized.maxIntervalMs = Math.max(
			normalized.intervalMs,
			number( normalized.maxIntervalMs, DEFAULT_MAX_INTERVAL )
		);
		normalized.retryIntervalMs = Math.max(
			250,
			number( normalized.retryIntervalMs, DEFAULT_RETRY_INTERVAL )
		);
		return normalized;
	};

	const getResource = ( id ) => {
		const state = resources.get( String( id ) );
		return state || null;
	};

	const subscribe = ( id, config, listener ) => {
		const key = String( id || '' );
		if ( ! key ) {
			throw new Error( 'A live resource id is required.' );
		}
		let state = resources.get( key );
		const normalized = normalizeConfig( config );
		if ( ! state ) {
			state = {
				id: key,
				config: normalized,
				subscribers: new Set(),
				data: null,
				revision: null,
				fetchedAt: 0,
				errorCount: 0,
				lastError: null,
				timer: 0,
				promise: null,
			};
			resources.set( key, state );
		} else {
			state.config = normalized;
		}

		const subscriber = {
			onData:
				'function' === typeof listener
					? listener
					: ( listener && listener.onData ) || function () {},
			onError: listener && listener.onError,
			notifyUnchanged:
				listener && 'boolean' === typeof listener.notifyUnchanged
					? listener.notifyUnchanged
					: true === normalized.notifyUnchanged,
		};
		state.subscribers.add( subscriber );

		if ( null !== state.data ) {
			subscriber.onData( state.data, {
				changed: false,
				revision: state.revision,
				fetchedAt: state.fetchedAt,
			} );
		}
		if ( canRun( state ) ) {
			if (
				normalized.immediate &&
				! state.promise &&
				null === state.data
			) {
				refreshState( state, false );
			} else {
				scheduleState( state, normalized.intervalMs );
			}
		}

		return {
			refresh: ( force ) => refreshState( state, true === force ),
			getState: () => ( {
				data: state.data,
				revision: state.revision,
				fetchedAt: state.fetchedAt,
				lastError: state.lastError,
			} ),
			unsubscribe: () => {
				state.subscribers.delete( subscriber );
				if ( 0 === state.subscribers.size ) {
					clearTimer( state );
				}
			},
		};
	};

	const waitFor = ( options ) => {
		const config = Object.assign(
			{
				intervalMs: 3000,
				maxIntervalMs: 15000,
				maxAttempts: 20,
				onUpdate: null,
			},
			options || {}
		);
		let cancelled = false;
		let timer = 0;
		let attempts = 0;
		let resolveResult;
		let rejectResult;

		const promise = new Promise( ( resolve, reject ) => {
			resolveResult = resolve;
			rejectResult = reject;
		} );
		const stop = ( result ) => {
			cancelled = true;
			window.clearTimeout( timer );
			resolveResult( result );
		};
		const poll = () => {
			if ( cancelled ) {
				return;
			}
			attempts += 1;
			Promise.resolve(
				request(
					{
						path: config.path,
						fetch: config.fetch,
					},
					false
				)
			)
				.then( ( data ) => {
					if ( cancelled ) {
						return;
					}
					if ( 'function' === typeof config.onUpdate ) {
						config.onUpdate( data, attempts );
					}
					if (
						'function' === typeof config.isComplete &&
						config.isComplete( data, attempts )
					) {
						stop( data );
						return;
					}
					if ( attempts >= config.maxAttempts ) {
						stop( data );
						return;
					}
					const delay = Math.min(
						config.intervalMs *
							Math.pow(
								'number' === typeof config.backoff
									? config.backoff
									: 1,
								Math.max( 0, attempts - 1 )
							),
						config.maxIntervalMs
					);
					timer = window.setTimeout( poll, Math.max( 250, delay ) );
				} )
				.catch( ( error ) => {
					if ( cancelled ) {
						return;
					}
					if ( attempts >= config.maxAttempts ) {
						rejectResult( error );
						return;
					}
					const delay = Math.min(
						config.intervalMs *
							Math.pow(
								'number' === typeof config.backoff
									? config.backoff
									: 1,
								Math.max( 0, attempts - 1 )
							),
						config.maxIntervalMs
					);
					timer = window.setTimeout(
						poll,
						Math.max( 250, delay )
					);
				} );
		};
		timer = window.setTimeout( poll, Math.max( 0, config.initialDelayMs || 0 ) );

		return {
			promise,
			cancel: () => {
				cancelled = true;
				window.clearTimeout( timer );
			},
			getAttempts: () => attempts,
		};
	};

	const resume = () => {
		resources.forEach( ( state ) => {
			if ( state.subscribers.size === 0 ) {
				return;
			}
			if ( state.config.refreshOnVisible ) {
				refreshState( state, false );
			} else {
				scheduleState( state, state.config.intervalMs );
			}
		} );
	};

	if ( document && 'function' === typeof document.addEventListener ) {
		document.addEventListener( 'visibilitychange', () => {
			if ( ! document.hidden ) {
				resume();
			}
		} );
	}
	if ( window && 'function' === typeof window.addEventListener ) {
		window.addEventListener( 'online', resume );
		window.addEventListener( 'mds:transport-invalidated', ( event ) => {
			const tags = Array.isArray(
				event && event.detail && event.detail.tags
			)
				? event.detail.tags.map( String )
				: [];
			if ( 0 === tags.length ) {
				return;
			}
			resources.forEach( ( state ) => {
				const owned = Array.isArray( state.config.tags )
					? state.config.tags.map( String )
					: [];
				if ( owned.some( ( tag ) => tags.includes( tag ) ) ) {
					refreshState( state, true );
				}
			} );
		} );
	}

	window.MdsAdminLiveData = Object.freeze( {
		version: '1.0.0',
		subscribe,
		waitFor,
		refresh: ( id, force ) => {
			const state = getResource( id );
			return state
				? refreshState( state, true === force )
				: Promise.resolve( null );
		},
		clear: () => {
			resources.forEach( ( state ) => clearTimer( state ) );
			resources.clear();
		},
		getState: ( id ) => {
			const state = getResource( id );
			return state
				? {
						data: state.data,
						revision: state.revision,
						fetchedAt: state.fetchedAt,
						lastError: state.lastError,
				  }
				: null;
		},
	} );
} )( window.wp );
