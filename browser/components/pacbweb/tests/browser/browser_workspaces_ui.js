/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

registerCleanupFunction(clearWorkspaces);

const strip = () => document.getElementById("pacbweb-workspaces");
const buttons = () => [...strip().querySelectorAll("[workspace]")];

add_task(async function test_create_and_switch() {
  is(buttons().length, 1, "There is one workspace at first");
  let first = Workspaces.active(window);
  document.getElementById("pacbweb-workspace-add").doCommand();
  let panel = await TestUtils.waitForCondition(() =>
    document.getElementById("pacbweb-workspace-panel")
  );
  await BrowserTestUtils.waitForPopupEvent(panel, "shown");
  let save = panel.querySelector("moz-button[type=primary]");
  ok(save.disabled, "A name is needed");
  let input = panel.querySelector("moz-input-text");
  await input.updateComplete;
  input.focus();
  EventUtils.sendString("<b>Work</b>");
  await TestUtils.waitForCondition(() => !save.disabled, "It can be saved");
  let hidden = BrowserTestUtils.waitForPopupEvent(panel, "hidden");
  save.click();
  await hidden;

  is(buttons().length, 2, "A button is added");
  let created = Workspaces.list[1];
  is(created.name, "<b>Work</b>", "The name is kept as text");
  is(Workspaces.active(window), created.id, "The new workspace is shown");
  await document.l10n.translateFragment(strip());
  is(
    buttons()[1].getAttribute("tooltiptext"),
    created.name,
    "The button is labelled"
  );

  buttons()[0].doCommand();
  is(Workspaces.active(window), first, "The buttons switch workspaces");
  EventUtils.synthesizeKey("KEY_PageDown", { accelKey: true, altKey: true });
  await TestUtils.waitForCondition(
    () => Workspaces.active(window) == created.id,
    "So does the shortcut"
  );
  EventUtils.synthesizeKey("KEY_PageUp", { accelKey: true, altKey: true });
  await TestUtils.waitForCondition(
    () => Workspaces.active(window) == first,
    "In both directions"
  );
});

add_task(async function test_drag_tab() {
  let tab = BrowserTestUtils.addTab(gBrowser, "about:blank");
  let target = Workspaces.list[1];
  // Real tab drags need a drag service, which headless runs do not have.
  let dataTransfer = new DataTransfer();
  dataTransfer.mozSetDataAt(TAB_DROP_TYPE, tab, 0);
  let fire = type =>
    buttons()[1].dispatchEvent(
      new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer })
    );
  ok(!fire("dragover"), "A workspace accepts a tab");
  ok(buttons()[1].hasAttribute("droptarget"), "And shows it");
  fire("drop");
  await TestUtils.waitForCondition(
    () => Workspaces.of(tab) == target.id,
    "Dropping a tab on a workspace moves it"
  );
  ok(tab.hidden, "The tab is hidden");
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_layouts() {
  ok(strip().closest("#TabsToolbar"), "The buttons are in the tab bar");
  await SpecialPowers.pushPrefEnv({ set: [["sidebar.verticalTabs", true]] });
  await TestUtils.waitForCondition(
    () => strip().closest("sidebar-main"),
    "They follow the tabs into the sidebar"
  );
  is(buttons().length, 2, "All of them");
  await SpecialPowers.popPrefEnv();
  ok(strip().closest("#TabsToolbar"), "And back");
  let id = Workspaces.list[1].id;
  let tabs = Workspaces.tabs(window, id);
  Workspaces.remove(id);
  is(buttons().length, 1, "Deleting removes the button");
  tabs.forEach(tab => BrowserTestUtils.removeTab(tab));
});
