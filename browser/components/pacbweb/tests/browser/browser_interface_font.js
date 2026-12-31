/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

requestLongerTimeout(3);

const PAGES = [
  "about:preferences#general",
  "about:preferences#home",
  "about:preferences#search",
  "about:preferences#privacy",
  "about:preferences#tabsBrowsing",
  "about:preferences#appearance",
  "about:preferences#permissionsData",
  "about:addons",
  "about:support",
  "about:config",
  "about:logins",
  "about:profiles",
  "about:processes",
  "about:newtab",
];

/** Runs in the page. */
function findOtherFonts() {
  let win = this.content ?? window;
  let found = new Set();
  let visit = root => {
    for (let element of root.querySelectorAll("*")) {
      if (element.openOrClosedShadowRoot) {
        visit(element.openOrClosedShadowRoot);
      }
      let hasText = [...element.childNodes].some(
        node => node.nodeType == 3 && node.data.trim()
      );
      if (
        (!hasText && !["input", "textarea"].includes(element.localName)) ||
        ["script", "style", "title"].includes(element.localName) ||
        element.type == "color" ||
        !element.checkVisibility()
      ) {
        continue;
      }
      let family = win.getComputedStyle(element).fontFamily;
      if (!/^"?JetBrains Mono/.test(family)) {
        let host = root.host ? `${root.host.localName} ` : "";
        found.add(
          `${host}${element.localName}#${element.id}.${element.className}: ${family}`
        );
      }
    }
  };
  visit(win.document);
  return [...found];
}

add_task(async function test_window() {
  Assert.deepEqual(findOtherFonts.call({}), [], "The browser window");
});

add_task(async function test_pages() {
  for (let url of PAGES) {
    await BrowserTestUtils.withNewTab(
      { gBrowser, url, waitForLoad: url != "about:newtab" },
      async browser => {
        await SpecialPowers.spawn(browser, [], () =>
          ContentTaskUtils.waitForCondition(
            () => content.document.readyState == "complete",
            "Loaded"
          )
        );
        // The pages fill themselves in after they load.
        // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
        await new Promise(resolve => setTimeout(resolve, 1000));
        let found = await SpecialPowers.spawn(browser, [], findOtherFonts);
        Assert.deepEqual(found, [], url);
      }
    );
  }
});
