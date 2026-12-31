# Changes to Mozilla files

Every edit to a file that comes from Firefox is listed here with its reason. New files are not listed.

| File | Change | Reason |
|---|---|---|
| `CLAUDE.md` | PacBWeb rules added above the import of `AGENTS.md` | Project rules for agents |
| `.github/workflows/README`, `pr-handler.yml`, `prune-try-branches.yml` | Removed | They serve Mozilla's own infrastructure; only PacBWeb workflows run here |
| `browser/moz.configure` | `MOZ_APP_VENDOR` is DemirArch, `MOZ_APP_UA_NAME` is Firefox; `MOZ_NORMANDY` and `MOZ_SERVICES_HEALTHREPORT` are off | Separate profile directory; User-Agent identical to Firefox; no studies or health report |
| `python/mozbuild/mozbuild/artifacts.py` | Main binaries of a Linux artifact are named after `MOZ_APP_NAME` | Local artifact builds with `--with-app-name=pacbweb` |
| 95 images (`design/logo/replace_mascots.py` prints the list) | Redrawn as the PacBWeb logo | No Firefox or Mozilla logos and mascots. Rerun the script after an upstream merge |
| Strings in `browser/`, `toolkit/` and `devtools/client/locales/en-US` | Firefox renamed by `scripts/debrand_strings.py` | Same; rerun after an upstream merge |
| `toolkit/locales/en-US/toolkit/neterror/certError.ftl` | `cert-error-mitm-mozilla` reworded | PacBWeb is not backed by Mozilla |
| `browser/base/content/aboutDialog.xhtml`, `aboutDialog.js` | Mozilla, donation, legal and feedback links replaced | Origin statement and PacBWeb links |
| `browser/base/content/default-bookmarks.html` | Firefox bookmarks removed | Branding |
| `toolkit/moz.configure` | `DESKTOP_LAUNCHER_ENABLED` is always off | The launcher downloads and installs Firefox |
| `browser/app/profile/firefox.js` | `browser.shell.customIcon.enabled` off; includes `browser/components/pacbweb/prefs.js` | The alternative icons are Firefox logos; PacBWeb defaults live in one file |
| `dom/push/PushServiceWebSocket.sys.mjs` | With `pacbweb.push.onDemand`, `connect()` waits for a subscription | Firefox keeps a connection to the push server open even when no site uses push |
| `services/settings/remote-settings.sys.mjs` | With `pacbweb.push.onDemand`, no push broadcast listener | Same; Remote Settings still updates with its daily timer |
| `python/mozbuild/mozbuild/mozinfo.py` | `appname` is `firefox` for test manifests | The manifests use `firefox-appdir`; without this xpcshell tests run without the browser's files |
| `dom/push/test/xpcshell/xpcshell.toml` | `test_connect_on_demand.js` added | Test for the push change |
| `browser/components/moz.build` | `pacbweb` directory added | PacBWeb code |
| `browser/components/preferences/preferences.js`, `preferences.xhtml` | "Account and sync" is now "General", without the account, sync and referral groups | No Mozilla account or Sync |
| `browser/components/preferences/preferences.js` | "Tabs and browsing" has a Vim mode group | Vim mode |
| `toolkit/components/search/SearchEngineSelector.sys.mjs` | `#applyPacBWebDefaults()` | DuckDuckGo by default; no affiliate codes in any engine |
| `dom/canvas/CanvasUtils.*`, `ClientWebGLContext.cpp`, `modules/libpref/init/StaticPrefList.yaml` | `webgl.require-permission` and the `webgl` site permission | The Maximum profile turns WebGL off except on allowed sites |
| `toolkit/themes/shared/global-shared.css`, `in-content/common-shared.css` | Import `chrome://browser/content/pacbweb/tokens.css` | PacBWeb palette in the browser and its pages |
| `testing/profiles/common/user.js`, `testing/profiles/xpcshell/user.js` | PacBWeb defaults that upstream tests do not expect are reset | HTTPS-Only, for example, blocks the test server |
| `testing/mochitest/runtests.py` | The application's distribution extensions are not installed | uBlock Origin would block test resources and download its lists |
| `browser/installer/package-manifest.in` | `distribution/*` is always packaged | uBlock Origin is bundled there |
| `browser/modules/SitePermissions.sys.mjs`, `browser/themes/shared/notification-icons.css` | `webgl` permission with a Fluent label | Lets a site use WebGL in the Maximum profile |
| `browser/themes/shared/browser-shared.css` | Imports `pacbweb/browser.css` | Styles for PacBWeb's own browser elements |
| `browser/themes/shared/preferences/preferences.css` | Canvas colour override removed | The PacBWeb palette applies to the settings |
| `browser/components/preferences/config/privacy.mjs`, `appearance.mjs` | Load `pacbweb/settings.mjs`; Safe Browsing and Relay groups replaced or removed; no "Default" choice for encrypted DNS, which leaves the provider to Mozilla's rollout | Privacy profile and theme settings; Safe Browsing is off |
| `browser/components/sidebar/browser-sidebar.js`, `SidebarManager.sys.mjs` | Synced tabs follow `identity.fxaccounts.enabled`; AI chat and synced tabs are not default tools | No Mozilla account or AI |
| `browser/components/reportbrokensite/ReportBrokenSite.sys.mjs` | The menu item follows `ui.new-webcompat-reporter.enabled` | Reports went to Mozilla |
| `browser/base/content/utilityOverlay.js`, `browser-menubar.js` | "Switching to a new device" and "Report deceptive site" hidden; help opens the PacBWeb page | Mozilla and Google services |
| `toolkit/components/nimbus/ExperimentAPI.sys.mjs` | Labs needs `MOZ_NORMANDY` | Labs is part of the disabled experiment system |
| `toolkit/crashreporter/client/app/src/**`, `toolkit/locales/en-US/crashreporter/crashreporter.ftl` | HTTP, report and ping code deleted; the dialog opens the report folder or a GitHub issue | Crash reports never leave the computer |
| `toolkit/crashreporter/CrashSubmit.sys.mjs`, `CrashReports.sys.mjs`, `content/crashes.*` | Submission removed, `prune()` added, local-only `about:crashes` | Same |
| `toolkit/components/crashes/CrashManager.in.sys.mjs` | No crash pings; reports older than 180 days are deleted | Same |
| `browser/modules/ContentCrashHandlers.sys.mjs`, `browser/actors/PluginParent.sys.mjs` | No "submit report" buttons | Same |
| `build/application.ini.in` | `ServerURL` removed | Same |
| `browser/base/content/utilityOverlay.js` (`openHelpLink`) | "Get Help" opens the PacBWeb page | Not a Firefox product page |
| `browser/components/tabbrowser/Tabbrowser.sys.mjs` | Tabs open and close without a width or height transition | `Motion.sys.mjs` moves them with transforms only |
| `browser/components/tabbrowser/Tabbrowser.sys.mjs` | Closing the last visible tab keeps the window while other workspaces have tabs; its replacement uses the workspace container | Workspaces |
| `browser/components/tabbrowser/content/tabs.mjs` | A hidden tab group is skipped by keyboard focus and dragging | Workspaces |
| `browser/base/content/browser-commands.js`, `browser.js` | New tabs open in the workspace container | Workspaces |
| `browser/base/content/browser-sets.inc.xhtml`, `browser/components/customkeys/CustomKeysParent.sys.mjs`, `browser/locales/en-US/browser/customkeys.ftl` | PacBWeb commands and shortcuts, listed in `about:keyboard` | Editable shortcuts |
| `browser/base/content/overrides/app-license.html` | PacBWeb, font and uBlock Origin licences | Not a Mozilla binary |
| `toolkit/modules/ShortcutUtils.sys.mjs`, `toolkit/locales/en-US/chrome/global/keys.properties` | A shortcut with the space bar is shown as "Space" | It was shown as an empty name |
| `browser/components/tabbrowser/content/tabsplitview.mjs`, `toolkit/content/widgets/tabbox.js` | Closing, reversing and ordering work for more than two tabs in a split view | Split view with up to four sites |
| `browser/components/tabbrowser/content/tab.mjs`, `tab-context-menu.js`, `Tabbrowser.sys.mjs`, `browser/base/content/browser-commands.js`, `nsContextMenu.sys.mjs` | Alt+click, menus and the shortcut add a tab to an existing split view; its label says "2 of 3" | Split view with up to four sites |
| `browser/components/newtab/AboutNewTabRedirector.sys.mjs`, `browser/modules/AboutNewTab.sys.mjs`, `browser/extensions/moz.build`, `browser/components/preferences/config/home-startup.mjs` | `about:newtab` and `about:home` load PacBWeb's page; Firefox's new tab add-on (Activity Stream) is not built | A page that makes no network requests, and less to load at startup |
| `browser/components/search/content/contentSearchHandoffUI.css` | The search box follows the font and height of the page | Interface font |
| `toolkit/content/widgets/moz-visual-picker/moz-visual-picker-item.css` | The picker inherits the font | Interface font |
| `build/application.ini.in`, `build/moz.build` | The update address is a fixed file per platform on PacBWeb's release page | No contact with Mozilla's update server, no version, system or hardware details in the request |
| `browser/installer/windows/nsis/telemetry.nsh`, `uninstaller.nsi` | The install and uninstall pings are not sent | No telemetry |
| `toolkit/crashreporter/crash_helper_server/src/logging/env.rs` | The crash helper uses the vendor's folder instead of `mozilla` | Separate profile folder |
| `browser/app/moz.build`, `browser/app/splash.rc`, `browser/components/shell/jar.mn` | The alternative browser icons are not built in | They are Firefox logos |
| `browser/installer/windows/nsis/` (`defines.nsi.in`, `installer.nsi`, `uninstaller.nsi`, `uninstaller_helpers.nsh`, `install_dir_helpers.nsh`), `browser/components/shell/WindowsDefaultBrowser.cpp`, `browser/components/ReinstallCheck.sys.mjs` | Registry keys, shortcuts and file types are named PacBWeb; help addresses point to PacBWeb's page | The installer and uninstaller would touch an installed Firefox |
| `browser/components/screenshots/` (`screenshots-preview.html`, `.mjs`, `ScreenshotsUtils.sys.mjs`, `ScreenshotsOverlayChild.sys.mjs`, `overlay/overlay.css`), `browser/actors/ScreenshotsComponentChild.sys.mjs`, `browser/components/DesktopActorRegistry.sys.mjs` | An "Edit" button for a selected area, and drawing tools in the preview | Screenshot editor |
| `browser/components/sidebar/sidebar-main.mjs` | The menu of a site's button in the sidebar | Sites in the sidebar |
| `toolkit/modules/PopupNotifications.sys.mjs` | A site in the sidebar can show its permission questions | Sites in the sidebar |
| `toolkit/components/downloads/DownloadCore.sys.mjs`, `DownloadIntegration.sys.mjs` | Reports received data to the speed limit, and keeps downloads that wait for their turn | Download manager |
| `browser/components/downloads/DownloadsViewUI.sys.mjs` | Shows that a download waits for its turn | Download manager |
| `toolkit/mozapps/downloads/HelperAppDlg.sys.mjs`, `toolkit/content/contentAreaUtils.js` | Ask the folder rules where a file goes | Download manager |
| `browser/components/backup/BackupResources.sys.mjs` | Adds the notes, the sites in the sidebar and the saved API requests to a backup | Backup |
| `browser/components/backup/` (`ArchiveEncryptionState.sys.mjs`, `BackupService.sys.mjs`, `resources/CredentialsAndSecurityBackupResource.sys.mjs`) | Encrypted backups also work on Linux systems without a running keyring | Backup |
| `browser/components/migration/` (`MigrationUtils.sys.mjs`, `MigrationWizardParent.sys.mjs`) | Lists Firefox, LibreWolf and Zen, which are imported by `FirefoxImport.sys.mjs` | Import |
| `browser/components/migration/ChromeMigrationUtils.sys.mjs`, `ChromeProfileMigrator.sys.mjs` | Finds browsers that are installed with Flatpak, and offers a CSV file for passwords on Linux | Import |
| `browser/components/migration/` (`MigrationWizardChild.sys.mjs`, `MigrationWizardParent.sys.mjs`, `content/migration-wizard.mjs`, `content/migration-wizard-constants.mjs`) | A page that explains the CSV file for every Chromium browser; the existing one is only for Chrome on Windows | Import |
| `devtools/client/definitions.js` | Adds the panels from `DevToolsPanels.sys.mjs` | API, JSON, local servers and screens panels |
| `dom/base/nsFrameLoader.cpp` | The screens panel may show pages, like the console and the network panel | Screens panel |
| `browser/components/tabbrowser/TabUnloader.sys.mjs` | Asks `LowMemory.sys.mjs` whether a tab has to be kept | Pinned tabs, forms, downloads and split views are not unloaded |
| `toolkit/mozapps/update/updater/moz.build` | Uses PacBWeb's certificate in place of Mozilla's | Only updates that PacBWeb signed are applied |
| `toolkit/mozapps/update/UpdateService.sys.mjs` | Asks for updates without cookies | The updates are on github.com, where the user may be signed in |
| `toolkit/xre/nsAppRunner.cpp` | Keeps the profiles next to the application if there is a file named `pacbweb-portable` | Portable package |
| `README.md`, `docs/readme/` | PacBWeb's own | Brand |
| `browser/base/content/aboutDialog.js`, `browser/components/preferences/config/about-firefox.mjs` | Show the version of PacBWeb before that of Firefox | Versions |
| `browser/app/module.ver`, `browser/app/nsBrowserApp.cpp`, `config/create_rc.py` | Name and company in the Windows file properties and in start errors | Brand |
| `browser/branding/branding-common.mozbuild`, `browser/installer/package-manifest.in` | The tile manifest has the name of the program | Windows only reads it under that name |
| `browser/installer/package-manifest.in` | `pingsender` is not packaged | No telemetry |
| `browser/components/shell/content/confused_fox.pdf` | A copy of `blank.pdf` | Mozilla's mascot |
| `browser/moz.configure`, `browser/installer/windows/app.tag`, `stub.tag` | The installer uses PacBWeb's `7zSD.sfx` and title | Brand |
| `browser/components/preferences/preferences.js` | A group for add-ons without a signature | Off by default, with a warning |
| `browser/components/preferences/config/privacy.mjs` | No warning when DNS is left to the system | That is the default, which the button of the warning would restore |
