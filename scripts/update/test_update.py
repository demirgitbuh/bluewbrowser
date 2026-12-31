# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
"""Update a copy of the browser and check that it refuses bad updates.

    ./mach python scripts/update/test_update.py APP_FOLDER

The key that signs real updates is not needed: the certificate inside the
updater of the copy is replaced by one that is made for this test.
"""

import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
for package in ("marionette/client", "mozbase/mozrunner", "mozbase/mozprofile"):
    sys.path.insert(0, str(ROOT / "testing" / package))
sys.path.insert(0, str(ROOT / "scripts/update"))

import mar  # noqa: E402
import update_xml  # noqa: E402
from marionette_driver.marionette import Marionette  # noqa: E402

CHANNEL = "pacbweb-demirarch-release"
MARKER = "update-test.txt"
CERTIFICATES = [
    ROOT / "browser/branding/pacbweb/update.der",
    # An artifact build has the updater of Mozilla.
    ROOT / "toolkit/mozapps/update/updater/release_primary.der",
    ROOT / "toolkit/mozapps/update/updater/release_secondary.der",
]
PREFS = {
    "pacbweb.firstrun.done": True,
    "app.update.disabledForTesting": False,
    "app.update.log": True,
}

UPDATE = """
const resolve = arguments[arguments.length - 1];
(async () => {
  const { AppUpdater } = ChromeUtils.importESModule(
    "resource://gre/modules/AppUpdater.sys.mjs"
  );
  const updater = new AppUpdater();
  const done = new Set(
    ["READY_FOR_RESTART", "NO_UPDATER", "UPDATE_DISABLED_BY_POLICY",
     "OTHER_INSTANCE_HANDLING_UPDATES", "NO_UPDATES_FOUND", "CHECKING_FAILED",
     "DOWNLOAD_FAILED", "UNSUPPORTED_SYSTEM", "MANUAL_UPDATE", "INTERNAL_ERROR"]
      .map(name => [AppUpdater.STATUS[name], name])
  );
  const names = new Map(done);
  const result = await new Promise(finish => {
    const seen = [];
    updater.addListener(status => {
      seen.push(AppUpdater.STATUS.debugStringFor(status));
      if (names.has(status)) {
        finish(seen);
      } else if (status == AppUpdater.STATUS.DOWNLOAD_AND_INSTALL) {
        updater.allowUpdateDownload();
      }
    });
    updater.check();
  });
  return result;
})().then(resolve, e => resolve([String(e)]));
"""

HISTORY = """
const resolve = arguments[arguments.length - 1];
Cc["@mozilla.org/updates/update-manager;1"]
  .getService(Ci.nsIUpdateManager)
  .getHistory()
  .then(
    history => resolve(history.map(u => [u.state, u.errorCode, u.statusText])),
    e => resolve([String(e)])
  );
"""


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def run(*args, **kwargs):
    return subprocess.run([str(a) for a in args], check=True, capture_output=True, **kwargs)


def make_certificate(folder, name, size):
    """Make a key and a certificate that takes exactly `size` bytes."""
    key = folder / f"{name}.pem"
    run("openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:4096", "-out", key)
    config = folder / "openssl.cnf"
    config.write_text("[req]\ndistinguished_name=dn\n[dn]\n")
    certificate = folder / f"{name}.der"
    for unit in range(0, 65):
        for common in range(1, 65) if unit in (0, 64) else (1, 32, 64):
            for serial in ("1", "0x100"):
                subject = f"/CN={'x' * common}" + (f"/OU={'x' * unit}" if unit else "")
                run(
                    *("openssl", "req", "-x509", "-new", "-key", key, "-sha384"),
                    *("-config", config, "-days", "30", "-set_serial", serial),
                    *("-subj", subject, "-outform", "DER", "-out", certificate),
                )
                length = certificate.stat().st_size
                if length == size:
                    return key, certificate
                if length > size and common == 1:
                    sys.exit(f"No certificate of {size} bytes could be made")
    sys.exit(f"No certificate of {size} bytes could be made")


def replace_certificates(app, folder):
    updater = app / "updater"
    data = updater.read_bytes()
    keys = {}
    for path in CERTIFICATES:
        old = path.read_bytes()
        if old not in data:
            continue
        if len(old) not in keys:
            keys[len(old)] = make_certificate(folder, f"good{len(old)}", len(old))
        data = data.replace(old, keys[len(old)][1].read_bytes())
    if not keys:
        sys.exit("The updater has none of the known certificates")
    updater.write_bytes(data)
    return next(iter(keys.values()))


def make_mar(new, out, version):
    env = {
        **os.environ,
        "MAR": f"{sys.executable} {ROOT / 'scripts/update/mar.py'}",
        "MOZ_PRODUCT_VERSION": version,
        "MAR_CHANNEL_ID": CHANNEL,
        "XZ": str(out.parent / "xz-fast"),
    }
    fast = out.parent / "xz-fast"
    # Fast instead of small
    fast.write_text(
        "#!/bin/bash\nunset XZ_OPT\n"
        'args=(); for a in "$@"; do [ "$a" = -7e ] && a=-0; args+=("$a"); done\n'
        'exec xz "${args[@]}"\n'
    )
    fast.chmod(0o755)
    run(ROOT / "tools/update-packaging/make_full_update.sh", out, new, "pacbweb", env=env)


def app_version(app):
    for line in (app / "application.ini").read_text().splitlines():
        if line.startswith("Version="):
            return line.partition("=")[2]
    sys.exit("application.ini has no version")


def write_xml(folder, package, version):
    (folder / "update.xml").write_text(
        update_xml.make(
            package,
            f"http://127.0.0.1:{folder.port}/{package.name}",
            pacbweb="0.2.0",
            firefox=version,
            build_id="20990101000000",
        )
    )


class Folder(type(Path())):
    port = 0


def try_update(app, workspace):
    """Return the states of the update and whether the new files are there."""
    binary = str(app / "pacbweb")
    marionette = Marionette(bin=binary, headless=True, prefs=PREFS, workspace=str(workspace))
    marionette.start_session()
    marionette.timeout.script = 300
    with marionette.using_context("chrome"):
        states = marionette.execute_async_script(UPDATE)
    # The updater replaces the files between the two runs.
    marionette.quit()
    for _ in range(3):
        marionette.start_session()
        if (app / MARKER).exists():
            break
        time.sleep(2)
        marionette.quit()
    else:
        marionette.start_session()
    marionette.timeout.script = 60
    with marionette.using_context("chrome"):
        history = marionette.execute_async_script(HISTORY)
    marionette.quit()
    marionette.cleanup()
    return states, history, (app / MARKER).exists()


def main():
    source = Path(sys.argv[1]).resolve()
    base = Path(sys.argv[2] if len(sys.argv) > 2 else tempfile.gettempdir())
    failed = False
    with tempfile.TemporaryDirectory(prefix="update-", dir=base) as name:
        work = Folder(name).resolve()
        served = Folder(work / "served")
        served.mkdir()
        server = ThreadingHTTPServer(
            ("127.0.0.1", 0), partial(Handler, directory=str(served))
        )
        threading.Thread(target=server.serve_forever, daemon=True).start()
        served.port = server.server_port

        old = work / "old"
        shutil.copytree(source, old, symlinks=True)
        (old / "is-packaged-app").unlink(missing_ok=True)
        key, certificate = replace_certificates(old, work)
        policies = old / "distribution/policies.json"
        policies.parent.mkdir(exist_ok=True)
        policies.write_text(
            '{"policies": {"AppUpdateURL": '
            f'"http://127.0.0.1:{served.port}/update.xml"}}}}'
        )
        new = work / "new"
        shutil.copytree(old, new, symlinks=True)
        (new / MARKER).write_text("new\n")
        with open(new / "precomplete", "a") as precomplete:
            precomplete.write(f'remove "{MARKER}"\n')

        version = app_version(old)
        unsigned = work / "unsigned.mar"
        make_mar(new, unsigned, version)
        signed = served / "signed.mar"
        mar.sign(key, unsigned, signed)
        if not mar.verify(certificate, signed):
            sys.exit("The signature cannot be checked")

        wrong_key = make_certificate(work, "wrong", certificate.stat().st_size)[0]
        wrong = served / "wrong-key.mar"
        mar.sign(wrong_key, unsigned, wrong)

        changed = served / "changed.mar"
        data = bytearray(signed.read_bytes())
        data[len(data) // 2] ^= 1
        changed.write_bytes(data)

        shutil.copy(unsigned, served / "unsigned.mar")

        # Names of the same length, so that the rest of the file stays valid.
        def with_info(name, old_text, new_text):
            data = unsigned.read_bytes()
            assert len(old_text) == len(new_text) and old_text in data[:200]
            (work / name).write_bytes(data.replace(old_text, new_text, 1))
            mar.sign(key, work / name, served / name)
            return served / name

        channel = with_info("channel.mar", b"pacbweb-", b"another-")
        major = version.partition(".")[0]
        lower = str(int(major) - 1)
        older = with_info(
            "older.mar", f"\0{major}.".encode(), f"\0{lower}.".encode()
        )

        cases = [
            ("wrong key", wrong, False),
            ("changed file", changed, False),
            ("no signature", served / "unsigned.mar", False),
            ("other channel", channel, False),
            ("older version", older, False),
            ("signed update", signed, True),
        ]
        for title, package, expected in cases:
            app = work / "app"
            shutil.copytree(old, app, symlinks=True)
            write_xml(served, package, version)
            states, history, updated = try_update(app, work)
            passed = updated == expected
            failed |= not passed
            print(
                f"{'ok  ' if passed else 'FAIL'} {title}:",
                "installed" if updated else "refused",
                states[-1:],
                history[:1],
                flush=True,
            )
            shutil.rmtree(app)
        server.shutdown()
    sys.exit(failed)


if __name__ == "__main__":
    main()
