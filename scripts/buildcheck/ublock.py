# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check the uBlock Origin that is bundled with a build.

    ./mach python scripts/buildcheck/ublock.py BINARY

It has to come signed by Mozilla, run in normal and private windows, update
from addons.mozilla.org, and stay away once the user removes it.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for package in ("marionette/client", "mozbase/mozrunner", "mozbase/mozprofile"):
    sys.path.insert(0, str(ROOT / "testing" / package))

from marionette_driver.marionette import Marionette  # noqa: E402

STATE = """
const [resolve] = arguments;
(async () => {
  const { AddonManager } = ChromeUtils.importESModule(
    "resource://gre/modules/AddonManager.sys.mjs"
  );
  const { UBLOCK_ID } = ChromeUtils.importESModule(
    "moz-src:///browser/components/pacbweb/UBlock.sys.mjs"
  );
  const addon = await AddonManager.getAddonByID(UBLOCK_ID);
  if (!addon) {
    return null;
  }
  return {
    active: addon.isActive,
    signed: addon.signedState == AddonManager.SIGNEDSTATE_SIGNED,
    private: WebExtensionPolicy.getByID(UBLOCK_ID)?.privateBrowsingAllowed,
    removable: !!(addon.permissions & AddonManager.PERM_CAN_UNINSTALL),
    updatable: !!(addon.permissions & AddonManager.PERM_CAN_UPGRADE),
    ownUpdateURL: !!addon.updateURL,
  };
})().then(resolve, e => resolve(String(e)));
"""

REMOVE = """
const [resolve] = arguments;
(async () => {
  const { AddonManager } = ChromeUtils.importESModule(
    "resource://gre/modules/AddonManager.sys.mjs"
  );
  const { UBLOCK_ID } = ChromeUtils.importESModule(
    "moz-src:///browser/components/pacbweb/UBlock.sys.mjs"
  );
  await (await AddonManager.getAddonByID(UBLOCK_ID)).uninstall();
})().then(resolve, e => resolve(String(e)));
"""

EXPECTED = {
    "active": True,
    "signed": True,
    "private": True,
    "removable": True,
    "updatable": True,
    "ownUpdateURL": False,
}


def main():
    marionette = Marionette(
        bin=sys.argv[1],
        headless=True,
        prefs={
            "pacbweb.firstrun.done": True,
            # Automation turns bundled add-ons off.
            "extensions.installDistroAddons": True,
        },
    )
    marionette.start_session()
    failed = False

    def check(name, expected):
        nonlocal failed
        with marionette.using_context("chrome"):
            actual = marionette.execute_async_script(STATE)
        failed |= actual != expected
        print("ok  " if actual == expected else "FAIL", name, json.dumps(actual))

    check("bundled", EXPECTED)
    with marionette.using_context("chrome"):
        marionette.execute_async_script(REMOVE)
    check("removed", None)
    marionette.restart(clean=False, in_app=True)
    check("still removed after a restart", None)
    marionette.quit()
    return failed


if __name__ == "__main__":
    sys.exit(main())
