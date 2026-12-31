/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { DownloadControl } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/DownloadControl.sys.mjs"
);

add_task(async function test_folder_rules() {
  let books = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "books");
  let work = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "work");
  DownloadControl.rules = [
    { types: "PDF, .epub *.tar.gz", site: "", folder: books },
    { types: "", site: "https://Example.com/files", folder: work },
    { types: "zip", site: "", folder: PathUtils.join(work, "missing") },
    { types: "", site: "", folder: work },
  ];
  Assert.deepEqual(DownloadControl.rules[0].types, ["pdf", "epub", "tar.gz"]);
  Assert.equal(DownloadControl.rules[1].site, "example.com");

  let uri = Services.io.newURI("https://other.test/a");
  let example = Services.io.newURI("https://dl.example.com/a");
  for (let [name, address, folder] of [
    ["a.pdf", uri, books],
    ["A.TAR.GZ", uri, books],
    ["pdf", uri, null],
    ["a.txt", uri, null],
    ["a.txt", example, work],
    ["a.pdf", example, books],
    ["a.txt", Services.io.newURI("https://notexample.com/a"), null],
    ["a.zip", uri, null],
    ["a.txt", Services.io.newURI("data:,a"), null],
    ["a.txt", null, null],
  ]) {
    Assert.equal(
      await DownloadControl.folderFor(name, address),
      folder,
      `${name} from ${address?.spec}`
    );
  }
  Services.prefs.setStringPref("pacbweb.downloads.folderRules", "{broken");
  Assert.deepEqual(DownloadControl.rules, [], "Broken rules are ignored");
  await IOUtils.remove(books, { recursive: true });
  await IOUtils.remove(work, { recursive: true });
});
