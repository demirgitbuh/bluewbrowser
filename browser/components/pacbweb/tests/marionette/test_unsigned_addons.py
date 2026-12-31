# Any copyright is dedicated to the Public Domain.
# http://creativecommons.org/publicdomain/zero/1.0/

import json
import os
import tempfile
import zipfile

from marionette_driver import Wait
from marionette_driver.errors import NoAlertPresentException
from marionette_driver.marionette import Alert
from marionette_harness import MarionetteTestCase

PREF = "xpinstall.signatures.required"
ID = "unsigned@pacbweb.test"

INSTALL = """
const [path, resolve] = arguments;
const { AddonManager } = ChromeUtils.importESModule(
  "resource://gre/modules/AddonManager.sys.mjs"
);
(async () => {
  const { FileUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/FileUtils.sys.mjs"
  );
  const install = await AddonManager.getInstallForFile(new FileUtils.File(path));
  await install.install().catch(() => {});
  return install.error;
})().then(resolve, e => resolve(String(e)));
"""

CLICK = """
const doc = gBrowser.selectedBrowser.contentDocument;
const checkbox = doc.getElementById("pacbwebUnsignedAddons");
checkbox.click();
"""


class TestUnsignedAddons(MarionetteTestCase):
    """The mochitest harness is an unsigned extension, so it cannot test this."""

    def setUp(self):
        super().setUp()
        self.marionette.set_context("chrome")
        self.marionette.set_pref(PREF, True)
        handle, self.xpi = tempfile.mkstemp(suffix=".xpi")
        os.close(handle)
        with zipfile.ZipFile(self.xpi, "w") as archive:
            manifest = {
                "manifest_version": 2,
                "name": "Unsigned",
                "version": "1.0",
                "browser_specific_settings": {"gecko": {"id": ID}},
            }
            archive.writestr("manifest.json", json.dumps(manifest))

    def tearDown(self):
        os.unlink(self.xpi)
        self.marionette.clear_pref(PREF)
        super().tearDown()

    def install(self):
        return self.marionette.execute_async_script(INSTALL, script_args=(self.xpi,))

    def wait_for(self, script, message):
        Wait(self.marionette, timeout=20).until(
            lambda m: m.execute_script(script), message=message
        )

    def answer(self, accept):
        self.marionette.execute_script(CLICK)
        alert = Alert(self.marionette)
        Wait(self.marionette, timeout=20, ignored_exceptions=NoAlertPresentException).until(
            lambda _: alert.text, message="A question is asked"
        )
        if accept:
            alert.accept()
        else:
            alert.dismiss()

    def test_setting(self):
        self.assertNotEqual(self.install(), 0, "An unsigned extension is refused")

        with self.marionette.using_context("content"):
            self.marionette.navigate("about:preferences#privacy")
        self.wait_for(
            "return !!gBrowser.selectedBrowser.contentDocument"
            ".getElementById('pacbwebUnsignedAddons')",
            "The setting is shown",
        )

        self.answer(False)
        self.assertTrue(self.marionette.get_pref(PREF), "Cancelling changes nothing")
        self.wait_for(
            "return !gBrowser.selectedBrowser.contentDocument"
            ".getElementById('pacbwebUnsignedAddons').checked",
            "The checkbox is off again",
        )

        self.answer(True)
        self.wait_for(
            f"return !Services.prefs.getBoolPref('{PREF}')", "Unsigned ones are allowed"
        )
        self.assertEqual(self.install(), 0, "The extension is installed")

        self.marionette.execute_script(CLICK)
        self.wait_for(
            f"return Services.prefs.getBoolPref('{PREF}')", "Turned off again"
        )
        self.marionette.execute_async_script(
            """
            const [id, resolve] = arguments;
            const { AddonManager } = ChromeUtils.importESModule(
              "resource://gre/modules/AddonManager.sys.mjs"
            );
            AddonManager.getAddonByID(id).then(a => a?.uninstall()).then(resolve);
            """,
            script_args=(ID,),
        )
