# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import os
import sys

UPSTREAM = os.path.join(
    os.path.dirname(os.path.realpath(__file__)),
    *[".."] * 3,
    "backup",
    "tests",
    "marionette",
)
sys.path.insert(0, os.path.abspath(UPSTREAM))

import test_backup as upstream  # noqa: E402

MODULES = """
  const { NewTab } = ChromeUtils.importESModule("moz-src:///browser/components/pacbweb/NewTab.sys.mjs");
  const { ReaderNotes } = ChromeUtils.importESModule("moz-src:///browser/components/pacbweb/ReaderNotes.sys.mjs");
  const { WebPanels } = ChromeUtils.importESModule("moz-src:///browser/components/pacbweb/WebPanels.sys.mjs");
  const { Workspaces } = ChromeUtils.importESModule("moz-src:///browser/components/pacbweb/Workspaces.sys.mjs");
"""

READ_STATE = """
  async function readState() {
    await WebPanels._load();
    return {
      notes: await ReaderNotes.load("https://example.com/article", false),
      panels: WebPanels.list,
      workspaces: Workspaces.list,
      wallpaper: NewTab.wallpaper,
      picture: await IOUtils.computeHexDigest(NewTab.wallpaperPath, "sha256"),
      theme: ["mode", "accent"].map(name =>
        Services.prefs.getStringPref(`pacbweb.theme.${name}`)
      ),
    };
  }
"""


class PacBWebBackupTest(upstream.BackupTest):
    """Encrypts a backup, restores it into a clean profile and compares both.

    The new tab page of Firefox does not exist here, so its wallpaper is replaced
    with the data of PacBWeb.
    """

    # Upstream's other test does not need to run twice.
    test_backup_disablement_in_new_session = None

    def add_test_bookmarks(self):
        # The first start replaces all bookmarks with the default ones.
        self.run_in_browser(
            """
            await new Promise(resolve => {
              let topic = "places-browser-init-complete";
              Services.obs.addObserver(function done() {
                Services.obs.removeObserver(done, topic);
                resolve();
              }, topic);
              Services.obs.notifyObservers(null, "browser-glue-test", "places-browser-init-complete");
            });
            """
        )
        super().add_test_bookmarks()

    def add_test_newtab_wallpaper(self):
        picture = os.path.join(UPSTREAM, "newtab-wallpaper.png")
        self.saved = self.run_in_browser(
            """
            let notes = [{ quote: "Türkçe quote", start: 3, note: "A *note*" }];
            await ReaderNotes.save("https://example.com/article", false, { title: "Title", items: notes });
            await WebPanels.add({ url: "https://example.com/", name: "Panel", mobile: true, muted: true });
            Workspaces.create({ name: "İş", icon: "briefcase", color: "blue" });
            if (!(await NewTab.setWallpaperFile(args[0]))) {
              throw new Error("The wallpaper was not accepted");
            }
            Services.prefs.setStringPref("pacbweb.theme.mode", "light");
            Services.prefs.setStringPref("pacbweb.theme.accent", "#c2410c");
            return readState();
            """,
            [os.path.abspath(picture)],
        )
        self.assertEqual(len(self.saved["notes"]), 1)
        self.assertEqual(len(self.saved["panels"]), 1)
        self.assertEqual(len(self.saved["workspaces"]), 2)

    def verify_recovered_newtab_wallpaper(self):
        self.assertEqual(self.run_in_browser("return readState();"), self.saved)

    def run_in_browser(self, code, args=()):
        result = self.marionette.execute_async_script(
            f"""
            {MODULES}
            {READ_STATE}
            let args = [...arguments];
            let resolve = args.pop();
            (async () => {{ {code} }})().then(
              value => resolve({{ value }}),
              error => resolve({{ error: String(error) }})
            );
            """,
            script_args=list(args),
        )
        self.assertNotIn("error", result, result.get("error"))
        return result["value"]
