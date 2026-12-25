# MDS Release Studio

Standalone WordPress music-catalog core for Artists, Releases, discographies, streaming links, purchase links, and native audio previews. Release Studio provides the complete baseline workspace without requiring a companion plugin.

- **Version:** `3.2.3` (Extension API `3.0.0`)
- **Requirements:** WordPress `7.0+` (tested up to `7.x`) Â· PHP `8.0+`
- **Package tier:** Free
- **License:** GPL-3.0-or-later
- **Author:** Musty Dungeon Studios (Walton International Business Group LLC)

> End-user instructions: [USER-MANUAL.md](USER-MANUAL.md)
> Version history: [changelog.md](changelog.md)

## Features

- **Artist and Release catalog:** Dedicated `release` and `artist` records, Release Types, Media Formats, Release Tags, artwork, UPC/EAN identifiers, labels, distributors, copyright notices, registry identifiers, streaming addresses, purchase links, tracklists, and local audio previews.
- **Action-led dashboard:** Artist mode groups catalog work into next actions, active work, upcoming Releases, attention items, recent work, and completed items. Label mode adds an administrator-only pipeline with search, status/stage/Artist filters, readiness, sorting, pagination, and private saved views.
- **Draft-first onboarding:** Create an Artist draft, then create a Release manually or begin with a UPC/EAN. Setup can be paused and resumed per WordPress user.
- **Focused editors:** Release and Artist workspaces provide grouped fields, Release routing, readiness indicators, desktop/tablet/mobile previews, and configurable presentation.
- **WordPress-native displays:** Theme-aware Release, Artist, and Release Archive pages plus native block templates for compatible block themes.
- **Catalog blocks and shortcodes:** Release Meta, Release Links, Release Player, and Artist Discography. The core Release blocks also provide matching `[release-meta]`, `[release-links]`, and `[release-player]` shortcodes.
- **Multisite Hub and Spoke:** Auto-detected catalog ownership, read-only Spoke copies, queued synchronization, lifecycle mirroring, and cache invalidation.
- **Catalog policy controls:** Public Release routing, archive ordering and page selection, Artist URL routing, AI-training reservation headers, crawler policy, and an optional machine-readable licensing policy.
- **Extension-ready architecture:** Neutral Extension API and portal contribution points allow other MDS plugins to add optional tabs, settings, tools, transfer operations, and reporting without becoming a core dependency.

## Release State and Readiness

Catalog state is separate from WordPress editorial status:

- A normalized UPC/EAN establishes an identified catalog record.
- Release date determines **In preparation**, **Upcoming**, or **Released** presentation.
- Draft, pending, future, private, publish, and trash remain independent WordPress statuses.
- Readiness checks cover cover art, UPC/EAN, Artist, and links. The result is a `0â€“4` checklist and percentage, not an automatic publication decision.

## Standalone Boundary

Release Studio owns the baseline catalog, administration workspace, public templates, settings, and neutral extension contracts. It does not require Backstage, Commerce, Frontstage, Promote, or System Manager for its core Artist and Release workflows.

Optional MDS plugins can contribute extra provider, presentation, transfer, and commercial features at runtime. Release Studio does not show companion-owned controls when those integrations are unavailable.

## Installation

1. Copy this repository to `wp-content/plugins/mds-release-studio/`, or install the production ZIP in **Plugins â†’ Add New â†’ Upload Plugin**.
2. Install PHP dependencies for a development checkout:

   ```bash
   composer install
   ```

3. Activate **Release Studio**.
4. Open **Release Studio â†’ Dashboard**.
5. Review **Release Studio â†’ Settings â†’ General** before publishing.

## Local Development

```bash
# PHP dependencies and coding standards
composer install
composer phpcs
composer phpcbf

# Focused standalone PHP tests
php tests/artist-onboarding.php
php tests/release-pipeline-api.php
php tests/theme-scheme.php
php tests/theme-scheme-and-archive.php
php tests/block-defaults.php
php tests/block-styles-parity.php
php tests/cache.php
php tests/import-export.php
php tests/release-search.php
php tests/settings-save.php
php tests/settings-tabs.php
php tests/sync.php
php tests/uninstall.php

# JavaScript, CSS, and browser tests (Node 22+)
npm install
npm run lint:js
npm run lint:css
npm run test:e2e
```

## Extension Integration

Core dashboards and onboarding use authenticated Release Studio REST routes. Label mode is restricted to site administrators, while onboarding requires permission to edit posts.

Companion plugins integrate through:

- `MDS\ReleaseStudio\Api\ExtensionApi` (`MDS_RS_API_VERSION = 3.0.0`)
- Release Studio filters and actions
- `window.MdsExtensionRegistry` for dashboard, settings, editor, and portal contributions
- WordPress abilities exposed by the plugin

The Release editor exposes SDK `EditorSlot` contributions under core `release-studio` with `postType: 'release'`, `context: 'edit'`, and `renderContext: { postId }`. Register with `window.MdsAdminUi.ExtensionRegistry.registerEditorContribution( 'release-studio', { id, owner, slot, postTypes: [ 'release' ], contexts: [ 'edit' ], component } )`; the component receives `core`, `slot`, `postType`, `context`, `renderContext`, and `contribution`. The `release.rights-ownership` slot appears after the copyright fields in **About Release → Rights & Ownership**; `release.research` appears in **Industry Codes**; `release.store-buy-links` appears in **Store & Buy Links → Purchase Formats**; `release.readiness` is above the editor tabs. Slots are empty when there are no contributions. Contributors own their permissions, data, and persistence; `postId` identifies the current post, not unsaved editor state.

Artist and Label editors also expose `artist.context-actions` and `label.context-actions`, respectively, using the same core, edit context and `renderContext: { postId }`, with `postType` matching the editor.

The Artist editor also exposes `artist.identifiers-royalties` under **About Me → Identifiers & Royalties** with core `release-studio`, `postType: 'artist'`, `context: 'edit'`, and `renderContext: { postId }`. The section appears only while matching contributions are registered and supports later registration and removal. A zero or missing `postId` is possible. The host does not load or save contributor data; contributors must enforce their own permissions and persistence, handle loading and unavailable records, and avoid nested forms or implicit submit buttons inside the native WordPress post form. Publishing or updating the Artist does not save contributor data.

For explicitly approved local Multisite synchronization, `ExtensionApi::preview_reviewed_batch( $items )` returns complete snapshots keyed by `artist:<id>` or `release:<id>`. Each item has integer `id`, `post_type`, and optional nonempty `target_blog_ids`; omission selects all resolved targets. A snapshot contains `id`, `post_type`, `resolved_targets`, and `payload`, including its selected targets. Pass the entire unchanged result to `broadcast_reviewed_batch( $snapshots )`; it rechecks the whole batch before passing those exact payloads to transports. Both calls require edit access to every post, included meta, and derived protected metadata, including media and stored term icons. For the unregistered Artist UUID only, the established Artist picker accessor is allowed when its exact single value is accessible to an editor; explicit registration or authorization filters still take precedence. Other protected metadata may make preview unavailable. Payloads contain raw metadata: callers must restrict disclosure and require explicit user review. The API does not prove approval, lock records, or make transport writes transactional; failures can leave a partially synchronized batch. Remote targets are unsupported, and snapshots are limited to eleven records and 2 MiB.

See the user manual for task-oriented instructions that do not require implementation details.
