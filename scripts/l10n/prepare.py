#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Get a checkout of firefox-l10n ready for `./mach package-multi-locale`.

    scripts/l10n/prepare.py --revision
        Print the revision that belongs to this Firefox release.
    scripts/l10n/prepare.py L10N_DIR
        Rename Firefox in the strings, add the strings of PacBWeb and print
        the languages that Firefox is released in.
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CHANGESETS = ROOT / "browser/locales/l10n-changesets.json"
OWN_STRINGS = ROOT / "browser/components/pacbweb/l10n"
# Strings that PacBWeb adds to files of Firefox, laid out like firefox-l10n.
ADDITIONS = ROOT / "scripts/l10n/additions"


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    changesets = json.loads(CHANGESETS.read_text())
    locales = sorted(
        locale for locale, info in changesets.items() if "linux64" in info["platforms"]
    )
    if sys.argv[1] == "--revision":
        (revision,) = {info["revision"] for info in changesets.values()}
        print(revision)
        return

    base = Path(sys.argv[1]).resolve()
    missing = [locale for locale in locales if not (base / locale).is_dir()]
    if missing:
        sys.exit(f"Not in {base}: {' '.join(missing)}")
    subprocess.run(
        [sys.executable, ROOT / "scripts/debrand_strings.py"]
        + [base / locale for locale in locales],
        check=True,
        stdout=sys.stderr,
    )
    for folder in OWN_STRINGS.iterdir():
        # In firefox-l10n a file of browser/locales/en-US is in browser.
        shutil.copytree(folder, base / folder.name / "browser", dirs_exist_ok=True)
    for addition in ADDITIONS.rglob("*.*"):
        target = base / addition.relative_to(ADDITIONS)
        text = target.read_text()
        # Without the license, which the target has already
        added = addition.read_text().partition("\n\n")[2]
        if added not in text:
            target.write_text(f"{text}\n{added}")
    print(" ".join(locales))


if __name__ == "__main__":
    main()
