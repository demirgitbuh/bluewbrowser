# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## About dialog

pacbweb-about-origin = { -brand-short-name } is built on the Mozilla Firefox source code. It is not affiliated with Mozilla.
pacbweb-about-credits = Thanks to the <label data-l10n-name="credits">people who make Firefox</label>.
pacbweb-about-source = Source Code
pacbweb-about-issues = Report a Problem

## Settings

pacbweb-settings-general = General
    .title = General
pacbweb-settings-general-section =
    .heading = General

## Privacy profiles

pacbweb-privacy-profile =
    .label = Privacy profile
    .description = Trackers are blocked and every site gets its own cookie jar in all three.
pacbweb-privacy-balanced =
    .label = Balanced
    .description = Reduces fingerprinting while sites keep working. Nothing is cleared when you close the browser.
pacbweb-privacy-strict =
    .label = Strict
    .description = Resists fingerprinting: sites see a generic time zone, language and window size. Cookies and site data are cleared on close, except for the sites you allow.
pacbweb-privacy-maximum =
    .label = Maximum
    .description = Strict, plus margins around pages, no WebGL and no DRM video. Cookies, history, cache and the session are cleared on close. Some sites will break.

pacbweb-settings-privacy =
    .label = Privacy
pacbweb-privacy-customized =
    .message = You changed some of this profile’s settings.
pacbweb-privacy-restore = Restore profile settings
pacbweb-malicious-sites =
    .label = Malicious sites are blocked by uBlock Origin
    .description = { -brand-short-name } does not use Google Safe Browsing, so no address is checked with Google. If you turn off or remove uBlock Origin, known malicious sites are no longer blocked.

## Theme

pacbweb-settings-theme =
    .label = Theme and color

pacbweb-theme =
    .label = Theme
pacbweb-theme-dark =
    .label = Dark
pacbweb-theme-light =
    .label = Light
pacbweb-theme-black =
    .label = Pure black
pacbweb-theme-system =
    .label = Follow system
pacbweb-theme-accent =
    .label = Accent color
pacbweb-theme-accent-reset = Use default

## Setup wizard

pacbweb-firstrun-title = Set up { -brand-short-name }
# Variables:
#   $step (Number) - Current step
#   $total (Number) - Number of steps
pacbweb-firstrun-progress = Step { $step } of { $total }
pacbweb-firstrun-privacy-heading = How private should browsing be?
pacbweb-firstrun-dns-heading = Who looks up site addresses?
pacbweb-firstrun-dns =
    .label = Encrypted DNS
    .description = Your network cannot see encrypted lookups. If the service is unreachable, pages do not load until it is back.
pacbweb-firstrun-dns-quad9 =
    .label = Quad9
    .description = Also blocks known malicious sites. Based in Switzerland.
pacbweb-firstrun-dns-mullvad =
    .label = Mullvad
    .description = No filtering. Based in Sweden.
pacbweb-firstrun-dns-system =
    .label = System
    .description = Uses your computer’s own settings. Lookups may be unencrypted.
pacbweb-firstrun-layout-heading = Where should tabs go?
pacbweb-firstrun-layout =
    .label = Tab layout
    .description = The window behind changes as you choose.
pacbweb-firstrun-layout-vertical =
    .label = Vertical, on the left
pacbweb-firstrun-layout-horizontal =
    .label = Horizontal, at the top
pacbweb-firstrun-theme-heading = Pick your colors
pacbweb-firstrun-import-heading = Bring your data
pacbweb-firstrun-import-text = Copy bookmarks, history and more from another browser on this computer. The other browser is not changed.
pacbweb-firstrun-import-button = Finish and import…
pacbweb-firstrun-skip = Skip setup
pacbweb-firstrun-back = Back
pacbweb-firstrun-next = Next
pacbweb-firstrun-done = Start browsing

## Site repair

pacbweb-site-repair-button =
    .tooltiptext = Site not working?
    .aria-label = Site not working?
pacbweb-site-repair-title = Site not working?
# Variables:
#   $host (String) - The address of the site.
pacbweb-site-repair-offer = One of these protections may be breaking { $host }. You can turn them off for this site only.
pacbweb-site-repair-relaxed = These protections are off for { $host }:
pacbweb-site-repair-clean = Every protection that can break { $host } is already off.
pacbweb-site-repair-tracking = Tracker, cookie and fingerprinter blocking
pacbweb-site-repair-fingerprinting = Generic time zone, language and window size
pacbweb-site-repair-webgl = WebGL blocking
pacbweb-site-repair-ublock = This does not change uBlock Origin. To turn it off for a site, use its own toolbar button.
pacbweb-site-repair-relax = Turn off and reload
pacbweb-site-repair-undo = Turn protections back on

## Site permissions

pacbweb-permission-webgl = Use WebGL 3D graphics

## Crash reports

pacbweb-crashes-local = { -brand-short-name } keeps crash reports on this computer and never sends them. Reports older than 180 days are deleted.
pacbweb-crashes-none = There are no crash reports.
pacbweb-crashes-warning = If you want to share a report, look at it first. The memory dump can contain personal data, such as page contents, addresses and passwords. Nothing is attached to the issue for you.
pacbweb-crashes-folder = Open Folder
pacbweb-crashes-issue = Open an issue on GitHub
pacbweb-crashes-delete-description = This deletes every crash report on this computer and cannot be undone.

## Primary password

pacbweb-primary-password-message = Your passwords are saved on this computer. Without a primary password, anyone who can open your files can read them.
pacbweb-primary-password-button =
    .label = Set a primary password…
    .accesskey = p

## Workspaces

pacbweb-workspaces =
    .aria-label = Workspaces
# Variables:
#   $name (String) - The name the user gave the workspace.
pacbweb-workspace-button =
    .tooltiptext = { $name }
    .aria-label = { $name }
pacbweb-workspace-button-first =
    .tooltiptext = Main
    .aria-label = Main
# Variables:
#   $name (String) - The name the user gave the workspace.
pacbweb-workspace-item =
    .label = { $name }
pacbweb-workspace-item-first =
    .label = Main
pacbweb-workspace-first-name = Main
pacbweb-workspace-add =
    .tooltiptext = New workspace
    .aria-label = New workspace
pacbweb-workspace-edit =
    .label = Edit workspace…
pacbweb-workspace-move-back =
    .label = Move back
pacbweb-workspace-move-forward =
    .label = Move forward
pacbweb-workspace-delete =
    .label = Delete workspace, keep its tabs
pacbweb-workspace-move-tab =
    .label = Move to workspace
pacbweb-workspace-new-title = New workspace
pacbweb-workspace-edit-title = Edit workspace
pacbweb-workspace-container =
    .label = Open new tabs in
pacbweb-workspace-no-container =
    .label = No container
pacbweb-workspace-save = Save
pacbweb-workspace-cancel = Cancel

## Command palette

pacbweb-palette-menu =
    .label = Command palette…
pacbweb-palette =
    .aria-label = Command palette
pacbweb-palette-input =
    .placeholder = Search tabs, pages, settings and commands
    .aria-label = Search tabs, pages, settings and commands
pacbweb-palette-results =
    .aria-label = Results
pacbweb-palette-empty = Nothing found
pacbweb-palette-type-tab = Tab
pacbweb-palette-type-workspace = Workspace
pacbweb-palette-type-command = Command
pacbweb-palette-type-setting = Setting
pacbweb-palette-type-bookmark = Bookmark
pacbweb-palette-type-history = History
pacbweb-palette-shortcuts = Keyboard shortcuts
pacbweb-palette-new-workspace = New workspace
pacbweb-palette-toggle-layout = Switch between vertical and horizontal tabs
pacbweb-palette-duplicate-tab = Duplicate this tab
pacbweb-palette-pin-tab = Pin this tab
pacbweb-palette-unpin-tab = Unpin this tab
pacbweb-palette-mute-tab = Mute or unmute this tab
pacbweb-palette-theme-dark = Theme: dark
pacbweb-palette-theme-light = Theme: light
pacbweb-palette-theme-black = Theme: pure black
pacbweb-palette-theme-system = Theme: follow the system

## Split view

pacbweb-split-add =
    .label = Add another site
pacbweb-split-add-tab =
    .label = Add to split view
pacbweb-split-columns =
    .label = Side by side
pacbweb-split-rows =
    .label = One above the other
pacbweb-split-grid =
    .label = Grid
pacbweb-split-close-all =
    .label = Close all tabs
pacbweb-split-handle =
    .aria-label = Resize split view tabs
# Variables:
#   $label (String): the title of the tab
#   $index (Number): the position of the tab in the split view
#   $total (Number): the number of tabs in the split view
pacbweb-split-tab-label = { $label }, Split view, { $index } of { $total }

## New tab page

pacbweb-newtab-title = New Tab
pacbweb-newtab-shortcuts =
    .aria-label = Shortcuts
pacbweb-newtab-customize =
    .title = Customize this page
pacbweb-newtab-customize-title = Customize
pacbweb-newtab-wallpaper = Wallpaper
pacbweb-newtab-wallpaper-own = Use your own picture…
pacbweb-newtab-wallpaper-pick = Choose a wallpaper
pacbweb-newtab-wallpaper-failed = This file is not a supported picture, or it is larger than 25 MB.
pacbweb-newtab-shortcut-add = Add shortcut
pacbweb-newtab-shortcut-edit-title = Edit shortcut
pacbweb-newtab-shortcut-name = Name
pacbweb-newtab-shortcut-address = Address
pacbweb-newtab-shortcut-invalid = Enter a web address, such as example.com.
pacbweb-newtab-shortcut-remove = Remove
pacbweb-newtab-shortcut-cancel = Cancel
pacbweb-newtab-shortcut-save = Save
# Variables:
#   $title (String): the name of the shortcut
pacbweb-newtab-shortcut-edit =
    .title = Edit { $title }
# Variables:
#   $count (Number): the number of blocked trackers
pacbweb-newtab-trackers =
    { $count ->
        [one] { $count } tracker blocked
       *[other] { $count } trackers blocked
    }
pacbweb-newtab-wallpaper-none =
    .title = No wallpaper
    .aria-label = No wallpaper
pacbweb-newtab-wallpaper-dunes =
    .title = Dunes
    .aria-label = Dunes
pacbweb-newtab-wallpaper-orbit =
    .title = Orbit
    .aria-label = Orbit
pacbweb-newtab-wallpaper-ridge =
    .title = Mountains
    .aria-label = Mountains
pacbweb-newtab-wallpaper-tiles =
    .title = Tiles
    .aria-label = Tiles
pacbweb-newtab-show-clock = Clock and date
pacbweb-newtab-show-search = Search box
pacbweb-newtab-show-shortcuts = Shortcuts
pacbweb-newtab-show-trackers = Number of blocked trackers
pacbweb-newtab-settings =
    .label = New tab page
    .description = This page makes no network requests. Shortcuts can be edited on the page itself.
pacbweb-newtab-settings-clock =
    .label = Clock and date
pacbweb-newtab-settings-search =
    .label = Search box
pacbweb-newtab-settings-shortcuts =
    .label = Shortcuts
pacbweb-newtab-settings-trackers =
    .label = Number of blocked trackers
    .description = Counts what the built-in protection blocks. uBlock Origin keeps its own count.
pacbweb-newtab-settings-wallpaper =
    .label = Wallpaper
pacbweb-newtab-settings-wallpaper-none =
    .label = No wallpaper
pacbweb-newtab-settings-wallpaper-dunes =
    .label = Dunes
pacbweb-newtab-settings-wallpaper-orbit =
    .label = Orbit
pacbweb-newtab-settings-wallpaper-ridge =
    .label = Mountains
pacbweb-newtab-settings-wallpaper-tiles =
    .label = Tiles
pacbweb-newtab-settings-wallpaper-custom =
    .label = Your own picture
pacbweb-newtab-settings-wallpaper-pick =
    .label = Choose a picture…

## Vim mode

pacbweb-vim-site =
    .label = Vim mode on this site
pacbweb-vim-settings =
    .label = Vim mode
pacbweb-vim-settings-enabled =
    .label = Use Vim keys on web pages
    .description = h j k l: scroll. d u: half a page. gg G: top, bottom. f: open a link by its letters. /: find. x X: close, reopen a tab. gt gT: next, previous tab. They are off in text fields, and can be turned off for a site in the Tools menu.

## Screenshot editor

pacbweb-screenshot-edit = Edit
    .title = Draw on the picture
    .aria-label = Edit
pacbweb-screenshot-tools =
    .aria-label = Drawing tools
pacbweb-screenshot-arrow = Arrow
pacbweb-screenshot-box = Box
pacbweb-screenshot-text = Text
pacbweb-screenshot-highlight = Highlight
pacbweb-screenshot-redact = Redact
    .title = Replaces the area with black. What was there is not in the saved picture.
pacbweb-screenshot-undo = Undo
pacbweb-screenshot-redo = Redo
pacbweb-screenshot-color =
    .aria-label = Colour
    .title = Colour
pacbweb-screenshot-text-input =
    .placeholder = Text to write
    .aria-label = Text to write
pacbweb-screenshot-surface =
    .aria-label = Picture. Drag to draw. With the keyboard: Enter adds a mark, the arrow keys move it, Shift and the arrow keys resize it, Delete removes it.

## Reader notes

pacbweb-notes-highlight = Highlight
pacbweb-notes-add = Highlight and write a note
pacbweb-notes-toggle =
    .title = Notes
    .aria-label = Notes
pacbweb-notes-panel =
    .aria-label = Notes on this article
pacbweb-notes-heading = Notes
pacbweb-notes-empty = Select text in the article to highlight it or to write a note about it.
pacbweb-notes-export = Save as Markdown…
pacbweb-notes-text =
    .placeholder = Write a note
    .aria-label = Write a note
pacbweb-notes-remove = Remove
pacbweb-notes-missing = This text is no longer in the article.
pacbweb-notes-export-all =
    .label = Export All Reader Notes…
pacbweb-notes-file-name = Reader notes
pacbweb-notes-save-title = Save Notes

## Sites in the sidebar

pacbweb-web-panel-add =
    .label = Add Site to Sidebar…
pacbweb-web-panel-back =
    .tooltiptext = Back
    .aria-label = Back
pacbweb-web-panel-reload =
    .tooltiptext = Reload
    .aria-label = Reload
pacbweb-web-panel-home =
    .tooltiptext = Go to the start page
    .aria-label = Go to the start page
pacbweb-web-panel-mute =
    .tooltiptext = Mute
    .aria-label = Mute
pacbweb-web-panel-tab =
    .tooltiptext = Open in a tab
    .aria-label = Open in a tab
pacbweb-web-panel-edit =
    .tooltiptext = Edit
    .aria-label = Edit
pacbweb-web-panel-menu-edit =
    .label = Edit…
pacbweb-web-panel-menu-sleep =
    .label = Put to Sleep
pacbweb-web-panel-menu-remove =
    .label = Remove…
pacbweb-web-panel-remove-title = Remove { $name }?
pacbweb-web-panel-remove-text = The site is removed from the sidebar.
pacbweb-web-panel-remove-container = The site is removed from the sidebar. Its container is deleted with its cookies and site data.
pacbweb-web-panel-remove = Remove
pacbweb-web-panel-edit-title = Edit site
pacbweb-web-panel-new-title = Add site to sidebar
pacbweb-web-panel-url =
    .label = Address
pacbweb-web-panel-name =
    .label = Name
pacbweb-web-panel-mobile =
    .label = Ask for the mobile version
pacbweb-web-panel-container =
    .label = Container
pacbweb-web-panel-own-container =
    .label = Its own container

## Downloads

pacbweb-downloads-settings =
    .label = Queue, speed and folders
pacbweb-downloads-active =
    .label = Downloads at the same time
    .description = The others wait for their turn. 0 is no limit.
pacbweb-downloads-speed =
    .label = Speed limit in KB per second
    .description = For all downloads together. 0 is no limit.
pacbweb-downloads-rules = Folder rules: save files of a type or from a site in a folder of their own. The first rule that matches counts.
pacbweb-downloads-rule-types =
    .label = File types
    .placeholder = pdf, epub
pacbweb-downloads-rule-site =
    .label = Site
    .placeholder = example.com
pacbweb-downloads-rule-folder =
    .label = Folder
pacbweb-downloads-rule-remove =
    .title = Remove rule
    .aria-label = Remove rule
pacbweb-downloads-rule-add = Add rule
pacbweb-downloads-waiting = Waiting

## Import

pacbweb-import-firefox = Firefox
pacbweb-import-librewolf = LibreWolf
pacbweb-import-zen = Zen

# Variables:
#   $browser (String): Name of the browser the passwords come from.
pacbweb-import-passwords-heading = Import passwords from { $browser }
pacbweb-import-passwords-open = Open the password manager of that browser and go to its settings.
pacbweb-import-passwords-export = Export the passwords. You get a CSV file.
pacbweb-import-passwords-select = Come back here and select that file.
pacbweb-import-passwords-delete = The file is not encrypted, and { -brand-short-name } does not delete it. Delete it yourself once the import is done.
