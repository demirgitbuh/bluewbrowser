# Upstream tests that PacBWeb breaks on purpose

Only tests that were actually run are listed. Anything else that fails is a bug
until it has an entry here.

| Test | Why it fails |
| --- | --- |
| `browser/components/sidebar/tests/browser/browser_sidebar_prefs.js` | Expects the AI chat and synced tabs panels, which PacBWeb removes |
| `browser/components/migration/tests/browser/browser_permissions.js` | Waits for a telemetry histogram; telemetry is not compiled in |
| `browser/components/tabbrowser/test/browser/tabs/browser_vertical_tab_animations.js` | Tests the height and width transitions that `Motion.sys.mjs` replaces; see `browser_motion.js` |
| `browser/components/urlbar/tests/browser/browser_top_sites.js` | Fills the new tab add-on's top sites; PacBWeb uses the user's shortcuts instead |
| `browser/components/urlbar/tests/browser-telemetry/browser_handoff.js` | Expects search telemetry |
| `browser/components/tabbrowser/test/browser/tabs/browser_new_tab_in_privilegedabout_process_pref.js` | Waits for `about:welcome`, which is turned off; it passes without those lines |
| `browser/components/newtab/test`, `browser/extensions/newtab/test` | Test the new tab add-on, which is not built |
| `toolkit/components/crashes/tests/xpcshell/test_crash_manager.js` (`test_main_crash_event_file`) | Expects a crash ping |
| `browser/components/migration/tests/browser/browser_do_migration.js`, `browser_entrypoint_telemetry.js`, `browser_misc_telemetry.js` | Read telemetry; the imports themselves pass once the histogram checks are left out |
| `browser/components/sidebar/tests/browser/` (`browser_a11y_sidebar.js`, `browser_customize_sidebar.js`, `browser_extensions_sidebar.js`, `browser_glean_sidebar.js`, `legacy/browser_sidebar_switcher.js`) | Expect the AI chat and synced tabs panels |
| `browser/components/screenshots/tests/browser/browser_mini_window_mode.js` | Expects a preview without the "Edit" button |
| `browser/components/screenshots/tests/browser/` (`focus_test`, `page_unload`, `telemetry_tests`, `test_downloads`, `test_escape`, `screenshot_too_big`) | Wait for telemetry events |
| `browser/components/downloads/test/browser/browser_download_opens_on_click.js`, `browser_download_opens_policy.js` | Read telemetry counters |
| `browser/components/tabbrowser/test/browser/tabs/browser_TabUnloader.js` | Expects that a pinned tab is unloaded when nothing else is left; see `browser_low_memory.js` |
| `browser/components/backup/tests/xpcshell/test_BackupService_finalizeSingleFileArchive.js` | Expects a file name that starts with `FirefoxBackup_` |
| `browser/components/backup/tests/xpcshell/test_BackupService_recoverFromSnapshotFolder.js`, `test_BackupService_recoverFromSnapshotFolderIntoSelectableProfile.js` | Their backups come from "firefox", which another application refuses |
| `browser/components/backup/tests/xpcshell/test_BackupService_internalPostRecovery.js` | Expects a telemetry client ID |
| `browser/components/backup/tests/xpcshell/test_BackupService_regeneration.js` | Loads an `http:` address, which HTTPS-Only upgrades |
| `browser/components/backup/tests/xpcshell/test_PreferencesBackupResource_Nimbus.js`, `test_PreferencesBackupResource_selectableProfile.js` | Set study prefs, which are locked |
| `browser/components/backup/tests/marionette/test_backup.py` (`test_backup`) | Uses the wallpaper feed of the new tab add-on; `test_pacbweb_backup.py` runs the same test without it |

These fail on the development machine for reasons outside PacBWeb:

- Headless Firefox has no drag service or full clipboard:
  `browser_tabReorder_overflow.js`, `browser_indicatorDrop.js`,
  `browser_libraryDrop.js`, `browser_library_clearall.js`, the drag tests in
  `browser_bookmarks_sidebar_drag_and_drop.js`,
  `browser_bookmarks_sidebar_smart_bookmarks.js` and
  `browser_bookmarks_sidebar_root_folders.js`, and the copy and cut tests in
  `browser_bookmarks_sidebar.js` (its other tests pass without those two).
- `test_DownloadCore.js` and `test_DownloadLegacy.js` stop at `test_launch_id`,
  which needs gedit. The other tests in both files pass.
- `browser_localfile_readerMode.js` compares a path without following the
  symbolic link of the test directory.

`browser/base/content/test/browser-protectionsUI/browser_protectionsUI.js` cannot
run headless ("openProtectionsPanel cannot be used in headless mode"), so it has
not been checked yet.

Removed with the code they tested: the crash reporter client's `test.rs`, and
`browser_aboutCrashesResubmit.js`, `browser_bug471404.js` and
`browser_clearReports.js` in `toolkit/crashreporter/test/browser`.
`browser_aboutCrashes.js` now tests the local-only page. The submission tests in
`browser/modules/test/browser/browser_UnsubmittedCrashHandler.js` and
`browser/base/content/test/browser-tabcrashed` have not been run and are expected
to fail for the same reason.

`browser_tab_splitview_contextmenu.js` and `browser_tab_splitview_about_opentabs.js`
in `browser/components/tabbrowser/test/browser/tabs` were changed to expect up to
four tabs in a split view.
