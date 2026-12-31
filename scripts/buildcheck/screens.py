# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check that the "Screens" panel of the developer tools can show pages.

    ./mach python scripts/buildcheck/screens.py BINARY

The panel is only allowed to do so by nsFrameLoader.cpp of a full build, so the
browser tests, which also run on artifact builds, cannot check it.
"""

import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for package in ("marionette/client", "mozbase/mozrunner", "mozbase/mozprofile"):
    sys.path.insert(0, str(ROOT / "testing" / package))

from marionette_driver.marionette import Marionette  # noqa: E402

WIDTHS = {"phone": 390, "tablet": 820, "desktop": 1440}

OPEN = """
const [widths, resolve] = arguments;
(async () => {
  const { require } = ChromeUtils.importESModule(
    "resource://devtools/shared/loader/Loader.sys.mjs"
  );
  const { gDevTools } = require("devtools/client/framework/devtools");
  const toolbox = await gDevTools.showToolboxForTab(gBrowser.selectedTab, {
    toolId: "pacbweb-screens",
  });
  const { element } = toolbox.getCurrentPanel();
  const url = gBrowser.currentURI.spec;
  const shown = {};
  for (let i = 0; i < 100; i++) {
    for (const id of Object.keys(widths)) {
      const browser = element.querySelector(`#screen-${id} browser`);
      const global = browser?.browsingContext?.currentWindowGlobal;
      shown[id] =
        global?.documentURI.spec == url &&
        global.osPid > 0 &&
        Math.round(
          browser.getBoundingClientRect().width /
            // browser.fullZoom is another value while a phone is emulated.
            browser.browsingContext.fullZoom
        );
    }
    if (Object.entries(widths).every(([id, width]) => Math.abs(shown[id] - width) < 3)) {
      break;
    }
    await new Promise(r => setTimeout(r, 100));
  }
  return shown;
})().then(resolve, e => resolve(String(e)));
"""


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(b"<!doctype html><title>Screens</title>")

    def log_message(self, *args):
        pass


def main():
    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    marionette = Marionette(
        bin=sys.argv[1], headless=True, prefs={"pacbweb.firstrun.done": True}
    )
    marionette.start_session()
    marionette.timeout.script = 60
    marionette.navigate(f"http://127.0.0.1:{server.server_port}/")
    with marionette.using_context("chrome"):
        actual = marionette.execute_async_script(OPEN, script_args=(WIDTHS,))
    marionette.quit()
    print("ok  " if actual == WIDTHS else "FAIL", "screens", json.dumps(actual))
    return actual != WIDTHS


if __name__ == "__main__":
    sys.exit(main())
