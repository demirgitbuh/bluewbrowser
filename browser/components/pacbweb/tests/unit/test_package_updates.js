/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { HttpServer } = ChromeUtils.importESModule(
  "resource://testing-common/httpd.sys.mjs"
);
const { updateAppInfo } = ChromeUtils.importESModule(
  "resource://testing-common/AppInfo.sys.mjs"
);
const { PackageUpdates } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PackageUpdates.sys.mjs"
);

const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-384" };
const NEW_PACKAGE = new Uint8Array(5_000_000).map((_, i) => i % 251);

let files = {};
let cookies = [];
let keys;
let base;
let target;

async function sign(text) {
  let data = new TextEncoder().encode(text);
  files["packages.json"] = data;
  files["packages.json.sig"] = new Uint8Array(
    await crypto.subtle.sign(ALGORITHM, keys.privateKey, data)
  );
}

add_setup(async function () {
  do_get_profile();
  updateAppInfo({ appBuildID: "20261231000000" });
  let server = new HttpServer();
  server.registerPrefixHandler("/", (request, response) => {
    cookies.push(request.hasHeader("Cookie"));
    let data = files[request.path.slice(1)];
    if (!data) {
      response.setStatusLine(request.httpVersion, 404, "Not found");
      return;
    }
    let stream = Cc["@mozilla.org/binaryoutputstream;1"].createInstance(
      Ci.nsIBinaryOutputStream
    );
    stream.setOutputStream(response.bodyOutputStream);
    stream.writeByteArray(data);
  });
  server.start(-1);
  registerCleanupFunction(() => new Promise(r => server.stop(r)));
  base = `http://localhost:${server.identity.primaryPort}/`;

  keys = await crypto.subtle.generateKey(
    {
      ...ALGORITHM,
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ["sign", "verify"]
  );
  let spki = await crypto.subtle.exportKey("spki", keys.publicKey);
  PackageUpdates.BASE_URL = base;
  PackageUpdates.KEY_URL = `data:text/plain,${encodeURIComponent(
    new Uint8Array(spki).toBase64()
  )}`;

  files.new = NEW_PACKAGE;
  target = PathUtils.join(PathUtils.profileDir, "PacBWeb.AppImage");
});

add_task(async function test_release_list() {
  await sign(JSON.stringify({ version: "0.2.0", buildID: "20990101000000" }));
  Services.cookies.add(
    "localhost",
    "/",
    "user",
    "someone",
    false,
    false,
    false,
    Date.now() + 1e6,
    {},
    Ci.nsICookie.SAMESITE_UNSET,
    Ci.nsICookie.SCHEME_HTTP
  );
  let release = await PackageUpdates.fetchRelease();
  Assert.equal(release.version, "0.2.0", "The signed list is read");
  Assert.ok(!cookies.includes(true), "The request has no cookies");

  Assert.ok(PackageUpdates.isNewer(release));
  Assert.ok(!PackageUpdates.isNewer({ buildID: "20200101000000" }));
  Assert.ok(!PackageUpdates.isNewer({ buildID: Services.appinfo.appBuildID }));
  Assert.ok(!PackageUpdates.isNewer({ buildID: "latest" }));

  files["packages.json"][20] ^= 1;
  await Assert.rejects(
    PackageUpdates.fetchRelease(),
    /signature/,
    "A changed list is refused"
  );
});

add_task(async function test_install() {
  let sha256 = await IOUtils.computeHexDigest(
    await (async () => {
      let path = PathUtils.join(PathUtils.profileDir, "expected");
      await IOUtils.write(path, NEW_PACKAGE);
      return path;
    })(),
    "sha256"
  );
  let url = `${base}new`;
  let size = NEW_PACKAGE.length;
  let refused = [
    [{ url, size, sha256: "0".repeat(64) }, /does not match/],
    [{ url, size: size + 1, sha256 }, /does not match/],
    [{ url, size: size - 1, sha256 }, /larger/],
    [{ url: `${base}missing`, size, sha256 }, /404/],
  ];
  await IOUtils.writeUTF8(target, "old");
  for (let [details, error] of refused) {
    await Assert.rejects(PackageUpdates.install(details, target), error);
    Assert.equal(await IOUtils.readUTF8(target), "old", "Nothing changed");
    Assert.ok(!(await IOUtils.exists(`${target}.part`)), "Nothing is left");
  }

  await PackageUpdates.install({ url, size, sha256 }, target);
  Assert.equal(await IOUtils.computeHexDigest(target, "sha256"), sha256);
  let { permissions } = await IOUtils.stat(target);
  Assert.equal(permissions & 0o111, 0o111, "The new file can be started");
});

add_task(async function test_bundled_key() {
  let key = await (
    await fetch("chrome://browser/content/pacbweb/update-key.txt")
  ).text();
  await crypto.subtle.importKey(
    "spki",
    Uint8Array.fromBase64(key.trim()),
    ALGORITHM,
    false,
    ["verify"]
  );
  Assert.ok(true, "The public key of the browser can be read");
});
