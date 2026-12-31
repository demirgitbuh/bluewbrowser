/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const FILE =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "slow_file.sjs";
const KB = 1024;

let folder;
let list;

async function startDownload(name, size) {
  let download = await Downloads.createDownload({
    source: `${FILE}?size=${size}&name=${name}`,
    target: {
      path: PathUtils.join(folder, name),
      partFilePath: PathUtils.join(folder, `${name}.part`),
    },
  });
  download.tryToKeepPartialData = true;
  await list.add(download);
  download.start().catch(() => {});
  return download;
}

add_setup(async function () {
  folder = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "downloads");
  await SpecialPowers.pushPrefEnv({
    set: [
      ["browser.download.folderList", 2],
      ["browser.download.dir", folder],
      ["browser.download.useDownloadDir", true],
      ["browser.download.alwaysOpenPanel", false],
    ],
  });
  list = await Downloads.getList(Downloads.ALL);
  if (!DownloadControl._list) {
    await DownloadControl.init();
  }
  registerCleanupFunction(async () => {
    for (let download of await list.getAll()) {
      await list.remove(download);
      await download.finalize(true);
    }
    await IOUtils.remove(folder, { recursive: true });
  });
});

add_task(async function test_speed_limit() {
  await SpecialPowers.pushPrefEnv({
    set: [["pacbweb.downloads.maxKilobytesPerSecond", 512]],
  });
  let begin = ChromeUtils.now();
  let download = await startDownload("limited.bin", 1536 * KB);
  await TestUtils.waitForCondition(() => download.succeeded, "Done", 100, 200);
  let seconds = (ChromeUtils.now() - begin) / 1000;
  info(`1536 KB took ${seconds} seconds`);
  Assert.greater(seconds, 1.5, "It takes about 3 seconds at 512 KB/s");
  Assert.less(seconds, 10, "But not much more");
  let { size } = await IOUtils.stat(download.target.path);
  is(size, 1536 * KB, "The file is complete");
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_queue() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["pacbweb.downloads.maxKilobytesPerSecond", 512],
      ["pacbweb.downloads.maxActive", 1],
    ],
  });
  let first = await startDownload("first.bin", 1024 * KB);
  let second = await startDownload("second.bin", 200 * KB);
  let third = await startDownload("third.bin", 200 * KB);
  await TestUtils.waitForCondition(
    () => second.pacbwebWaiting && second.stopped && third.pacbwebWaiting,
    "The newer downloads wait"
  );
  ok(!first.stopped, "The first one goes on");
  ok(second.toSerializable().pacbwebWaiting, "This survives a restart");

  DownloadControl.forget(third);
  await TestUtils.waitForCondition(
    () => second.succeeded,
    "Its turn",
    100,
    200
  );
  ok(first.succeeded, "After the first one");
  ok(!second.pacbwebWaiting, "It does not wait any more");
  ok(!third.succeeded && third.stopped, "A canceled one is not started");
  for (let { target, totalBytes } of [first, second]) {
    is((await IOUtils.stat(target.path)).size, totalBytes, "Complete");
  }
  await SpecialPowers.popPrefEnv();
});

add_task(async function test_clicked_link() {
  let rules = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "rules");
  await SpecialPowers.pushPrefEnv({
    set: [
      ["pacbweb.downloads.maxKilobytesPerSecond", 512],
      ["pacbweb.downloads.maxActive", 1],
      [
        "pacbweb.downloads.folderRules",
        JSON.stringify([{ types: ["bin"], site: "", folder: rules }]),
      ],
    ],
  });
  let page = `https://example.com/document-builder.sjs?html=${encodeURIComponent(
    `<a id="a" href="${FILE}?size=${900 * KB}">a</a><a id="b" href="${FILE}?size=${300 * KB}">b</a>`
  )}`;
  let before = new Set(await list.getAll());
  let added = async count => {
    let result;
    await TestUtils.waitForCondition(async () => {
      result = (await list.getAll()).filter(item => !before.has(item));
      return result.length == count;
    }, `${count} new downloads`);
    return result;
  };
  await BrowserTestUtils.withNewTab(page, async browser => {
    let begin = ChromeUtils.now();
    await BrowserTestUtils.synthesizeMouseAtCenter("#a", {}, browser);
    await added(1);
    await BrowserTestUtils.synthesizeMouseAtCenter("#b", {}, browser);
    let [a, b] = await added(2);
    await TestUtils.waitForCondition(
      () => b.pacbwebWaiting || b.succeeded,
      "The second one waits"
    );
    ok(b.pacbwebWaiting, "It waits for the first one");
    await TestUtils.waitForCondition(
      () => a.succeeded && b.succeeded,
      "Both are done",
      100,
      200
    );
    let seconds = (ChromeUtils.now() - begin) / 1000;
    info(`1200 KB took ${seconds} seconds`);
    Assert.greater(seconds, 1.2, "The limit holds for clicked links as well");
    for (let { target, totalBytes } of [a, b]) {
      is(PathUtils.parent(target.path), rules, "In the folder of the rule");
      is((await IOUtils.stat(target.path)).size, totalBytes, "Complete");
    }
  });
  await SpecialPowers.popPrefEnv();
  await IOUtils.remove(rules, { recursive: true });
});

add_task(async function test_settings() {
  await SpecialPowers.pushPrefEnv({
    set: [["pacbweb.downloads.folderRules", "[]"]],
  });
  await BrowserTestUtils.withNewTab(
    "about:preferences#paneDownloads",
    async browser => {
      let doc = browser.contentDocument;
      let rules = await TestUtils.waitForCondition(
        () => doc.querySelector("pacbweb-download-rules"),
        "The rules are in the settings"
      );
      await rules.updateComplete;
      rules.shadowRoot.querySelector("#add").click();
      await rules.updateComplete;
      let [types] = rules.shadowRoot.querySelectorAll("moz-input-text");
      types.value = "pdf, epub";
      types.dispatchEvent(new browser.contentWindow.Event("change"));
      Assert.deepEqual(
        DownloadControl.rules[0].types,
        ["pdf", "epub"],
        "The rule is saved"
      );
      await rules.updateComplete;
      rules.shadowRoot.querySelector(".rule moz-button").click();
      is(DownloadControl.rules.length, 0, "The rule is removed");
      let active = doc.querySelector("#pacbwebDownloadsActive");
      ok(active, "The number of downloads can be set");
    }
  );
});
