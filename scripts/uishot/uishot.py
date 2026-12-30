# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Take screenshots of the browser UI in a fresh headless profile.

    ./mach python scripts/uishot/uishot.py BINARY OUTDIR [--size 1366x768]
        [--pref NAME=JSON]... NAME=URL [NAME=URL#!JS]...

JS after "#!" runs in the browser window (chrome privileges) before the shot;
it may use await.
"""

import argparse
import base64
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for package in ("marionette/client", "mozbase/mozrunner", "mozbase/mozprofile"):
    sys.path.insert(0, str(ROOT / "testing" / package))

from marionette_driver.marionette import Marionette  # noqa: E402

SNAPSHOT = """
const [resolve] = arguments;
(async () => {
  const bc = window.docShell.browsingContext;
  const image = await bc.currentWindowGlobal.drawSnapshot(null, 1, "white");
  const canvas = document.createElementNS("http://www.w3.org/1999/xhtml", "canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d").drawImage(image, 0, 0);
  resolve(canvas.toDataURL("image/png").split(",")[1]);
})();
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("binary")
    parser.add_argument("outdir")
    parser.add_argument("shots", nargs="+")
    parser.add_argument("--size", default="1366x768")
    parser.add_argument("--pref", action="append", default=[])
    parser.add_argument("--wait", type=float, default=2)
    args = parser.parse_args()

    width, height = map(int, args.size.split("x"))
    prefs = {"pacbweb.firstrun.done": True, "remote.prefs.recommended": True}
    prefs |= {name: json.loads(value) for name, value in (p.split("=", 1) for p in args.pref)}
    out = Path(args.outdir)
    out.mkdir(parents=True, exist_ok=True)

    marionette = Marionette(bin=args.binary, headless=True, prefs=prefs)
    try:
        marionette.start_session()
        marionette.set_window_rect(width=width, height=height)
        for shot in args.shots:
            name, target = shot.split("=", 1)
            url, _, script = target.partition("#!")
            with marionette.using_context("content"):
                marionette.navigate(url)
            time.sleep(args.wait)
            with marionette.using_context("chrome"):
                if script:
                    result = marionette.execute_async_script(
                        "const [resolve] = arguments;"
                        "(async () => {" + script + "})().then(resolve, e => resolve('error: ' + e));",
                        script_timeout=30000,
                    )
                    if result is not None:
                        print(name, result)
                    time.sleep(1)
                data = marionette.execute_async_script(SNAPSHOT, script_timeout=30000)
            (out / f"{name}.png").write_bytes(base64.b64decode(data))
            print(out / f"{name}.png")
    finally:
        marionette.quit(in_app=False)


if __name__ == "__main__":
    main()
