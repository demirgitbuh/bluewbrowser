/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { VimMode } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/VimMode.sys.mjs"
);

const PAGE = `https://example.com/document-builder.sjs?html=${encodeURIComponent(`
  <title>Vim</title>
  <a href="#one" id="one">One</a>
  <button id="two" onclick="this.textContent = 'clicked'">Two</button>
  <a href="#gone" style="visibility: hidden">Hidden</a>
  <input id="field">
  <div style="height: 5000px; width: 5000px"></div>
  <script>
    window.seen = [];
    addEventListener("keydown", event => seen.push(event.key), true);
  </script>`)}`;

function scrollPosition(browser) {
  return SpecialPowers.spawn(browser, [], () => [
    content.scrollX,
    content.scrollY,
  ]);
}

async function press(browser, ...keys) {
  for (let key of keys) {
    info(`Press ${key}`);
    await BrowserTestUtils.synthesizeKey(key, {}, browser);
  }
}

async function waitForScroll(browser, check, message) {
  await TestUtils.waitForCondition(
    async () => check(...(await scrollPosition(browser))),
    message
  );
}

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["pacbweb.vim.enabled", true],
      ["ui.prefersReducedMotion", 1],
    ],
  });
});

add_task(async function test_scroll() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    browser.focus();
    await press(browser, "j", "j");
    await waitForScroll(browser, (x, y) => y == 120, "j scrolls down");
    await press(browser, "k", "l");
    await waitForScroll(browser, (x, y) => y == 60 && x == 60, "k and l");
    await press(browser, "h", "d");
    await waitForScroll(browser, (x, y) => !x && y > 160, "h and d");
    await press(browser, "G");
    await waitForScroll(browser, (x, y) => y > 3000, "G goes to the end");
    await press(browser, "g", "g");
    await waitForScroll(browser, (x, y) => !y, "gg goes to the start");
    await SpecialPowers.spawn(browser, [], () => {
      Assert.deepEqual(
        Array.from(content.wrappedJSObject.seen),
        [],
        "The page does not see these keys"
      );
    });
  });
});

add_task(async function test_text_fields() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    await SpecialPowers.spawn(browser, [], () =>
      content.document.getElementById("field").focus()
    );
    await press(browser, "j", "x", "f");
    await SpecialPowers.spawn(browser, [], () =>
      is(content.document.getElementById("field").value, "jxf", "Typed")
    );
    Assert.deepEqual(await scrollPosition(browser), [0, 0], "Not scrolled");
  });
});

add_task(async function test_hints() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    browser.focus();
    await press(browser, "f", "s");
    await TestUtils.waitForCondition(
      () => browser.currentURI.ref == "one",
      "The first letter opens the first link"
    );
    await press(browser, "f", "a");
    await SpecialPowers.spawn(browser, [], () =>
      ContentTaskUtils.waitForCondition(
        () => content.document.getElementById("two").textContent == "clicked",
        "The second one presses the button"
      )
    );
    await press(browser, "f", "d");
    await SpecialPowers.spawn(browser, [], () => {
      is(content.document.activeElement.id, "field", "The third is the field");
      content.document.activeElement.blur();
    });
    let [, start] = await scrollPosition(browser);
    await press(browser, "f", "KEY_Escape", "j");
    await waitForScroll(
      browser,
      (x, y) => y == start + 60,
      "Escape hides the letters"
    );
  });
});

add_task(async function test_tabs() {
  let first = await BrowserTestUtils.openNewForegroundTab(gBrowser, PAGE);
  let second = await BrowserTestUtils.openNewForegroundTab(gBrowser, PAGE);
  second.linkedBrowser.focus();
  await press(second.linkedBrowser, "g", "T");
  await TestUtils.waitForCondition(
    () => gBrowser.selectedTab == first,
    "gT goes to the previous tab"
  );
  first.linkedBrowser.focus();
  await press(first.linkedBrowser, "g", "t");
  await TestUtils.waitForCondition(
    () => gBrowser.selectedTab == second,
    "gt goes to the next one"
  );
  let closed = BrowserTestUtils.waitForTabClosing(second);
  await press(second.linkedBrowser, "x");
  await closed;
  await TestUtils.waitForCondition(
    () => gBrowser.selectedTab == first,
    "The other tab is selected"
  );
  first.linkedBrowser.focus();
  let opened = BrowserTestUtils.waitForEvent(gBrowser.tabContainer, "TabOpen");
  await press(first.linkedBrowser, "X");
  let { target } = await opened;
  ok(target, "X opens it again");
  await BrowserTestUtils.switchTab(gBrowser, first);
  first.linkedBrowser.focus();
  await press(first.linkedBrowser, "/");
  await TestUtils.waitForCondition(
    () => gBrowser.getCachedFindBar(first)?.hidden === false,
    "/ opens the find bar"
  );
  BrowserTestUtils.removeTab(target);
  BrowserTestUtils.removeTab(first);
});

add_task(async function test_site_switch() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let principal = browser.contentPrincipal;
    VimMode.toggleFor(principal);
    ok(!VimMode.isOnFor(principal), "Turned off for the site");
    let loaded = BrowserTestUtils.browserLoaded(browser);
    browser.reload();
    await loaded;
    browser.focus();
    await press(browser, "j");
    await SpecialPowers.spawn(browser, [], () =>
      ok(
        Array.from(content.wrappedJSObject.seen).includes("j"),
        "The page gets the keys"
      )
    );
    Assert.deepEqual(await scrollPosition(browser), [0, 0], "Not scrolled");
    VimMode.toggleFor(principal);
    ok(VimMode.isOnFor(principal), "And on again");
  });
});
