# Upstream tests that PacBWeb breaks on purpose

Only tests that were actually run are listed. Anything else that fails is a bug
until it has an entry here.

| Test | Why it fails |
| --- | --- |
| `browser/components/sidebar/tests/browser/browser_sidebar_prefs.js` | Expects the AI chat and synced tabs panels, which PacBWeb removes |
| `browser/components/migration/tests/browser/browser_permissions.js` | Waits for a telemetry histogram; telemetry is not compiled in |

`browser/base/content/test/browser-protectionsUI/browser_protectionsUI.js` cannot
run headless ("openProtectionsPanel cannot be used in headless mode"), so it has
not been checked yet.
