#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Check what only a finished build can show about the privacy profiles.

    ./mach python scripts/buildcheck/privacy.py BINARY

- what each profile clears when the browser closes, and that the sites on the
  allow list keep their data
- that a page needs the WebGL permission in the Maximum profile (compiled code,
  so an artifact build fails this check)
"""

import http.server
import json
import os
import sys
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for package in ("marionette/client", "mozbase/mozrunner", "mozbase/mozprofile"):
    sys.path.insert(0, str(ROOT / "testing" / package))

from marionette_driver.marionette import Marionette  # noqa: E402

ALLOW = 1
PAGE = b"<!DOCTYPE html><title>page</title><body><script>localStorage.x = 1</script>"

STATE = """
const [port, resolve] = arguments;
(async () => {
  const { PlacesUtils } = ChromeUtils.importESModule(
    "resource://gre/modules/PlacesUtils.sys.mjs"
  );
  const { SessionStore } = ChromeUtils.importESModule(
    "moz-src:///browser/components/sessionstore/SessionStore.sys.mjs"
  );
  const hasCookie = host => Services.cookies.cookies.some(c => c.host == host);
  resolve({
    history: !!(await PlacesUtils.history.fetch(`http://127.0.0.1:${port}/`)),
    cookie: hasCookie("127.0.0.1"),
    allowed_cookie: hasCookie("localhost"),
    session: SessionStore.canRestoreLastSession,
  });
})().catch(e => resolve(String(e)));
"""

PERMIT = """
const [origin, type, capability] = arguments;
Services.perms.addFromPrincipal(
  Services.scriptSecurityManager.createContentPrincipalFromOrigin(origin),
  type,
  capability
);
"""

WEBGL = """
const canvas = document.createElement("canvas");
canvas.addEventListener("webglcontextcreationerror", e => dump(e.statusMessage + "\\n"));
return !!canvas.getContext("webgl");
"""

ADD_FRAME = """
const [url, resolve] = arguments;
const frame = document.createElement("iframe");
frame.src = url;
frame.onload = () => resolve();
document.body.append(frame);
"""

AFTER_CLOSE = {
    "balanced": {"history": True, "cookie": True, "allowed_cookie": True, "session": True},
    "strict": {"history": True, "cookie": False, "allowed_cookie": True, "session": True},
    "maximum": {"history": False, "cookie": False, "allowed_cookie": True, "session": False},
}


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Set-Cookie", "a=1; Max-Age=99999")
        self.end_headers()
        self.wfile.write(PAGE)

    def log_message(self, *args):
        pass


failures = 0


def check(name, actual, expected):
    global failures
    failures += actual != expected
    print("ok  " if actual == expected else "FAIL", name, json.dumps(actual))


def start(binary, profile):
    marionette = Marionette(
        bin=binary,
        headless="DISPLAY" not in os.environ,
        prefs={
            "pacbweb.firstrun.done": True,
            "pacbweb.privacy.profile": profile,
            "dom.security.https_only_mode": False,
            "webgl.force-enabled": True,
        },
    )
    marionette.start_session()
    return marionette


def permit(marionette, origin, permission):
    with marionette.using_context("chrome"):
        marionette.execute_script(PERMIT, [origin, permission, ALLOW])


def check_clearing(binary, profile, port):
    marionette = start(binary, profile)
    permit(marionette, "http://localhost", "persist-data-on-shutdown")
    for host in ("localhost", "127.0.0.1"):
        marionette.navigate(f"http://{host}:{port}/")
    time.sleep(2)
    marionette.quit(clean=False, in_app=True)
    marionette.start_session()
    with marionette.using_context("chrome"):
        state = marionette.execute_async_script(STATE, [port])
    check(f"{profile}: kept after closing", state, AFTER_CLOSE[profile])
    marionette.quit()


def check_webgl(binary, port):
    page, other = f"http://127.0.0.1:{port}", f"http://localhost:{port}/"
    marionette = start(binary, "maximum")
    marionette.navigate(page)
    check("WebGL without permission", marionette.execute_script(WEBGL), False)
    permit(marionette, page, "webgl")
    marionette.navigate(page)
    check("WebGL with permission", marionette.execute_script(WEBGL), True)
    marionette.execute_async_script(ADD_FRAME, [other])
    marionette.switch_to_frame(marionette.find_element("css selector", "iframe"))
    check("WebGL in another site's frame", marionette.execute_script(WEBGL), False)
    marionette.switch_to_frame()
    marionette.quit()


def main():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    for profile in AFTER_CLOSE:
        check_clearing(sys.argv[1], profile, server.server_port)
    check_webgl(sys.argv[1], server.server_port)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
