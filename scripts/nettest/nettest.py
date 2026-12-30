#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Leave a clean profile idle and fail on any connection outside allowlist.json.

    scripts/nettest/nettest.py BINARY [--minutes 10]
        [--profile balanced|strict|maximum] [--report FILE] [--control]

Hosts come from Gecko's own HTTP, WebSocket and DNS logs, so requests that skip
the page network stack (updates, captive portal checks, DoH) are seen as well.
The browser is started directly: Marionette and the mochitest harness disable
many background services and would hide the connections this test looks for.
--control opens a page on example.com and passes only if that is detected.
Exit codes: 0 clean, 1 unexpected connections, 2 the test itself failed.
"""

import argparse
import json
import os
import re
import signal
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOG_MODULES = "sync,timestamp,nsHttp:4,nsWebSocket:4,nsHostResolver:5"
PATTERNS = (
    re.compile(r"uri=(?:https?|wss?)://([^/:\s]+)", re.I),
    re.compile(r"Resolving host \[([^\]\s]+)\]"),
    re.compile(r"\bhost(?:name)?[=:]\s*\[?([a-z0-9-]+(?:\.[a-z0-9-]+)+)", re.I),
)
LOCAL = re.compile(r"^(localhost|127\.|\[?::1|.*\.localhost$)")


def hosts_in(log):
    found = Counter()
    for path in log.parent.glob(log.name + "*"):
        with open(path, errors="replace") as lines:
            for line in lines:
                for pattern in PATTERNS:
                    for host in pattern.findall(line):
                        if not LOCAL.match(host):
                            found[host.lower().rstrip(".")] += 1
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("binary")
    parser.add_argument("--minutes", type=float, default=10)
    parser.add_argument("--profile", choices=("balanced", "strict", "maximum"))
    parser.add_argument("--report")
    parser.add_argument("--control", action="store_true")
    args = parser.parse_args()

    allowed = json.loads((HERE / "allowlist.json").read_text())
    service_of = {host: name for name, hosts in allowed.items() for host in hosts}

    with tempfile.TemporaryDirectory(prefix="pacbweb-nettest-") as tmp:
        tmp = Path(tmp)
        log, profile = tmp / "net.log", tmp / "profile"
        profile.mkdir()
        if args.profile:
            (profile / "user.js").write_text(
                f'user_pref("pacbweb.privacy.profile", "{args.profile}");\n'
            )
        env = dict(os.environ, MOZ_LOG=LOG_MODULES, MOZ_LOG_FILE=str(log), HOME=str(tmp))
        for name in ("XDG_CONFIG_HOME", "XDG_CACHE_HOME", "MOZ_AUTOMATION"):
            env.pop(name, None)
        command = [args.binary, "--headless", "--no-remote", "--profile", str(profile)]
        if args.control:
            command.append("https://example.com/")
        with open(tmp / "browser.log", "w") as output:
            browser = subprocess.Popen(command, env=env, stdout=output, stderr=output)
            try:
                code = browser.wait(args.minutes * 60)
                print(f"the browser exited early with code {code}", file=sys.stderr)
                return 2
            except subprocess.TimeoutExpired:
                browser.send_signal(signal.SIGTERM)
                try:
                    browser.wait(30)
                except subprocess.TimeoutExpired:
                    browser.kill()
        if not any(p.stat().st_size for p in tmp.glob("net.log*")):
            print("the browser wrote no network log", file=sys.stderr)
            return 2
        found = hosts_in(log)

    if args.control:
        ok = "example.com" in found
        print("control:", "detected" if ok else "NOT detected", dict(found))
        return 0 if ok else 2

    unexpected = {h: n for h, n in found.items() if h not in service_of}
    result = {
        "minutes": args.minutes,
        "privacy_profile": args.profile or "default",
        "allowed": {h: [service_of[h], n] for h, n in found.items() if h in service_of},
        "unexpected": unexpected,
    }
    print(json.dumps(result, indent=2))
    if args.report:
        Path(args.report).write_text(json.dumps(result, indent=2) + "\n")
    return 1 if unexpected else 0


if __name__ == "__main__":
    sys.exit(main())
