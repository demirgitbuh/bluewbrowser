/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { WebPanels } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/WebPanels.sys.mjs"
);

const SITE =
  "https://example.com/document-builder.sjs?html=<title>Site</title>";

async function openPanel(id) {
  await SidebarController.show(WebPanels.viewOf(id));
  let browser = document.querySelector(`browser[pacbweb-web-panel="${id}"]`);
  await TestUtils.waitForCondition(
    () =>
      browser.currentURI?.spec.startsWith("https://example.") &&
      !browser.webProgress.isLoadingDocument,
    "The site is loaded"
  );
  return browser;
}

registerCleanupFunction(() => {
  for (let { id } of [...WebPanels.list]) {
    WebPanels.remove(id);
  }
  SidebarController.hide();
});

add_task(async function test_panel() {
  let panel = await WebPanels.add({ url: SITE, name: "Example" });
  Assert.greater(panel.userContextId, 0, "It has a container");
  ok(!WebPanels.isAwake(window, panel.id), "Not loaded before it is opened");

  let browser = await openPanel(panel.id);
  ok(BrowserTestUtils.isVisible(browser), "The site is shown");
  ok(browser.isRemoteBrowser, "In a content process");
  is(
    browser.contentPrincipal.userContextId,
    panel.userContextId,
    "In its container"
  );
  ok(!gBrowser.getTabForBrowser(browser), "Not a tab");
  let agent = await SpecialPowers.spawn(
    browser,
    [],
    () => content.navigator.userAgent
  );
  is(agent, navigator.userAgent, "The normal user agent");
  is(
    SidebarController.panelHeader.heading,
    "Example",
    "The panel has the name of the site"
  );

  SidebarController.hide();
  ok(!BrowserTestUtils.isVisible(browser), "Closed");
  ok(WebPanels.isAwake(window, panel.id), "Still running");
  ok(!browser.docShellIsActive, "But in the background");
  await openPanel(panel.id);
  is(
    document.querySelectorAll("browser[pacbweb-web-panel]").length,
    1,
    "Not loaded a second time"
  );

  WebPanels.update(panel.id, { muted: true });
  ok(browser.audioMuted, "Muted");
  let loaded = BrowserTestUtils.browserLoaded(browser, false, url =>
    url.startsWith("https://example.org/")
  );
  BrowserTestUtils.startLoadingURIString(browser, "https://example.org/");
  await loaded;
  ok(browser.audioMuted, "Muted on another site as well");
  WebPanels.update(panel.id, { muted: false });
  ok(!browser.audioMuted, "Not muted");

  SidebarController.hide();
  WebPanels.remove(panel.id);
  ok(
    !SidebarController.sidebars.has(WebPanels.viewOf(panel.id)),
    "Removed from the sidebar"
  );
  ok(
    !ContextualIdentityService.getPublicIdentityFromId(panel.userContextId),
    "Its container is deleted"
  );
});

add_task(async function test_mobile_and_no_container() {
  let panel = await WebPanels.add({
    url: SITE,
    name: "Example",
    mobile: true,
    container: "0",
  });
  is(panel.userContextId, 0, "No container");
  let browser = await openPanel(panel.id);
  let getAgent = () =>
    SpecialPowers.spawn(browser, [], () => content.navigator.userAgent);
  is(await getAgent(), WebPanels.mobileUserAgent, "The mobile user agent");

  let loaded = BrowserTestUtils.browserLoaded(browser, false, url =>
    url.startsWith("https://example.org/")
  );
  BrowserTestUtils.startLoadingURIString(browser, "https://example.org/");
  await loaded;
  is(await getAgent(), WebPanels.mobileUserAgent, "On another site as well");

  WebPanels.update(panel.id, { mobile: false });
  browser = await openPanel(panel.id);
  is(await getAgent(), navigator.userAgent, "Back to the normal one");
  WebPanels.remove(panel.id);
});

add_task(async function test_sleep() {
  await SpecialPowers.pushPrefEnv({
    set: [["pacbweb.webPanels.sleepMinutes", 0]],
  });
  let panel = await WebPanels.add({ url: SITE, container: "0" });
  await openPanel(panel.id);
  SidebarController.hide();
  await TestUtils.waitForCondition(
    () => !WebPanels.isAwake(window, panel.id),
    "Asleep"
  );
  is(
    document.querySelectorAll("browser[pacbweb-web-panel]").length,
    0,
    "Unloaded"
  );
  await openPanel(panel.id);
  ok(WebPanels.isAwake(window, panel.id), "Awake again");
  WebPanels.remove(panel.id);
});

add_task(async function test_sound_keeps_it_awake() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["pacbweb.webPanels.sleepMinutes", 0],
      ["media.autoplay.default", 0],
    ],
  });
  let panel = await WebPanels.add({ url: SITE, container: "0" });
  let browser = await openPanel(panel.id);
  let { mediaController } = browser.browsingContext;
  let audible = BrowserTestUtils.waitForEvent(mediaController, "audiblechange");
  await SpecialPowers.spawn(browser, [], () => {
    let context = new content.AudioContext();
    let oscillator = context.createOscillator();
    oscillator.connect(context.destination);
    oscillator.start();
  });
  await audible;
  SidebarController.hide();
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(resolve => setTimeout(resolve, 500));
  ok(WebPanels.isAwake(window, panel.id), "Awake while it can be heard");
  WebPanels.update(panel.id, { muted: true });
  await TestUtils.waitForCondition(
    () => !WebPanels.isAwake(window, panel.id),
    "Asleep once it is muted"
  );
  WebPanels.remove(panel.id);
});

add_task(async function test_editor_and_menu() {
  await BrowserTestUtils.withNewTab(SITE, async () => {
    WebPanels.openEditor(window);
    let editor = document.getElementById("pacbweb-web-panel-editor");
    await BrowserTestUtils.waitForPopupEvent(editor, "shown");
    let [url, name] = editor.querySelectorAll("moz-input-text");
    is(url.value, gBrowser.currentURI.spec, "The address of the tab");
    is(name.value, "Site", "The title of the tab");
    name.value = "Mine";
    let shown = BrowserTestUtils.waitForEvent(window, "SidebarShown");
    editor.querySelector("moz-button[type=primary]").click();
    await shown;
  });
  let [panel] = WebPanels.list;
  is(panel.name, "Mine", "Added");

  let button = await TestUtils.waitForCondition(
    () =>
      SidebarController.sidebarMain.shadowRoot.querySelector(
        `moz-button[view="${WebPanels.viewOf(panel.id)}"]`
      ),
    "There is a button for it"
  );
  let menu = document.getElementById("sidebar-context-menu");
  let shown = BrowserTestUtils.waitForPopupEvent(menu, "shown");
  EventUtils.synthesizeMouseAtCenter(button, { type: "contextmenu" });
  await shown;
  let items = [...menu.children].filter(item => !item.hidden);
  Assert.deepEqual(
    items.map(item => item.id),
    [
      "pacbweb-web-panel-menu-edit",
      "pacbweb-web-panel-menu-sleep",
      "pacbweb-web-panel-menu-remove",
    ],
    "Only the items of the site"
  );
  menu.activateItem(document.getElementById("pacbweb-web-panel-menu-sleep"));
  await BrowserTestUtils.waitForPopupEvent(menu, "hidden");
  ok(!WebPanels.isAwake(window, panel.id), "Asleep");
  WebPanels.remove(panel.id);
});
