#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Make the update files of a release and sign them.

    scripts/update/make_release.py KEY.pem FOLDER
    scripts/update/make_release.py --without-updates FOLDER

FOLDER holds the packages. Unsigned update packages, *.unsigned.mar, are
replaced by signed ones. The browser looks for these files on the page of the
latest release:

    update-*.xml          what Firefox's updater asks for, one for each system
    packages.json, .sig   the newest AppImage, see PackageUpdates.sys.mjs
    SHA256SUMS

Without updates only SHA256SUMS is written. Such a release is for trying the
packages: a browser from it never updates itself.
"""

import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts/update"))

import mar  # noqa: E402
import update_xml  # noqa: E402

DOWNLOADS = "https://github.com/demirgitbuh/pacbweb/releases/download"
CERTIFICATE = ROOT / "browser/branding/pacbweb/update.der"
PUBLIC_KEY = ROOT / "browser/components/pacbweb/update-key.txt"
TARGETS = {
    "linux-x86_64": ["Linux_x86_64-gcc3"],
    # The second one is Windows on ARM, which runs the same program.
    "win64": ["WINNT_x86_64-msvc-x64", "WINNT_x86_64-msvc-aarch64"],
}


def openssl(*args):
    return subprocess.run(
        ["openssl", *(str(a) for a in args)], check=True, capture_output=True
    ).stdout


def write_sums(folder):
    lines = [
        f"{hashlib.sha256(file.read_bytes()).hexdigest()}  {file.name}\n"
        for file in sorted(folder.iterdir())
        if file.name != "SHA256SUMS"
    ]
    (folder / "SHA256SUMS").write_text("".join(lines))


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    key, folder = sys.argv[1], Path(sys.argv[2])
    if key == "--without-updates":
        for file in [*folder.glob("build-*.json"), *folder.glob("*.unsigned.mar")]:
            file.unlink()
        write_sums(folder)
        return
    public = openssl("pkey", "-in", key, "-pubout", "-outform", "PEM")
    certified = openssl("x509", "-inform", "DER", "-in", CERTIFICATE, "-noout", "-pubkey")
    encoded = "".join(public.decode().splitlines()[1:-1])
    if public != certified or encoded != PUBLIC_KEY.read_text().strip():
        sys.exit("The key does not belong to the certificate in this checkout")

    version = re.search(
        r'PACBWEB_VERSION = "([\d.]+)"',
        (ROOT / "browser/components/pacbweb/Version.sys.mjs").read_text(),
    )[1]
    firefox = (ROOT / "browser/config/version.txt").read_text().strip()
    downloads = f"{DOWNLOADS}/v{version}"
    builds = {}
    for file in folder.glob("build-*.json"):
        builds.update(json.loads(file.read_text()))
        file.unlink()

    for name, targets in TARGETS.items():
        unsigned = folder / f"PacBWeb-{version}-{name}.unsigned.mar"
        signed = folder / f"PacBWeb-{version}-{name}.mar"
        mar.sign(key, unsigned, signed)
        if not mar.verify(CERTIFICATE, signed):
            sys.exit(f"{signed.name} cannot be verified")
        unsigned.unlink()
        for target in targets:
            (folder / f"update-{target}.xml").write_text(
                update_xml.make(
                    signed, f"{downloads}/{signed.name}", version, firefox, builds[name]
                )
            )

    appimage = folder / f"PacBWeb-{version}-x86_64.AppImage"
    packages = folder / "packages.json"
    packages.write_text(
        json.dumps(
            {
                "version": version,
                "buildID": builds["linux-x86_64"],
                "appimage": {
                    "url": f"{downloads}/{appimage.name}",
                    "size": appimage.stat().st_size,
                    "sha256": hashlib.sha256(appimage.read_bytes()).hexdigest(),
                },
            },
            indent=2,
        )
        + "\n"
    )
    signature = openssl("dgst", "-sha384", "-sign", key, packages)
    (folder / "packages.json.sig").write_bytes(signature)

    write_sums(folder)


if __name__ == "__main__":
    main()
