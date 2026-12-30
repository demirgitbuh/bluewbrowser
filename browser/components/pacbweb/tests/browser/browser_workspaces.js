/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

registerCleanupFunction(clearWorkspaces);

function openTab(win, url = "about:blank", options = {}) {
  return BrowserTestUtils.addTab(win.gBrowser, url, options);
}

function urls(win) {
  return win.gBrowser.visibleTabs.map(tab => tab.linkedBrowser.currentURI.spec);
}

add_task(async function test_switch_and_new_tabs() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  let { gBrowser } = win;
  let first = Workspaces.active(win);
  let pinned = openTab(win);
  gBrowser.pinTab(pinned);
  let home = gBrowser.tabs.find(tab => !tab.pinned);
  let work = Workspaces.create({ name: "Work", icon: "briefcase" });

  Workspaces.switchTo(win, work.id);
  is(Workspaces.active(win), work.id, "The new workspace is active");
  ok(home.hidden, "Tabs of the first workspace are hidden");
  ok(!pinned.hidden, "Pinned tabs stay");
  let workTab = gBrowser.selectedTab;
  is(Workspaces.of(workTab), work.id, "An empty workspace gets a tab");

  Workspaces.switchTo(win, first);
  is(gBrowser.selectedTab, home, "The last used tab is selected again");
  ok(workTab.hidden, "The other workspace is hidden");

  gBrowser.selectedTab = workTab;
  is(
    Workspaces.active(win),
    work.id,
    "Selecting a hidden tab shows its workspace"
  );
  ok(home.hidden, "And hides the one left behind");

  Workspaces.move(work.id, 0);
  is(Workspaces.of(home), first, "Tabs do not depend on the order");
  is(Workspaces.of(pinned), first, "Not even pinned ones");
  Workspaces.switchBy(win, 1);
  is(Workspaces.active(win), first, "The next workspace wraps around");
  await BrowserTestUtils.closeWindow(win);
  clearWorkspaces();
});

add_task(async function test_last_tab_keeps_window() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  let { gBrowser } = win;
  let home = gBrowser.selectedTab;
  let work = Workspaces.create({ name: "Work" });
  Workspaces.switchTo(win, work.id);

  let opened = BrowserTestUtils.waitForEvent(gBrowser.tabContainer, "TabOpen");
  gBrowser.removeTab(gBrowser.selectedTab);
  let { target } = await opened;
  ok(!win.closed, "Closing the last visible tab keeps the window");
  is(Workspaces.of(target), work.id, "It is replaced in the same workspace");
  ok(home.hidden && !home.closing, "The other workspace is untouched");
  await BrowserTestUtils.closeWindow(win);
  clearWorkspaces();
});

add_task(async function test_move_and_remove() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  let { gBrowser } = win;
  let first = Workspaces.active(win);
  let work = Workspaces.create({ name: "Work" });
  let [a, b, c] = [openTab(win), openTab(win), openTab(win)];
  let group = gBrowser.addTabGroup([a, b]);

  Workspaces.moveTabs([a], work.id);
  ok(a.hidden && !a.group, "A moved tab leaves its group");
  is(b.group, group, "The rest of the group stays");
  Workspaces.moveTabs([b], work.id);
  is(b.group, group, "A whole group moves together");
  ok(group.hidden, "The label of a hidden group is hidden");
  ok(
    !gBrowser.tabContainer.ariaFocusableItems.includes(group.labelElement),
    "And cannot get the focus"
  );

  gBrowser.selectedTab = c;
  Workspaces.moveTabs([c], work.id);
  is(Workspaces.active(win), first, "Moving the selected tab does not switch");
  ok(c.hidden, "The moved tab is hidden");

  Workspaces.remove(work.id);
  is(Workspaces.list.length, 1, "The workspace is deleted");
  ok(!a.hidden && !b.hidden && !c.hidden, "Its tabs are kept");
  ok(!group.hidden, "And its group");
  await BrowserTestUtils.closeWindow(win);
  clearWorkspaces();
});

add_task(async function test_split_view_moves_together() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  let work = Workspaces.create({ name: "Work" });
  let [a, b] = [openTab(win), openTab(win)];
  win.gBrowser.addTabSplitView([a, b]);
  Workspaces.moveTabs([a], work.id);
  ok(a.hidden && b.hidden, "Both sides of a split view are hidden");
  is(Workspaces.of(b), work.id, "Both sides moved");
  Workspaces.switchTo(win, work.id);
  ok(!a.hidden && !b.hidden && a.splitview, "The split view is intact");
  await BrowserTestUtils.closeWindow(win);
  clearWorkspaces();
});

add_task(async function test_container() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  let work = Workspaces.create({ name: "Work", userContextId: 2 });
  Workspaces.switchTo(win, work.id);
  is(win.gBrowser.selectedTab.userContextId, 2, "The first tab");
  let opened = BrowserTestUtils.waitForEvent(
    win.gBrowser.tabContainer,
    "TabOpen"
  );
  win.BrowserCommands.openTab();
  is((await opened).target.userContextId, 2, "The new tab command");
  await BrowserTestUtils.closeWindow(win);

  let priv = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  Workspaces.switchTo(priv, work.id);
  is(priv.gBrowser.selectedTab.userContextId, 0, "Not in private windows");
  await BrowserTestUtils.closeWindow(priv);
  clearWorkspaces();
});

add_task(async function test_session_restore() {
  let win = await BrowserTestUtils.openNewBrowserWindow();
  let first = Workspaces.active(win);
  let work = Workspaces.create({ name: "Work" });
  let [a, b] = ["about:robots", "about:license"].map(url => openTab(win, url));
  await Promise.all(
    [a, b].map(tab => BrowserTestUtils.browserLoaded(tab.linkedBrowser))
  );
  Workspaces.moveTabs([a, b], work.id);
  Workspaces.switchTo(win, work.id);
  win.gBrowser.selectedTab = b;
  Assert.deepEqual(urls(win), ["about:robots", "about:license"], "Before");
  await BrowserTestUtils.closeWindow(win);

  let ready = TestUtils.topicObserved("sessionstore-single-window-restored");
  let restored = SessionWindowUI.undoCloseWindow(0);
  await ready;
  await TestUtils.waitForCondition(
    () => Workspaces.active(restored) == work.id,
    "The active workspace is restored"
  );
  await TestUtils.waitForCondition(
    () => restored.gBrowser.visibleTabs.length == 2,
    "Only its tabs are shown"
  );
  is(
    Workspaces.tabs(restored, first).length,
    1,
    "The tab of the other workspace is there, but hidden"
  );
  Workspaces.switchTo(restored, first);
  is(restored.gBrowser.visibleTabs.length, 1, "Switching works afterwards");
  await BrowserTestUtils.closeWindow(restored);
  clearWorkspaces();
});
