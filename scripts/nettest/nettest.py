#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Leave a clean profile idle and fail on any connection outside allowlist.json.

    scripts/nettest/nettest.py BINARY [--minutes 10]
        [--profile balanced|strict|maximum] [--first-run] [--report FILE]
        [--control]

Hosts come from Gecko's own HTTP, WebSocket and DNS logs, so requests that skip
the page network stack (updates, captive portal checks, DoH) are seen as well.
The browser is started directly: Marionette and the mochitest harness disable
many background services and would hide the connections this test looks for.
--first-run leaves the setup wizard open and allows no connection at all.
--control opens a page on example.com and passes only if that is detected.
An allowlist entry with a path allows only addresses that start with it.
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
URL = re.compile(r"uri=((?:https?|wss?)://([^/:\s]+)[^\s\]]*)", re.I)
OFFLINE = re.compile(r"Offline request for host \[([^\]\s]+)\]")
RESPONSE = "http response ["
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


def urls_in(log):
    found = {}
    for path in log.parent.glob(log.name + "*"):
        with open(path, errors="replace") as lines:
            for line in lines:
                for url, host in URL.findall(line):
                    found.setdefault(host.lower(), set()).add(url)
    return found


def is_allowed(host, entries, urls):
    if host in entries:
        return True
    prefixes = tuple(f"https://{e}" for e in entries if e.startswith(host + "/"))
    # A lookup without a request does not show what it was for.
    return bool(prefixes and urls.get(host)) and all(u.startswith(prefixes) for u in urls[host])


def lookups_in(log):
    """Hosts looked up while online, and the number of HTTP responses.

    An offline browser still logs its attempts, which hosts_in() would count.
    """
    found, responses = Counter(), 0
    for path in log.parent.glob(log.name + "*"):
        with open(path, errors="replace") as lines:
            for line in lines:
                responses += RESPONSE in line
                for host in PATTERNS[1].findall(line):
                    found[host.lower()] += 1
                for host in OFFLINE.findall(line):
                    found[host.lower()] -= 1
    return Counter({h: n for h, n in found.items() if n > 0 and not LOCAL.match(h)}), responses


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("binary")
    parser.add_argument("--minutes", type=float, default=10)
    parser.add_argument("--profile", choices=("balanced", "strict", "maximum"))
    parser.add_argument("--first-run", action="store_true")
    parser.add_argument("--report")
    parser.add_argument("--control", action="store_true")
    args = parser.parse_args()

    allowed = json.loads((HERE / "allowlist.json").read_text())
    if args.first_run:
        allowed = {}

    with tempfile.TemporaryDirectory(prefix="pacbweb-nettest-") as tmp:
        tmp = Path(tmp)
        log, profile = tmp / "net.log", tmp / "profile"
        profile.mkdir()
        prefs = {"pacbweb.firstrun.done": not args.first_run}
        if args.profile:
            prefs["pacbweb.privacy.profile"] = args.profile
        (profile / "user.js").write_text(
            "".join(f"user_pref({json.dumps(k)}, {json.dumps(v)});\n" for k, v in prefs.items())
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
        lookups, responses = lookups_in(log)
        found = lookups if args.first_run else hosts_in(log)
        urls = urls_in(log)

    if args.control:
        ok = "example.com" in found and "example.com" in lookups and responses > 0
        print("control:", "detected" if ok else "NOT detected", dict(found))
        return 0 if ok else 2

    if args.first_run and responses:
        found["(http responses)"] = responses
    service_of = {
        host: name
        for host in found
        for name, entries in allowed.items()
        if is_allowed(host, entries, urls)
    }
    unexpected = {h: n for h, n in found.items() if h not in service_of}
    result = {
        "minutes": args.minutes,
        "privacy_profile": args.profile or "default",
        "first_run": args.first_run,
        "allowed": {h: [service_of[h], n] for h, n in found.items() if h in service_of},
        "unexpected": unexpected,
        "unexpected_urls": {h: sorted(urls.get(h, ()))[:10] for h in unexpected},
    }
    print(json.dumps(result, indent=2))
    if args.report:
        Path(args.report).write_text(json.dumps(result, indent=2) + "\n")
    return 1 if unexpected else 0


if __name__ == "__main__":
    sys.exit(main())
