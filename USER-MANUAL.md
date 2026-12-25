# MDS Release Studio — User Manual

**Version:** `3.2.3`
**Requirements:** WordPress `7.0+` Â· PHP `8.0+`

## Overview & Getting Started

### What Release Studio Does

Release Studio turns WordPress into a focused music catalog for Artists and Releases. It provides a dashboard, dedicated editing workspaces, public Artist and Release displays, catalog organization tools, and reusable display blocks.

The plugin works on its own. Other MDS plugins can add optional tools to the same workspace, but they are not required to create a catalog, edit an Artist, or publish a Release.

### Install and Activate

1. Open **Plugins â†’ Add New â†’ Upload Plugin**.
2. Upload the Release Studio plugin ZIP and select **Install Now**.
3. Select **Activate Plugin**.
4. Open **Release Studio** from the WordPress administration menu.

### Complete the First Setup

New users normally start in **Artist** mode.

```mermaid
flowchart LR
    A["Create an Artist draft"] --> B["Choose a Release method"]
    B --> C["Create a Release draft"]
    C --> D["Add details and publish"]
```

1. In **Release Studio â†’ Dashboard**, find **Set up your Artist runway**.
2. Enter the Artist name and, if desired, a short biography.
3. Select **Create Artist draft**. The Artist is saved as a draft and is not published.
4. Choose to create an empty Release, start with a UPC or EAN, or use a catalog-transfer option if one is available in your installation.
5. Select **Open Release** to continue editing.

You can pause the setup and resume it later. Progress is saved for your WordPress user account.

### Use Release Studio on Multisite

On WordPress Multisite, manage the catalog on the Hub site and activate Release Studio on every Spoke site that should receive copies. Spoke records are read-only. Edit the original record on the Hub and let synchronization update the Spoke sites.

## Core Workflows

### Run Bulk Tools

Open **Release Studio > Tools** and select an available bulk tool. Tabs appear only when the plugin providing the tool is active. The address updates when you select a tool, so you can bookmark or share a link to it with another authorized user.

### Work in Artist Mode

Open **Release Studio â†’ Dashboard** and keep **Artist** mode selected. The dashboard helps you choose the next useful task:

- Review **Released Catalog**, **In Preparation**, and **Upcoming** totals.
- Select **Next Action** for the highest-priority incomplete item.
- Continue from **Active Work** or **Recent Work**.
- Review **Upcoming** Releases and dates.
- Open **Needs Attention** for missing cover art, barcodes, Artist connections, or optional companion information.
- Filter the activity cards to a specific Artist.
- Select **Edit Selected Artist** to open that Artist's editor.
- Expand **Healthy / Completed** when you want to review finished catalog work.

Artist totals use the selected Artist's scanned Releases that you can edit. Activity cards are a short, recent dashboard sample rather than a complete Artist catalog; use **Releases** for the full list. A message appears if the catalog scan itself is truncated.

### Work in Label Mode

Administrators can switch to **Label** on **Release Studio â†’ Dashboard**.

1. Review the **Release pipeline**.
2. Search by Release title, Artist, or UPC/EAN.
3. Filter by **Status**, **Stage**, or **Artist**.
4. Select a column heading to sort the results and use pagination for larger catalogs.
5. Check **Readiness**, which shows cover art, UPC/EAN, Artist, and links as four separate checks.
6. Enter a name under **New view name** and select **Save private view**.
7. Select the saved name from **Private view** later.

Private views are available only to the WordPress user who created them. Label mode also displays catalog totals, readiness goals, recent Releases, and information contributed by active optional plugins.
Use **Add Label** or **All Labels** to go directly to Label management.

### Create or Update an Artist

1. Open **Release Studio â†’ Artists** and select **Add Artist**.
2. Enter the Artist name and add an **Artist Photo**.
3. Use the **Artist Manager** workspace:
   - **About Me:** Add the biography, official website, optional website redirect, default Buy Now address, and contact information.
   - **Discography:** Choose where Releases should lead and adjust individual Release destinations.
4. Select **Live Artist Preview** to review desktop, tablet, and mobile layouts.
5. Select **Publish** or **Update**.

When an active companion supplies **Identifiers & Royalties**, open that section in **About Me** to manage its information. Follow the companion's own save controls; the Artist's **Publish** and **Update** buttons do not save companion data.

After saving an Artist or Release, use the available workspace links beside its title to open companion workflows on their own pages. Those pages use saved record data, so save editor changes before switching.

Public Artist pages can display the portrait, biography, sharing controls, discography, official website, store, and booking or press links. A long biography uses a **Read more** control.

### Create or Update a Label

1. Open **Release Studio â†’ Labels** and select **Add Label**.
2. Enter the official Label or imprint name.
3. Add the Label biography and set the Label Logo from the featured image control.
4. In **Label Identity**, set sort name, disambiguation, country or region, website, agency/Label roles, industry identifiers, and catalog settings.
5. Select **Publish** or **Update**.

An agency grouping can use the same combined identity as its Label. Sub-labels and imprints should be created as separate Labels.

### Assign Labels Safely

1. Open an Artist and choose **Active Label** in the Artist workspace.
2. Saving the Artist changes that Artist's current Label only.
3. Open a Release and choose **Record Label** in **Label & Distribution**.
4. The Release keeps that historical Label relationship even if the Artist later changes Labels.

Existing text entered in the legacy Record Label field remains available during migration. Ambiguous legacy names are preserved for review rather than guessed.

### Create or Update a Release

1. Open **Release Studio â†’ Releases** and select **Add Release**.
2. Enter the Release title and choose the cover art.
3. Complete the Release workspace:
   - **About Release:** Add the description, UPC/EAN, Release Type, primary Artist, Record Label, distributor, tags, copyright notices, and industry identifiers.
   - **Streaming & Audio:** Add streaming addresses and an optional MP3 or M4A preview.
   - **Store & Buy Links:** Add media formats, store or edition names, purchase addresses, and a Release-specific routing choice when needed.
4. Select **Live Release Preview** to review the public presentation.
5. Select **Publish** or **Update**.

When Backstage is active, expand **Tracklist** to manage tracks and recording codes. Select **Save Tracklist** separately; **Publish** and **Update** do not save tracklist changes.

If Backstage reserves a barcode for an empty Release field, review it and select **Publish** or **Update** to save it to the Release. Reserving a code does not save the Release.

When Rights Studio is active, read-only rights checks and a summary appear in the Release editor, including **Rights & Ownership**. Catalog Studio can show saved canonical evidence under **Industry Codes** and neutral readiness observations. These observations reflect saved data, not unsaved editor changes; unavailable sources are identified rather than recreated.

The UPC/EAN and release date determine whether catalog work is treated as in preparation, upcoming, or released. WordPress draft, pending, scheduled, private, published, and trashed states remain separate controls for editorial visibility.

Public Release pages can show Release information, listening links, purchase choices, artwork, a description, a tracklist, and a native audio preview. A preview is not shown as playable when its source cannot be resolved.

### Manage Release Routing

1. Open an Artist from **Release Studio â†’ Artists**.
2. Select the **Discography** tab.
3. Choose the default destination for that Artist's Releases:
   - The Release's normal page
   - The Artist website
   - The primary Buy Now address
4. Adjust an individual Release in the table or in its Release editor.
5. Select **Save Routing Changes**.

### Organize the Catalog

- Open **Release Studio â†’ Types** to manage Release Types and their icons.
- Open **Release Studio â†’ Formats** to manage physical and digital media formats.
- Open **Release Studio â†’ Tags** to group Releases by genre, mood, series, or campaign.
- Use filters and sortable columns on **Release Studio â†’ Releases** to find records quickly.

### Add Catalog Displays to a Page

In the WordPress block editor, open the **Release Studio** block category:

- **Release Meta** displays Release details such as date, label, distributor, barcode, format, and tags.
- **Release Links** displays listening and purchase choices.
- **Release Player** displays the standard audio preview.
- **Artist Discography** displays an Artist's Releases as cards or a list.

The blocks normally detect the current Release or Artist. On another page, choose the desired record in the block settings. Blocks support WordPress color, spacing, typography, border, and alignment controls where available.

## Settings & Customization

Open **Release Studio â†’ Settings**. Core settings are grouped on the **General** tab. Some installations also show extra tabs supplied by active MDS plugins.

When installed, Backstage adds **Label Defaults**, while Commerce, Frontstage, and Promote each add their own settings tab.

On development sites, administrators with System Manager active can use **Capabilities** to search installed plugin dictionaries or the published Gateway catalog. These lists are read-only and do not show tier assignments.

### Catalog Behavior

| Setting | Default | Purpose |
| :--- | :--- | :--- |
| **Redirect Single Release to Primary Buy/Stream Link** | Off | Sends visitors directly to the primary purchase or listening address instead of the Release page. |
| **Default Catalog Sort Order** | Newest Releases First | Selects newest, oldest, alphabetical, or reverse-alphabetical ordering for catalog listings. |

### Archive & Artist Routing

| Setting | Default | Purpose |
| :--- | :--- | :--- |
| **Custom Discography / Archive Page** | Default Release Archive | Assigns a published WordPress page as the main catalog landing page. |
| **Enable Artist Pretty Permalink Routing** | On | Uses clean Artist URLs. |

Select **Save General Settings** after making changes.

### Crawler Protection

| Setting | Default | Purpose |
| :--- | :--- | :--- |
| **Protect Catalog from AI Training Crawlers** | On | Publishes a machine-readable reservation on catalog pages. |
| **AI Crawler Policy** | Opt Out of AI Training (Recommended) | Declares whether automated AI tools may train on catalog text and artwork, require commercial licensing, or are allowed. |
| **Machine-Readable Licensing Policy URL (Optional)** | Empty | Points to a public page or file describing the site's licensing terms. |

### Appearance and Display

- Release, Artist, and archive pages adapt to the active WordPress theme.
- Compatible block themes expose Release Archive, Single Release, and Single Artist templates through **Appearance â†’ Editor â†’ Templates**.
- Use block controls to adjust individual **Release Meta**, **Release Links**, **Release Player**, and **Artist Discography** displays.
- Live previews in the Release and Artist editors help you check layout changes before publishing.

## Troubleshooting & FAQ

### I cannot see Label mode

**Label** mode requires an Administrator account with permission to manage site options. Ask a site administrator to grant the needed access or complete the catalog work in **Artist** mode.

### The Release or Artist page shows 404

Open **Settings â†’ Permalinks** and select **Save Changes** without changing any option. This refreshes the site's permalink rules.

### A saved private pipeline view is missing for another user

This is expected. Private views are saved for the WordPress account that created them and are not shared.

### A Spoke site will not let me edit a Release or Artist

Spoke catalog records are intentionally read-only. Make the change on the Hub site and wait for synchronization. If the change does not arrive, verify that both sites have Release Studio active and ask the network administrator to review synchronization.

### Public updates do not appear

Release Studio clears supported caches after catalog changes. Purge any hosting, security, content delivery network, or server-level page cache if the public page still shows old content.

### A streaming link or purchase button is missing

Open the Release and verify that the relevant address is filled in under **Streaming & Audio** or **Store & Buy Links**. Then select **Update**.

### Audio playback is unavailable

Confirm that the selected preview is an accessible MP3 or M4A file. Release Studio hides controls when a valid preview cannot be resolved rather than presenting an unusable player.

### A companion action is not visible

Optional companion controls appear only when the matching plugin is active and registered. Core Release and Artist editing remains available without that companion.

### Is a UPC/EAN required to publish?

No. WordPress can publish a Release without a barcode, but the catalog remains marked as in preparation and the readiness checks will show that the UPC/EAN is missing.

### Does onboarding publish my Artist or Release?

No. Setup creates drafts so you can review the information before publishing.

### What happens when I deactivate or uninstall Release Studio?

Deactivation hides the plugin's administration and public catalog integration while retaining its records and settings. Uninstalling removes Release Studio settings and temporary data. By default, Release and Artist records are retained; a network or site administrator may enable complete catalog removal through the MDS administration tools where that control is available. Always verify the removal setting before deleting the plugin.
