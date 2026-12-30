/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { ContentBlockingAllowList } = ChromeUtils.importESModule(
  "moz-src:///toolkit/components/antitracking/ContentBlockingAllowList.sys.mjs"
);

const PAGE = "https://example.com/";
const EXEMPT = "privacy.resistFingerprinting.exemptedDomains";

async function clickPanelButton(win, browser) {
  let button = win.document.getElementById("pacbweb-site-repair-button");
  ok(BrowserTestUtils.isVisible(button), "The button is visible on a site");
  EventUtils.synthesizeMouseAtCenter(button, {}, win);
  let panel = await TestUtils.waitForCondition(() =>
    win.document.getElementById("pacbweb-site-repair-panel")
  );
  await BrowserTestUtils.waitForPopupEvent(panel, "shown");
  let items = [...panel.querySelectorAll("li")].map(li => li.dataset.l10nId);
  let loaded = BrowserTestUtils.browserLoaded(browser);
  let hidden = BrowserTestUtils.waitForPopupEvent(panel, "hidden");
  panel.querySelector("moz-button").click();
  await Promise.all([loaded, hidden]);
  return items;
}

function contentTimeZone(browser) {
  return SpecialPowers.spawn(browser, [], () =>
    content.eval("new Date(2026, 0, 1).getTimezoneOffset()")
  );
}

async function check(win) {
  let tab = await BrowserTestUtils.openNewForegroundTab(win.gBrowser, PAGE);
  let browser = tab.linkedBrowser;
  let button = win.document.getElementById("pacbweb-site-repair-button");
  let all = [
    "pacbweb-site-repair-tracking",
    "pacbweb-site-repair-fingerprinting",
    "pacbweb-site-repair-webgl",
  ];
  is(await contentTimeZone(browser), 0, "The page sees a generic time zone");

  Assert.deepEqual(await clickPanelButton(win, browser), all);
  ok(ContentBlockingAllowList.includes(browser), "Trackers are not blocked");
  is(Services.prefs.getStringPref(EXEMPT), "example.com");
  ok(!Services.prefs.prefHasUserValue(EXEMPT), "Nothing is saved to disk");
  is(
    Services.perms.testPermissionFromPrincipal(
      browser.contentPrincipal,
      "webgl"
    ),
    Services.perms.ALLOW_ACTION,
    "WebGL is allowed"
  );
  ok(button.hasAttribute("relaxed"), "The button shows the change");
  is(
    await contentTimeZone(browser),
    new Date(2026, 0, 1).getTimezoneOffset(),
    "The page sees the real time zone"
  );

  Assert.deepEqual(await clickPanelButton(win, browser), all);
  ok(!ContentBlockingAllowList.includes(browser), "Trackers are blocked");
  is(Services.prefs.getStringPref(EXEMPT), "", "No site is exempt");
  is(
    Services.perms.testPermissionFromPrincipal(
      browser.contentPrincipal,
      "webgl"
    ),
    Services.perms.UNKNOWN_ACTION,
    "WebGL needs permission again"
  );
  ok(!button.hasAttribute("relaxed"), "The button is back to normal");
  is(await contentTimeZone(browser), 0, "The time zone is generic again");
  BrowserTestUtils.removeTab(tab);
}

add_setup(async function () {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["privacy.resistFingerprinting", true],
      ["webgl.require-permission", true],
    ],
  });
});

add_task(async function test_normal_window() {
  await check(window);
  ok(
    BrowserTestUtils.isHidden(
      document.getElementById("pacbweb-site-repair-button")
    ),
    "The button is hidden on a page that is not a site"
  );
});

add_task(async function test_private_window() {
  let win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  await check(win);
  await BrowserTestUtils.closeWindow(win);
});
