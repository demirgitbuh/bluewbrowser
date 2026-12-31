/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

do_get_profile();

const { ApiStore } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/devtools/ApiStore.sys.mjs"
);
const { PacBWebApiBackupResource } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PacBWebBackupResource.sys.mjs"
);
const BackupResources = ChromeUtils.importESModule(
  "moz-src:///browser/components/backup/BackupResources.sys.mjs"
);

const REQUEST = {
  method: "POST",
  url: "https://{{host}}/",
  auth: { type: "bearer", value: "literal-secret" },
  headers: [{ name: "Cookie", value: "a=literal-secret", enabled: true }],
};

function readFile(name) {
  return IOUtils.readUTF8(PathUtils.join(PathUtils.profileDir, name));
}

add_task(async function test_saved_encrypted() {
  let { id } = await ApiStore.addCollection("Shop");
  await ApiStore.saveRequest(id, "Login", REQUEST);
  let environment = await ApiStore.addEnvironment("Test");
  await ApiStore.updateEnvironment(environment.id, {
    variables: [
      { name: "host", value: "example.com", secret: false },
      { name: "key", value: "variable-secret", secret: true },
      { name: "not valid", value: "x", secret: false },
    ],
  });
  equal(ApiStore.variables.get("key"), "variable-secret");
  equal(ApiStore.variables.size, 2);

  let text = await readFile("pacbweb-api-collections");
  for (let word of ["Shop", "Login", "secret", "example.com"]) {
    ok(!text.includes(word), `"${word}" is not readable in the file`);
  }

  ApiStore.collections = [];
  ApiStore._loading = null;
  await ApiStore.load();
  let [item] = ApiStore.collections[0].requests;
  equal(item.name, "Login");
  equal(item.request.auth.value, "literal-secret");
});

add_task(async function test_export_without_secrets() {
  let text = ApiStore.exportCollection(ApiStore.collections[0].id);
  ok(!text.includes("secret-") && !text.includes("-secret"), "No secrets");
  ok(text.includes("example.com"), "Other values are there");

  await ApiStore.importCollection(text);
  equal(ApiStore.collections.length, 2);
  equal(ApiStore.environments.length, 1, "Existing variables stay");
  equal(ApiStore.variables.get("key"), "variable-secret");
  await Assert.rejects(
    ApiStore.importCollection("{}"),
    /pacbweb-api-error-import/
  );
});

add_task(async function test_history() {
  await ApiStore.addToHistory(REQUEST, { status: 200, duration: 5 });
  equal(ApiStore.history.length, 1);
  equal(ApiStore.history[0].request.auth.value, "", "Without the token");
  ok(!(await readFile("pacbweb-api-history")).includes("example"));

  await ApiStore.clearHistory();
  equal(ApiStore.history.length, 0);
  await Assert.rejects(readFile("pacbweb-api-history"), /NotFoundError/);

  Services.prefs.setBoolPref("privacy.sanitize.sanitizeOnShutdown", true);
  Services.prefs.setBoolPref(
    "privacy.clearOnShutdown_v2.browsingHistoryAndDownloads",
    true
  );
  await ApiStore.addToHistory(REQUEST, { status: 200, duration: 5 });
  await Assert.rejects(
    readFile("pacbweb-api-history"),
    /NotFoundError/,
    "Nothing is written when history is cleared on every close"
  );
  Services.prefs.clearUserPref("privacy.sanitize.sanitizeOnShutdown");
  Services.prefs.clearUserPref(
    "privacy.clearOnShutdown_v2.browsingHistoryAndDownloads"
  );
});

add_task(async function test_backup() {
  ok(BackupResources.PacBWebApiBackupResource, "It is part of a backup");
  ok(
    PacBWebApiBackupResource.requiresEncryption,
    "It is only in encrypted backups, like the key"
  );
  let staging = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "api");
  await new PacBWebApiBackupResource().backup(staging);
  deepEqual(
    (await IOUtils.getChildren(staging)).map(path => PathUtils.filename(path)),
    ["pacbweb-api-collections"]
  );
  await IOUtils.remove(staging, { recursive: true });
});
