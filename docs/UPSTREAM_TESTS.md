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
