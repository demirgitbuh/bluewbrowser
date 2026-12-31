/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

do_get_profile();

const { PacBWebBackupResource } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PacBWebBackupResource.sys.mjs"
);
const BackupResources = ChromeUtils.importESModule(
  "moz-src:///browser/components/backup/BackupResources.sys.mjs"
);

const FILES = [
  "pacbweb-reader-notes.json",
  "pacbweb-wallpaper",
  "pacbweb-web-panels.json",
];

async function folder(name) {
  return IOUtils.createUniqueDirectory(PathUtils.tempDir, name);
}

add_task(async function test_backup_and_recover() {
  ok(BackupResources.PacBWebBackupResource, "It is part of a backup");

  let [source, staging, target] = await Promise.all(
    ["source", "staging", "target"].map(folder)
  );
  for (let name of FILES) {
    await IOUtils.writeJSON(PathUtils.join(source, name), { from: name, ü: 1 });
  }
  let resource = new PacBWebBackupResource();
  await resource.backup(staging, source);
  await resource.recover(null, staging, target);
  for (let name of FILES) {
    Assert.deepEqual(
      await IOUtils.read(PathUtils.join(target, name)),
      await IOUtils.read(PathUtils.join(source, name)),
      `${name} is identical`
    );
  }
  for (let path of [source, staging, target]) {
    await IOUtils.remove(path, { recursive: true });
  }
});

add_task(async function test_nothing_to_backup() {
  let [source, staging, target] = await Promise.all(
    ["source", "staging", "target"].map(folder)
  );
  let resource = new PacBWebBackupResource();
  await resource.backup(staging, source);
  await resource.recover(null, staging, target);
  Assert.deepEqual(await IOUtils.getChildren(target), [], "No files");
  for (let path of [source, staging, target]) {
    await IOUtils.remove(path, { recursive: true });
  }
});
