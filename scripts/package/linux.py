#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Make the Linux packages from the bundle that `mach package` wrote.

    scripts/package/linux.py appimage|deb|flatpak BUNDLE.tar.xz OUT_FOLDER

appimage needs mksquashfs, deb needs dpkg-deb, and flatpak
needs flatpak-builder with the Flathub remote.
"""

import hashlib
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILES = ROOT / "scripts/package/linux"
FLATPAK = ROOT / "scripts/package/flatpak"
APP_ID = "io.github.demirgitbuh.pacbweb"
ICON_SIZES = (16, 32, 48, 64, 128)

# The program at the start of an AppImage, which mounts the rest.
RUNTIME_URL = (
    "https://github.com/AppImage/type2-runtime/releases/download/"
    "20251108/runtime-x86_64"
)
RUNTIME_SHA256 = "2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d"

VERSION = re.search(
    r'PACBWEB_VERSION = "([\d.]+)"',
    (ROOT / "browser/components/pacbweb/Version.sys.mjs").read_text(),
)[1]


def run(*args, **kwargs):
    subprocess.run([str(a) for a in args], check=True, **kwargs)


def unpack(bundle, folder):
    with tarfile.open(bundle) as archive:
        archive.extractall(folder, filter="tar")
    return folder / "pacbweb"


def install(source, target, mode=0o644):
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(source, target)
    target.chmod(mode)


def install_icons(app, share, name="pacbweb"):
    for size in ICON_SIZES:
        install(
            app / f"browser/chrome/icons/default/default{size}.png",
            share / f"icons/hicolor/{size}x{size}/apps/{name}.png",
        )


def write_metainfo(target):
    text = (FILES / "pacbweb.metainfo.xml").read_text()
    epoch = int(os.environ.get("SOURCE_DATE_EPOCH", time.time()))
    date = time.strftime("%Y-%m-%d", time.gmtime(epoch))
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text.replace("@VERSION@", VERSION).replace("@DATE@", date))


def appimage(bundle, out, work):
    folder = work / "AppDir"
    app = unpack(bundle, folder / "usr/lib")
    (app / "is-packaged-app").write_text("appimage\n")
    (folder / "AppRun").symlink_to("usr/lib/pacbweb/pacbweb")
    install(FILES / "pacbweb.desktop", folder / f"{APP_ID}.desktop")
    install(FILES / "pacbweb.desktop", folder / f"usr/share/applications/{APP_ID}.desktop")
    write_metainfo(folder / f"usr/share/metainfo/{APP_ID}.metainfo.xml")
    install_icons(app, folder / "usr/share")
    install(app / "browser/chrome/icons/default/default128.png", folder / "pacbweb.png")
    (folder / ".DirIcon").symlink_to("pacbweb.png")

    with urllib.request.urlopen(RUNTIME_URL) as response:
        runtime = response.read()
    if hashlib.sha256(runtime).hexdigest() != RUNTIME_SHA256:
        sys.exit("The AppImage runtime is not the expected one")
    squashfs = work / "app.squashfs"
    run(
        *("mksquashfs", folder, squashfs, "-root-owned", "-noappend", "-quiet"),
        *("-no-progress", "-comp", "zstd", "-Xcompression-level", "19"),
    )
    target = out / f"PacBWeb-{VERSION}-x86_64.AppImage"
    with open(target, "wb") as file, open(squashfs, "rb") as content:
        file.write(runtime)
        shutil.copyfileobj(content, file)
    target.chmod(0o755)
    return target


def dependencies(app):
    """The packages of the libraries, under their names in Debian and Ubuntu."""
    versions = set()
    for library in app.glob("*.so"):
        versions.update(re.findall(rb"GLIBC_2\.(\d+)", library.read_bytes()))
    # Ubuntu 24.04 and Debian 13 renamed some of the packages.
    renamed = [
        *("libasound2", "libatk1.0-0", "libglib2.0-0", "libgtk-3-0"),
    ]
    names = [
        f"libc6 (>= 2.{max(map(int, versions))})",
        *("libcairo-gobject2", "libcairo2", "libdbus-1-3", "libfontconfig1"),
        *("libfreetype6", "libgcc-s1", "libgdk-pixbuf-2.0-0", "libpango-1.0-0"),
        *("libpangocairo-1.0-0", "libstdc++6", "libx11-6", "libx11-xcb1"),
        *("libxcb-shm0", "libxcb1", "libxcomposite1", "libxcursor1"),
        *("libxdamage1", "libxext6", "libxfixes3", "libxi6", "libxrandr2"),
        "libxrender1",
    ]
    return ", ".join(names + [f"{name}t64 | {name}" for name in renamed])


def deb(bundle, out, work):
    folder = work / "root"
    app = unpack(bundle, folder / "usr/lib")
    (app / "is-packaged-app").write_text("deb\n")
    share = folder / "usr/share"
    (folder / "usr/bin").mkdir()
    (folder / "usr/bin/pacbweb").symlink_to("../lib/pacbweb/pacbweb")
    install(FILES / "pacbweb.desktop", share / "applications/pacbweb.desktop")
    write_metainfo(share / f"metainfo/{APP_ID}.metainfo.xml")
    install_icons(app, share)
    install(ROOT / "toolkit/content/license.html", share / "doc/pacbweb/license.html")
    (share / "doc/pacbweb/copyright").write_text(
        "PacBWeb is made by DemirArch from the source code of Mozilla Firefox and\n"
        "is not affiliated with Mozilla. Source: https://github.com/demirgitbuh/pacbweb\n\n"
        "License: Mozilla Public License 2.0, https://www.mozilla.org/MPL/2.0/\n"
        "license.html in this folder lists the licenses of all parts.\n"
    )
    size = sum(f.lstat().st_size for f in folder.rglob("*") if f.is_file())
    control = folder / "DEBIAN/control"
    control.parent.mkdir()
    control.write_text(f"""Package: pacbweb
Version: {VERSION}
Architecture: amd64
Maintainer: DemirArch <86957623+demirgitbuh@users.noreply.github.com>
Installed-Size: {size // 1024}
Depends: {dependencies(app)}
Recommends: libavcodec61 | libavcodec60 | libavcodec59 | libavcodec58
Provides: www-browser, gnome-www-browser
Section: web
Priority: optional
Homepage: https://github.com/demirgitbuh/pacbweb
Description: Private and light web browser
 PacBWeb is a web browser with three privacy profiles, workspaces, vertical
 tabs, a command palette and tools for web developers.
 .
 It is built on the source code of Mozilla Firefox and is not affiliated with
 Mozilla.
""")
    target = out / f"pacbweb_{VERSION}_amd64.deb"
    run("dpkg-deb", "--root-owner-group", "-Zxz", "--build", folder, target)
    return target


def flatpak(bundle, out, work):
    manifest = work / f"{APP_ID}.yml"
    shutil.copy(FLATPAK / manifest.name, manifest)
    files = work / "files"
    files.mkdir()
    unpack(bundle, files)
    install(FLATPAK / "launcher.sh", files / "launcher.sh", 0o755)
    install(FILES / "pacbweb.desktop", files / "pacbweb.desktop")
    write_metainfo(files / "pacbweb.metainfo.xml")
    run(
        *("flatpak-builder", "--user", "--install-deps-from=flathub"),
        *("--disable-rofiles-fuse", "--force-clean", "--repo=repo"),
        *("build", manifest),
        cwd=work,
    )
    target = out / f"PacBWeb-{VERSION}-x86_64.flatpak"
    run(
        *("flatpak", "build-bundle", "repo", target, APP_ID),
        "--runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo",
        cwd=work,
    )
    return target


def main():
    kinds = {"appimage": appimage, "deb": deb, "flatpak": flatpak}
    if len(sys.argv) != 4 or sys.argv[1] not in kinds:
        sys.exit(__doc__)
    bundle, out = (Path(arg).resolve() for arg in sys.argv[2:])
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="package-", dir=out) as work:
        print(kinds[sys.argv[1]](bundle, out, Path(work)))


if __name__ == "__main__":
    main()
