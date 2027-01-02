# Changelog

## [Unreleased]

## [3.9.0] - 2027-01-02

### Added
- Registered the hierarchical `split_role` taxonomy (`SplitRoleTaxonomy`) under **Attributes -> Split Roles** with documented CWR/DDEX composition and master role acronyms.
- Added Artist and Label CPT comboboxes (`<datalist>` with free-text fallback) plus inline **Link** buttons next to every IPI Number and PRO/CMO input in **Edit Track -> Splits** that auto-sync from the linked entity.
- Added **Translations** storage (`_mds_lyric_translations`) and display under Time-Synced Lyrics in **Edit Lyric Sheet**.
- Added **Export Linked Lyrics** bar (`.lrc`, Apple `.ttml`, Musixmatch, USCO, DistroKid Plain) in **Edit Track -> Track Details**.

### Changed
- Unified Track, Lyric, and Release editing (Option A): removed duplicate Release-side Lyrics/Splits/Sync modals in **Release -> Tracks** so Master Track CPT is the single source of truth; renamed Track editor tabs to **Track Details**, **Splits**, and **Sync & Metadata**.
- Moved **Full-Length Audio Sources** into **Edit Track -> Sync & Metadata** with searchable SoundCloud lookup (storing `_mds_track_soundcloud_urn` and `_mds_track_soundcloud_title` with read-only track name display), field tooltips, and SDK `AiIcon` on AI action buttons.
- Simplified **Edit Lyric Sheet** to a single **Lyrics Details** metabox with a unified **Lyrics Tools** card at the top and native WordPress Publish/Update (removing the duplicate Save button).
- Updated **Apply 50/50 Artist & Label Template** in **Splits** to distribute shares equally (`50/50`) with linked IPI/PRO values.

## [3.8.1] - 2027-01-01

### Fixed
- Made TracklistStore::get_tracklist() authoritatively hydrate every row live from its bound Master Track CPT (TrackModel::hydrate_row_from_master) for splits, master_splits, sync, audio sources, ISRC/ISWC, and 1:N linked Lyric Sheets — eliminating split-brain.
- Added TrackModel::find_by_isrc() and find_by_normalized_title() auto-binding on read plus an Edit Track direct action link on Release -> Tracks rows.

## [3.8.0] - 2027-01-01

### Added
- Enabled Unified Title Bar and search/filter dropdowns on Tracks and Lyrics list and edit screens.
- Upgraded Edit Track and Edit Lyric Sheet to React + MDS Admin UI SDK editors (js/track-editor.js, js/lyric-editor.js) with tooltips on every field, FormTokenField tag-cloud selectors, and AJAX REST endpoints (/mds/v1/tracks/{id}, /mds/v1/lyrics/{id}).
- Added 1:N Track-to-Lyrics linking so a single Master Track can own multiple Lyric Sheet variations, plus unified full-length audio sources (SoundCloud URN, Local Media Library upload, Dropbox/Google Drive direct-stream URL normalization).

## [3.7.0] - 2027-01-01

### Added & Fixed
- Added admin-only Master Lyrics CPT (lyric) with variation support (Original, Radio Edit, Clean, Disco Mix, etc.), bidirectional sync to Master Tracks & Releases, and one-time idempotent migration.
- Moved Tracks and Lyrics above Releases in the Release Studio admin menu and top navigation bar.
- Added admin-only Streaming Providers taxonomy (streaming_provider) under Attributes with editable brand colors, Font Awesome icons, aliases, and verified {artist}/{title}/{album}/{isrc} search URL templates used as defaults until overwritten by Lookup.
- Synced Settings -> Block Defaults provider edits and CSV/XML importers with StreamingProviderTaxonomy, and updated Free Core LyricsStore to key by track_id.

## [3.6.1] - 2026-12-31

### Fixed
- Made Master Track CPT (track) the bidirectional SSOT for ISRC, ISWC, PRO Work IDs, duration, SoundCloud URN, streaming links, splits, master splits, sync metadata, and lyrics.
- Bound track_id back onto Release tracklist rows and propagated updates across all sibling Releases sharing a Master Track while preserving each Release’s disc, track number, and version title.

## [3.6.0] - 2026-12-31

### Added & Fixed
- Added admin-only Master Track CPT (track) under Release Studio -> Tracks with automatic ISRC-deduplicated migration of existing Release tracklists, PRO Work IDs storage, and cross-release tracking.
- Added admin-only Royalty Societies taxonomy (royalty_society) seeded with 22 global PROs/CMOs under Attributes -> Royalty Societies.
- Added Royalty Society (PRO / CMO) dropdown directly under IPI Number on Artist -> Info so Release Splits inherit Artist and Label IPI/PRO automatically.

## [3.5.0] - 2026-12-31

### Added & Changed
- Added admin-only Distributors taxonomy (release_distributor) seeded with 21 indie & pro distributors under Attributes -> Distributors and converted the Release Distributor field to a taxonomy-backed dropdown.
- Renamed Tracklist tab to Tracks, moved Up/Down arrows into the # column, and standardized row actions to single-line pipe-separated inline text links.
- Made ISRC/ISWC lookups non-destructive (updated non-empty values take precedence; existing values are never cleared with empty).
- Added per-track Streaming Links modal for EPs and Albums (Singles continue using the main Release Streaming & Audio links) and wired individual Track Lookup to pre-populate with ISRC or Artist + Title.

## [3.4.5] - 2026-12-30

### Changed & Fixed
- Removed the retired Streaming & Audio -> Audio Providers editor slot now superseded by native iTunes/Deezer audio previews.

## [3.4.4] - 2026-12-29

### Fixed
- Synced TracklistStore::save_tracklist() to write both _mds_rs_tracklist and _mds_md_tracklist while preserving companion splits/master_splits/credits/sync fields so ISRCs and ISWCs never disappear on Update.
- Added Look Up ISRCs & ISWCs header button and per-track Lookup button in the Tracklist editor, and widened Track Title, ISRC, and ISWC columns.

## [3.4.3] - 2026-12-29

### Fixed
- Added non-destructive AJAX save (js/cpt-ajax-save.js) for Release, Artist, and Label CPT editors so Publish/Update/Save Draft persists without hard page reloads, preserves active tab state, refreshes nonces/permalinks in-place, and surfaces validation errors inline.

## [3.4.2] - 2026-12-29

### Fixed
- Bumped Dashboard cache key to mds_rs_dashboard_data_v5, derived hasArtists/hasReleases defensively, and auto-detected existing Artist/Release posts in ArtistOnboarding.
- Rendered mds-rs/release-player via render_block() in Release live previews, included SDK/player CSS, and loaded Font Awesome in preview iframes and Gutenberg enqueue_block_assets.

## [3.4.1] - 2026-12-29

### Fixed
- Fixed wp_die() when saving a new or draft Release without a UPC/EAN or Release Type by scoping strict validation to publish/future statuses.
- Fixed Label, Artist, and Release permalinks not updating on save by rendering a hidden #post_name input for WordPress inline permalink editing.
- Invalidated the Dashboard report transient immediately when Release, Artist, or Label post metadata or taxonomy terms change.

## [3.4.0] - 2026-12-28

### Added
- Added Import Label Discography button and selection modal in Label Editor -> Roster & Catalog -> Label Releases powered by Cloud Gateway Sonovault.

## [3.3.3] - 2026-12-28

### Fixed
- Persisted all Label Details fields (including IPI Number `_mds_label_ipi`) on WordPress Update/Publish in `AdminInterface::save_label_meta_data()`.
- Converted Country or Region in the Label CPT editor to a native dropdown (`SelectControl`) and added plain-English tooltips to every Label Identity, Industry & Delivery, and Rights & Publishing field.

## [3.3.2] - 2026-12-28

### Fixed
- Fixed `ReferenceError: form is not defined` in the Label CPT editor (`js/label-editor.js`) when rendering the IPI Number field.

## [3.3.1] - 2026-12-28

### Changed
- Consolidated Artist IPI into canonical _mds_artist_ipi post meta on the Artist Info tab and standardized Label IPI on _mds_label_ipi (removing duplicate Default Publisher IPI).

## [3.3.0] - 2026-12-27

### Changed
- Rebuilt the Release Studio Dashboard into a focused, layman-first workspace with all-entity Needs Attention (Releases, Artists, Labels), Jump-to-Record search, conditional Upcoming Releases, and a clean PageShell header.
- Overhauled Release, Artist, and Label CPT editors using unified SDK StandardCard, SettingsTable, SubmenuToolbar, ActionButton, and LinkButton components with full ISWC support.
- Renamed the Manage menu group to Attributes and retired the redundant Add-ons navigation group.
- Enhanced ReadinessEvaluator with unified Required and Growth summaries across Releases, Artists, and Labels.

### Changed
- Added a canonical Label / imprint CPT with stable identity, logo and biography support, industry identifiers, Hub/Spoke synchronization, import/export compatibility, and independent Artist roster versus Release catalog ownership.
- Release Studio is the single owner of Release picker routes and baseline presentation/theme contracts; Frontstage contributes enhancements without duplicate registrations.
- Dashboard and Label pipeline scans are bounded and report when a result set was truncated.
- Release workflows now pin actions, audit dependency lockfiles, generate an SPDX SBOM, and attest release artifacts.

### Fixed
- Restored the WordPress content editor in the Label Biography meta box.

## [3.2.4] - 2026-12-13

### Fixed
- Made proxied Help tray topic cards show useful descriptions and authoritative documentation excerpts consistently, with safe fallback when relay transport is unavailable.
## [3.2.3] - 2026-12-13

### Added
- Added the shared Suite SDK 1.6.0 release-state and portal contribution contracts to the standalone WordPress.org build.
- Added an action-led Release Studio dashboard with next action, active work, upcoming items, roster filtering, attention queue, recent work, and collapsed healthy/completed status.
- Added Artist-mode Release Studio onboarding that creates draft Artists and Releases, supports manual, UPC/EAN, and Hub-only import entry points, and persists pause/resume progress per user.
- Added the administrator-only Label Release pipeline with status, stage, Artist, and text filters; readiness scoring; sortable pagination; and up to 20 private saved views per user.

### Changed
- Adopted the atomic Release Presentation SDK boundary: Release Studio remains the WordPress.org-pristine host while the SDK owns the Release Meta, Links, and Player blocks/shortcodes and the v1 snapshot/policy; Frontstage is now an optional enhancer.
- Documented Release Studio as the standalone WordPress.org-pristine host for baseline Release/Artist records and native presentation, with client enhancements supplied only through companion extension contracts.
- Release Studio uninstall and configuration no longer reference client-owned audio/provider, shortcode, or credential storage; System Manager and Frontstage own those capabilities independently.
- Renamed the complete product identity from Release Studio's legacy `mds-release-manager` backend slug and `MDS\ReleaseManager` namespace to `mds-release-studio` and `MDS\ReleaseStudio`, with matching plugin, repository, hook, route, block, text-domain, package, and constant identifiers.
- Reduced Release Studio to its approved rudimentary WordPress.org baseline: basic CPT templates, metadata, discography, streaming links, and standard audio playback. Enhanced player, shortcode, normalization, Catalog Explorer, and builder implementations now belong to Frontstage.
- Removed technical credential vault, updater, and advanced audio APIs from Release Studio; System Manager owns customer-site credentials and Frontstage owns enhanced audio/provider behavior.
- Release Studio and client structured-data publishers now use one canonical Release Studio graph with enrichment filters instead of competing MusicAlbum/MusicGroup emitters.
- Moved the suite Icon Library and Release Studio uninstall Data Retention controls to **Settings Ã¢â€ â€™ MDS System Manager Ã¢â€ â€™ General**.
- Release state now derives from a normalized UPC/EAN; WordPress post status remains a visibility/editorial state.
- Consolidated Release and Artist contextual tools into one grouped Toolkit shell while preserving existing extension registrations and legacy dashboard access through `?portal=legacy`.
- Renamed the visible administrative shell and settings labels to **Release Studio**.
- Unified dashboard and settings presentation under the shared Studio shell and added WordPress 7.2 compatibility contracts.
- Updated the bundled shared Admin UI SDK through `2.14.0` for responsive page composition and consistent design tokens.
- Excluded `release` and `artist` catalog types from generic random-post content selection.
- Updated dashboard and Toolkit Playwright coverage for the new desktop, keyboard, and 320px reflow behavior.
- Expanded contract and E2E coverage for onboarding pause/resume, draft creation, pipeline privacy, filtering, and private saved-view persistence.
- Refined the dashboard, settings, Release and Artist editors, block inspectors, help controls, and shared administration surfaces for clearer navigation and responsive interaction.

## [3.2.1] - 2026-12-05

### Changed
- Synced shared UI SDK v2.0 updates from `mds-cloud-gateway`.

## [3.2.0] - 2026-12-04

### Changed
- Synced UI SDK v2.0 (`mds-admin-ui.js`/`css`, `AdminUiLoader`) and refined Settings SPA (`AI & Content Protection`).
- Updated Gutenberg blocks, frontend templates, `CachePolicy`, `ReleaseSearch`, `MultisiteTransport`, and `SecretRegistry`.
- Achieved 0 WPCS/PHPCS errors and passed full WCAG 2.2 AA & Studio Modal Playwright E2E suite.

# Changelog

All notable changes to Release Studio are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.1.1] - 2026-12-03

### Fixed
- **WordPress.org Standalone Pristine Cleanup:** Gated the **Look Up** button and companion hint on `Registry IDs` behind `Boolean(window.mdsCrCptModal)` so standalone installs never see a dead button, replaced direct `mds_bs_catalog_defaults` option lookup with the `mds_rs_default_copyright_owner` filter, and resolved all WPCS (`phpcs`) findings in `AdminInterface.php`.

## [3.1.0] - 2026-12-03

### Added
- **Release Studio Meta Box Ã¢â‚¬â€ `Copyright` & `Registry IDs` Tabs:** Added dedicated native post-meta tabs inside the Release Studio editor (`js/release-editor.js` + `src/Admin/AdminInterface.php`) to manage Ã¢â€žâ€”/Ã‚Â© Copyright Legal Notices (`_mds_md_copyright_meta`) and all 10 Release Registry & Platform IDs (`_mds_md_external_ids`: MusicBrainz, Spotify, Apple Music / iTunes, Discogs, Bandcamp, Deezer, Wikidata, Amazon Music, YouTube Music, TIDAL) directly on the Release post.
- **1-Click `Look Up` Launcher & Live Sync:** Added a **Look Up** button on the `Registry IDs` tab that opens Backstage Catalog Studio directly to `Catalog Lookup`, and synchronized `mds-rs:apply-release-metadata` so IDs applied from Catalog Lookup immediately update the Release post's `Registry IDs` tab.

## [3.0.1] - 2026-12-02

### Added
- Consolidated Playwright + `@axe-core/playwright` E2E verification harness (`playwright.suite.config.js`, `tests/e2e/suite-e2e-persistence.spec.js`, `tests/e2e/suite-permissions-wcag-ui.spec.js`, `tests/e2e/helpers/`).

### Changed
- Cleaned `package.json` dependencies (removed nonexistent `@wordpress/admin-ui@^0.1.0` and added `@axe-core/playwright`).
- Standardized CPT header Studio modal launcher alignment inline with WordPress `.page-title-action` buttons (`js/rs-cpt-host.js`).

## [2.3.1] - 2026-11-30

- Force live Multisite Topology refresh on Settings screen so Store spokes (Store Studio / WooCommerce) appear immediately.

## [2.3.0] - 2026-11-30

- Added unified compact header & quick-nav bar across Release/Artist CPT list, Classic editor, and taxonomy screens; tokenized Settings/Dashboard/Import-Export shells via --mds-admin-* custom properties; bundled WordPress.org-pristine UI SDK v1.2.0; removed legacy GatewayBridge.

### Added
- **Intelligent Multisite Auto-Detection (`src/Core/Sync.php`, `includes/admin/views/settings-page.php`):** Hub-and-Spoke sync now auto-enables whenever `mds-release-studio` is active on 2+ sites (no Network Activation required; unrelated sites untouched), with an AJAX **Multisite Topology (Auto-Detected)** table and **Uninstall Data Cleanup** moved directly into Hub `Release Studio -> Settings`.
- **Artist Default Store URL (`artist_default_store_url`):** Added a clean, zero-config free-tier fallback Buy Now URL on the Artist CPT (`AdminInterface`, `js/artist-editor.js`, and `ReleaseModel::get_primary_buy_now_url()`) used automatically when a Release does not set its own Buy Now link.
- **AJAX Catalog Export (`POST /mds/v1/csv/export`):** Converted CSV/JSON/XML catalog exports and blank template downloads in `ImportExportHandler` and `includes/admin/views/csv-page.php` to zero-postback REST Blob downloads.

### Removed
- **Network Admin Settings Page:** Removed `src/Admin/NetworkAdmin.php` and `includes/admin/views/network-settings-page.php` in favor of auto-detected per-site Hub topology management.

### Removed
- **WordPress.org Hygiene:** Removed the external GitHub `Update URI` header from `mds-release-studio.php`, removed `GitHubUpdater::register()` from `src/Plugin.php`, and removed legacy `admin_post_mds_rs_export_csv` / `admin_post_mds_rs_import_csv` hooks.

## [2.2.0] - 2026-11-27

### Added
- **Release Studio Top-Level Menu & Dashboard (`src/Admin/Dashboard.php`, `js/dashboard.js`):** Renamed the top-level WordPress admin menu from **Releases** to **Release Studio** and added a native `@wordpress/components` **Dashboard** as the default landing page at the top of the submenu (KPI summary cards, Catalog Health & Completeness checklist, Recent Releases, Active Theme Scheme & Templates card, Multisite Hub/Spoke status, `parent_file`/`submenu_file` highlighting, and automatic legacy URL redirects).
- **Designated Release Archive Page & Full Archive Styling (`src/Core/PostTypes.php`, `src/Frontend/TemplateDefaults.php`, `src/Frontend/FrontendTemplates.php`, `templates/archive-release-catalog.php`, `js/template-defaults.js`):**
 - Added a dedicated 3rd **Release Archive Template** panel in **Default Templates** with full styling controls (columns, per-page, sort, pagination, container spacing, card background/border/radius/shadow/aspect ratio, hover lift, toolbar/module toggles) and a real-time Live Preview.
 - Adopted the Designated Archive Page pattern (title- and language-agnostic): assign any published WordPress Page to host the Release Archive URL, title, intro content, and native WordPress navigation menu highlighting while keeping individual releases at `/release/{slug}/`, with automatic rewrite flushing and `Ã¢â‚¬â€ Release Archive Page` post-state badges.
- **WordPress 7.x Native Block Templates (`src/Frontend/BlockTemplates.php`):** Registered `mds-release-studio//archive-release`, `single-release`, and `single-artist` via `register_block_template()` for native Site Editor and built-in Template Selector support on Block Themes.
- **Intelligent Multi-Source Theme Scheme & Auto-Reset (`src/Frontend/ThemeScheme.php`, `blocks/native-release-styles.js`):**
 - Upgraded `ThemeScheme::detect()` with a priority detection waterfall covering **Elementor Active Kits**, **Bricks Theme Styles**, **WordPress Global Styles**, **Kadence / Astra / GeneratePress**, Core Customizer, and the extensible `mds_rs_theme_scheme_sources` filter.
 - Added `ThemeScheme::fingerprint()` + automatic color-override baseline resets (preserving layout, columns, and component order) whenever the active theme or builder scheme changes.
 - Unified the **Detected Theme Scheme** banner (`ThemeSchemeBar`) across both **Default Templates** and **Block Defaults**, replacing manual Light/Dark preset buttons with automatic detection and a single **Reset Color Overrides to Baseline** action.
- **Official Musty Dungeon Studios Brand Logo & GPL-3.0 Licensing (`src/Core/BrandIcon.php`, `src/Api/ExtensionApi.php`, `src/Core/GitHubUpdater.php`, `LICENSE`, `CONTRIBUTING.md`):**
 - Replaced `dashicons-album` everywhere across menus, Gutenberg blocks, pickers, previews, and Elementor with the official logo (`assets/icon.svg`, `icon-128x128.png`, `icon-256x256.png`, `.mds-brand-icon`), exposed shared `ExtensionApi::get_brand_icon_*()` helpers, and wired updater modal icons into `GitHubUpdater`.
 - Updated license to **GPL-3.0-or-later** with Musty Dungeon Studios (a wholly owned subsidiary of Walton International Business Group LLC) attribution, `https://mustydungeon.com` canonical URLs, and a dual-licensing `CONTRIBUTING.md` CLA.
- Completed 5-widget **Elementor** parity in Core (`PlayerWidget`, `DiscographyWidget`, `CatalogExplorerWidget`) and added **Breakdance** builder detection (`_breakdance_data`) to `BuilderDetection`.

### Changed
- Retired the user-facing term **"Fallback"** across Default Templates, admin notices, and previews in favor of **Release Page Template**, **Artist Page Template**, and **Release Archive Template**.
- Updated `uninstall.php` to clean up `mds_rs_active_scheme_fingerprint` and `mds_rs_scheme_reset_notice`.

## [2.1.0] - 2026-11-26

### Changed
- Renamed `CsvHandler` Ã¢â€ â€™ `ImportExportHandler` (`src/Admin/ImportExportHandler.php`) and `CsvFieldMapper` Ã¢â€ â€™ `ImportFieldMapper` (`src/Admin/ImportFieldMapper.php`) to reflect multi-format (CSV, JSON, XML) import/export support while preserving all existing menu slugs, actions, and REST routes.
- Extracted direct Gemini/OpenAI LLM column-mapping calls out of Free Core into `mds-metadata` (`MDS\Metadata\Ai\ImportColumnMapper`), keeping Core 100% self-contained with neutral `mds_rs_import_ai_status` / `mds_rs_import_ai_map_columns` extension filters and Clean-Core UI (hiding the AI mapping button when no AI extension is active).

### Added
- Added the native **Catalog / Discography Explorer** (`mds-rs/catalog-explorer` Gutenberg block, `[catalog-explorer]` shortcode, `GET /mds/v1/catalog` REST endpoint, `MDS\ReleaseStudio\Core\CatalogQuery`, `MDS\ReleaseStudio\Blocks\CatalogExplorer`, `js/catalog-explorer.js`, `css/catalog-explorer.css`) with server-rendered initial load, debounced live search (title, artist, UPC/EAN), faceted filtering (Artist, Release Type, Year, Release Tags, Record Label, Media Format) with transient-cached facet lists, sorting (Newest, Oldest, Title AÃ¢â‚¬â€œZ, Artist AÃ¢â‚¬â€œZ), active filter chips, bookmarkable URL query syncing, configurable **Numbered Pagination** or **Load More**, inline 1-click JIT Audio Preview buttons with single-playback coordination, and an optional **Use Catalog Explorer on `/release/` Archive Page** toggle in **Default Templates** (`templates/archive-release-catalog.php`, `tests/catalog-explorer.php`).

## [2.0.4] - 2026-11-26

### Added
- Added **Release Player** (`show_player` + `player` slot) to **Releases Ã¢â€ â€™ Settings Ã¢â€ â€™ Default Templates** (`TemplateDefaults`, `FrontendTemplates`, `RestApi` live preview, `templates/release-fallback.php`) so automatic Release fallback pages render `mds-rs/release-player` unless manually placed in post content.
- Replaced the **Component Order** dropdown in **Default Templates Ã¢â€ â€™ Component Visibility & Order** (`js/template-defaults.js`, `css/admin-styles.css`) with a visual stack-order list featuring **Up / Down arrow buttons**, inline Show/Hide toggles, `wp.a11y.speak()` announcements, live Release Player preview, and backward-compatible normalization for legacy `component_order` strings.
- Added `UPC_ACTIONS_SLOT` (`mds-rs/release-editor/upc-actions`), `#mds-rs-upc-actions-host`, live state accessor (`window.mdsRsGetReleaseEditorState`), and `mds-rs:apply-release-metadata` CustomEvent bridge in `js/release-editor.js` (with `.mds-upc-header__meta` layout styling in `css/admin-styles.css`) so companion plugins such as `mds-metadata` can mount UPC research tools and update Release fields without a page reload.

## [2.0.2] - 2026-11-25

### Added
- Upgraded **Releases Ã¢â€ â€™ CSV Import/Export** (`js/csv-wizard.js`, `src/Admin/CsvFieldMapper.php`, `src/Admin/CsvHandler.php`) into an interactive 3-step React wizard (**Upload & Mode Ã¢â€ â€™ Map Columns & Validate Ã¢â€ â€™ Run Import**) with:
 - **Purge & Reload** and standalone **Danger Zone: Purge Catalog Only** (`POST /mds/v1/csv/purge`), deleting all `release` and `artist` entries in bounded batches across the Hub and configured Multisite Spoke sites behind a mandatory `"PURGE"` confirmation gate while leaving linked WooCommerce `product` posts untouched.
 - **Smart Column Mapping & Optional AI Assist** (`POST /mds/v1/csv/suggest-map`, `POST /mds/v1/csv/ai-map`), combining fuzzy header synonym matching and sample-data content sniffing (for Export, DistroKid, TuneCore, CD Baby, Symphonic, and Bandcamp CSVs) with optional Google Gemini (`MDS_RS_GEMINI_API_KEY`), OpenAI (`MDS_RS_OPENAI_API_KEY`), or custom filter (`mds_rs_csv_ai_map_columns`) assistance, live dry-run validation, a configurable **Default Release Type Fallback**, and batched REST imports (`POST /mds/v1/csv/import-batch`) with live progress tracking (`tests/csv-mapper.php`).
 - **Duplicate & Identical-Record Rules** (`CsvHandler::is_release_identical()`): configurable duplicate handling (**Update changed fields only Ã¢â‚¬â€ skip identical records** by default, **Skip all existing UPC/EANs**, or **Force overwrite all**) so unchanged releases skip database writes and Spoke broadcasts, plus within-CSV duplicate UPC/EAN deduplication and a live Step 3 breakdown of identical/existing/CSV-duplicate skips.
 - **Multi-Format Import & Export (CSV / JSON / XML) & Settings-Style UI:** renamed the submenu to **Import/Export**, restyled `includes/admin/views/csv-page.php` to match **Releases Ã¢â€ â€™ Settings** (`.mds-panel`, `.mds-section-info`, `.mds-control-group`, `.mds-accordion-toolbar`, `css/admin-defaults.css`), added **CSV / JSON / XML** export with Artist / Release Type / Post Status filters, CSV Streaming Links mode (**Separate Provider Columns**, **Single JSON Column**, or **Both**), Excel-safe UTF-8 BOM toggle, timestamped filenames, **Download Blank CSV Template**, and lossless **JSON & XML** import with full Artist profile restoration (`uuid`, `bio`, `website`, `portrait_url`, `routing_policy`), multi-format `buy_now_links` restoration, and XXE/DOCTYPE protection (`CsvHandler::parse_xml_catalog()`).

### Fixed
- Fixed stale `Release Format` column-name copy on `includes/admin/views/csv-page.php` and `CsvHandler::import_csv()` to accurately reference `Release Type`.

## [2.0.1] - 2026-11-25

### Fixed
- Fixed Network Admin settings save (`src/Admin/NetworkAdmin.php`) where `register_hooks()` hooked `network_admin_edit_save_network_settings` while the form posted to `edit.php?action=mds_rs_save_network_settings`, causing WordPress to redirect to the Network Dashboard without saving.

### Added
- Add a centralized native WordPress `Update URI` GitHub Releases updater (`MDS\ReleaseStudio\Core\GitHubUpdater`, exposed to companion plugins via `ExtensionApi::register_github_updater()`), supporting private GitHub repositories via `wp-config.php` Personal Access Token (`MDS_RS_GITHUB_TOKEN` or per-plugin constant), automatic unauthenticated public-repo operation when the token is removed, WP-Admin release details modals, and clean opt-out for future WordPress.org submissions (`tests/github-updater.php`).

## [2.0.0] - 2026-11-25

### Fixed
- Fixed Network Admin settings save (`src/Admin/NetworkAdmin.php`) where `register_hooks()` hooked `network_admin_edit_save_network_settings` while the form posted to `edit.php?action=mds_rs_save_network_settings`, causing WordPress to redirect to the Network Dashboard without saving.

### Added
- Add cross-plugin UI parity, CPT bug fixes, and mobile-first polish: upgraded `mds-rs/release-meta` and `mds-rs/release-links` Gutenberg block inspectors to share Core's `RepeaterCard` & `SectionInfo` primitives with full i18n, added module/playback reset to `mds-rs/release-player`, standardized Block Defaults Live Preview to closed-by-default, upgraded mobile touch targets (`44px`) and scrubber ergonomics on Release Player, made the Buy Now **Choose Format** modal theme-aware with a mobile bottom-sheet layout, improved Artist Discography mobile tap targets, made Live Release/Artist Preview modals respect `ThemeScheme::detect()`, added the `mds-rs:add-buy-now-link` CustomEvent bridge for companion plugins, and fixed `custom_url` serialization in the Artist Release Routing editor.
- Add the `mds_rs_release_context_post` filter in `ReleaseMeta::resolve_post()` so extensions (such as `mds-woocommerce`) can resolve a context post directly to its explicitly linked Release `WP_Post` without routing through UPC/SKU lookups.
- Add centralized theme color-scheme detection (`MDS\ReleaseStudio\Frontend\ThemeScheme`) exposed to companion plugins via `ExtensionApi::get_theme_scheme()`, `ExtensionApi::is_dark_theme()`, `ExtensionApi::get_theme_css_variables()`, and `window.mdsRsThemeScheme`, using WordPress Global Styles (`wp_get_global_styles()` / `wp_get_global_settings()`) and WCAG luminance/contrast math to derive adaptive `--mds-theme-*` CSS custom properties for Twenty Twenty-Five variations (Default, Evening, Midnight, Afternoon, etc.) and any other block or classic theme, plus one-click starter presets (**Auto-Match Theme**, **Light Scheme Defaults**, **Dark Scheme Defaults**) and an **Active Theme / Light / Dark** live-preview canvas across both **Block Defaults** and **Default Templates**.
- Add a sticky, zero-latency **Live Preview** pane with a **Show/Hide Live Preview** toggle and **Active Theme / Light / Dark Canvas** switcher across all four tabs of **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Block Defaults** (`Release Meta`, `Release Links`, `Release Player`, and `Artist Discography`), powered by the real frontend block stylesheets (`css/release-meta.css`, `css/release-links.css`, `css/release-player.css`, `blocks/artist-discography/style.css`) and `js/settings-defaults.js`.
- Add the **Unified Audio API** (`MDS\ReleaseStudio\Core\Audio\{AudioApi,AudioProviderInterface,LocalPreviewProvider}`), `mds_rs_audio_providers` / `mds_rs_audio_manifest` hooks, Just-in-Time REST endpoints (`GET /mds/v1/releases/{id}/audio`, `GET /mds/v1/audio-providers`), `ExtensionApi` audio helpers (`resolve_audio`, `has_audio`, `get_audio_providers`, `invalidate_audio_cache`), and native `isTimedPreview` support so provider-supplied timed previews (Apple Music, Deezer, SoundCloud `/preview`, Spotify `preview_url`) play directly without server-side audio generation.
- Add the modular, mobile-first **Unified Release Player** (`MDS\ReleaseStudio\Blocks\ReleasePlayer`, `mds-release-studio/release-player` Gutenberg block, `[release-player]` shortcode, `unified` built-in player in `AudioPlayers`, `js/release-player.js`, `css/release-player.css`) with zero-bandwidth `preload="none"` JIT loading, toggleable artwork/metadata/scrubber/time/tracklist/attribution modules, single-playback page coordination, and sequential EP/album sampler crossfade with automatic iOS Safari fallback.
- Add a transport-agnostic Hub-and-Spoke synchronization layer (`SyncTransportInterface`, `MultisiteTransport`, `mds_rs_register_sync_transports`, `mds_rs_sync_targets`) with JSON-serializable payloads ready for future remote REST/webhook spokes, an asynchronous `SyncQueue` (Action Scheduler with WP-Cron fallback + MySQL `GET_LOCK` mutex + `GET /mds/v1/sync-network/status`), Hub-to-Spoke `trash`/`untrash`/`delete` lifecycle mirroring, `mds_rs_spoke_protected_meta_keys`, batch SQL shadow lookup, `wp_defer_term_counting`, chunked CSV broadcasting, Hub-skipped `VirtualMedia` runtime filters, and read-only spoke taxonomy enforcement.
- Add the versioned **`MDS\ReleaseStudio\Api\ExtensionApi`** facade (`MDS_RS_API_VERSION = '2.0.0'`, `mds_rs_loaded` lifecycle action) and SQL-backed paginated search (`ReleaseSearch::search_paginated()` / `search_artists_paginated()` with `required_meta_key` support and 200-record client preload threshold) designed to scale cleanly to 10,000+ catalog records.
- Add batch priming hooks (`mds_rs_prime_release_picker_items`, `mds_rs_prime_artist_picker_items`, `mds_rs_prime_routing_destinations`, `mds_rs_before_discography_render`), declarative hash-seeded `mds_rs_default_media_formats`, `mds_rs_sync_excluded_meta_keys`, `mds_rs_dynamic_block_context_attrs`, and native `@wordpress/components` `SlotFill` (`mds-rs/release-editor/buy-now-actions`, `window.mdsRsEditorSlots`).
- Add a unified, native `@wordpress/components` visual **Icon Picker** (`js/icon-picker.js`, exported on `window.mdsRsIconPicker`) with a searchable, categorized grid of Font Awesome 6 Free & WordPress Dashicons, live previews, `wp.a11y.speak()` announcements, and custom CSS class fallbackÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Ârolled out across **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Release Types**, **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Media Formats**, **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Block Defaults** (Release Meta & Release Links), and both Gutenberg Block Inspectors (`blocks/release-meta/edit.js` and `blocks/release-links/edit.js`).
- Add Font Awesome / Dashicons icon assignment to **`release_type` (Release Types)** terms (`_mds_release_type_icon` term meta, seeded defaults for Single, EP, Album, and Digital, Add/Edit term fields, live-preview **Icon** column on both Release Types and Media Formats tables, and automatic icon rendering in the **Release Meta** block and `[release-meta]` shortcode while preserving canonical Release Type names and deletion protection).
- Add a server-rendered **Live Artist Preview** modal (`POST /wp-json/mds/v1/artists/{id}/preview`, `js/artist-editor.js`) triggered next to **Add New Artist** (`.page-title-action`) with **Desktop / Tablet (768px) / Mobile (390px)** viewport toggles, unsaved Biography/Contact/Portrait rendering through `templates/artist-fallback.php` + live Discography table, and an active Homepage Redirect notice banner.
- Add a server-rendered **Live Release Preview** `<dialog>` modal (`POST /wp-json/mds/v1/releases/{id}/preview`, `js/release-preview-modal.js`) on the Release edit screen with **Desktop / Tablet (768px) / Mobile (390px)** viewport toggles, unsaved draft rendering through the real `templates/release-fallback.php` and active **Default Templates** / **Block Defaults** styles without modifying the database, and an active **Page Routing** redirect notice banner.
- Add a centralized **Cache Management** system (`MDS_RS_Cache`, `mds_rs_cache_settings`) in **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ General Settings** supporting 9 popular WordPress cache plugins (LiteSpeed Cache, WP Rocket, W3 Total Cache, WP Fastest Cache Free & Premium, SiteGround Speed Optimizer, WP Super Cache, Autoptimize, FlyingPress, and Breeze) with per-plugin purge modes (`Purge All`, `Purge CSS & JS Only`, `Disabled`), a toggle for individual Release/Artist post saves, request-level shutdown coalescing, Multisite Hub-and-Spoke cache purging, a manual **Purge Cache Now** button (`POST /wp-json/mds/v1/purge-cache`), and a public `mds_rs_purge_cache` action + `mds_rs_cache_adapters` filter for companion plugins (`mds-bandcamp-integration`, `mds-woocommerce-integration`).
- Add a centralized **Default Templates** tab (`MDS_RS_Template_Defaults`, `js/template-defaults.js`) in **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings** between **General Settings** and **Audio Player Manager**, replacing the retired **Appearance ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Customize ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Release Studio** panel. Includes a segmented Release/Artist template switcher, a closed-by-default togglable Live Preview pane with `wp.a11y.speak()` announcements, theme-independent storage (`mds_rs_template_defaults`) with automatic read-fallback from legacy `theme_mod` keys, and expanded Release & Artist layout/typography/border/visibility controls.
- Add a 2-tier **Artist & Per-Release Routing** system (`MDS_RS_Artist_Routing`) with an AJAX/REST-powered **Release Routing** table meta box on the Artist Edit screen (`POST /mds/v1/artists/{id}/release-routing`, `js/artist-routing.js`) supporting bulk actions, search filtering, live destination previews, Artist default release policies (`fallback`, `artist_website`, `buy_now_or_artist`, `buy_now_or_fallback`), per-release overrides (`inherit`, `fallback`, `artist_website`, `buy_now`, `custom_url`) in the Store Studio meta box, automatic external host whitelisting for `302 Found` redirects, and WooCommerce extension hooks (`mds_rs_release_routing_modes`, `mds_rs_resolve_release_redirect_url`, `mds_rs_routing_destination_preview`).
- Add the editable **`release_media_format` (Media Formats)** taxonomy with per-term icon metadata (`_mds_media_format_icon`, seeded with defaults for Digital Download, CD, Vinyl LP, Vinyl EP, 7" Single, Cassette, and USB Flash Drive) and multi-format **Buy Now Links** repeater (`buy_now_links` post meta + Primary `buy_now_link` mirror) on the Release Store Studio meta box.
- Add a standalone accessible **Choose Format** `<dialog>` modal (`js/buy-now-modal.js`) in the Release Links Block and `[release-links]` shortcode when 2+ Media Formats exist, configurable site-wide, per-block, or per-release (via the **Buy Now Button Behavior** control in the Store Studio meta box, `buy_now_mode` post meta) between **Choose Format Modal** (`picker`) and **Primary Direct Link** (`direct`), plus WooCommerce White-Label extension hooks (`mds_rs_buy_now_links`, `mds_rs_buy_now_url`, `mds_rs_buy_now_display_mode`).
- Add the **Audio Player Manager** settings tab and `MDS_RS_Audio_Players` registry (`mds_rs_register_audio_players`), supporting single active player selection, automatic per-release fallback to the core HTML5 Player (`.mp3`), and validated declarative player styling/configuration schemas (`mds_rs_audio_player_settings`).
- Add an Extension Developer Toolkit for Release relationships and Gutenberg pickers: `MDS_RS_Release_Meta::resolve_release()`, `MDS_RS_Release_Meta::register_extension_meta()`, the `mds_rs_release_picker_item` filter, and a preloaded zero-REST editor catalog (`window.mdsRsCatalog` / `window.mdsRsToolkit` / enhanced `window.mdsRsUseReleasePicker` with `filter`, `metaBindings`, and `WP_DEBUG`-aware `debugFields`).
- Add a searchable, paginated Artist lookup to the Release editor and resumable batch progress to manual network synchronization.
- Add the `mds_rs_release_links_audio_html` filter so extensions supply the Release Links block audio player. The first non-empty result wins over the built-in HTML5 player and is sanitized with the iframe-aware allowlist.
- Add the `MDS_RS_Release_Search` service and artist-name matching to the Release picker endpoints: picker searches now match the Release title, its Artist's name, or an exact all-digit UPC/EAN.
- Show a read-only "Primary ID (UPC/EAN)" field in the Release pickers when `WP_DEBUG` is enabled.
- Add site-wide presentation defaults for the Release Meta, Release Links, and Artist Discography blocks, with per-block overrides and preservation of legacy saved lists.
- Add extension-provided site and network settings tabs while retaining existing section hooks. Bandcamp adds a site tab and WooCommerce adds a network tab.
- Add native block Styles and per-table controls to Artist Discography, covering spacing, typography, colors, borders, links, and striped rows.
- Add excerpt support to Releases and Artists, shown by default on their edit screens and synchronized to spoke sites with the rest of the record.
- Make spoke sites read-only for Releases and Artists: creating, editing, and deleting catalog posts is denied outside the hub (admin UI, Quick Edit, bulk actions, and REST alike), spoke list screens link to the hub editor, and hub broadcasts are unaffected. This also stops spoke-local edits from drifting until the next broadcast.
- Add WordPress.org distribution metadata, a directory readme, and a translation template for existing localized strings.
- Add `.github/consolidation-plan.md`, the canonical phased plan for aligning plugin structure, nomenclature, blocks, and templates with WordPress standards. It supersedes the abandoned file-merge consolidation attempt, freezes the public API (hooks, blocks, shortcodes, routes, options, meta keys), and defines per-step verification gates.
- Add an isolated Playwright smoke suite covering Release and Artist fallbacks, Gutenberg metadata persistence, REST settings saves, and rewrite setup and cleanup.

### Changed
- Unified Gutenberg **Styles** inspector panels across all four blocks (`Release Meta`, `Release Links`, `Release Player`, `Artist Discography`) with **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Block Defaults**: migrated `blocks/release-player/edit.js` to the shared `mdsRsColorControl`, `SectionInfo`, and `ControlGroup` primitives, fixed `ReleasePlayer::render()` to validate theme palette presets (`var(--wp--preset--color--*)`) and `rgba()` colors via `ReleaseLinksBlock::style_value()`, fixed `AudioApi` provider `slug` selection in `js/settings-defaults.js`, injected `ThemeScheme::css_variables()` into Gutenberg editor styles, aligned `Discography` striped row fallback with `ThemeScheme`, and added `tests/block-styles-parity.php`.
- Standardized core block names and titles across `blocks/*/block.json`: moved `release-player` into the shared `mds-rs/release-player` namespace (matching `mds-rs/release-meta`, `mds-rs/release-links`, and `mds-rs/artist-discography`) and unified block titles to `Release Meta`, `Release Links`, `Release Player`, and `Artist Discography`.
- Retired the legacy **Audio Player Manager** tab and `AudioPlayers` player-switching/fallback registry (`src/Core/AudioPlayers.php`, `mds_rs_audio_players`, `mds_rs_audio_player_settings`, `ExtensionApi::get_audio_player_settings()`) now that the core **Release Player** is always active and resolves providers with built-in HTML5 fallback via `AudioApi`.
- Added **Release Player** to **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Block Defaults** (`src/Blocks/BlockDefaults.php`, `src/Blocks/ReleasePlayer.php`, `src/Blocks/GutenbergBlocks.php`, `blocks/release-player/{block.json,edit.js}`, `js/settings-defaults.js`) so site-wide module visibility, default audio provider, sampler playback, and color/surface styles cascade cleanly to all Release Player blocks and shortcodes with per-block overrides.
- Integrated companion **Audio Providers** (`mds-audio-providers`) directly into **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings** as a native **Audio Providers** tab via `mds_rs_site_settings_tabs` instead of a separate submenu item.
- Decoupled audio playback completely from the **Release Links** block, `[release-links]` shortcode, and Block Defaults (`showAudio` / `audio_width` removed) now that **Release Player** (`mds-release-studio/release-player` / `[release-player]`) is a dedicated standalone block and shortcode.
- Upgraded **Release Player** (`blocks/release-player/edit.js`, `src/Blocks/ReleasePlayer.php`, `css/release-player.css`) with the shared searchable **Release Picker** (`mdsRsUseReleasePicker`) and a full native **Styles** inspector panel (theme-aware `PanelColorSettings` for Background, Accent, Play Button Icon, Primary Text, Secondary Text, and Border + Corner Radius, Border Width, Padding, Max Width, Elevation Shadow, and matching shortcode attributes).
- Optimized `blocks/release-picker.js` responsiveness by fixing an `AbortSignal` cache bypass so REST lookups hit a 60-second in-memory cache, eliminating redundant `/release-links-source` REST calls on standard Pages/Posts, memoizing preloaded catalog options, reducing debounce to 120ms, and preserving stale options while typing.
- Replace the legacy PHP Artist meta boxes with a single tabbed native WordPress React **Artist Manager** workspace (`js/artist-editor.js`, `includes/admin/views/artist-workspace-box.php`) using `@wordpress/components` (`TabPanel`, `Card`, `TextControl`, `ToggleControl`, `SearchControl`, `SelectControl`, `Notice`, `Modal`), preserving native Title, TinyMCE Biography, Portrait, and slotted rich-text Contact Info (`wp_editor`) while integrating the editable **Release Routing** table with bulk actions, search, and `#mds_artist_release_routing` deep-linking.
- Replace the legacy PHP Release meta boxes with a single tabbed native WordPress React **Release Studio** workspace (`js/release-editor.js`, `includes/admin/views/release-workspace-box.php`) using `@wordpress/components` (`TabPanel`, `Card`, `TextControl`, `SelectControl`, `ComboboxControl`, `FormTokenField`, `PanelBody`, `Notice`, and `Modal`), keeping native Title, TinyMCE, Featured Image, Publish, and WooCommerce/Bandcamp boxes untouched. Injects the **Live Release Preview** button directly next to **Add New Release** (`.page-title-action`), moves per-release routing into a collapsed `Advanced: Page Routing Override` panel, adds Admin & Designer info callouts to every tab, and preserves all POST keys and `mds_rs_after_buy_now_field`.
- Migrate all 34 active PHP classes from legacy `includes/class-mds-rs-*.php` files into Composer PSR-4 namespaced classes under `src/` (`MDS\ReleaseStudio\*`) with `src/Config.php` Tier 2 constants, lazy `class_alias()` backward-compatibility shims in `includes/legacy-class-aliases.php` for companion plugins (`mds-bandcamp-integration`, `mds-woocommerce-integration`), `wpml-config.xml`, `init`-hooked `load_plugin_textdomain()`, and replacement of all 8 `wp_localize_script()` calls with `wp_add_inline_script()`. Removed orphaned `class-mds-rs-customizer-control.php` and `js/customizer-controls.js`.
- Bring the full codebase to zero WPCS 3 / PHPCompatibilityWP errors (`composer phpcs`, 49 files): exclude standalone `tests/*` stubs, import WordPress core classes with `use` statements in `src/`, scope `uninstall.php`, fallback templates, and admin views inside static closures so no variables leak into global scope, add missing translator comments and PHPDoc `@param` tags, document third-party cache hooks (`litespeed_*`, `breeze_*`), and raise `Requires at least` to WordPress 7.0 in `readme.txt`.
- Fix two fatal errors introduced by the PSR-4 namespace migration: CSV import/export (`new SplTempFileObject()`) and core-block metadata bindings (`new WP_HTML_Tag_Processor()`) now reference the global classes, and the Playwright Elementor fixture no longer requires the deleted `includes/integrations/elementor/class-mds-rs-*.php` files.
- Consolidate the **Release Meta Block**, **Release Links Block**, and **Artist Discography Block** tabs on **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings** into a single **Block Defaults** (`#tab-block-defaults`) tab with accessible `@wordpress/components` `TabPanel` sub-tabs (`Release Meta`, `Release Links`, `Artist Discography`), and align all block default controls with WordPress Admin UI & Section 508 guidelines (`__next40pxDefaultSize`, `__nextHasNoMarginBottom`, unique `RepeaterCard` toggle `aria-label`s, consistent `role="status" aria-live="polite"` save regions, and LF line endings).
- Wired `MDS_RS_Cache::purge( 'media_format' )` into `MDS_RS_Release_Model::save_media_format_icon_meta()` and passed explicit `'settings'` / `'csv_import'` purge contexts from `MDS_RS_Abilities` and `MDS_RS_CSV_Handler`.
- Replace the bundled 1.07 MB `assets/fontawesome/` directory with an **Auto** Font Awesome integration (`MDS_RS_Assets`): automatically defers to an active Font Awesome plugin (Font Awesome Official, Better Font Awesome, Font Awesome Integration, or registered FA stylesheets) when detected, and otherwise loads Font Awesome Free 6.7.2 from cdnjs with SHA-512 Subresource Integrity (`integrity`, `crossorigin="anonymous"`, `referrerpolicy="no-referrer"`). Exposes `mds_rs_detected_font_awesome_plugin` and `mds_rs_font_awesome_cdn_url` filters and displays live detection status in **Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ General Settings**.
- Rename the `release_format` taxonomy to **`release_type` (Release Type)** across post-type registration, validation, Release Identity meta box, CSV import/export (`Release Type` column), blocks, Elementor tags, and Hub-and-Spoke sync, with an automatic one-time database migration preserving all existing Release Type assignments.
- Optimize Hub-and-Spoke broadcast and manual network synchronization (`MDS_RS_Sync`, `MDS_RS_Virtual_Media`, `MDS_RS_Admin_Interface`): replace delete-all/reinsert-all meta sync with diff-based post meta, core field, thumbnail, and taxonomy updates; switch to each spoke once per batch; eliminate empty phase-transition HTTP round-trips; persist real Hub attachment dimensions, MIME types, and domain-agnostic `_mds_hub_media_id` keys on spoke virtual attachments (with a static recursion guard in `virtual_media_meta_fallback()`); and broadcast Hub Release/Artist updates triggered via Quick Edit, REST API, or WP-CLI.
- Redesign and centralize the Release Meta, Release Links, and Artist Discography styling controls across `Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings` and the Gutenberg Block Inspector (`window.mdsRsStylePrimitives` in `blocks/native-release-styles.js`): standardize industry-standard section and control nomenclature, add informational callout blocks and sub-section grouping with a responsive 2-column admin grid (`960px` canvas), enable multi-open accordions with an Expand/Collapse All toolbar, upgrade metadata fields and streaming providers to compact repeater cards with header Show/Hide and Move Up/Down actions plus shared icon presets, and unify Artist Discography spacing into a single Theme Preset dropdown paired with a 4-sided `BoxControl`.
- Editor Release and Artist pickers fetch choices only while their block is selected, share identical in-flight lookups, and retry transient failures before reporting an error, keeping block-heavy editor sessions responsive.
- Picker options display "Title ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â Artist" without identifiers; selecting a Release binds the block to its UPC/EAN primary ID (the post ID is kept only for Releases without a UPC, and legacy saved selections still resolve).
- Paginate the public releases REST endpoint with standard total headers while retaining its array response; stream validated CSV exports in bounded pages without changing the CSV columns.
- Automatic Release Meta, Release Links, and Artist Discography blocks use the site-wide defaults under Releases ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ Settings instead of separate Customizer styles.
- Group Release and Artist fallback Customizer controls by the part of the page they style.
- Use native WordPress Customizer controls for Release and Artist fallback styling, including colors with transparency.
- Expand the Release Meta, Release Links, and Artist Discography shortcodes to expose their corresponding block options and styling controls, including Release ID selection and Discography table styles.
- Move streaming provider and audio preview settings from Release Data to the Release Links settings tab; existing tab links continue to work.
- Edit Releases and Artists on the native classic screen instead of the block editor. The former monolithic Release Settings box is split into Release Identity, Release Details, Streaming & Audio, and Store Studio boxes, with Cover Art/Artist Photo featured-image labels and the redundant Slug box removed. Extension meta boxes (`mds_rs_register_custom_meta_boxes` / `mds_rs_save_custom_meta`), SEO plugin meta boxes, saved field names, and hub-to-spoke broadcasting are unchanged.
- Remove Custom Fields support from Releases and Artists so the Custom Fields panel no longer appears; stored post meta is unaffected.
- Give Release Meta a native Release picker with Artist-context fallback and native styling controls for layout, typography, and icons; retain saved responsive overrides until explicitly removed.
- Replace Release Links' UPC field with a native Release picker and use the latest published Release in Artist context. Replace the Device dropdown and raw CSS fields with native WordPress controls while preserving saved tablet and mobile overrides until explicitly removed.
- Replace the Artist Discography numeric ID field with a searchable picker for published Artists. Clearing it uses the current Artist; unavailable saved selections are retained with an editor warning.
- Log routine Release Studio diagnostics only when WordPress debug logging is enabled. Operational failures still go to the PHP log.
- Serve Font Awesome Free locally instead of using a CDN. Existing icon settings and source selections continue to work.
- Load the five admin views from the plugin only, localize their labels, and move their layout styles into CSS. Theme overrides still work for the Artist and Release frontend fallbacks.
- Register Release Meta, Release Links, and Artist Discography from `block.json` without changing their saved markup or PHP renderers. Move core-block metadata bindings into a dedicated editor script.
- Group the Release Meta, Release Links, and Artist Discography blocks under a shared "Release Studio" section in the block inserter instead of Widgets. Extension plugins join the section by using the `mds-release-studio` block category and registering it defensively on `block_categories_all`.
- Organize PHP classes by function and register runtime hooks on `plugins_loaded`. Activation and deactivation callbacks still register when the plugin file loads.
- Set the documented minimums to WordPress 6.9 and PHP 8.0 and license the plugin under GPL-2.0-or-later.
- Move internal implementation summaries, refactoring reports, and the Abilities API reference documentation from the plugin root into the `.local/` directory. `README.md`, `changelog.md`, and `.github/technical-blueprint.md` are the canonical, maintained documentation.

### Fixed
- Hardened core block metadata bindings (`src/Blocks/GutenbergBlocks.php`) against arbitrary post meta disclosure and unpublished/password-protected Release exposure (`CR-001`), gated public REST endpoints against password-protected releases (`CR-002`), added a `Sync::is_hub()` guard and bounded UPC lookups in `CsvHandler::import_csv()` (`CR-003`, `CR-004`), expanded `uninstall.php` to clean up 8 additional site options and audio/audit transients (`CR-005`), bounded `ReleaseSearch::artist_names()` (`CR-006`), removed 3 orphaned JS files and stale `AudioPlayers` constants (`CR-007`, `CR-008`), added `ExtensionApi::reset_audio_cache()`, and added missing Release meta keys to `wpml-config.xml` (`CR-009`).
- Fixed `VirtualMedia::register_hooks()` (`src/Api/VirtualMedia.php`) on multisite so spoke virtual attachments resolve properly during Hub-initiated `switch_to_blog()` calls (preventing `set_post_thumbnail()` from clearing `_thumbnail_id` and `get_the_post_thumbnail_url()` from returning broken spoke upload URLs, while remaining a zero-query no-op on Hub requests).
- Surface legacy `styles.desktop` overrides in the Release Meta and Release Links Block Inspector (`blocks/native-release-styles.js`) and remove the matching `styles.desktop.<key>` entry when editing or resetting a property so resetting to theme default no longer falls back to a stale legacy color or spacing value.
- Replace recurring UPC regular-expression scans with a normalized lookup key and bounded migration, cache and page the Release-list audit, and consolidate legacy UPC adoption lookups during spoke sync.
- Show the Artist Discography settings controls when its tab is selected.
- Persist changes to the Bandcamp shortcode template when the field is submitted.
- Validate that the CSV importer reads only temporary files received through an HTTP upload.
- When the full uninstall wipe is enabled, clear the stored spoke selection and Release Studio site options across the current network, and remove Release and Artist posts including those in Trash. The default uninstall behavior is unchanged.
- Flush custom post type rewrite rules on activation and deactivation, across all sites for network-wide changes, to prevent stale or missing Release and Artist routes.
- Prevent strict-types parse errors by keeping `declare(strict_types=1);` as the first executable statement after the file DocBlock and removing stray UTF-8 byte-order marks.

### Removed
- Remove the core plugin's remaining Bandcamp coupling: the Release Links `bandcamp_shortcode` audio branch, the Bandcamp Shortcode Template setting and its REST save, the CSV "Bandcamp Shortcode" column, and the Elementor Bandcamp Shortcode field. The Bandcamp extension now supplies the player exclusively through the `mds_rs_release_links_audio_html` filter, and `mds_rs_bandcamp_template` remains only as an uninstall deletion contract.
- Remove the internal `MDS_RS_Core_Functions` shim after moving its methods into the Logger, Sync, Providers, and Template Loader classes. Custom PHP code that calls the old class directly should use the replacements in the [consolidation plan](.github/consolidation-plan.md#core_functions-split-map).
- Remove the orphaned, incomplete `includes/class-mds-rs-blocks.php` fragment left over from an abandoned file-consolidation attempt. It duplicated part of `MDS_RS_Release_Meta`, failed PHP linting, and was never loaded at runtime.

## [1.0.0] - 2026-11-19
### The Feature-Complete Release
This major release introduces a comprehensive feature set for artist release management, WordPress Abilities API integration, and extensible plugin architecture. All core features are now production-ready with extensive customization and third-party integration support.

### Fixed
- Fixed Network Admin settings save (`src/Admin/NetworkAdmin.php`) where `register_hooks()` hooked `network_admin_edit_save_network_settings` while the form posted to `edit.php?action=mds_rs_save_network_settings`, causing WordPress to redirect to the Network Dashboard without saving.

### Added
- Add a responsive Release Meta Block for Gutenberg and Elementor, plus the `[release-meta]` shortcode with per-field and per-device styling.
- Add a separate, manually placed Release Links Block for Gutenberg and Elementor and the `[release-links]` shortcode, with per-provider overrides, audio visibility, and responsive styles.
- Add a Release `the_content` fallback with responsive featured imagery, default Release Meta/Links components, builder detection, and fallback styling controls in the Customizer. Suppress duplicate theme thumbnails when the fallback renders the featured image.
- Add an Artist content fallback, Artist-specific Customizer controls, and a reusable paginated Discography block and shortcode with column and cell filters.
- Add optional per-Artist temporary routing to an official homepage, with an editor warning for invalid destinations.
- Add WordPress Abilities API integration (WordPress 6.9+) exposing core plugin features as native MCP tools: Get Releases, Save Settings, Save Network Settings, and Sync Network Data. Automatically discoverable by the official WordPress MCP Adapter with `meta.mcp.public` metadata and comprehensive JSON Schema definitions.
- Add comprehensive README.md with installation, usage, and contribution guidelines for Windows and cross-platform development.

### Changed
- Replace the Release and Artist whole-template overrides with guarded content fallbacks. Site-Wide Routing suppresses Release fallback composition; builder-authored content suppresses both fallbacks.
- Rename the Release Customizer layout section to Release Fallback Template and expose its layout and component styles.
- Hide the theme author byline on Release pages and place the default Release Meta component before the post content.
- Require one Release Format (Single, EP, Album, or Digital) and a unique UPC/EAN for saved releases, with both fields grouped together.
- Use the Release Format taxonomy for display and CSV export, report legacy conflicts, and synchronize UPC corrections to existing spoke releases.
- Move product-context resolution, automatic product placement, and product-specific sync mapping to the WooCommerce integration; retain existing sync targets.
- Remove the retired Release Links renderer, template, and widget-specific styles. Preserve stored release data and legacy settings; old embeds must be replaced with the current shortcode or block.
- Remove the deprecated Artist image URL field; clean up its stored metadata in batches on each site's administrator visits and exclude it from synchronization. The WordPress featured image is used instead.
- Hide the Release Data dynamic block controls in the Artist editor and preserve supported rich text in Artist contact information.

### Fixed
- Remove the remaining labels in Twenty Twenty-Five's Release and Artist byline pattern.
- Load the WordPress color-picker dependency for Release fallback Customizer color controls.
- Use the native WordPress tag editor and tag cloud in Release Metadata, and remove duplicate taxonomy panels from the block editor sidebar.
- Recognize the current `html5` audio-player setting when displaying release previews, while retaining support for the legacy `native` value.
- Allow all Release Formats to be cleared when editing a release. (Superseded by the required single-format model.)

### Security
- Restructure the core codebase into dedicated `MDS_RS_*` classes and harden the admin interface, network admin, release model, discography, and artist routing classes: nonce and capability verification on form handlers, `wp_unslash()` plus field-appropriate sanitization (`sanitize_text_field()`, `absint()`, `esc_url_raw()`) on request input, consistent output escaping (`esc_html()`, `esc_attr()`, `esc_url()`, `wp_kses_post()`), strict comparisons, `wp_safe_redirect()` for admin redirects, and parameter/return type hints on refactored methods.

## [0.9.0] - 2026-11-14
### The Extensibility Update
This major release transitions Release Studio from a monolithic plugin to a lightweight, extensible platform. Third-party integrations have been stripped from the core and moved to independent feature plugins.

### Fixed
- Fixed Network Admin settings save (`src/Admin/NetworkAdmin.php`) where `register_hooks()` hooked `network_admin_edit_save_network_settings` while the form posted to `edit.php?action=mds_rs_save_network_settings`, causing WordPress to redirect to the Network Dashboard without saving.

### Added
- **Hook Registry:** Introduced internal APIs (`do_action` and `apply_filters`) to allow safe, upgrade-proof extensions.
- `mds_rs_register_custom_meta_boxes` action for injecting CPT metaboxes.
- `mds_rs_save_custom_meta` action for synchronous data saving.
- `mds_rs_settings_audio_fields` filter for Hub settings expansion.
- `mds_rs_network_settings_fields` filter for Network configuration.
- **Graceful Templating:** Improved `mds_render_template` to silently strip unpassed `{tokens}` instead of outputting raw curly braces.

### Changed
- Refactored entire core codebase to strict PSR-12 PHP formatting standards.
- Strengthened security pipeline: comprehensive implementation of `wp_unslash()`, `sanitize_text_field()`, `esc_url_raw()`, and `absint()` across all database writes.
- Centralized all settings UI logic strictly into `admin-interface.php`.

### Removed
- Removed all WooCommerce network-syncing logic and AJAX API endpoints from the core (Moved to `mds-woocommerce-integration` plugin).
- Removed all Bandcamp Shortcode dependencies and UI logic from the core (Moved to `mds-bandcamp-integration` plugin).

### Fixed
- Fixed fatal parse errors caused by orphaned braces and duplicate function declarations during network activation.
- Fixed a bug where `admin_head` hooks for list table formatting were firing too late in the WordPress lifecycle.

## [0.8.0]
### The UI & Stability Update

### Fixed
- Fixed Network Admin settings save (`src/Admin/NetworkAdmin.php`) where `register_hooks()` hooked `network_admin_edit_save_network_settings` while the form posted to `edit.php?action=mds_rs_save_network_settings`, causing WordPress to redirect to the Network Dashboard without saving.

### Added
- Implemented native click-to-copy functionality for the Shortcode column in List Tables (flashes "Copied!" visually).
- Added explicit 60px CSS boundaries for the `mds_thumb` image columns in the "All Releases" and "All Artists" views to prevent UI wrapping.

### Changed
- Locked the "Use Linked Product URL" button to an *always enabled* state for better UX.
- Overhauled WooCommerce permalink fallback to read from the HTML `data-permalink` attribute natively.

### Removed
- Permanently purged obsolete UI tabs from `Releases -> Settings` (Audio Preview Player, Release Links Widget Styling, Buy Now Link, WooCommerce Meta Styling).
- Removed legacy "Featured Image URL" logic and storage pipelines from the Artist CPT.

### Fixed
- Fixed broken Select2 AJAX search bindings for WooCommerce product lookups.
- Fixed variable leakage in `admin-interface.php` that was causing undefined warnings in the Artist Settings PHP Meta Box.
- Restored the native WordPress WYSIWYG editor output inside the Artist "Contact Info" section.