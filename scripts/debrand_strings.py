#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Replace hard-coded Firefox names in one or more locale trees.

    scripts/debrand_strings.py [LOCALE_DIR ...]

Without arguments the en-US files of this checkout are rewritten. A directory
from firefox-l10n (for example firefox-l10n/tr) works as well. Sentences that
truthfully refer to Mozilla, such as its CA store or add-on policies, are kept
and must not name the PacBWeb vendor instead. Running it twice is safe.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BRAND = "PacBWeb"

# Whole files whose "Firefox" always means this browser.
WHOLE_FILES = ("chrome/overrides/appstrings.properties", "updater/updater.ini")

# Messages that name this browser or one of its parts.
BROWSER_KEYS = {
    "-screenshots-brand-name",
    "-translations-brand-name",
    "-firefox-suggest-brand-name",
    "-firefox-home-brand-name",
    "-firefoxview-brand-name",
    "-firefoxlabs-brand-name",
    "policy-DisableFirefoxScreenshots",
    "manifest-loaded-devtools-error",
    "snapshot.io.filter",
    "responsive.remoteOnly",
    "extension-firefox-alpenglow-name",
}

# Messages about something Mozilla does, where upstream uses its own name.
MOZILLA_KEYS = {
    "about-glean-interface-description",
    "about-processes-privilegedmozilla-process",
    "addon-badge-line4",
    "addon-badge-recommended4",
    "addon-detail-quarantined-domains-help",
    "addon-removal-abuse-report-checkbox",
    "discopane-intro3",
    "origin-controls-state-quarantined",
    "origin-controls-toolbar-button-quarantined",
    "unified-extensions-mb-quarantined-domain-message-3",
    "webext-quarantine-confirmation-line-2",
}

# Messages whose English text PacBWeb changed. Existing translations of the old
# text are dropped, so that other languages fall back to English.
OVERRIDDEN_KEYS = {"cert-error-mitm-mozilla"}

KEY = re.compile(r"^(-?[A-Za-z][\w.-]*)\s*=")
VENDOR = re.compile(r"\{\s*-vendor-short-name\b[^}]*\}")
FIREFOX = re.compile(r"\b(?:Mozilla )?Firefox\b")


def convert(path, relative, translated):
    whole = relative.endswith(WHOLE_FILES)
    key, out, seen = None, [], set()
    lines = path.read_text(encoding="utf-8").split("\n")
    for line in lines:
        match = KEY.match(line)
        if match:
            key = match[1]
        if translated and key in OVERRIDDEN_KEYS and (match or line[:1] == " "):
            continue
        if not line.lstrip().startswith(("#", ";")):
            head, value = "", line
            if match:
                head, value = line[: match.end()], line[match.end() :]
            if whole or key in BROWSER_KEYS:
                value = FIREFOX.sub(BRAND, value)
            elif key in MOZILLA_KEYS:
                seen.add(key)
                value = FIREFOX.sub("Mozilla", VENDOR.sub("Mozilla", value))
            line = head + value
        out.append(line)
    text = "\n".join(out)
    if text != "\n".join(lines):
        path.write_text(text, encoding="utf-8")
        print(relative)
    return seen


def main():
    roots = [Path(arg).resolve() for arg in sys.argv[1:]]
    if not roots:
        roots = [
            ROOT / f"{top}/locales/en-US"
            for top in ("browser", "toolkit", "devtools/client")
        ]
    found = set()
    for root in roots:
        for path in sorted(root.rglob("*")):
            if path.suffix in (".ftl", ".properties", ".ini"):
                found |= convert(
                    path, path.relative_to(root).as_posix(), root.name != "en-US"
                )
    if missing := sorted(MOZILLA_KEYS - found):
        print("not found:", ", ".join(missing), file=sys.stderr)


if __name__ == "__main__":
    main()
