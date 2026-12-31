# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Compare the start and the memory use of PacBWeb with a Firefox.

    ./mach python scripts/bench/bench.py PACBWEB FIREFOX [--runs 7] [--json FILE]

Both get a fresh profile with uBlock Origin and are started in turn, headless.
Before each start their files are dropped from the page cache, which needs no
root as long as no other copy of the browser is running. Memory is the PSS of
all processes with ten tabs, each from another site on a local server.
Linux only.
"""

import argparse
import json
import os
import statistics
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for package in ("marionette/client", "mozbase/mozrunner", "mozbase/mozprofile"):
    sys.path.insert(0, str(ROOT / "testing" / package))

from marionette_driver.addons import Addons  # noqa: E402
from marionette_driver.marionette import Marionette  # noqa: E402

UBLOCK = ROOT / "browser/components/pacbweb/ublock/uBlock0@raymondhill.net.xpi"
UBLOCK_ID = "uBlock0@raymondhill.net"
TABS = 10
SETTLE_SECONDS = 30
LIMIT = 1.10

PREFS = {
    "pacbweb.firstrun.done": True,
    "extensions.installDistroAddons": True,
    "browser.sessionstore.resume_from_crash": False,
    # Tabs would be unloaded in the middle of a measurement.
    "browser.tabs.unloadOnLowMemory": False,
}

STARTUP = """
const [resolve] = arguments;
(async () => {
  let info;
  for (let i = 0; i < 100; i++) {
    info = Services.startup.getStartupInfo();
    if (info.sessionRestored) {
      break;
    }
    await new Promise(r => setTimeout(r, 100));
  }
  // A headless browser reports no first paint.
  return info.sessionRestored - info.process;
})().then(resolve, e => resolve(String(e)));
"""

OPEN_TABS = """
const [urls, resolve] = arguments;
(async () => {
  const principal = Services.scriptSecurityManager.createNullPrincipal({});
  for (const url of urls) {
    const tab = gBrowser.addTab(url, { triggeringPrincipal: principal });
    gBrowser.selectedTab = tab;
    while (
      tab.linkedBrowser.currentURI.spec != url ||
      tab.linkedBrowser.webProgress.isLoadingDocument
    ) {
      await new Promise(r => setTimeout(r, 100));
    }
  }
  return gBrowser.tabs.length;
})().then(resolve, e => resolve(String(e)));
"""

HAS_UBLOCK = """
const [id, resolve] = arguments;
(async () => {
  for (let i = 0; i < 50; i++) {
    if (WebExtensionPolicy.getByID(id)?.active) {
      return true;
    }
    await new Promise(r => setTimeout(r, 200));
  }
  return false;
})().then(resolve, () => resolve(false));
"""

PAGE = """<!doctype html>
<meta charset="utf-8">
<title>Site</title>
<style>body { font: 16px sans-serif } p { margin: 1em; padding: 1em }</style>
<main></main>
<canvas width="800" height="600"></canvas>
<script>
  const main = document.querySelector("main");
  const items = [];
  for (let i = 0; i < 3000; i++) {
    const p = document.createElement("p");
    p.textContent = `Paragraph ${i} `.repeat(12);
    main.append(p);
    items.push({ i, text: p.textContent, list: Array.from({ length: 40 }, Math.random) });
  }
  window.items = items;
  const context = document.querySelector("canvas").getContext("2d");
  context.fillRect(10, 10, 300, 300);
</script>
"""


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        self.wfile.write(PAGE.encode())

    def log_message(self, *args):
        pass


def drop_from_cache(folder):
    for path in Path(folder).rglob("*"):
        if path.is_file() and not path.is_symlink():
            fd = os.open(path, os.O_RDONLY)
            try:
                os.fsync(fd)
                os.posix_fadvise(fd, 0, 0, os.POSIX_FADV_DONTNEED)
            except OSError:
                pass
            finally:
                os.close(fd)


def process_tree(pid):
    children = {}
    for entry in Path("/proc").iterdir():
        if entry.name.isdigit():
            try:
                stat = (entry / "stat").read_text()
            except OSError:
                continue
            parent = int(stat.rpartition(")")[2].split()[1])
            children.setdefault(parent, []).append(int(entry.name))
    tree, queue = [], [pid]
    while queue:
        current = queue.pop()
        tree.append(current)
        queue += children.get(current, [])
    return tree


def memory_of(pid):
    total = processes = 0
    for current in process_tree(pid):
        try:
            text = Path(f"/proc/{current}/smaps_rollup").read_text()
        except OSError:
            continue
        for line in text.splitlines():
            if line.startswith("Pss:"):
                total += int(line.split()[1])
                processes += 1
    return total / 1024, processes


class Browser:
    def __init__(self, name, binary, folder):
        self.name = name
        self.folder = Path(binary).resolve().parent
        self.starts = []
        self.memory = []
        self.processes = []
        self.marionette = Marionette(
            bin=binary, headless=True, prefs=PREFS, workspace=folder
        )
        self.start()

    def start(self):
        self.marionette.start_session()
        self.marionette.timeout.script = 120

    def prepare(self):
        marionette = self.marionette
        with marionette.using_context("chrome"):
            bundled = marionette.execute_async_script(
                HAS_UBLOCK, script_args=(UBLOCK_ID,)
            )
        if not bundled:
            Addons(marionette).install(str(UBLOCK))
        # The filter lists are compiled once.
        time.sleep(20)
        with marionette.using_context("chrome"):
            assert marionette.execute_async_script(
                HAS_UBLOCK, script_args=(UBLOCK_ID,)
            ), f"{self.name} runs without uBlock Origin"
        marionette.quit()

    def measure(self, urls):
        drop_from_cache(self.folder)
        marionette = self.marionette
        drop_from_cache(marionette.profile_path)
        self.start()
        with marionette.using_context("chrome"):
            self.starts.append(marionette.execute_async_script(STARTUP))
            if urls:
                count = marionette.execute_async_script(OPEN_TABS, script_args=(urls,))
                assert count == len(urls) + 1, count
                time.sleep(SETTLE_SECONDS)
                pid = marionette.execute_script("return Services.appinfo.processID")
                memory, processes = memory_of(pid)
                self.memory.append(memory)
                self.processes.append(processes)
        marionette.quit()


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("pacbweb")
    parser.add_argument("firefox")
    parser.add_argument("--runs", type=int, default=7)
    parser.add_argument("--memory-runs", type=int, default=3)
    parser.add_argument("--json")
    parser.add_argument("--workspace", default=".", help="folder for the profiles")
    args = parser.parse_args()

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    urls = [
        f"http://site{i}.localhost:{server.server_port}/" for i in range(TABS)
    ]

    # Not in /tmp, which is often in memory.
    with tempfile.TemporaryDirectory(prefix="bench-", dir=args.workspace) as folder:
        browsers = []
        for name in ("pacbweb", "firefox"):
            browsers.append(Browser(name, getattr(args, name), folder))
            browsers[-1].prepare()
        for run in range(args.runs):
            # Neither of them always has the warmer computer.
            for browser in browsers if run % 2 else reversed(browsers):
                browser.measure(urls if run < args.memory_runs else None)
                print(browser.name, browser.starts[-1], browser.memory[-1:])
        for browser in browsers:
            browser.marionette.cleanup()

    failed = False
    result = {}

    def compare(name, unit, pick):
        nonlocal failed
        values = {browser.name: pick(browser) for browser in browsers}
        medians = {key: statistics.median(value) for key, value in values.items()}
        ratio = medians["pacbweb"] / medians["firefox"]
        failed |= ratio > LIMIT
        result[name] = {"values": values, "medians": medians, "ratio": ratio}
        print(
            "ok  " if ratio <= LIMIT else "FAIL",
            f"{name}: PacBWeb {medians['pacbweb']:.0f} {unit},",
            f"Firefox {medians['firefox']:.0f} {unit}, ratio {ratio:.2f}",
        )

    compare("cold start", "ms", lambda b: b.starts)
    compare(f"memory with {TABS} tabs", "MB", lambda b: b.memory)
    result["processes"] = {b.name: b.processes for b in browsers}
    if args.json:
        Path(args.json).write_text(json.dumps(result, indent=2))
    return failed


if __name__ == "__main__":
    sys.exit(main())
