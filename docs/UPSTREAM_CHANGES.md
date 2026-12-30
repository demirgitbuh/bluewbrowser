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
| `toolkit/components/search/SearchEngineSelector.sys.mjs` | `#applyPacBWebDefaults()` | DuckDuckGo by default; no affiliate codes in any engine |
| `dom/canvas/CanvasUtils.*`, `ClientWebGLContext.cpp`, `modules/libpref/init/StaticPrefList.yaml` | `webgl.require-permission` and the `webgl` site permission | The Maximum profile turns WebGL off except on allowed sites |
| `toolkit/themes/shared/global-shared.css`, `in-content/common-shared.css` | Import `chrome://browser/content/pacbweb/tokens.css` | PacBWeb palette in the browser and its pages |
| `testing/profiles/common/user.js`, `testing/profiles/xpcshell/user.js` | PacBWeb defaults that upstream tests do not expect are reset | HTTPS-Only, for example, blocks the test server |
