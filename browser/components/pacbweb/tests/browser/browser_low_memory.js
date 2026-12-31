/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { LowMemory } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/LowMemory.sys.mjs"
);
const { TabUnloader } = ChromeUtils.importESModule(
  "moz-src:///browser/components/tabbrowser/TabUnloader.sys.mjs"
);

const PAGE = `${getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.com"
)}form.html`;

async function openTab() {
  let tab = BrowserTestUtils.addTab(gBrowser, PAGE);
  await BrowserTestUtils.browserLoaded(tab.linkedBrowser);
  return tab;
}

function unload() {
  return TabUnloader.unloadLeastRecentlyUsedTab(null);
}

add_task(async function test_oldest_first() {
  let first = await openTab();
  let second = await openTab();
  first.updateLastAccessed(Date.now() - 5000);
  second.updateLastAccessed(Date.now() - 9000);
  Assert.ok(await unload(), "A tab is unloaded");
  Assert.ok(!second.linkedPanel, "It is the one that was not used for longest");
  Assert.ok(first.linkedPanel);
  BrowserTestUtils.removeTab(first);
  BrowserTestUtils.removeTab(second);
});

add_task(async function test_protected() {
  let tab = await openTab();
  Assert.ok(
    !(await LowMemory.isProtected(tab)),
    "Values that the page has set do not count"
  );

  gBrowser.pinTab(tab);
  Assert.ok(!(await unload()), "A pinned tab stays");
  gBrowser.unpinTab(tab);

  for (let id of ["text", "area", "editor"]) {
    let other = await openTab();
    await BrowserTestUtils.switchTab(gBrowser, other);
    await SpecialPowers.spawn(other.linkedBrowser, [id], name => {
      content.document.notifyUserGestureActivation();
      content.document.getElementById(name).focus();
    });
    await BrowserTestUtils.synthesizeKey("a", {}, other.linkedBrowser);
    await BrowserTestUtils.switchTab(gBrowser, gBrowser.tabs[0]);
    Assert.ok(
      await LowMemory.isProtected(other),
      `A tab with something in the ${id} field stays`
    );
    BrowserTestUtils.removeTab(other);
  }

  await SpecialPowers.spawn(tab.linkedBrowser, [], () => {
    content.document
      .getElementById("host")
      .openOrClosedShadowRoot.querySelector("textarea").value = "x";
  });
  Assert.ok(await LowMemory.isProtected(tab), "Also inside of a component");
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_download_and_split_view() {
  let tab = await openTab();
  let list = await Downloads.getList(Downloads.ALL);
  let download = {
    stopped: false,
    source: { browsingContextId: tab.linkedBrowser.browsingContext.id },
  };
  let { getAll } = list;
  list.getAll = async () => [download];
  Assert.ok(await LowMemory.isProtected(tab), "A download keeps its tab");
  download.stopped = true;
  Assert.ok(!(await LowMemory.isProtected(tab)), "Until it has ended");
  list.getAll = getAll;

  let other = await openTab();
  gBrowser.addTabSplitView([tab, other]);
  Assert.ok(!(await LowMemory.isProtected(tab)), "A split view that is hidden");
  await BrowserTestUtils.switchTab(gBrowser, other);
  Assert.ok(await LowMemory.isProtected(tab), "Both sites are on the screen");
  await BrowserTestUtils.switchTab(gBrowser, gBrowser.tabs[0]);
  BrowserTestUtils.removeTab(tab);
  BrowserTestUtils.removeTab(other);
});

add_task(
  {
    skip_if: () => AppConstants.platform != "linux",
  },
  async function test_real_trigger() {
    // The test profile turns it off.
    Assert.ok(
      Services.prefs
        .getDefaultBranch("")
        .getBoolPref("browser.tabs.unloadOnLowMemory"),
      "It is on by default"
    );
    let tab = await openTab();
    tab.updateLastAccessed(Date.now() - 60 * 60 * 1000);
    let unloaded = BrowserTestUtils.waitForEvent(tab, "TabBrowserDiscarded");
    // From now on any amount of free memory is a low one.
    await SpecialPowers.pushPrefEnv({
      set: [
        ["browser.tabs.unloadOnLowMemory", true],
        ["browser.low_commit_space_threshold_percent", 100],
      ],
    });
    // It only looks while somebody uses the browser.
    Services.obs.notifyObservers(null, "user-interaction-active");
    await unloaded;
    Assert.ok(true, "The memory watcher of Firefox unloads the tab");
    await SpecialPowers.popPrefEnv();
    BrowserTestUtils.removeTab(tab);
  }
);

add_task(function test_small_computers() {
  let computer = memsize => ({ getProperty: () => memsize });
  Assert.ok(LowMemory.isLow(computer(3.8 * 1024 ** 3)));
  Assert.ok(!LowMemory.isLow(computer(7.6 * 1024 ** 3)));

  let branch = Services.prefs.getDefaultBranch("");
  let names = [
    "dom.ipc.processCount",
    "dom.ipc.processCount.webIsolated",
    "dom.ipc.processPrelaunch.fission.number",
    "browser.sessionhistory.max_total_viewers",
    "browser.cache.memory.capacity",
    "browser.tabs.min_inactive_duration_before_unload",
  ];
  let before = names.map(name => branch.getIntPref(name));
  LowMemory.useSmallPrefs();
  Assert.equal(Services.prefs.getIntPref("dom.ipc.processCount"), 3);
  names.forEach((name, i) => branch.setIntPref(name, before[i]));
});
