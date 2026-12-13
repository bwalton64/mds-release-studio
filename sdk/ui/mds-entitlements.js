/**
 * MDS Shared UI Capability Store (`mds/entitlements`).
 *
 * 100% WordPress.org-pristine client-side state store (zero licensing calls or
 * external URLs). Hydrated by plugins from server-resolved capabilities so all
 * SPAs, Studio Modals, Dashboards, and Add-On widgets reactively read one SSOT
 * feature map (`@wordpress/data` store + `window.MdsEntitlements` helper).
 *
 * @param {Object} wp
 * @package
 * @copyright 2026 Musty Dungeon Studios (Walton International Business Group LLC)
 * @license   GPL-3.0-or-later
 * @since     2.6.0
 */
( function ( wp ) {
	'use strict';

	const STORE_NAME = 'mds/entitlements';
	const DEFAULT_STATE = {
		status: {
			active: false,
			tier: 'free',
			access_level: 'free',
			tier_name: 'Free',
			health: null,
		},
		plugins: {},
	};

	const listeners = new Set();
	let localState = {
		status: Object.assign( {}, DEFAULT_STATE.status ),
		plugins: {},
	};

	function cleanKey( raw ) {
		return String( raw || '' )
			.trim()
			.toLowerCase()
			.replace( /[^a-z0-9_-]/g, '' );
	}

	function normalizeFeatureMap( raw ) {
		const out = {};
		if ( ! raw || typeof raw !== 'object' ) {
			return out;
		}
		Object.keys( raw ).forEach( function ( k ) {
			const ck = cleanKey( k );
			if ( ! ck ) {
				return;
			}
			const val = raw[ k ];
			if (
				val &&
				typeof val === 'object' &&
				Object.prototype.hasOwnProperty.call( val, 'enabled' )
			) {
				out[ ck ] = {
					tier: cleanKey( val.tier || 'pro' ) || 'pro',
					enabled: Boolean( val.enabled ),
				};
			} else if ( typeof val === 'boolean' ) {
				out[ ck ] = {
					tier: val ? 'free' : 'pro',
					enabled: val,
				};
			}
		} );
		return out;
	}

	function reducer( state, action ) {
		const cur = state || DEFAULT_STATE;
		if ( ! action || ! action.type ) {
			return cur;
		}
		if ( action.type === 'HYDRATE_PLUGIN' ) {
			const slug =
				cleanKey( action.pluginSlug || 'default' ) || 'default';
			const nextPlugins = Object.assign( {}, cur.plugins );
			nextPlugins[ slug ] = Object.assign(
				{},
				cur.plugins[ slug ] || {},
				normalizeFeatureMap( action.features )
			);
			const nextStatus =
				action.status && typeof action.status === 'object'
					? Object.assign( {}, cur.status, action.status )
					: cur.status;
			return {
				status: nextStatus,
				plugins: nextPlugins,
			};
		}
		if ( action.type === 'HYDRATE_ALL' ) {
			const nextPlugins = Object.assign( {}, cur.plugins );
			if ( action.matrix && typeof action.matrix === 'object' ) {
				Object.keys( action.matrix ).forEach( function ( pslug ) {
					const cp = cleanKey( pslug );
					if (
						cp &&
						action.matrix[ pslug ] &&
						typeof action.matrix[ pslug ] === 'object'
					) {
						nextPlugins[ cp ] = normalizeFeatureMap(
							action.matrix[ pslug ]
						);
					}
				} );
			}
			const nextStatus =
				action.status && typeof action.status === 'object'
					? Object.assign( {}, cur.status, action.status )
					: cur.status;
			return {
				status: nextStatus,
				plugins: nextPlugins,
			};
		}
		return cur;
	}

	function resolveEntry( state, pluginSlug, featureKey ) {
		const f = cleanKey( featureKey );
		if ( ! f ) {
			return null;
		}
		const p = cleanKey( pluginSlug );
		const plugins = ( state && state.plugins ) || {};
		if ( p && plugins[ p ] && plugins[ p ][ f ] ) {
			return plugins[ p ][ f ];
		}
		const slugs = Object.keys( plugins );
		for ( let i = 0; i < slugs.length; i++ ) {
			if ( plugins[ slugs[ i ] ] && plugins[ slugs[ i ] ][ f ] ) {
				return plugins[ slugs[ i ] ][ f ];
			}
		}
		return null;
	}

	const selectors = {
		getStatus( state ) {
			return ( state && state.status ) || DEFAULT_STATE.status;
		},
		getPluginMatrix( state, pluginSlug ) {
			const p = cleanKey( pluginSlug );
			return ( state && state.plugins && state.plugins[ p ] ) || {};
		},
		getFeature( state, pluginSlug, featureKey ) {
			return resolveEntry( state, pluginSlug, featureKey );
		},
		hasFeature( state, pluginSlug, featureKey ) {
			const entry = resolveEntry( state, pluginSlug, featureKey );
			return Boolean( entry && entry.enabled );
		},
		getFeatureTier( state, pluginSlug, featureKey, fallback ) {
			const entry = resolveEntry( state, pluginSlug, featureKey );
			return ( entry && entry.tier ) || fallback || 'pro';
		},
	};

	const actions = {
		hydratePlugin( pluginSlug, features, status ) {
			return {
				type: 'HYDRATE_PLUGIN',
				pluginSlug,
				features,
				status,
			};
		},
		hydrateAll( matrix, status ) {
			return { type: 'HYDRATE_ALL', matrix, status };
		},
	};

	let wpStoreRegistered = false;
	if (
		wp &&
		wp.data &&
		typeof wp.data.createReduxStore === 'function' &&
		typeof wp.data.register === 'function'
	) {
		try {
			if ( ! wp.data.select( STORE_NAME ) ) {
				const store = wp.data.createReduxStore( STORE_NAME, {
					reducer,
					actions,
					selectors,
				} );
				wp.data.register( store );
			}
			wpStoreRegistered = true;
		} catch ( e ) {
			wpStoreRegistered = Boolean(
				wp.data.select && wp.data.select( STORE_NAME )
			);
		}
	}

	function dispatchAction( action ) {
		localState = reducer( localState, action );
		if ( wpStoreRegistered && wp && wp.data && wp.data.dispatch ) {
			const d = wp.data.dispatch( STORE_NAME );
			if ( d ) {
				if ( action.type === 'HYDRATE_PLUGIN' && d.hydratePlugin ) {
					d.hydratePlugin(
						action.pluginSlug,
						action.features,
						action.status
					);
				} else if ( action.type === 'HYDRATE_ALL' && d.hydrateAll ) {
					d.hydrateAll( action.matrix, action.status );
				}
			}
		}
		listeners.forEach( function ( fn ) {
			try {
				fn( localState );
			} catch ( err ) {
				// Ignore subscriber errors.
			}
		} );
	}

	function currentState() {
		return localState;
	}

	window.MdsEntitlements = {
		STORE_NAME,
		hydratePlugin( pluginSlug, features, status ) {
			dispatchAction(
				actions.hydratePlugin( pluginSlug, features, status )
			);
		},
		hydrateAll( matrix, status ) {
			dispatchAction( actions.hydrateAll( matrix, status ) );
		},
		hasFeature( pluginSlug, featureKey ) {
			return selectors.hasFeature(
				currentState(),
				pluginSlug,
				featureKey
			);
		},
		getFeature( pluginSlug, featureKey ) {
			return selectors.getFeature(
				currentState(),
				pluginSlug,
				featureKey
			);
		},
		getFeatureTier( pluginSlug, featureKey, fallback ) {
			return selectors.getFeatureTier(
				currentState(),
				pluginSlug,
				featureKey,
				fallback
			);
		},
		getPluginMatrix( pluginSlug ) {
			return selectors.getPluginMatrix( currentState(), pluginSlug );
		},
		getStatus() {
			return selectors.getStatus( currentState() );
		},
		subscribe( fn ) {
			if ( typeof fn !== 'function' ) {
				return function () {};
			}
			listeners.add( fn );
			return function () {
				listeners.delete( fn );
			};
		},
	};
} )( window.wp );
