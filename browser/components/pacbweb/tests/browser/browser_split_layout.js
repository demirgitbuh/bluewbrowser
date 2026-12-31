/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { SplitLayout } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/SplitLayout.sys.mjs"
);
const { TabStateFlusher } = ChromeUtils.importESModule(
  "moz-src:///browser/components/sessionstore/TabStateFlusher.sys.mjs"
);

const PAGE = "data:text/html,<title>Site</title>";

async function openSplit(count, win = window) {
  let tabs = [];
  for (let i = 0; i < count; i++) {
    tabs.push(
      await BrowserTestUtils.openNewForegroundTab(win.gBrowser, `${PAGE}${i}`)
    );
  }
  let splitview = win.gBrowser.addTabSplitView(tabs, {
    insertBefore: tabs[0],
  });
  win.gBrowser.selectedTab = tabs[0];
  await TestUtils.waitForCondition(
    () => win.gBrowser.activeSplitView == splitview,
    "The split view is shown"
  );
  return { splitview, tabs };
}

function rects(tabs) {
  return tabs.map(tab => {
    let { x, y, width, height } = tab.documentGlobal.document
      .getElementById(tab.linkedPanel)
      .getBoundingClientRect();
    return { x, y, width, height };
  });
}

function near(a, b, message) {
  Assert.lessOrEqual(Math.abs(a - b), 2, `${message} (${a}, ${b})`);
}

add_task(async function test_layouts() {
  let { splitview, tabs } = await openSplit(4);
  is(SplitLayout.get(splitview).type, "grid", "Four sites start as a grid");

  let [a, b, c, d] = rects(tabs);
  near(a.y, b.y, "Two in the first row");
  near(c.y, d.y, "Two in the second row");
  near(a.x, c.x, "Aligned in columns");
  Assert.greater(b.x, a.x + a.width - 1, "The second is beside the first");
  Assert.greater(c.y, a.y + a.height - 1, "The third is below the first");
  for (let rect of [b, c, d]) {
    near(rect.width, a.width, "Same width");
    near(rect.height, a.height, "Same height");
  }

  SplitLayout.set(splitview, { type: "columns" });
  let sizes = rects(tabs);
  for (let i = 1; i < 4; i++) {
    near(sizes[i].y, sizes[0].y, "One row");
    Assert.greater(sizes[i].x, sizes[i - 1].x, "In order");
  }
  SplitLayout.set(splitview, { type: "rows" });
  sizes = rects(tabs);
  for (let i = 1; i < 4; i++) {
    near(sizes[i].x, sizes[0].x, "One column");
    Assert.greater(sizes[i].y, sizes[i - 1].y, "In order");
  }
  for (let tab of tabs) {
    ok(tab.linkedBrowser.docShellIsActive, "Every site is active");
  }

  splitview.reverseTabs();
  Assert.deepEqual(splitview.tabs, tabs.toReversed(), "The order is reversed");
  sizes = rects(splitview.tabs);
  Assert.greater(sizes[3].y, sizes[0].y, "Also for the sites");
  splitview.close();
  await TestUtils.waitForCondition(() => !splitview.isConnected, "Closed");
});

add_task(async function test_two_tabs_keep_the_builtin_layout() {
  let { splitview, tabs } = await openSplit(2);
  ok(!gBrowser.tabpanels.hasAttribute("pacbweb-split"), "Side by side");
  ok(!gBrowser.tabpanels.splitViewSplitter.hidden, "Firefox's splitter");

  SplitLayout.set(splitview, { type: "rows" });
  let [a, b] = rects(tabs);
  near(a.x, b.x, "One above the other");
  Assert.greater(b.y, a.y, "In order");

  let handle = gBrowser.tabpanels.querySelector(
    ".pacbweb-split-handle:not([hidden])"
  );
  handle.focus();
  EventUtils.synthesizeKey("KEY_ArrowDown");
  EventUtils.synthesizeKey("KEY_ArrowDown");
  Assert.greater(rects(tabs)[0].height, a.height + 5, "The keyboard resizes");
  EventUtils.synthesizeKey("KEY_Enter");
  near(rects(tabs)[0].height, a.height, "Enter makes them equal again");

  splitview.unsplitTabs();
  await TestUtils.waitForCondition(() => !splitview.isConnected, "Separated");
  ok(!gBrowser.tabpanels.hasAttribute("pacbweb-split"), "Back to one site");
  tabs.forEach(tab => BrowserTestUtils.removeTab(tab));
});

add_task(async function test_add_and_close() {
  let { splitview, tabs } = await openSplit(2);
  let extra = await BrowserTestUtils.openNewForegroundTab(gBrowser, PAGE);
  let last = await BrowserTestUtils.openNewForegroundTab(gBrowser, PAGE);
  gBrowser.selectedTab = tabs[0];
  extra.dispatchEvent(new MouseEvent("click", { altKey: true, bubbles: true }));
  Assert.deepEqual(splitview.tabs, [...tabs, extra], "Alt+click adds a tab");
  SplitLayout.add(splitview, [last]);
  ok(!SplitLayout.hasRoom(splitview), "Four is the limit");
  BrowserCommands.addTabSplitView();
  is(splitview.tabs.length, 4, "The command does not add a fifth");

  gBrowser.selectedTab = tabs[1];
  BrowserTestUtils.removeTab(tabs[1]);
  await TestUtils.waitForCondition(
    () =>
      gBrowser.tabpanels.getAttribute("pacbweb-split-count") == "3" &&
      splitview.tabs.length == 3,
    "Closing one leaves three"
  );
  is(gBrowser.selectedTab.splitview, splitview, "One of them is selected");
  Assert.deepEqual(
    gBrowser.tabpanels.splitViewPanels,
    splitview.tabs.map(tab => tab.linkedPanel),
    "The others stay visible"
  );
  BrowserTestUtils.removeTab(extra);
  await TestUtils.waitForCondition(
    () => gBrowser.tabpanels.splitViewPanels.length == 2,
    "Then two"
  );
  ok(!gBrowser.tabpanels.hasAttribute("pacbweb-split"), "Side by side again");
  BrowserTestUtils.removeTab(last);
  await TestUtils.waitForCondition(() => !splitview.isConnected, "Then none");
  BrowserTestUtils.removeTab(tabs[0]);
});

add_task(async function test_menu() {
  let { splitview } = await openSplit(3);
  is(SplitLayout.get(splitview).type, "columns", "Three start in columns");
  let menu = document.getElementById("split-view-menu");
  let shown = BrowserTestUtils.waitForEvent(menu, "popupshown");
  gBrowser.openSplitViewMenu(document.getElementById("split-view-button"));
  await shown;
  let hidden = BrowserTestUtils.waitForEvent(menu, "popuphidden");
  menu.activateItem(menu.querySelector("[data-l10n-id=pacbweb-split-grid]"));
  await hidden;
  is(SplitLayout.get(splitview).type, "grid", "The menu changes the layout");
  let [a, , c] = rects(splitview.tabs);
  Assert.greater(c.width, a.width * 1.8, "The third fills the second row");
  splitview.close();
  await TestUtils.waitForCondition(() => !splitview.isConnected, "Closed");
});

add_task(async function test_session_restore() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  let { splitview } = await openSplit(3, win);
  SplitLayout.set(splitview, { type: "rows", y: [0.5, 0.25, 0.25] });
  for (let tab of splitview.tabs) {
    await TabStateFlusher.flush(tab.linkedBrowser);
  }
  await BrowserTestUtils.closeWindow(win);

  let restored = SessionWindowUI.undoCloseWindow(0);
  await BrowserTestUtils.waitForEvent(
    restored,
    "SSWindowStateReady",
    false,
    () => restored.gBrowser.splitViews.length
  );
  await TestUtils.waitForCondition(
    () => restored.gBrowser.tabpanels.getAttribute("pacbweb-split") == "rows",
    "The layout is restored"
  );
  let layout = SplitLayout.get(restored.gBrowser.splitViews[0]);
  Assert.deepEqual(layout.y, [0.5, 0.25, 0.25], "With its sizes");
  await BrowserTestUtils.closeWindow(restored);
});
