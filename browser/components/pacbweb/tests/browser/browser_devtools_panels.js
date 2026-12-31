/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { require } = ChromeUtils.importESModule(
  "resource://devtools/shared/loader/Loader.sys.mjs"
);
const { gDevTools } = require("devtools/client/framework/devtools");
const { ApiStore } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/devtools/ApiStore.sys.mjs"
);

const FOLDER = getRootDirectory(gTestPath).replace(
  "chrome://mochitests/content",
  "https://example.com"
);
const PAGE = `${FOLDER}screens.html`;

// nsFrameLoader.cpp only lets some pages in the toolbox show another page. The
// address of the panel is one of them, but not in an artifact build, so here it
// gets an address that Firefox allows. scripts/buildcheck tests the real one.
const ALLOWED = "chrome://browser/content/webext-panels.xhtml";

requestLongerTimeout(3);

add_setup(function () {
  let definition = gDevTools.getToolDefinition("pacbweb-screens");
  let { url } = definition;
  let handle = Cc["@mozilla.org/addons/addon-manager-startup;1"]
    .getService(Ci.amIAddonManagerStartup)
    .registerChrome(
      Services.io.newFileURI(
        new FileUtils.File(PathUtils.join(PathUtils.tempDir, "manifest.json"))
      ),
      [["override", ALLOWED, url]]
    );
  definition.url = ALLOWED;
  registerCleanupFunction(() => {
    definition.url = url;
    handle.destruct();
  });
});

async function openPanel(tab, toolId) {
  let toolbox = await gDevTools.showToolboxForTab(tab, { toolId });
  let panel = toolbox.getCurrentPanel();
  return { toolbox, element: panel.element, doc: panel.element.ownerDocument };
}

async function type(element, id, value) {
  let field = element.querySelector(`#${id}`);
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.dispatchEvent(new Event("change", { bubbles: true }));
  await element.updateComplete;
}

async function click(element, selector) {
  element.querySelector(selector).click();
  await element.updateComplete;
}

async function checkStrings(doc) {
  await doc.l10n.translateRoots();
  let missing = [...doc.querySelectorAll("[data-l10n-id]")].filter(
    node =>
      !node.hidden &&
      node.dataset.l10nId != "pacbweb-devtools-no-error" &&
      !node.textContent.trim() &&
      !["title", "placeholder", "aria-label"].some(name =>
        node.hasAttribute(name)
      )
  );
  Assert.deepEqual(
    missing.map(node => node.dataset.l10nId),
    [],
    "Every string is there"
  );
}

add_task(async function test_api() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let tab = gBrowser.getTabForBrowser(browser);
    let { toolbox, element, doc } = await openPanel(tab, "pacbweb-api");
    await checkStrings(doc);

    let environment = await ApiStore.addEnvironment("Test");
    await ApiStore.updateEnvironment(environment.id, {
      variables: [{ name: "page", value: "screens.html", secret: true }],
    });
    await type(element, "url", `${FOLDER}{{page}}`);
    await click(element, "#send");
    await TestUtils.waitForCondition(
      () => element.response,
      "There is a response"
    );
    await element.updateComplete;
    Assert.equal(element.response.status, 200);
    let shown = element.querySelector("#response-body");
    Assert.ok(shown.textContent.includes("<title>Screens"), "It is text");
    Assert.ok(!shown.firstElementChild, "It does not become markup");
    await checkStrings(doc);

    await TestUtils.waitForCondition(() => ApiStore.history.length);
    Assert.equal(ApiStore.history[0].request.url, `${FOLDER}{{page}}`);
    for (let name of ["body", "auth", "options", "headers"]) {
      await click(element, `[data-tab=${name}]`);
      await checkStrings(doc);
    }

    element.dialog = "environments";
    await element.updateComplete;
    Assert.equal(
      element.querySelector("#dialog input.value").type,
      "password",
      "A secret is masked"
    );
    element.dialog = "curl";
    await element.updateComplete;
    element.querySelector("#dialog-curl").value =
      "curl -X DELETE https://example.org/x";
    await click(element, "#dialog .primary");
    Assert.equal(element.querySelector("#url").value, "https://example.org/x");
    Assert.equal(element.querySelector("#method").value, "DELETE");

    await type(element, "url", "file:///etc/hostname");
    await click(element, "#send");
    await TestUtils.waitForCondition(() => element.error, "An error is shown");
    Assert.equal(element.error.id, "pacbweb-api-error-url");

    await ApiStore.clearHistory();
    await ApiStore.removeEnvironment(environment.id);
    await toolbox.destroy();
  });
});

add_task(async function test_private_window() {
  let win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  let tab = await BrowserTestUtils.openNewForegroundTab(win.gBrowser, PAGE);
  let { toolbox, element } = await openPanel(tab, "pacbweb-api");
  Assert.ok(element.context.isPrivate, "The panel knows the window is private");
  await type(element, "url", PAGE);
  await click(element, "#send");
  await TestUtils.waitForCondition(
    () => element.response && !element.controller
  );
  Assert.equal(ApiStore.history.length, 0, "It is not in the history");

  await toolbox.selectTool("pacbweb-screens");
  let screens = toolbox.getCurrentPanel().element;
  await TestUtils.waitForCondition(() => screens.querySelector("browser"));
  Assert.ok(
    screens.querySelector("browser").browsingContext.usePrivateBrowsing,
    "The previews are private as well"
  );
  await toolbox.destroy();
  await BrowserTestUtils.closeWindow(win);
});

add_task(async function test_json() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let tab = gBrowser.getTabForBrowser(browser);
    let { toolbox, element, doc } = await openPanel(tab, "pacbweb-json");
    await type(element, "json", '{"a":[1,{"b":"<b>x</b>"}]}');
    await click(element, "#format");
    Assert.ok(element.querySelector("#json").value.includes('\n  "a": ['));
    await click(element, "#show-tree");
    let nested = element.querySelector("#tree details details");
    Assert.ok(!nested.querySelector("details"), "Children are not made yet");
    nested.open = true;
    await TestUtils.waitForCondition(() => nested.querySelector("details"));
    nested.querySelector("details").open = true;
    await TestUtils.waitForCondition(() =>
      nested.textContent.includes("<b>x</b>")
    );
    Assert.ok(!element.querySelector("#tree b"), "It does not become markup");

    await click(element, "[data-tab=diff]");
    await type(element, "right", '{"a":[2]}');
    await click(element, "#compare");
    Assert.equal(element.querySelectorAll("#changes tbody tr").length, 2);
    await checkStrings(doc);

    await click(element, "[data-tab=jwt]");
    await type(
      element,
      "token",
      "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    );
    Assert.ok(element.querySelector("#payload").textContent.includes("joe"));
    await type(element, "key", "wrong");
    await TestUtils.waitForCondition(
      () => element.verdict.id == "pacbweb-jwt-invalid"
    );
    await type(
      element,
      "key",
      "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow"
    );
    await click(element, "#base64");
    await TestUtils.waitForCondition(
      () => element.verdict.id == "pacbweb-jwt-valid"
    );
    await element.updateComplete;
    await checkStrings(doc);
    await toolbox.destroy();
  });
});

add_task(async function test_servers() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let tab = gBrowser.getTabForBrowser(browser);
    let socket = Cc["@mozilla.org/network/server-socket;1"].createInstance(
      Ci.nsIServerSocket
    );
    socket.init(-1, true, -1);
    let connections = 0;
    socket.asyncListen({
      onSocketAccepted(_socket, transport) {
        connections++;
        transport.close(Cr.NS_OK);
      },
      onStopListening() {},
    });
    let { toolbox, element, doc } = await openPanel(tab, "pacbweb-servers");
    let find = () => element.querySelector(`[data-port="${socket.port}"]`);
    await TestUtils.waitForCondition(find, "The server is listed");
    await checkStrings(doc);
    Assert.equal(connections, 0, "The list does not connect to it");

    let opened = BrowserTestUtils.waitForEvent(
      gBrowser.tabContainer,
      "TabOpen"
    );
    find().querySelector("button.primary").click();
    let { target } = await opened;
    await TestUtils.waitForCondition(() => connections, "One click opens it");
    BrowserTestUtils.removeTab(target);

    await toolbox.selectTool("pacbweb-json");
    let before = element.servers;
    socket.close();
    // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
    await new Promise(resolve => setTimeout(resolve, 4000));
    Assert.equal(element.servers, before, "A hidden panel does not refresh");
    await toolbox.selectTool("pacbweb-servers");
    await TestUtils.waitForCondition(() => !find(), "It refreshes again");
    await toolbox.destroy();
  });
});

add_task(async function test_screens() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let tab = gBrowser.getTabForBrowser(browser);
    let { toolbox, element, doc } = await openPanel(tab, "pacbweb-screens");
    await checkStrings(doc);
    let get = id => element.querySelector(`#screen-${id} browser`);
    let evaluate = (id, code) =>
      SpecialPowers.spawn(get(id), [code], text => content.eval(text));
    let loaded = (id, query) =>
      TestUtils.waitForCondition(
        async () =>
          get(id)?.currentURI.spec == PAGE + query &&
          (await evaluate(id, "document.readyState")) == "complete",
        `${id} shows the page${query}`
      );
    for (let id of ["phone", "tablet", "desktop"]) {
      await loaded(id, "");
    }
    Assert.equal(await evaluate("phone", "innerWidth"), 390);
    Assert.equal(await evaluate("tablet", "innerWidth"), 820);
    Assert.equal(await evaluate("desktop", "innerWidth"), 1440);
    Assert.equal(await evaluate("phone", "devicePixelRatio"), 3);
    Assert.ok(
      (await evaluate("phone", "navigator.userAgent")).includes("Mobile")
    );
    Assert.ok(
      !(await evaluate("desktop", "navigator.userAgent")).includes("Mobile")
    );

    await evaluate("phone", "scrollTo(0, scrollMaxY / 2)");
    await TestUtils.waitForCondition(
      () => evaluate("desktop", "Math.abs(scrollY / scrollMaxY - 0.5) < 0.02"),
      "The others scroll as well"
    );
    await click(element, "#syncScroll");
    await evaluate("phone", "scrollTo(0, 0)");
    // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
    await new Promise(resolve => setTimeout(resolve, 500));
    Assert.ok(await evaluate("desktop", "scrollY > 0"), "Not when turned off");

    await evaluate("tablet", "document.getElementById('next').click()");
    for (let id of ["phone", "tablet", "desktop"]) {
      await loaded(id, "?next");
    }
    await click(element, "#syncNavigation");
    await evaluate("tablet", "location.search = 'alone'");
    await loaded("tablet", "?alone");
    Assert.equal(get("phone").currentURI.spec, `${PAGE}?next`);

    await click(element, "#screen-phone input");
    Assert.ok(!get("phone"), "A screen can be turned off");
    await toolbox.destroy();
  });
});
