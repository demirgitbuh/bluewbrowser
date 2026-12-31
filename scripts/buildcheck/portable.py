# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check that the portable package keeps its data next to the browser.

    python3 scripts/buildcheck/portable.py APP_FOLDER

The code is the same on Windows, where the package is meant for.
"""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path


def start(app, home):
    env = {**os.environ, "HOME": str(home), "MOZ_CRASHREPORTER_DISABLE": "1"}
    for name in ("XDG_CONFIG_HOME", "XDG_CACHE_HOME", "MOZ_LEGACY_PROFILES"):
        env.pop(name, None)
    page = home.parent / "page.html"
    page.write_text("<!doctype html><title>Portable</title>")
    subprocess.run(
        [app / "pacbweb", "--headless", "--no-remote", "--screenshot"]
        + [home.parent / "page.png", page.as_uri()],
        env=env,
        check=True,
        timeout=120,
        capture_output=True,
    )


def main():
    with tempfile.TemporaryDirectory() as name:
        work = Path(name)
        home = work / "home"
        home.mkdir()
        first = work / "first"
        app = first / "PacBWeb"
        shutil.copytree(sys.argv[1], app, symlinks=True)
        (app / "pacbweb-portable").touch()

        start(app, home)
        profiles = list((first / "PacBWeb-data").rglob("prefs.js"))
        second = work / "second"
        first.rename(second)
        start(second / "PacBWeb", home)
        moved = list((second / "PacBWeb-data").rglob("prefs.js"))
        outside = [str(p) for p in home.rglob("prefs.js")]

    print("profiles:", len(profiles), "after moving:", len(moved), "in home:", outside)
    if len(profiles) != 1 or len(moved) != 1 or outside:
        sys.exit("FAIL")
    print("ok")


if __name__ == "__main__":
    main()
