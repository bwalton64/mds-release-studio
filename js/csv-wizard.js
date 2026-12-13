( function () {
	'use strict';

	if (
		typeof window.wp === 'undefined' ||
		! window.wp.element ||
		! window.wp.components ||
		! window.wp.i18n
	) {
		return;
	}

	const el = window.wp.element.createElement;
	const Fragment = window.wp.element.Fragment;
	const useState = window.wp.element.useState;
	const useMemo = window.wp.element.useMemo;
	const useEffect = window.wp.element.useEffect;
	const useRef = window.wp.element.useRef;
	const render = window.wp.element.render;
	const createRoot = window.wp.element.createRoot;
	const __ = window.wp.i18n.__;
	const sprintf = window.wp.i18n.sprintf;
	const Button = window.wp.components.Button;
	const Notice = window.wp.components.Notice;
	const Spinner = window.wp.components.Spinner;
	const speak =
		window.wp.a11y && typeof window.wp.a11y.speak === 'function'
			? window.wp.a11y.speak
			: function () {};

	const config = window.mdsCsvWizardData || {};
	const restBase = String( config.restBase || '' ).replace( /\/+$/, '' );
	const restNonce = String( config.nonce || '' );
	const isHub = Boolean( config.isHub );
	const isMultisite = Boolean( config.isMultisite );
	const targetFields = config.targetFields || {};
	const aiStatus = config.aiStatus || {
		available: false,
		provider: '',
		label: '',
	};
	const releaseTypes =
		Array.isArray( config.releaseTypes ) && config.releaseTypes.length
			? config.releaseTypes
			: [ 'Single', 'EP', 'Album', 'Digital' ];

	function SourceSlot( props ) {
		const sourceId = props.sourceId;
		const className = props.className;
		const hostRef = useRef( null );
		useEffect(
			function () {
				const source = document.getElementById( sourceId );
				const host = hostRef.current;
				if ( ! source || ! host ) {
					return;
				}
				while ( source.firstChild ) {
					host.appendChild( source.firstChild );
				}
			},
			[ sourceId ]
		);
		return el( 'div', {
			ref: hostRef,
			className: className || '',
		} );
	}

	function CsvPageApp() {
		const ui = window.MdsAdminUi || {};
		const PageShell = ui.PageShell;
		const StandardCard = ui.StandardCard;
		if ( ! PageShell ) {
			return null;
		}

		const content = el(
			'div',
			{ className: 'mds-csv-workspace' },
			el(
				StandardCard || 'section',
				StandardCard
					? {
							title: __( 'Export Catalog', 'mds-release-studio' ),
							icon: 'transfer',
							className: 'mds-csv-export-card',
					  }
					: { className: 'mds-panel mds-csv-export-card' },
				el( SourceSlot, {
					sourceId: 'mds-csv-export-source',
					className: 'mds-csv-export-card-content',
				} )
			),
			el(
				StandardCard || 'section',
				StandardCard
					? {
							title: __(
								'Import Catalog & Purge Tools',
								'mds-release-studio'
							),
							icon: 'import_export',
							className: 'mds-csv-import-card',
					  }
					: { className: 'mds-panel mds-csv-import-card' },
				el( SourceSlot, {
					sourceId: 'mds-csv-import-source',
					className: 'mds-csv-import-card-content',
				} )
			)
		);

		return el(
			PageShell,
			{
				title: __( 'Import / Export', 'mds-release-studio' ),
				subtitle: __(
					'Catalog Data Tools — CSV, Lossless JSON Backups & Structured XML',
					'mds-release-studio'
				),
				version: config.version || '',
				iconSvg: config.iconSvg || '',
			},
			content
		);
	}

	/**
	 * Performs an authenticated POST request against an MDS CSV REST endpoint.
	 *
	 * @param {string} endpoint Relative path such as '/suggest-map'.
	 * @param {Object} payload  JSON request body.
	 * @return {Promise<Object>} Parsed JSON response.
	 */
	function postCsvApi( endpoint, payload ) {
		return window
			.fetch( restBase + endpoint, {
				method: 'POST',
				credentials: 'same-origin',
				headers: {
					'Content-Type': 'application/json',
					'X-WP-Nonce': restNonce,
				},
				body: JSON.stringify( payload || {} ),
			} )
			.then( function ( response ) {
				return response.json().then( function ( data ) {
					if ( ! response.ok ) {
						const message =
							( data && data.message ) ||
							__(
								'Request failed. Please try again.',
								'mds-release-studio'
							);
						throw new Error( message );
					}
					return data;
				} );
			} );
	}

	/**
	 * Pure RFC-4180 CSV parser supporting quoted fields, embedded commas/newlines,
	 * escaped double quotes, UTF-8 BOM, and CRLF/LF line endings.
	 *
	 * @param {string} rawText Raw CSV file contents.
	 * @return {{headers: string[], rows: string[][]}} Parsed headers and data rows.
	 */
	function parseCsvText( rawText ) {
		let text = String( rawText || '' );
		if ( text.charCodeAt( 0 ) === 0xfeff ) {
			text = text.slice( 1 );
		}

		const records = [];
		let currentRow = [];
		let currentField = '';
		let inQuotes = false;
		let i = 0;
		const len = text.length;

		while ( i < len ) {
			const ch = text.charAt( i );
			if ( inQuotes ) {
				if ( ch === '"' ) {
					if ( i + 1 < len && text.charAt( i + 1 ) === '"' ) {
						currentField += '"';
						i += 2;
						continue;
					}
					inQuotes = false;
					i += 1;
					continue;
				}
				currentField += ch;
				i += 1;
				continue;
			}

			if ( ch === '"' ) {
				inQuotes = true;
				i += 1;
				continue;
			}
			if ( ch === ',' ) {
				currentRow.push( currentField );
				currentField = '';
				i += 1;
				continue;
			}
			if ( ch === '\r' || ch === '\n' ) {
				currentRow.push( currentField );
				records.push( currentRow );
				currentRow = [];
				currentField = '';
				if (
					ch === '\r' &&
					i + 1 < len &&
					text.charAt( i + 1 ) === '\n'
				) {
					i += 2;
				} else {
					i += 1;
				}
				continue;
			}
			currentField += ch;
			i += 1;
		}

		if ( currentField.length > 0 || currentRow.length > 0 ) {
			currentRow.push( currentField );
			records.push( currentRow );
		}

		const nonEmpty = records.filter( function ( row ) {
			return row.some( function ( cell ) {
				return String( cell || '' ).trim() !== '';
			} );
		} );

		if ( ! nonEmpty.length ) {
			return { headers: [], rows: [] };
		}

		const headers = nonEmpty[ 0 ].map( function ( h, idx ) {
			const trimmed = String( h || '' ).trim();
			return trimmed !== '' ? trimmed : 'Column ' + ( idx + 1 );
		} );

		const rows = nonEmpty.slice( 1 ).map( function ( row ) {
			const padded = row.slice( 0, headers.length );
			while ( padded.length < headers.length ) {
				padded.push( '' );
			}
			return padded;
		} );

		return { headers, rows };
	}

	/**
	 * Extracts sample values (up to 3 non-empty) for a given column index.
	 *
	 * @param {string[][]} rows Parsed CSV data rows.
	 * @param {number}     idx  Column index.
	 * @return {string[]} Up to 3 truncated sample values.
	 */
	function sampleColumnValues( rows, idx ) {
		const out = [];
		for ( let r = 0; r < rows.length && out.length < 3; r++ ) {
			const val = String( rows[ r ][ idx ] || '' ).trim();
			if ( val !== '' ) {
				out.push( val.length > 48 ? val.slice( 0, 45 ) + '…' : val );
			}
		}
		return out;
	}

	/**
	 * Converts a raw CSV row into a canonically keyed object based on column mappings.
	 *
	 * @param {string[]} rowCells Raw cells for a single row.
	 * @param {Array}    mappings Mapping entries per column index.
	 * @return {Object} Canonically keyed release row.
	 */
	function buildMappedRow( rowCells, mappings ) {
		const mapped = {};
		for ( let i = 0; i < mappings.length; i++ ) {
			const target = mappings[ i ] ? mappings[ i ].target : '';
			if ( ! target ) {
				continue;
			}
			const val =
				rowCells[ i ] !== undefined
					? String( rowCells[ i ] ).trim()
					: '';
			if ( mapped[ target ] === undefined || mapped[ target ] === '' ) {
				mapped[ target ] = val;
			}
		}
		return mapped;
	}

	function ConfidenceBadge( props ) {
		const confidence = props.confidence || 'none';
		const labelMap = {
			high: __( 'High', 'mds-release-studio' ),
			medium: __( 'Medium', 'mds-release-studio' ),
			ai: __( 'AI', 'mds-release-studio' ),
			manual: __( 'Manual', 'mds-release-studio' ),
			none: __( 'Skipped', 'mds-release-studio' ),
		};
		return el(
			'span',
			{
				className: 'mds-csv-badge mds-csv-badge--' + confidence,
				title: props.reason || '',
			},
			labelMap[ confidence ] || confidence
		);
	}

	function CsvWizardApp() {
		const _step = useState( 1 );
		const step = _step[ 0 ];
		const setStep = _step[ 1 ];

		const _counts = useState(
			config.counts || { releases: 0, artists: 0, spokes: 0 }
		);
		const counts = _counts[ 0 ];
		const setCounts = _counts[ 1 ];

		const _fileName = useState( '' );
		const fileName = _fileName[ 0 ];
		const setFileName = _fileName[ 1 ];

		const _headers = useState( [] );
		const headers = _headers[ 0 ];
		const setHeaders = _headers[ 1 ];

		const _rows = useState( [] );
		const rows = _rows[ 0 ];
		const setRows = _rows[ 1 ];

		const _jsonExtras = useState( [] );
		const jsonExtras = _jsonExtras[ 0 ];
		const setJsonExtras = _jsonExtras[ 1 ];

		const _backupArtists = useState( [] );
		const backupArtists = _backupArtists[ 0 ];
		const setBackupArtists = _backupArtists[ 1 ];

		const _sourceFormat = useState( 'csv' );
		const sourceFormat = _sourceFormat[ 0 ];
		const setSourceFormat = _sourceFormat[ 1 ];

		const _mode = useState( 'upsert' );
		const mode = _mode[ 0 ];
		const setMode = _mode[ 1 ];

		const _duplicateMode = useState( 'skip_identical' );
		const duplicateMode = _duplicateMode[ 0 ];
		const setDuplicateMode = _duplicateMode[ 1 ];

		const _dedupeCsv = useState( true );
		const dedupeCsv = _dedupeCsv[ 0 ];
		const setDedupeCsv = _dedupeCsv[ 1 ];

		const _purgeConfirm = useState( '' );
		const purgeConfirm = _purgeConfirm[ 0 ];
		const setPurgeConfirm = _purgeConfirm[ 1 ];

		const _mappings = useState( [] );
		const mappings = _mappings[ 0 ];
		const setMappings = _mappings[ 1 ];

		const _defaultReleaseType = useState( '' );
		const defaultReleaseType = _defaultReleaseType[ 0 ];
		const setDefaultReleaseType = _defaultReleaseType[ 1 ];

		const _isSuggesting = useState( false );
		const isSuggesting = _isSuggesting[ 0 ];
		const setIsSuggesting = _isSuggesting[ 1 ];

		const _isAiMapping = useState( false );
		const isAiMapping = _isAiMapping[ 0 ];
		const setIsAiMapping = _isAiMapping[ 1 ];

		const _errorMsg = useState( '' );
		const errorMsg = _errorMsg[ 0 ];
		const setErrorMsg = _errorMsg[ 1 ];

		const _infoMsg = useState( '' );
		const infoMsg = _infoMsg[ 0 ];
		const setInfoMsg = _infoMsg[ 1 ];

		// Step 3 execution state.
		const _isRunning = useState( false );
		const isRunning = _isRunning[ 0 ];
		const setIsRunning = _isRunning[ 1 ];

		const _phaseLabel = useState( '' );
		const phaseLabel = _phaseLabel[ 0 ];
		const setPhaseLabel = _phaseLabel[ 1 ];

		const _progressPct = useState( 0 );
		const progressPct = _progressPct[ 0 ];
		const setProgressPct = _progressPct[ 1 ];

		const _runResult = useState( null );
		const runResult = _runResult[ 0 ];
		const setRunResult = _runResult[ 1 ];

		// Standalone danger-zone purge state.
		const _showDangerZone = useState( false );
		const showDangerZone = _showDangerZone[ 0 ];
		const setShowDangerZone = _showDangerZone[ 1 ];

		const _standaloneConfirm = useState( '' );
		const standaloneConfirm = _standaloneConfirm[ 0 ];
		const setStandaloneConfirm = _standaloneConfirm[ 1 ];

		const _isPurgingOnly = useState( false );
		const isPurgingOnly = _isPurgingOnly[ 0 ];
		const setIsPurgingOnly = _isPurgingOnly[ 1 ];

		const targetFieldOptions = useMemo( function () {
			const opts = [
				{
					value: '',
					label: __( '— Skip Column —', 'mds-release-studio' ),
				},
			];
			Object.keys( targetFields ).forEach( function ( key ) {
				const meta = targetFields[ key ];
				let label = meta && meta.label ? meta.label : key;
				if ( meta && meta.required ) {
					label += ' *';
				}
				opts.push( { value: key, label } );
			} );
			return opts;
		}, [] );

		const mappedTargets = useMemo(
			function () {
				const set = {};
				mappings.forEach( function ( m ) {
					if ( m && m.target ) {
						set[ m.target ] = true;
					}
				} );
				return set;
			},
			[ mappings ]
		);

		const dryRun = useMemo(
			function () {
				const total = rows.length;
				let ready = 0;
				let missingUpc = 0;
				let missingType = 0;
				let duplicateUpcs = 0;
				const seenUpcs = {};

				for ( let i = 0; i < rows.length; i++ ) {
					const mapped = buildMappedRow( rows[ i ], mappings );
					const upc = String( mapped.upc_ean || '' ).replace(
						/[^0-9]/g,
						''
					);
					const rType =
						String( mapped.release_type || '' ).trim() ||
						defaultReleaseType;

					if ( ! upc ) {
						missingUpc += 1;
						continue;
					}
					if ( seenUpcs[ upc ] ) {
						duplicateUpcs += 1;
					} else {
						seenUpcs[ upc ] = true;
					}
					if ( ! rType ) {
						missingType += 1;
						continue;
					}
					ready += 1;
				}

				return {
					total,
					ready,
					missingUpc,
					missingType,
					duplicateUpcs,
				};
			},
			[ rows, mappings, defaultReleaseType ]
		);

		function requestHeuristicMapping( parsedHeaders, parsedRows ) {
			setIsSuggesting( true );
			setErrorMsg( '' );
			return postCsvApi( '/suggest-map', {
				headers: parsedHeaders,
				sample_rows: parsedRows.slice( 0, 5 ),
			} )
				.then( function ( data ) {
					if ( Array.isArray( data.suggestions ) ) {
						setMappings( data.suggestions );
					}
				} )
				.catch( function ( err ) {
					setErrorMsg( err.message );
				} )
				.finally( function () {
					setIsSuggesting( false );
				} );
		}

		function handleFileChange( event ) {
			const file = event.target.files && event.target.files[ 0 ];
			setErrorMsg( '' );
			setInfoMsg( '' );
			if ( ! file ) {
				setFileName( '' );
				setHeaders( [] );
				setRows( [] );
				setJsonExtras( [] );
				setBackupArtists( [] );
				setSourceFormat( 'csv' );
				setMappings( [] );
				return;
			}

			const isJsonFile =
				/\.json$/i.test( file.name ) ||
				file.type === 'application/json';
			const isXmlFile =
				/\.xml$/i.test( file.name ) ||
				file.type === 'application/xml' ||
				file.type === 'text/xml';

			const loadStructuredCatalog = function (
				releaseList,
				artistList,
				formatCode,
				reasonLabel
			) {
				const canonicalCols = [
					{ key: 'upc_ean', label: 'UPC/EAN' },
					{ key: 'title', label: 'Release Title' },
					{ key: 'artist', label: 'Artist' },
					{ key: 'release_date', label: 'Release Date' },
					{ key: 'release_type', label: 'Release Type' },
					{ key: 'record_label', label: 'Record Label' },
					{ key: 'distributor', label: 'Distributor' },
					{ key: 'buy_now_link', label: 'Buy Now Link' },
					{ key: 'tags', label: 'Tags' },
					{ key: 'featured_image_url', label: 'Featured Image URL' },
					{ key: 'audio_preview_url', label: 'Audio Preview URL' },
					{ key: 'about', label: 'About' },
					{ key: 'streaming_links_json', label: 'Streaming Links' },
				];
				const outHeaders = canonicalCols.map( function ( c ) {
					return c.label;
				} );
				const outRows = [];
				const extras = [];
				releaseList.forEach( function ( item ) {
					if ( ! item || typeof item !== 'object' ) {
						return;
					}
					const linksVal = item.streaming_links;
					let linksStr = '';
					if ( typeof linksVal === 'string' ) {
						linksStr = linksVal;
					} else if ( linksVal && typeof linksVal === 'object' ) {
						linksStr = JSON.stringify( linksVal );
					}
					outRows.push( [
						String( item.upc_ean || '' ),
						String( item.title || item.release_title || '' ),
						String( item.artist || '' ),
						String( item.release_date || '' ),
						String( item.release_type || '' ),
						String( item.record_label || '' ),
						String( item.distributor || '' ),
						String( item.buy_now_link || '' ),
						Array.isArray( item.tags )
							? item.tags.join( ', ' )
							: String( item.tags || '' ),
						String( item.featured_image_url || '' ),
						String( item.audio_preview_url || '' ),
						String( item.about || '' ),
						linksStr,
					] );
					extras.push( {
						artist_uuid: item.artist_uuid
							? String( item.artist_uuid )
							: '',
						buy_now_links: Array.isArray( item.buy_now_links )
							? item.buy_now_links
							: null,
					} );
				} );
				setFileName( file.name );
				setSourceFormat( formatCode );
				setHeaders( outHeaders );
				setRows( outRows );
				setJsonExtras( extras );
				setBackupArtists(
					Array.isArray( artistList ) ? artistList : []
				);
				setMappings(
					canonicalCols.map( function ( c ) {
						return {
							header: c.label,
							target: c.key,
							confidence: 'high',
							reason: reasonLabel,
						};
					} )
				);
				speak(
					sprintf(
						/* translators: %1$d: release count, %2$s: format name (JSON/XML). */
						__(
							'Loaded %1$d releases from %2$s backup.',
							'mds-release-studio'
						),
						outRows.length,
						formatCode.toUpperCase()
					)
				);
			};

			const reader = new window.FileReader();
			reader.onload = function ( loadEvent ) {
				const rawContent = String( loadEvent.target.result || '' );

				if ( isJsonFile ) {
					try {
						const parsedJson = JSON.parse( rawContent );
						let list = null;
						if ( Array.isArray( parsedJson ) ) {
							list = parsedJson;
						} else if (
							parsedJson &&
							Array.isArray( parsedJson.releases )
						) {
							list = parsedJson.releases;
						}
						const artists =
							parsedJson &&
							! Array.isArray( parsedJson ) &&
							Array.isArray( parsedJson.artists )
								? parsedJson.artists
								: [];
						if ( ! list || ! list.length ) {
							setErrorMsg(
								__(
									'The JSON file does not contain any releases to import.',
									'mds-release-studio'
								)
							);
							return;
						}
						loadStructuredCatalog(
							list,
							artists,
							'json',
							__( 'MDS JSON Backup Schema', 'mds-release-studio' )
						);
						return;
					} catch ( parseErr ) {
						setErrorMsg(
							__(
								'The selected JSON file could not be parsed.',
								'mds-release-studio'
							)
						);
						return;
					}
				}

				if ( isXmlFile ) {
					if ( /<!(?:DOCTYPE|ENTITY)\b/i.test( rawContent ) ) {
						setErrorMsg(
							__(
								'XML files containing DOCTYPE or ENTITY declarations are not allowed.',
								'mds-release-studio'
							)
						);
						return;
					}
					try {
						const parser = new window.DOMParser();
						const xmlDoc = parser.parseFromString(
							rawContent,
							'application/xml'
						);
						if (
							xmlDoc.getElementsByTagName( 'parsererror' )
								.length > 0
						) {
							setErrorMsg(
								__(
									'The selected XML file could not be parsed. Please ensure it is a valid MDS XML export.',
									'mds-release-studio'
								)
							);
							return;
						}
						const childText = function ( parent, tagName ) {
							const node =
								parent.getElementsByTagName( tagName )[ 0 ];
							return node && node.textContent
								? node.textContent.trim()
								: '';
						};
						const xmlArtists = [];
						const artistNodes = xmlDoc.querySelectorAll(
							'mds_catalog > artists > artist'
						);
						for (
							let aIdx = 0;
							aIdx < artistNodes.length;
							aIdx++
						) {
							const aNode = artistNodes[ aIdx ];
							xmlArtists.push( {
								uuid: childText( aNode, 'uuid' ),
								name: childText( aNode, 'name' ),
								slug: childText( aNode, 'slug' ),
								status: childText( aNode, 'status' ),
								website: childText( aNode, 'website' ),
								portrait_url: childText(
									aNode,
									'portrait_url'
								),
								routing_policy: childText(
									aNode,
									'routing_policy'
								),
								bio: childText( aNode, 'bio' ),
							} );
						}
						const xmlReleases = [];
						const relNodes = xmlDoc.querySelectorAll(
							'mds_catalog > releases > release'
						);
						for ( let rIdx = 0; rIdx < relNodes.length; rIdx++ ) {
							const rNode = relNodes[ rIdx ];
							const bLinks = [];
							const bNodes = rNode.querySelectorAll(
								'buy_now_links > link'
							);
							for ( let bIdx = 0; bIdx < bNodes.length; bIdx++ ) {
								const bUrl = (
									bNodes[ bIdx ].textContent || ''
								).trim();
								if ( bUrl ) {
									bLinks.push( {
										format:
											bNodes[ bIdx ].getAttribute(
												'format'
											) || '',
										label:
											bNodes[ bIdx ].getAttribute(
												'label'
											) || '',
										url: bUrl,
									} );
								}
							}
							const sLinks = {};
							const sNodes = rNode.querySelectorAll(
								'streaming_links > link'
							);
							for ( let sIdx = 0; sIdx < sNodes.length; sIdx++ ) {
								const prov = (
									sNodes[ sIdx ].getAttribute( 'provider' ) ||
									''
								).trim();
								const sUrl = (
									sNodes[ sIdx ].textContent || ''
								).trim();
								if ( prov && sUrl ) {
									sLinks[ prov ] = sUrl;
								}
							}
							xmlReleases.push( {
								upc_ean: childText( rNode, 'upc_ean' ),
								title: childText( rNode, 'title' ),
								artist_uuid: childText( rNode, 'artist_uuid' ),
								artist: childText( rNode, 'artist' ),
								release_date: childText(
									rNode,
									'release_date'
								),
								release_type: childText(
									rNode,
									'release_type'
								),
								record_label: childText(
									rNode,
									'record_label'
								),
								distributor: childText( rNode, 'distributor' ),
								buy_now_link: childText(
									rNode,
									'buy_now_link'
								),
								buy_now_links: bLinks,
								tags: childText( rNode, 'tags' ),
								featured_image_url: childText(
									rNode,
									'featured_image_url'
								),
								audio_preview_url: childText(
									rNode,
									'audio_preview_url'
								),
								about: childText( rNode, 'about' ),
								streaming_links: sLinks,
							} );
						}
						if ( ! xmlReleases.length ) {
							setErrorMsg(
								__(
									'The XML file does not contain any <release> entries under <mds_catalog>.',
									'mds-release-studio'
								)
							);
							return;
						}
						loadStructuredCatalog(
							xmlReleases,
							xmlArtists,
							'xml',
							__( 'MDS XML Catalog Schema', 'mds-release-studio' )
						);
						return;
					} catch ( xmlErr ) {
						setErrorMsg(
							__(
								'The selected XML file could not be parsed.',
								'mds-release-studio'
							)
						);
						return;
					}
				}

				const parsed = parseCsvText( rawContent );
				if ( ! parsed.headers.length || ! parsed.rows.length ) {
					setErrorMsg(
						__(
							'The selected CSV file appears to be empty or has no data rows.',
							'mds-release-studio'
						)
					);
					setFileName( '' );
					setHeaders( [] );
					setRows( [] );
					setJsonExtras( [] );
					setBackupArtists( [] );
					setSourceFormat( 'csv' );
					setMappings( [] );
					return;
				}
				setFileName( file.name );
				setSourceFormat( 'csv' );
				setHeaders( parsed.headers );
				setRows( parsed.rows );
				setJsonExtras( [] );
				setBackupArtists( [] );
				speak(
					sprintf(
						/* translators: %1$d: row count, %2$d: column count. */
						__(
							'Parsed %1$d rows and %2$d columns.',
							'mds-release-studio'
						),
						parsed.rows.length,
						parsed.headers.length
					)
				);
				requestHeuristicMapping( parsed.headers, parsed.rows );
			};
			reader.onerror = function () {
				setErrorMsg(
					__(
						'Could not read the selected CSV file.',
						'mds-release-studio'
					)
				);
			};
			reader.readAsText( file );
		}

		function handleAiAssist() {
			if ( ! headers.length ) {
				return;
			}
			setIsAiMapping( true );
			setErrorMsg( '' );
			setInfoMsg( '' );
			postCsvApi( '/ai-map', {
				headers,
				sample_rows: rows.slice( 0, 5 ),
			} )
				.then( function ( data ) {
					if ( Array.isArray( data.suggestions ) ) {
						setMappings( data.suggestions );
						const msg = sprintf(
							/* translators: %s: AI provider label. */
							__(
								'AI column mapping applied using %s.',
								'mds-release-studio'
							),
							aiStatus.label || 'AI'
						);
						setInfoMsg( msg );
						speak( msg );
					}
				} )
				.catch( function ( err ) {
					setErrorMsg( err.message );
				} )
				.finally( function () {
					setIsAiMapping( false );
				} );
		}

		function updateColumnTarget( index, newTarget ) {
			setMappings( function ( prev ) {
				return prev.map( function ( item, idx ) {
					if ( idx === index ) {
						return {
							index: item.index,
							header: item.header,
							target: newTarget,
							confidence: newTarget ? 'manual' : 'none',
							reason: newTarget
								? __(
										'Manually selected',
										'mds-release-studio'
								  )
								: '',
						};
					}
					// Clear duplicate assignment on another column.
					if ( newTarget && item.target === newTarget ) {
						return {
							index: item.index,
							header: item.header,
							target: '',
							confidence: 'none',
							reason: '',
						};
					}
					return item;
				} );
			} );
		}

		function executePurgeLoop( confirmText, onProgress ) {
			let totalHub = 0;
			let totalSpokes = 0;
			let latestCounts = counts;
			let iterations = 0;
			const maxIterations = 500;

			function nextPurgeBatch() {
				iterations += 1;
				if ( iterations > maxIterations ) {
					return Promise.reject(
						new Error(
							'Purge loop exceeded safety iteration limit. Please retry.'
						)
					);
				}
				return postCsvApi( '/purge', {
					confirm: confirmText,
					batch_size: 50,
				} ).then( function ( res ) {
					const batchDeleted =
						Number( res.deleted_hub || 0 ) +
						Number( res.deleted_spokes || 0 );
					totalHub += Number( res.deleted_hub || 0 );
					totalSpokes += Number( res.deleted_spokes || 0 );
					if ( res.counts ) {
						latestCounts = res.counts;
						setCounts( res.counts );
					}
					if ( onProgress ) {
						onProgress(
							totalHub,
							totalSpokes,
							Boolean( res.done )
						);
					}
					if ( ! res.done && batchDeleted > 0 ) {
						return nextPurgeBatch();
					}
					return {
						deletedHub: totalHub,
						deletedSpokes: totalSpokes,
						counts: latestCounts,
					};
				} );
			}

			return nextPurgeBatch();
		}

		function handleStandalonePurge() {
			if ( standaloneConfirm.trim().toUpperCase() !== 'PURGE' ) {
				return;
			}
			setIsPurgingOnly( true );
			setErrorMsg( '' );
			setInfoMsg( '' );
			executePurgeLoop( 'PURGE', function ( hubDel, spokeDel ) {
				const msg = isMultisite
					? sprintf(
							/* translators: %1$d: Hub deleted count, %2$d: Spoke deleted count. */
							__(
								'Purged %1$d Hub records and %2$d Spoke records…',
								'mds-release-studio'
							),
							hubDel,
							spokeDel
					  )
					: sprintf(
							/* translators: %d: Hub deleted count. */
							__(
								'Purged %d catalog records…',
								'mds-release-studio'
							),
							hubDel
					  );
				setInfoMsg( msg );
			} )
				.then( function ( summary ) {
					const doneMsg = isMultisite
						? sprintf(
								/* translators: %1$d: Hub deleted count, %2$d: Spoke deleted count. */
								__(
									'Catalog purge complete: removed %1$d Hub entries and %2$d Spoke entries. WooCommerce products were left untouched.',
									'mds-release-studio'
								),
								summary.deletedHub,
								summary.deletedSpokes
						  )
						: sprintf(
								/* translators: %d: Hub deleted count. */
								__(
									'Catalog purge complete: removed %d release and artist entries. WooCommerce products were left untouched.',
									'mds-release-studio'
								),
								summary.deletedHub
						  );
					setInfoMsg( doneMsg );
					setStandaloneConfirm( '' );
					speak( doneMsg );
				} )
				.catch( function ( err ) {
					setErrorMsg( err.message );
				} )
				.finally( function () {
					setIsPurgingOnly( false );
				} );
		}

		function handleStartImport() {
			setStep( 3 );
			setIsRunning( true );
			setErrorMsg( '' );
			setInfoMsg( '' );
			setRunResult( null );
			setProgressPct( 5 );

			let totalCreated = 0;
			let totalUpdated = 0;
			let totalUnchanged = 0;
			let totalSkippedExisting = 0;
			let totalSkippedCsvDupes = 0;
			let totalArtistsRestored = 0;
			let totalSkipped = 0;
			let totalPurgedHub = 0;
			let totalPurgedSpokes = 0;
			let allErrors = [];
			const batchSize = 25;

			// Pre-map rows and optionally deduplicate repeated UPCs within this file.
			const seenCsvUpcs = {};
			const rowsToImport = [];
			for ( let rIdx = 0; rIdx < rows.length; rIdx++ ) {
				const mappedObj = buildMappedRow( rows[ rIdx ], mappings );
				mappedObj._row_number = rIdx + 2;
				if ( jsonExtras[ rIdx ] ) {
					if ( jsonExtras[ rIdx ].buy_now_links ) {
						mappedObj.buy_now_links =
							jsonExtras[ rIdx ].buy_now_links;
					}
					if ( jsonExtras[ rIdx ].artist_uuid ) {
						mappedObj.artist_uuid = jsonExtras[ rIdx ].artist_uuid;
					}
				}
				const normUpc = String( mappedObj.upc_ean || '' ).replace(
					/[^0-9]/g,
					''
				);
				if ( dedupeCsv && normUpc ) {
					if ( seenCsvUpcs[ normUpc ] ) {
						totalSkippedCsvDupes += 1;
						continue;
					}
					seenCsvUpcs[ normUpc ] = true;
				}
				rowsToImport.push( {
					rowNumber: rIdx + 2,
					mapped: mappedObj,
				} );
			}

			let chain = Promise.resolve();

			if ( mode === 'purge_reload' ) {
				setPhaseLabel(
					__(
						'Purging existing artists and releases…',
						'mds-release-studio'
					)
				);
				chain = chain.then( function () {
					return executePurgeLoop(
						'PURGE',
						function ( hubDel, spokeDel ) {
							totalPurgedHub = hubDel;
							totalPurgedSpokes = spokeDel;
							setPhaseLabel(
								isMultisite
									? sprintf(
											/* translators: %1$d: Hub deleted count, %2$d: Spoke deleted count. */
											__(
												'Purging catalog (%1$d Hub, %2$d Spoke removed)…',
												'mds-release-studio'
											),
											hubDel,
											spokeDel
									  )
									: sprintf(
											/* translators: %d: Hub deleted count. */
											__(
												'Purging catalog (%d removed)…',
												'mds-release-studio'
											),
											hubDel
									  )
							);
							setProgressPct( 15 );
						}
					);
				} );
			}

			chain = chain.then( function () {
				const totalRows = rowsToImport.length;
				let startIndex = 0;

				function nextImportBatch() {
					if ( startIndex >= totalRows ) {
						return Promise.resolve();
					}
					const slice = rowsToImport.slice(
						startIndex,
						startIndex + batchSize
					);
					const mappedSlice = slice.map( function ( entry ) {
						return entry.mapped;
					} );
					const isLast = startIndex + batchSize >= totalRows;
					const currentStartRow = slice[ 0 ]
						? slice[ 0 ].rowNumber
						: startIndex + 2;

					setPhaseLabel(
						sprintf(
							/* translators: %1$d: current processed count, %2$d: total rows. */
							__(
								'Importing rows %1$d of %2$d…',
								'mds-release-studio'
							),
							Math.min( startIndex + slice.length, totalRows ),
							totalRows
						)
					);

					const batchPayload = {
						rows: mappedSlice,
						default_release_type: defaultReleaseType,
						duplicate_mode:
							mode === 'purge_reload'
								? 'overwrite'
								: duplicateMode,
						start_row_number: currentStartRow,
						is_last_batch: isLast,
					};
					if ( startIndex === 0 && backupArtists.length > 0 ) {
						batchPayload.artists = backupArtists;
					}

					return postCsvApi( '/import-batch', batchPayload ).then(
						function ( res ) {
							totalCreated += Number( res.created || 0 );
							totalUpdated += Number( res.updated || 0 );
							totalUnchanged += Number( res.unchanged || 0 );
							totalSkippedExisting += Number(
								res.skipped_existing || 0
							);
							totalArtistsRestored += Number(
								res.artists_restored || 0
							);
							totalSkipped += Number( res.skipped || 0 );
							if (
								Array.isArray( res.errors ) &&
								res.errors.length
							) {
								allErrors = allErrors.concat( res.errors );
							}
							if ( res.counts ) {
								setCounts( res.counts );
							}
							startIndex += slice.length;
							const basePct = mode === 'purge_reload' ? 20 : 5;
							const span = 100 - basePct;
							setProgressPct(
								Math.min(
									100,
									Math.round(
										basePct +
											( startIndex /
												Math.max( 1, totalRows ) ) *
												span
									)
								)
							);
							return nextImportBatch();
						}
					);
				}

				return nextImportBatch();
			} );

			chain
				.then( function () {
					setProgressPct( 100 );
					setPhaseLabel(
						__( 'Import complete', 'mds-release-studio' )
					);
					setRunResult( {
						created: totalCreated,
						updated: totalUpdated,
						unchanged: totalUnchanged,
						skippedExisting: totalSkippedExisting,
						skippedCsvDupes: totalSkippedCsvDupes,
						artistsRestored: totalArtistsRestored,
						skipped: totalSkipped,
						purgedHub: totalPurgedHub,
						purgedSpokes: totalPurgedSpokes,
						errors: allErrors,
					} );
					speak(
						sprintf(
							/* translators: %1$d: created count, %2$d: updated count, %3$d: unchanged/skipped count. */
							__(
								'CSV import complete: %1$d created, %2$d updated, %3$d unchanged or skipped.',
								'mds-release-studio'
							),
							totalCreated,
							totalUpdated,
							totalUnchanged +
								totalSkippedExisting +
								totalSkippedCsvDupes
						)
					);
				} )
				.catch( function ( err ) {
					setErrorMsg( err.message );
					setRunResult( {
						created: totalCreated,
						updated: totalUpdated,
						unchanged: totalUnchanged,
						skippedExisting: totalSkippedExisting,
						skippedCsvDupes: totalSkippedCsvDupes,
						skipped: totalSkipped,
						purgedHub: totalPurgedHub,
						purgedSpokes: totalPurgedSpokes,
						errors: allErrors.concat( [ err.message ] ),
					} );
				} )
				.finally( function () {
					setIsRunning( false );
				} );
		}

		function resetWizard() {
			setStep( 1 );
			setFileName( '' );
			setSourceFormat( 'csv' );
			setHeaders( [] );
			setRows( [] );
			setJsonExtras( [] );
			setBackupArtists( [] );
			setMappings( [] );
			setPurgeConfirm( '' );
			setErrorMsg( '' );
			setInfoMsg( '' );
			setRunResult( null );
			setProgressPct( 0 );
			setPhaseLabel( '' );
			const fileInput = document.getElementById( 'mds_csv_file' );
			if ( fileInput ) {
				fileInput.value = '';
			}
		}

		if ( ! isHub ) {
			return el(
				Notice,
				{ status: 'info', isDismissible: false },
				__(
					'CSV import and catalog purge are managed on the Hub site. Catalog updates sync automatically to this Spoke site.',
					'mds-release-studio'
				)
			);
		}

		const canContinueStep1 =
			headers.length > 0 &&
			rows.length > 0 &&
			! isSuggesting &&
			( mode !== 'purge_reload' ||
				purgeConfirm.trim().toUpperCase() === 'PURGE' );

		const hasRequiredMapping =
			Boolean( mappedTargets.upc_ean ) &&
			( Boolean( mappedTargets.release_type ) ||
				Boolean( defaultReleaseType ) );

		return el(
			'div',
			{ className: 'mds-csv-wizard' },
			// Step indicator bar
			el(
				'ol',
				{
					className: 'mds-csv-steps',
					'aria-label': __(
						'CSV Import Steps',
						'mds-release-studio'
					),
				},
				el(
					'li',
					{
						className:
							'mds-csv-step' +
							( step === 1 ? ' is-active' : '' ) +
							( step > 1 ? ' is-done' : '' ),
					},
					el( 'span', { className: 'mds-csv-step__num' }, '1' ),
					el(
						'span',
						{ className: 'mds-csv-step__label' },
						__( 'Upload & Mode', 'mds-release-studio' )
					)
				),
				el(
					'li',
					{
						className:
							'mds-csv-step' +
							( step === 2 ? ' is-active' : '' ) +
							( step > 2 ? ' is-done' : '' ),
					},
					el( 'span', { className: 'mds-csv-step__num' }, '2' ),
					el(
						'span',
						{ className: 'mds-csv-step__label' },
						__( 'Map Columns & Validate', 'mds-release-studio' )
					)
				),
				el(
					'li',
					{
						className:
							'mds-csv-step' + ( step === 3 ? ' is-active' : '' ),
					},
					el( 'span', { className: 'mds-csv-step__num' }, '3' ),
					el(
						'span',
						{ className: 'mds-csv-step__label' },
						__( 'Run Import', 'mds-release-studio' )
					)
				)
			),

			// Catalog counts strip
			el(
				'div',
				{ className: 'mds-csv-counts' },
				el(
					'span',
					{ className: 'mds-csv-count-pill' },
					sprintf(
						/* translators: %d: release count. */
						__( 'Hub Releases: %d', 'mds-release-studio' ),
						counts.releases || 0
					)
				),
				el(
					'span',
					{ className: 'mds-csv-count-pill' },
					sprintf(
						/* translators: %d: artist count. */
						__( 'Hub Artists: %d', 'mds-release-studio' ),
						counts.artists || 0
					)
				),
				isMultisite &&
					el(
						'span',
						{ className: 'mds-csv-count-pill' },
						sprintf(
							/* translators: %d: spoke count. */
							__( 'Configured Spokes: %d', 'mds-release-studio' ),
							counts.spokes || 0
						)
					)
			),

			errorMsg &&
				el(
					Notice,
					{
						status: 'error',
						isDismissible: true,
						onRemove() {
							setErrorMsg( '' );
						},
					},
					errorMsg
				),

			infoMsg &&
				el(
					Notice,
					{
						status: 'success',
						isDismissible: true,
						onRemove() {
							setInfoMsg( '' );
						},
					},
					infoMsg
				),

			// STEP 1: Upload & Mode
			step === 1 &&
				el(
					Fragment,
					null,
					el(
						'table',
						{ className: 'fors-table mds-csv-fors-table' },
						el(
							'tbody',
							null,
							el(
								'tr',
								null,
								el(
									'th',
									{ scope: 'row' },
									el(
										'label',
										{ htmlFor: 'mds_csv_file' },
										__(
											'CSV File (or JSON / XML)',
											'mds-release-studio'
										)
									)
								),
								el(
									'td',
									null,
									el( 'input', {
										type: 'file',
										id: 'mds_csv_file',
										name: 'mds_csv_file',
										accept: '.csv,.json,.xml,text/csv,application/json,application/xml,text/xml',
										onChange: handleFileChange,
									} ),
									fileName &&
										el(
											'p',
											{
												className:
													'description mds-csv-file-summary',
											},
											backupArtists.length > 0
												? sprintf(
														/* translators: %1$s: filename, %2$s: format, %3$d: release count, %4$d: artist count. */
														__(
															'Loaded %1$s (%2$s) — %3$d releases and %4$d Artist profiles ready to import.',
															'mds-release-studio'
														),
														fileName,
														sourceFormat.toUpperCase(),
														rows.length,
														backupArtists.length
												  )
												: sprintf(
														/* translators: %1$s: filename, %2$d: row count, %3$d: column count. */
														__(
															'Loaded %1$s — %2$d rows, %3$d columns detected.',
															'mds-release-studio'
														),
														fileName,
														rows.length,
														headers.length
												  )
										)
								)
							),
							el(
								'tr',
								null,
								el(
									'th',
									{ scope: 'row' },
									__( 'Import Mode', 'mds-release-studio' )
								),
								el(
									'td',
									null,
									el(
										'fieldset',
										{ className: 'mds-csv-mode-group' },
										el(
											'label',
											{
												className:
													'mds-csv-mode-option',
											},
											el( 'input', {
												type: 'radio',
												name: 'mds_csv_mode',
												value: 'upsert',
												checked: mode === 'upsert',
												onChange() {
													setMode( 'upsert' );
													setPurgeConfirm( '' );
												},
											} ),
											el(
												'strong',
												null,
												__(
													'Upsert (Recommended)',
													'mds-release-studio'
												)
											),
											el(
												'span',
												{ className: 'description' },
												__(
													'Create new releases and update existing ones matching UPC/EAN in place.',
													'mds-release-studio'
												)
											)
										),
										el(
											'label',
											{
												className:
													'mds-csv-mode-option mds-csv-mode-option--danger',
											},
											el( 'input', {
												type: 'radio',
												name: 'mds_csv_mode',
												value: 'purge_reload',
												checked:
													mode === 'purge_reload',
												onChange() {
													setMode( 'purge_reload' );
												},
											} ),
											el(
												'strong',
												null,
												__(
													'Purge & Reload',
													'mds-release-studio'
												)
											),
											el(
												'span',
												{ className: 'description' },
												isMultisite
													? __(
															'Permanently delete ALL Release and Artist entries on the Hub and configured Spoke sites before importing this CSV. WooCommerce products are not deleted.',
															'mds-release-studio'
													  )
													: __(
															'Permanently delete ALL Release and Artist entries before importing this CSV. WooCommerce products are not deleted.',
															'mds-release-studio'
													  )
											)
										)
									)
								)
							),
							el(
								'tr',
								null,
								el(
									'th',
									{ scope: 'row' },
									el(
										'label',
										{ htmlFor: 'mds_csv_duplicate_mode' },
										__(
											'Duplicate Rules',
											'mds-release-studio'
										)
									)
								),
								el(
									'td',
									null,
									mode === 'upsert' &&
										el(
											'div',
											{ style: { marginBottom: '10px' } },
											el(
												'select',
												{
													id: 'mds_csv_duplicate_mode',
													value: duplicateMode,
													onChange( e ) {
														setDuplicateMode(
															e.target.value
														);
													},
												},
												el(
													'option',
													{ value: 'skip_identical' },
													__(
														'Update changed fields only — skip identical records (Recommended)',
														'mds-release-studio'
													)
												),
												el(
													'option',
													{ value: 'skip_existing' },
													__(
														'Skip all existing UPC/EANs — create new releases only',
														'mds-release-studio'
													)
												),
												el(
													'option',
													{ value: 'overwrite' },
													__(
														'Force overwrite all matching UPC/EANs',
														'mds-release-studio'
													)
												)
											)
										),
									el(
										'label',
										{ htmlFor: 'mds_csv_dedupe_file' },
										el( 'input', {
											type: 'checkbox',
											id: 'mds_csv_dedupe_file',
											checked: dedupeCsv,
											onChange( e ) {
												setDedupeCsv(
													Boolean( e.target.checked )
												);
											},
										} ),
										' ',
										__(
											'Skip duplicate UPC/EAN rows within this CSV file (keep first occurrence)',
											'mds-release-studio'
										)
									)
								)
							)
						)
					),

					mode === 'purge_reload' &&
						el(
							'div',
							{
								className: 'mds-csv-danger-box',
								role: 'region',
								'aria-label': __(
									'Purge Confirmation',
									'mds-release-studio'
								),
							},
							el(
								'p',
								{ className: 'mds-csv-danger-box__title' },
								sprintf(
									/* translators: %1$d: release count, %2$d: artist count. */
									__(
										'Warning: This will permanently delete %1$d releases and %2$d artists before importing.',
										'mds-release-studio'
									),
									counts.releases || 0,
									counts.artists || 0
								)
							),
							el(
								'p',
								null,
								__(
									'Export a CSV backup first if you may need to restore. Type PURGE below to unlock Purge & Reload.',
									'mds-release-studio'
								)
							),
							el(
								'label',
								{
									htmlFor: 'mds_csv_purge_confirm',
									className: 'screen-reader-text',
								},
								__(
									'Type PURGE to confirm',
									'mds-release-studio'
								)
							),
							el( 'input', {
								type: 'text',
								id: 'mds_csv_purge_confirm',
								className: 'regular-text',
								placeholder: 'PURGE',
								value: purgeConfirm,
								onChange( e ) {
									setPurgeConfirm( e.target.value );
								},
							} )
						),

					el(
						'div',
						{ className: 'mds-csv-actions' },
						el(
							Button,
							{
								variant: 'primary',
								disabled: ! canContinueStep1,
								onClick() {
									setStep( 2 );
								},
							},
							isSuggesting
								? __(
										'Analyzing Columns…',
										'mds-release-studio'
								  )
								: __(
										'Next: Review Field Mapping',
										'mds-release-studio'
								  )
						),
						isSuggesting && el( Spinner, null )
					),

					// Standalone Danger Zone (Purge Only)
					el(
						'div',
						{ className: 'mds-csv-standalone-purge' },
						el(
							Button,
							{
								variant: 'link',
								isDestructive: true,
								onClick() {
									setShowDangerZone( ! showDangerZone );
								},
							},
							showDangerZone
								? __(
										'Hide Danger Zone: Purge Catalog Only',
										'mds-release-studio'
								  )
								: __(
										'Danger Zone: Purge All Artists & Releases Without Importing…',
										'mds-release-studio'
								  )
						),
						showDangerZone &&
							el(
								'div',
								{ className: 'mds-csv-danger-box' },
								el(
									'p',
									{ className: 'mds-csv-danger-box__title' },
									__(
										'Purge All Artists & Releases',
										'mds-release-studio'
									)
								),
								el(
									'p',
									null,
									isMultisite
										? __(
												'Permanently deletes every Release and Artist entry on the Hub and all configured Spoke sites. Linked WooCommerce products remain untouched.',
												'mds-release-studio'
										  )
										: __(
												'Permanently deletes every Release and Artist entry on this site. Linked WooCommerce products remain untouched.',
												'mds-release-studio'
										  )
								),
								el(
									'div',
									{
										className:
											'mds-csv-danger-box__controls',
									},
									el(
										'label',
										{
											htmlFor:
												'mds_csv_standalone_purge_confirm',
											className: 'screen-reader-text',
										},
										__(
											'Type PURGE to confirm standalone purge',
											'mds-release-studio'
										)
									),
									el( 'input', {
										type: 'text',
										id: 'mds_csv_standalone_purge_confirm',
										className: 'regular-text',
										placeholder: 'PURGE',
										value: standaloneConfirm,
										disabled: isPurgingOnly,
										onChange( e ) {
											setStandaloneConfirm(
												e.target.value
											);
										},
									} ),
									el(
										Button,
										{
											variant: 'secondary',
											isDestructive: true,
											disabled:
												isPurgingOnly ||
												standaloneConfirm
													.trim()
													.toUpperCase() !== 'PURGE',
											onClick: handleStandalonePurge,
										},
										isPurgingOnly
											? __(
													'Purging…',
													'mds-release-studio'
											  )
											: __(
													'Purge Catalog Now',
													'mds-release-studio'
											  )
									),
									isPurgingOnly && el( Spinner, null )
								)
							)
					)
				),

			// STEP 2: Smart Field Mapping & Dry-Run
			step === 2 &&
				el(
					Fragment,
					null,
					el(
						'div',
						{ className: 'mds-csv-map-toolbar' },
						el(
							'div',
							{ className: 'mds-csv-map-toolbar__left' },
							aiStatus.available &&
								( window.MdsAdminUi &&
								window.MdsAdminUi.AiActionCard
									? el( window.MdsAdminUi.AiActionCard, {
											title: __(
												'AI CSV Column Auto-Mapper',
												'mds-release-studio'
											),
											creditLabel:
												aiStatus.label ||
												__(
													'1 Credit / BYO-LLM',
													'mds-release-studio'
												),
											infoText: __(
												'Analyzes your CSV header row and sample values to automatically map columns to Release Studio catalog fields.',
												'mds-release-studio'
											),
											impactText: __(
												'Preview-only column mapping — no posts or catalog records are imported until you review every mapped column and confirm the import.',
												'mds-release-studio'
											),
											actionLabel: sprintf(
												/* translators: %s: AI provider label. */
												__(
													'Ask AI to Map Columns (%s)',
													'mds-release-studio'
												),
												aiStatus.label
											),
											busyLabel: __(
												'Asking AI…',
												'mds-release-studio'
											),
											busy: isAiMapping,
											onAction: handleAiAssist,
									  } )
									: el(
											Button,
											{
												variant: 'secondary',
												className: 'mds-ui-ai-btn',
												disabled: isAiMapping,
												onClick: handleAiAssist,
											},
											window.MdsAdminUi &&
												window.MdsAdminUi.AiIcon
												? el(
														window.MdsAdminUi
															.AiIcon,
														{ size: 15 }
												  )
												: null,
											isAiMapping
												? __(
														'Asking AI…',
														'mds-release-studio'
												  )
												: sprintf(
														/* translators: %s: AI provider label. */
														__(
															'Ask AI to Map Columns (%s)',
															'mds-release-studio'
														),
														aiStatus.label
												  )
									  ) ),
							isAiMapping && el( Spinner, null ),
							el(
								Button,
								{
									variant: 'tertiary',
									disabled: isSuggesting || isAiMapping,
									onClick() {
										requestHeuristicMapping(
											headers,
											rows
										);
									},
								},
								__( 'Reset Auto-Mapping', 'mds-release-studio' )
							)
						),
						el(
							'div',
							{ className: 'mds-csv-map-toolbar__right' },
							el(
								'label',
								{ htmlFor: 'mds_csv_default_type' },
								__(
									'Default Release Type Fallback:',
									'mds-release-studio'
								)
							),
							el(
								'select',
								{
									id: 'mds_csv_default_type',
									value: defaultReleaseType,
									onChange( e ) {
										setDefaultReleaseType( e.target.value );
									},
								},
								el(
									'option',
									{ value: '' },
									__(
										'— None (Require CSV Column) —',
										'mds-release-studio'
									)
								),
								releaseTypes.map( function ( typeName ) {
									return el(
										'option',
										{ key: typeName, value: typeName },
										typeName
									);
								} )
							)
						)
					),

					// Dry-run summary strip
					el(
						'div',
						{ className: 'mds-csv-dryrun' },
						el(
							'div',
							{ className: 'mds-csv-dryrun__item is-ok' },
							el( 'strong', null, String( dryRun.ready ) ),
							el(
								'span',
								null,
								__( 'Ready to Import', 'mds-release-studio' )
							)
						),
						el(
							'div',
							{
								className:
									'mds-csv-dryrun__item' +
									( dryRun.missingUpc ? ' is-warn' : '' ),
							},
							el( 'strong', null, String( dryRun.missingUpc ) ),
							el(
								'span',
								null,
								__( 'Missing UPC/EAN', 'mds-release-studio' )
							)
						),
						el(
							'div',
							{
								className:
									'mds-csv-dryrun__item' +
									( dryRun.missingType ? ' is-warn' : '' ),
							},
							el( 'strong', null, String( dryRun.missingType ) ),
							el(
								'span',
								null,
								__(
									'Missing Release Type',
									'mds-release-studio'
								)
							)
						),
						el(
							'div',
							{
								className:
									'mds-csv-dryrun__item' +
									( dryRun.duplicateUpcs ? ' is-warn' : '' ),
							},
							el(
								'strong',
								null,
								String( dryRun.duplicateUpcs )
							),
							el(
								'span',
								null,
								__(
									'Duplicate UPCs in CSV',
									'mds-release-studio'
								)
							)
						)
					),

					! hasRequiredMapping &&
						el(
							Notice,
							{ status: 'warning', isDismissible: false },
							__(
								'Map a column to UPC/EAN and either map a Release Type column or choose a Default Release Type Fallback above to continue.',
								'mds-release-studio'
							)
						),

					el(
						'table',
						{ className: 'widefat striped mds-csv-map-table' },
						el(
							'thead',
							null,
							el(
								'tr',
								null,
								el(
									'th',
									null,
									__( 'CSV Column', 'mds-release-studio' )
								),
								el(
									'th',
									null,
									__( 'Sample Values', 'mds-release-studio' )
								),
								el(
									'th',
									null,
									__(
										'Target MDS Field',
										'mds-release-studio'
									)
								),
								el(
									'th',
									null,
									__( 'Match', 'mds-release-studio' )
								)
							)
						),
						el(
							'tbody',
							null,
							headers.map( function ( header, idx ) {
								const item = mappings[ idx ] || {
									index: idx,
									header,
									target: '',
									confidence: 'none',
									reason: '',
								};
								const samples = sampleColumnValues( rows, idx );
								return el(
									'tr',
									{ key: idx },
									el(
										'td',
										{ className: 'mds-csv-col-header' },
										el( 'strong', null, header )
									),
									el(
										'td',
										{ className: 'mds-csv-col-samples' },
										samples.length
											? samples.map(
													function ( s, sIdx ) {
														return el(
															'code',
															{
																key: sIdx,
																className:
																	'mds-csv-sample-chip',
															},
															s
														);
													}
											  )
											: el(
													'em',
													null,
													__(
														'(empty)',
														'mds-release-studio'
													)
											  )
									),
									el(
										'td',
										null,
										el(
											'select',
											{
												'aria-label': sprintf(
													/* translators: %s: CSV column header name. */
													__(
														'Target MDS field for %s',
														'mds-release-studio'
													),
													header
												),
												value: item.target || '',
												onChange( e ) {
													updateColumnTarget(
														idx,
														e.target.value
													);
												},
											},
											targetFieldOptions.map(
												function ( opt ) {
													return el(
														'option',
														{
															key: opt.value,
															value: opt.value,
														},
														opt.label
													);
												}
											)
										)
									),
									el(
										'td',
										null,
										el( ConfidenceBadge, {
											confidence: item.confidence,
											reason: item.reason,
										} )
									)
								);
							} )
						)
					),

					el(
						'div',
						{ className: 'mds-csv-actions' },
						el(
							Button,
							{
								variant: 'secondary',
								onClick() {
									setStep( 1 );
								},
							},
							__( 'Back', 'mds-release-studio' )
						),
						el(
							Button,
							{
								variant: 'primary',
								isDestructive: mode === 'purge_reload',
								disabled:
									! hasRequiredMapping || dryRun.ready === 0,
								onClick: handleStartImport,
							},
							mode === 'purge_reload'
								? sprintf(
										/* translators: %d: row count. */
										__(
											'Purge Catalog & Import %d Releases',
											'mds-release-studio'
										),
										dryRun.ready
								  )
								: sprintf(
										/* translators: %d: row count. */
										__(
											'Start Import (%d Releases)',
											'mds-release-studio'
										),
										dryRun.ready
								  )
						)
					)
				),

			// STEP 3: Batched Execution & Progress
			step === 3 &&
				el(
					'div',
					{ className: 'mds-csv-progress-panel' },
					el(
						'h3',
						null,
						phaseLabel || __( 'Running…', 'mds-release-studio' )
					),
					el(
						'div',
						{
							className: 'mds-csv-progressbar',
							role: 'progressbar',
							'aria-valuemin': 0,
							'aria-valuemax': 100,
							'aria-valuenow': progressPct,
						},
						el( 'div', {
							className: 'mds-csv-progressbar__fill',
							style: { width: progressPct + '%' },
						} )
					),
					el(
						'p',
						{ className: 'mds-csv-progressbar__pct' },
						progressPct + '%'
					),

					runResult &&
						el(
							Fragment,
							null,
							el(
								'div',
								{ className: 'mds-csv-dryrun' },
								el(
									'div',
									{ className: 'mds-csv-dryrun__item is-ok' },
									el(
										'strong',
										null,
										String( runResult.created )
									),
									el(
										'span',
										null,
										__( 'Created', 'mds-release-studio' )
									)
								),
								el(
									'div',
									{ className: 'mds-csv-dryrun__item is-ok' },
									el(
										'strong',
										null,
										String( runResult.updated )
									),
									el(
										'span',
										null,
										__( 'Updated', 'mds-release-studio' )
									)
								),
								runResult.artistsRestored > 0 &&
									el(
										'div',
										{
											className:
												'mds-csv-dryrun__item is-ok',
										},
										el(
											'strong',
											null,
											String( runResult.artistsRestored )
										),
										el(
											'span',
											null,
											__(
												'Artists Restored',
												'mds-release-studio'
											)
										)
									),
								el(
									'div',
									{ className: 'mds-csv-dryrun__item' },
									el(
										'strong',
										null,
										String(
											( runResult.unchanged || 0 ) +
												( runResult.skippedExisting ||
													0 ) +
												( runResult.skippedCsvDupes ||
													0 )
										)
									),
									el(
										'span',
										null,
										sprintf(
											/* translators: %1$d: identical count, %2$d: existing-skipped count, %3$d: duplicate CSV row count. */
											__(
												'Skipped (%1$d identical, %2$d existing, %3$d CSV dupes)',
												'mds-release-studio'
											),
											runResult.unchanged || 0,
											runResult.skippedExisting || 0,
											runResult.skippedCsvDupes || 0
										)
									)
								),
								mode === 'purge_reload' &&
									el(
										'div',
										{ className: 'mds-csv-dryrun__item' },
										el(
											'strong',
											null,
											String(
												runResult.purgedHub +
													runResult.purgedSpokes
											)
										),
										el(
											'span',
											null,
											__(
												'Purged Before Import',
												'mds-release-studio'
											)
										)
									),
								el(
									'div',
									{
										className:
											'mds-csv-dryrun__item' +
											( runResult.errors.length
												? ' is-warn'
												: '' ),
									},
									el(
										'strong',
										null,
										String( runResult.errors.length )
									),
									el(
										'span',
										null,
										__( 'Errors', 'mds-release-studio' )
									)
								)
							),

							runResult.errors.length > 0 &&
								el(
									'details',
									{
										className: 'mds-csv-errors-log',
										open: true,
									},
									el(
										'summary',
										null,
										sprintf(
											/* translators: %d: error count. */
											__(
												'Row Errors (%d)',
												'mds-release-studio'
											),
											runResult.errors.length
										)
									),
									el(
										'ul',
										null,
										runResult.errors.map(
											function ( errText, eIdx ) {
												return el(
													'li',
													{ key: eIdx },
													errText
												);
											}
										)
									)
								),

							el(
								'div',
								{ className: 'mds-csv-actions' },
								el(
									Button,
									{
										variant: 'primary',
										disabled: isRunning,
										onClick: resetWizard,
									},
									__(
										'Import Another File',
										'mds-release-studio'
									)
								)
							)
						)
				)
		);
	}

	document.addEventListener( 'DOMContentLoaded', function () {
		// Wire up Export Options format switcher (CSV / JSON / XML).
		const exportFormatSelect =
			document.getElementById( 'mds_export_format' );
		const exportSubmitBtn = document.getElementById(
			'mds_export_submit_btn'
		);
		if ( exportFormatSelect && exportSubmitBtn ) {
			const syncExportFormatUi = function () {
				const fmt = exportFormatSelect.value || 'csv';
				const isCsv = fmt === 'csv';
				const csvOnlyEls = document.querySelectorAll(
					'.mds-export-csv-only'
				);
				csvOnlyEls.forEach( function ( node ) {
					node.style.display = isCsv ? '' : 'none';
				} );
				if ( fmt === 'json' ) {
					exportSubmitBtn.textContent = __(
						'Export to JSON',
						'mds-release-studio'
					);
				} else if ( fmt === 'xml' ) {
					exportSubmitBtn.textContent = __(
						'Export to XML',
						'mds-release-studio'
					);
				} else {
					exportSubmitBtn.textContent = __(
						'Export to CSV',
						'mds-release-studio'
					);
				}
			};
			exportFormatSelect.addEventListener( 'change', syncExportFormatUi );
			syncExportFormatUi();
		}

		const pageMount = document.getElementById( 'mds-rs-csv-page-root' );
		if ( pageMount && window.MdsAdminUi && window.MdsAdminUi.PageShell ) {
			if ( typeof createRoot === 'function' ) {
				createRoot( pageMount ).render( el( CsvPageApp, null ) );
			} else if ( typeof render === 'function' ) {
				render( el( CsvPageApp, null ), pageMount );
			}
		} else {
			[ 'mds-csv-export-source', 'mds-csv-import-source' ].forEach(
				function ( id ) {
					const source = document.getElementById( id );
					if ( source ) {
						source.hidden = false;
						source.removeAttribute( 'hidden' );
					}
				}
			);
		}

		const mount = document.getElementById( 'mds-csv-wizard-root' );
		if ( ! mount ) {
			return;
		}
		if ( typeof createRoot === 'function' ) {
			createRoot( mount ).render( el( CsvWizardApp, null ) );
		} else if ( typeof render === 'function' ) {
			render( el( CsvWizardApp, null ), mount );
		}
	} );
} )();
