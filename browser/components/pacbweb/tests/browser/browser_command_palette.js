/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { PlacesTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/PlacesTestUtils.sys.mjs"
);

const TITLE = "<img src=x> Zebra page";

async function openPalette(win) {
  EventUtils.synthesizeKey(" ", { accelKey: true, shiftKey: true }, win);
  let dialog = await TestUtils.waitForCondition(
    () => win.document.getElementById("pacbweb-palette"),
    "The shortcut opens the palette"
  );
  await TestUtils.waitForCondition(
    () => dialog.querySelector("li"),
    "Results are listed"
  );
  return dialog;
}

function titles(dialog) {
  return [...dialog.querySelectorAll(".pacbweb-palette-title")].map(
    node => node.textContent
  );
}

add_setup(async function () {
  await PlacesTestUtils.addVisits({
    uri: "https://example.com/zebra",
    title: TITLE,
  });
  registerCleanupFunction(() => PlacesUtils.history.clear());
});

add_task(async function test_history_and_commands() {
  let dialog = await openPalette(window);
  EventUtils.sendString("zebra");
  Assert.deepEqual(titles(dialog), [TITLE], "A visited page is found");
  ok(!dialog.querySelector("li img[src=x]"), "Its title is shown as text");

  let input = dialog.querySelector("input");
  input.select();
  EventUtils.sendString("pure black");
  Assert.deepEqual(titles(dialog), ["Theme: pure black"], "A command");
  input.select();
  EventUtils.sendString("qqqq");
  ok(
    !dialog.querySelector(".pacbweb-palette-empty").hidden,
    "It says when nothing is found"
  );
  EventUtils.synthesizeKey("KEY_Escape");
  await TestUtils.waitForCondition(() => !dialog.isConnected, "Escape closes");
});

add_task(async function test_switch_to_tab() {
  let first = gBrowser.selectedTab;
  let tab = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "data:text/html,<title>Giraffe</title>"
  );
  gBrowser.selectedTab = first;
  let dialog = await openPalette(window);
  EventUtils.sendString("giraf");
  is(titles(dialog)[0], "Giraffe", "The open tab is found");
  EventUtils.synthesizeKey("KEY_Enter");
  is(gBrowser.selectedTab, tab, "Enter switches to it");
  await TestUtils.waitForCondition(
    () => !dialog.isConnected,
    "The palette is closed"
  );
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_keyboard_selection() {
  let dialog = await openPalette(window);
  let input = dialog.querySelector("input");
  let active = () => input.getAttribute("aria-activedescendant");
  let start = active();
  EventUtils.synthesizeKey("KEY_ArrowDown");
  isnot(active(), start, "Down selects the next one");
  EventUtils.synthesizeKey("KEY_ArrowUp");
  EventUtils.synthesizeKey("KEY_ArrowUp");
  is(
    active(),
    dialog.querySelector("li:last-child").id,
    "Up wraps around to the last one"
  );
  EventUtils.synthesizeKey("KEY_Escape");
});

add_task(async function test_private_window() {
  let normal = await BrowserTestUtils.openNewForegroundTab(
    gBrowser,
    "data:text/html,<title>Zebra tab</title>"
  );
  let win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  let dialog = await openPalette(win);
  EventUtils.sendString("zebra", win);
  Assert.deepEqual(
    titles(dialog),
    [],
    "Neither history nor the tabs of normal windows are listed"
  );
  await BrowserTestUtils.closeWindow(win);
  BrowserTestUtils.removeTab(normal);
});
