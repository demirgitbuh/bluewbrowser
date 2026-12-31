#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Make the portable package and the update packages from the bundles.

    scripts/package/updates.py linux-x86_64|win64 BUNDLE OUT_FOLDER

The update package is not signed yet; scripts/update/make_release.py does that
on the release. win64 also makes the portable package.
"""

import configparser
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CHANNEL = "pacbweb-demirarch-release"
VERSION = re.search(
    r'PACBWEB_VERSION = "([\d.]+)"',
    (ROOT / "browser/components/pacbweb/Version.sys.mjs").read_text(),
)[1]


def portable(app, out):
    target = out / f"PacBWeb-{VERSION}-win64-portable.zip"
    top = "PacBWeb-portable"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for file in sorted(app.rglob("*")):
            if file.is_file():
                archive.write(file, f"{top}/PacBWeb/{file.relative_to(app)}")
        archive.writestr(f"{top}/PacBWeb/pacbweb-portable", "")
        readme = (ROOT / "scripts/package/portable/README.txt").read_text()
        archive.writestr(
            f"{top}/README.txt", readme.replace("\n", "\r\n").encode("utf-8-sig")
        )


def main():
    if len(sys.argv) != 4 or sys.argv[1] not in ("linux-x86_64", "win64"):
        sys.exit(__doc__)
    name, bundle, out = sys.argv[1], *(Path(arg).resolve() for arg in sys.argv[2:])
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="updates-", dir=out) as work:
        if name == "win64":
            with zipfile.ZipFile(bundle) as archive:
                archive.extractall(work)
        else:
            with tarfile.open(bundle) as archive:
                archive.extractall(work, filter="tar")
        app = Path(work, "pacbweb")

        settings = configparser.ConfigParser()
        settings.read(app / "update-settings.ini")
        channels = settings["Settings"]["ACCEPTED_MAR_CHANNEL_IDS"]
        if channels != CHANNEL:
            sys.exit(f"The browser accepts updates of {channels}, not {CHANNEL}")
        info = configparser.ConfigParser()
        info.read(app / "application.ini")
        (out / f"build-{name}.json").write_text(
            json.dumps({name: info["App"]["BuildID"]})
        )

        subprocess.run(
            [
                ROOT / "tools/update-packaging/make_full_update.sh",
                *("-q", out / f"PacBWeb-{VERSION}-{name}.unsigned.mar", app, "pacbweb"),
            ],
            check=True,
            env={
                **os.environ,
                "MAR": f"{sys.executable} {ROOT / 'scripts/update/mar.py'}",
                "MOZ_PRODUCT_VERSION": info["App"]["Version"],
                "MAR_CHANNEL_ID": CHANNEL,
            },
        )
        if name == "win64":
            portable(app, out)
            for installer in bundle.parent.glob("*.installer.exe"):
                shutil.copy(installer, out / f"PacBWeb-{VERSION}-win64-setup.exe")


if __name__ == "__main__":
    main()
