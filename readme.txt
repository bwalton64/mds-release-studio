=== MDS Release Studio ===
Contributors: bwalton64
Tags: music, discography, artists, releases, streaming
Requires at least: 7.0
Tested up to: 7.x
Requires PHP: 8.0
Stable tag: 3.8.1
License: GPLv3 or later
License URI: https://www.gnu.org/licenses/gpl-3.0.html

Create and manage a standalone WordPress music catalog with Artist and Label workspaces, guided setup, Release and Artist editing, discography, streaming and purchase links, native audio previews, and configurable public displays.

== Description ==

MDS Release Studio provides the core music catalog for Artists and Releases without requiring a companion plugin. It adds dedicated **Release Studio**, **Releases**, and **Artists** workspaces; Release Types, Media Formats, and Release Tags; UPC/EAN and industry identifiers; artwork; labels and distributors; streaming and purchase links; and native audio previews.

The **Release Studio Dashboard** opens in Artist mode with a draft-first setup runway, next actions, active work, upcoming Releases, an attention queue, and recent work. Administrators can switch to Label mode for a searchable, filterable, sortable Release pipeline with readiness checks and private saved views.

Release Studio includes theme-aware Release, Artist, and Release Archive pages. Four WordPress blocks are available in the **Release Studio** category:

* **Release Meta** displays Release details and identifiers.
* **Release Links** displays listening and purchase choices.
* **Release Player** displays the standard native audio preview.
* **Artist Discography** displays an Artist's Releases as cards or a list.

Release Studio owns the standalone catalog and the neutral extension points used by optional MDS plugins. Optional companions can add provider, presentation, transfer, and commercial tools without becoming a requirement for core catalog workflows.

On WordPress Multisite, the writable Hub can synchronize Release and Artist records to read-only Spoke sites when the plugin is active across those sites. Release Studio clears supported page caches after catalog changes.

== Installation ==

1. Upload the `mds-release-studio` folder to `wp-content/plugins`, or upload the plugin ZIP through **Plugins Ã¢â€ â€™ Add New Ã¢â€ â€™ Upload Plugin**.
2. Activate **Release Studio**.
3. Open **Release Studio Ã¢â€ â€™ Dashboard**. New users can complete the Artist runway; administrators can switch to **Label** mode.
4. Review **Release Studio Ã¢â€ â€™ Settings Ã¢â€ â€™ General** before publishing.
5. Create records under **Release Studio Ã¢â€ â€™ Artists** and **Release Studio Ã¢â€ â€™ Releases**.

== Frequently Asked Questions ==

= Do I need another plugin to use Release Studio? =

No. Release Studio is standalone. Optional MDS plugins can add tools when installed, but the core catalog, editing, dashboard, and public displays work without them.

= What is the difference between Artist and Label mode? =

Artist mode is a personal, action-led workspace for creating and completing catalog work. Label mode is available to administrators and adds a catalog-wide pipeline with search, filters, sorting, readiness, pagination, and private saved views.

= Does the setup workflow publish my Artist or Release? =

No. Setup creates drafts so you can complete and review them before publishing.

= Are catalog state and WordPress status the same? =

No. The UPC/EAN and release date determine the catalog state. Draft, pending, future, private, published, and trashed are independent WordPress editorial states.

= Can I select a custom archive page? =

Yes. Open **Release Studio Ã¢â€ â€™ Settings Ã¢â€ â€™ General** and choose a published WordPress page under **Custom Discography / Archive Page**.

= Can I use Release Studio on WordPress Multisite? =

Yes. Manage records on the Hub site and activate Release Studio on Spoke sites that should receive read-only copies.

= Does Release Studio support AI crawler policies? =

Yes. **Release Studio Ã¢â€ â€™ Settings Ã¢â€ â€™ General** includes crawler-protection and licensing-policy controls for catalog pages.

== Changelog ==
= 3.8.1 =
* Made TracklistStore::get_tracklist() authoritatively hydrate every row live from its bound Master Track CPT (TrackModel::hydrate_row_from_master) for splits, master_splits, sync, audio sources, ISRC/ISWC, and 1:N linked Lyric Sheets — eliminating split-brain.
* Added TrackModel::find_by_isrc() and find_by_normalized_title() auto-binding on read plus an Edit Track direct action link on Release -> Tracks rows.

= 3.8.0 =
* Enabled Unified Title Bar and search/filter dropdowns on Tracks and Lyrics list and edit screens.
* Upgraded Edit Track and Edit Lyric Sheet to React + MDS Admin UI SDK editors (js/track-editor.js, js/lyric-editor.js) with tooltips on every field, FormTokenField tag-cloud selectors, and AJAX REST endpoints (/mds/v1/tracks/{id}, /mds/v1/lyrics/{id}).
* Added 1:N Track-to-Lyrics linking so a single Master Track can own multiple Lyric Sheet variations, plus unified full-length audio sources (SoundCloud URN, Local Media Library upload, Dropbox/Google Drive direct-stream URL normalization).

= 3.7.0 =
* Added admin-only Master Lyrics CPT (lyric) with variation support (Original, Radio Edit, Clean, Disco Mix, etc.), bidirectional sync to Master Tracks & Releases, and one-time idempotent migration.
* Moved Tracks and Lyrics above Releases in the Release Studio admin menu and top navigation bar.
* Added admin-only Streaming Providers taxonomy (streaming_provider) under Attributes with editable brand colors, Font Awesome icons, aliases, and verified {artist}/{title}/{album}/{isrc} search URL templates used as defaults until overwritten by Lookup.
* Synced Settings -> Block Defaults provider edits and CSV/XML importers with StreamingProviderTaxonomy, and updated Free Core LyricsStore to key by track_id.

= 3.6.1 =
* Made Master Track CPT (track) the bidirectional SSOT for ISRC, ISWC, PRO Work IDs, duration, SoundCloud URN, streaming links, splits, master splits, sync metadata, and lyrics.
* Bound track_id back onto Release tracklist rows and propagated updates across all sibling Releases sharing a Master Track while preserving each Release’s disc, track number, and version title.

= 3.6.0 =
* Added admin-only Master Track CPT (track) under Release Studio -> Tracks with automatic ISRC-deduplicated migration of existing Release tracklists, PRO Work IDs storage, and cross-release tracking.
* Added admin-only Royalty Societies taxonomy (royalty_society) seeded with 22 global PROs/CMOs under Attributes -> Royalty Societies.
* Added Royalty Society (PRO / CMO) dropdown directly under IPI Number on Artist -> Info so Release Splits inherit Artist and Label IPI/PRO automatically.

= 3.5.0 =
* Added admin-only Distributors taxonomy (release_distributor) seeded with 21 indie & pro distributors under Attributes -> Distributors and converted the Release Distributor field to a taxonomy-backed dropdown.
* Renamed Tracklist tab to Tracks, moved Up/Down arrows into the # column, and standardized row actions to single-line pipe-separated inline text links.
* Made ISRC/ISWC lookups non-destructive (updated non-empty values take precedence; existing values are never cleared with empty).
* Added per-track Streaming Links modal for EPs and Albums (Singles continue using the main Release Streaming & Audio links) and wired individual Track Lookup to pre-populate with ISRC or Artist + Title.

= 3.4.5 =
* Removed the retired Streaming & Audio -> Audio Providers editor slot now superseded by native iTunes/Deezer audio previews.

= 3.4.4 =
* Synced TracklistStore::save_tracklist() to write both _mds_rs_tracklist and _mds_md_tracklist while preserving companion splits/master_splits/credits/sync fields so ISRCs and ISWCs never disappear on Update.
* Added Look Up ISRCs & ISWCs header button and per-track Lookup button in the Tracklist editor, and widened Track Title, ISRC, and ISWC columns.

= 3.4.3 =
* Added non-destructive AJAX save (js/cpt-ajax-save.js) for Release, Artist, and Label CPT editors so Publish/Update/Save Draft persists without hard page reloads, preserves active tab state, refreshes nonces/permalinks in-place, and surfaces validation errors inline.

= 3.4.2 =
* Bumped Dashboard cache key to mds_rs_dashboard_data_v5, derived hasArtists/hasReleases defensively, and auto-detected existing Artist/Release posts in ArtistOnboarding.
* Rendered mds-rs/release-player via render_block() in Release live previews, included SDK/player CSS, and loaded Font Awesome in preview iframes and Gutenberg enqueue_block_assets.

= 3.4.1 =
* Fixed wp_die() when saving a new or draft Release without a UPC/EAN or Release Type by scoping strict validation to publish/future statuses.
* Fixed Label, Artist, and Release permalinks not updating on save by rendering a hidden #post_name input for WordPress inline permalink editing.
* Invalidated the Dashboard report transient immediately when Release, Artist, or Label post metadata or taxonomy terms change.

= 3.4.0 =
* Added Import Label Discography button and selection modal in Label Editor -> Roster & Catalog -> Label Releases powered by Cloud Gateway Sonovault.

= 3.3.3 =
* Persisted Label Details (including IPI Number) on WordPress Update/Publish via nonce-verified save_post_label handling in AdminInterface.
* Converted Country or Region on the Label CPT editor to a native dropdown (SelectControl) and added plain-English tooltips across all Label Identity, Industry & Delivery, and Rights & Publishing fields.

= 3.3.2 =
* Fixed ReferenceError (form is not defined) in the Label CPT editor IPI Number field by reading from the identity state object.

= 3.3.1 =
* Consolidated Artist IPI into canonical _mds_artist_ipi post meta on the Artist Info tab and standardized Label IPI on _mds_label_ipi (removing duplicate Default Publisher IPI).

= 3.3.0 =
* Rebuilt the Release Studio Dashboard into a focused, layman-first workspace with all-entity Needs Attention (Releases, Artists, Labels), Jump-to-Record search, conditional Upcoming Releases, and a clean PageShell header.
* Overhauled Release, Artist, and Label CPT editors using unified SDK StandardCard, SettingsTable, SubmenuToolbar, ActionButton, and LinkButton components with full ISWC support.
* Renamed the Manage menu group to Attributes and retired the redundant Add-ons navigation group.
* Enhanced ReadinessEvaluator with unified Required and Growth summaries across Releases, Artists, and Labels.

= 3.2.4 =
* Fixed: Made proxied Help tray topic cards show useful descriptions and authoritative documentation excerpts consistently, with safe fallback when relay transport is unavailable.
= 3.2.3 =
* Added the action-led Artist dashboard and draft-first setup runway with pause and resume support.
* Added the administrator-only Label pipeline with filtering, readiness, pagination, and private saved views.
* Consolidated Release and Artist editing, dashboard, settings, block, and frontend presentation around the current Release Studio design system.
* Updated shared help, administration controls, native blocks, and browser-test coverage.
= 3.2.1 =
* Synced shared UI SDK v2.0 updates from `mds-cloud-gateway`.
= 3.2.0 =
* Synced UI SDK v2.0 (`mds-admin-ui.js`/`css`, `AdminUiLoader`) and refined Settings SPA (`AI & Content Protection`).
* Updated Gutenberg blocks, frontend templates, `CachePolicy`, `ReleaseSearch`, `MultisiteTransport`, and `SecretRegistry`.
* Achieved 0 WPCS/PHPCS errors and passed full WCAG 2.2 AA & Studio Modal Playwright E2E suite.
= 3.1.1 =
* Hardened REST API settings, audio embed sanitization, admin preview iframe sandboxing, JSON-LD escaping, and uninstall storage cleanup parity.
* Aligned TDM compliance settings, Artist UUID lookups, and WP.org Clean Core decoupling across blocks, shortcodes, and admin SPAs.

= 3.1.0 =
* Audience-specific Dashboard, Settings, and grouped Toolkit workflows on the shared `sdk/ui/` SDK, with neutral `ExtensionApi` v3.0.0 and portal contribution slots.

= 3.0.1 =
* Stability and compatibility updates for WordPress 7.x and PHP 8.0+.

= 3.0.0 =
* Streamlined Release Studio into a 100% standalone, WordPress.org-pristine catalog core with neutral extension hooks and `ExtensionApi` v3.0.0.

= 2.3.1 =
* Force live Multisite Topology refresh on Settings screen so Store spokes (Store Studio / WooCommerce) appear immediately.

= 2.3.0 =
* Added unified compact header & quick-nav bar across Release/Artist CPT list, Classic editor, and taxonomy screens; tokenized Settings/Dashboard/Import-Export shells via --mds-admin-* custom properties; bundled WordPress.org-pristine UI SDK v1.2.0; removed legacy GatewayBridge.

= 2.2.0 =

* Renamed the top-level WordPress admin menu to **Release Studio** and added a native React **Dashboard** as the default landing page (catalog KPIs, completeness health checklist, recent releases, active theme scheme, and Multisite Hub/Spoke status).
* Added a dedicated **Release Archive Template** panel under **Release Studio > Settings > Default Templates** with full styling controls, live preview, and **Designated Archive Page** routing (assign any published WordPress Page in any language to inherit its slug, title, intro content, and navigation menu highlighting).
* Registered native WordPress 7.x block templates (`archive-release`, `single-release`, `single-artist`) via `register_block_template()` for Site Editor and built-in Template Selector support.
* Upgraded `ThemeScheme` with multi-source detection (**Elementor Active Kit**, **Bricks Theme Styles**, **WordPress Global Styles**, **Kadence/Astra/GeneratePress**), automatic color-override baseline resets on theme/scheme switch, and a unified `ThemeSchemeBar` across Default Templates and Block Defaults.
* Replaced `dashicons-album` everywhere with the official **Musty Dungeon Studios** SVG/PNG logo (`BrandIcon` + `ExtensionApi` helpers + GitHub updater modal icons), retired user-facing "Fallback" terminology, completed 5-widget Elementor parity, added Breakdance detection, and updated licensing to **GPL-3.0-or-later**.

= 2.1.0 =

* Added the native **Catalog / Discography Explorer** (`mds-rs/catalog-explorer` Gutenberg block, `[catalog-explorer]` shortcode, `GET /mds/v1/catalog` public REST endpoint) with server-rendered initial load, live search (title, artist, UPC/EAN), faceted filters (Artist, Release Type, Year, Release Tags, Record Label, Media Format), sorting, active filter chips, bookmarkable URL query sync, configurable **Numbered Pagination** or **Load More**, inline 1-click JIT Audio Preview buttons, and an optional **Use Catalog Explorer on `/release/` Archive Page** toggle in **Default Templates**.
* Renamed `CsvHandler` Ã¢â€ â€™ `ImportExportHandler` and `CsvFieldMapper` Ã¢â€ â€™ `ImportFieldMapper` for format-agnostic CSV/JSON/XML import/export support.
* Moved direct Gemini/OpenAI LLM column mapping out of Free Core into companion `mds-metadata` via neutral `mds_rs_import_ai_status` / `mds_rs_import_ai_map_columns` filters for a 100% self-contained, Clean-Core WordPress.org experience.

= 2.0.4 =

* Added **Release Player** (`show_player` + `player` slot) to **Releases > Settings > Default Templates** and automatic Release fallback pages (`templates/release-fallback.php`, Live Release Preview), suppressed automatically when `mds-rs/release-player` or `[release-player]` is placed manually in post content.
* Replaced the **Component Order** dropdown in **Default Templates > Component Visibility & Order** with a visual stack-order list featuring **Up / Down arrow buttons**, inline Show/Hide toggles, `wp.a11y.speak()` announcements, and live Release Player preview.
* Added the `mds-rs/release-editor/upc-actions` SlotFill, live editor state accessor (`window.mdsRsGetReleaseEditorState`), and `mds-rs:apply-release-metadata` CustomEvent bridge for companion metadata plugins.

= 2.0.2 =

* Redesigned **Releases > Import/Export** to match **Releases > Settings** with a 3-step React Import Wizard (**Upload & Mode > Map Columns & Validate > Run Import**).
* Added **Purge & Reload** and standalone **Danger Zone: Purge Catalog Only** (`POST /mds/v1/csv/purge`) with mandatory `"PURGE"` confirmation, batched Hub + Multisite Spoke cleanup, and protection for WooCommerce `product` posts.
* Added **Smart Column Mapping** (header synonyms + sample-data sniffing for DistroKid, TuneCore, CD Baby, Symphonic, Bandcamp, and Export) plus optional AI assistance via Google Gemini (`MDS_RS_GEMINI_API_KEY`), OpenAI (`MDS_RS_OPENAI_API_KEY`), or `mds_rs_csv_ai_map_columns`.
* Added **Duplicate & Identical-Record Rules** (skip identical records without DB writes or Spoke syncs, skip all existing UPCs, or force overwrite, plus within-CSV UPC deduplication).
* Added **Multi-Format Export & Restore (CSV / JSON / XML)** with Artist, Release Type, and Status filters, Excel-safe UTF-8 BOM, separate `{Provider} Link` columns, a Blank CSV Template download, and lossless JSON/XML backup restoration (including Artist profiles and multi-format `buy_now_links`) with XXE/DOCTYPE protection.

= 2.0.1 =

* Fixed Network Admin settings save (`NetworkAdmin::register_hooks()`) where the form action name did not match the hooked `network_admin_edit_mds_rs_save_network_settings` handler.
* Added centralized native WordPress `Update URI` GitHub Releases updater (`GitHubUpdater` + `ExtensionApi::register_github_updater()`) supporting private repos via `MDS_RS_GITHUB_TOKEN` and public repos with zero token.

= 2.0.0 =

* Introduced the versioned `MDS\ReleaseStudio\Api\ExtensionApi` (`2.0.0`) facade, Unified Audio API (`AudioApi`), and mobile-first **Release Player** (`mds-rs/release-player` / `[release-player]`) with built-in HTML5 preview fallback.
* Added automatic theme color-scheme detection (`ThemeScheme`) via WordPress Global Styles (`theme.json`), sticky real-time **Live Preview** and starter presets (**Auto-Match Theme**, **Twenty Twenty-Five Ã¢â‚¬â€ Light**, **Twenty Twenty-Five Ã¢â‚¬â€ Evening**) across both **Block Defaults** and **Default Templates**, and a unified theme-swatch color picker across all four Gutenberg blocks.
* Upgraded Hub-and-Spoke Multisite synchronization with a transport-agnostic `SyncTransportInterface`, asynchronous `SyncQueue` (Action Scheduler with WP-Cron fallback), and lifecycle mirroring (`trash`/`untrash`/`delete`).
* Replaced legacy Release and Artist meta boxes with tabbed native React workspaces, added Live Preview modals, Cache Management (9 cache plugins), 2-tier Artist/Release routing, and Media Formats multi-format Buy Now modals.
* Retired the legacy `Audio Player Manager` tab and `MDS_RS_*` global class aliases; see `changelog.md` for full details.

= 1.0.0 =
Includes Release and Artist content types, Release Meta / Release Links / Release Player / Artist Discography blocks and shortcodes, theme-aware Default Templates and Block Defaults with Live Preview, Hub-and-Spoke Multisite sync with Virtual Media, CSV import/export, 9-plugin Cache Management, and WordPress Abilities API integration. See the bundled `changelog.md` for the full version history.
