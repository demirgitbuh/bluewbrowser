/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { NewTab } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/NewTab.sys.mjs"
);

async function openNewTab(url = "about:newtab") {
  let tab = await BrowserTestUtils.openNewForegroundTab({
    gBrowser,
    opening: url,
    waitForLoad: false,
  });
  await TestUtils.waitForCondition(
    () => tab.linkedBrowser.currentURI.spec == url,
    "The address is loaded"
  );
  await SpecialPowers.spawn(tab.linkedBrowser, [], () =>
    ContentTaskUtils.waitForCondition(
      () => content.document.body && !content.document.body.hidden,
      "The page is ready"
    )
  );
  return tab;
}

add_setup(() => {
  registerCleanupFunction(() => {
    for (let pref of Services.prefs.getChildList("pacbweb.newtab.")) {
      Services.prefs.clearUserPref(pref);
    }
  });
});

add_task(async function test_pieces() {
  let requests = [];
  let observer = channel => {
    channel.QueryInterface(Ci.nsIHttpChannel);
    requests.push(channel.URI.spec);
  };
  Services.obs.addObserver(observer, "http-on-modify-request");

  for (let url of ["about:newtab", "about:home"]) {
    let tab = await openNewTab(url);
    is(tab.linkedBrowser.remoteType, "privilegedabout", "Its own process");
    await SpecialPowers.spawn(tab.linkedBrowser, [], async () => {
      let doc = content.document;
      for (let id of ["clock", "search", "shortcuts", "trackers"]) {
        ok(!doc.getElementById(id).hidden, `${id} is shown`);
      }
      ok(/\d/.test(doc.getElementById("time").textContent), "The time");
      doc.querySelector("[data-piece=clock]").click();
      await ContentTaskUtils.waitForCondition(
        () => doc.getElementById("clock").hidden,
        "A piece can be turned off"
      );
    });
    ok(!NewTab.isShown("clock"), "The choice is saved");
    NewTab.show("clock", true);
    await SpecialPowers.spawn(tab.linkedBrowser, [], () =>
      ContentTaskUtils.waitForCondition(
        () => !content.document.getElementById("clock").hidden,
        "Open pages follow the settings"
      )
    );
    BrowserTestUtils.removeTab(tab);
  }

  Services.obs.removeObserver(observer, "http-on-modify-request");
  Assert.deepEqual(requests, [], "No network requests");
});

add_task(async function test_shortcuts() {
  let tab = await openNewTab();
  await SpecialPowers.spawn(tab.linkedBrowser, [], async () => {
    let doc = content.document;
    let items = () => doc.querySelectorAll("#shortcuts a");
    let fill = (name, address) => {
      doc.getElementById("editor-name").value = name;
      doc.getElementById("editor-address").value = address;
      doc.querySelector("#editor [type=submit]").click();
    };
    doc.getElementById("add").click();
    fill("Bad", "javascript:alert(1)");
    ok(doc.getElementById("editor").open, "A bad address is not accepted");
    ok(!doc.getElementById("editor-error").hidden, "And it says so");
    fill("<b>One</b>", "example.com");
    await ContentTaskUtils.waitForCondition(() => items().length == 1, "Added");
    is(items()[0].href, "https://example.com/", "The address");
    is(items()[0].textContent, "<b>One</b>", "The name is text");

    doc.getElementById("add").click();
    fill("Two", "https://example.org/");
    await ContentTaskUtils.waitForCondition(() => items().length == 2, "Two");
    items()[1].dispatchEvent(
      new content.KeyboardEvent("keydown", {
        key: "ArrowLeft",
        altKey: true,
        shiftKey: true,
        bubbles: true,
      })
    );
    await ContentTaskUtils.waitForCondition(
      () => items()[0].textContent == "Two",
      "The keyboard moves shortcuts"
    );
    doc.querySelector("#shortcuts .edit").click();
    doc.getElementById("editor-remove").click();
    await ContentTaskUtils.waitForCondition(() => items().length == 1, "Gone");
  });
  Assert.deepEqual(NewTab.shortcuts, [
    { title: "<b>One</b>", url: "https://example.com/" },
  ]);
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_wallpaper_and_search() {
  let tab = await openNewTab();
  await SpecialPowers.spawn(tab.linkedBrowser, [], async () => {
    let doc = content.document;
    doc.querySelector("[name=wallpaper][value=ridge]").click();
    await ContentTaskUtils.waitForCondition(
      () =>
        content
          .getComputedStyle(doc.body)
          .backgroundImage.includes("wallpapers/ridge.svg"),
      "The wallpaper is shown"
    );
    let search = doc.querySelector("content-search-handoff-ui");
    await ContentTaskUtils.waitForCondition(
      () => search.shadowRoot?.querySelector("button"),
      "The search box"
    );
    search.shadowRoot.querySelector("button").click();
  });
  await TestUtils.waitForCondition(
    () => gURLBar.focused,
    "Searching happens in the address bar"
  );
  gURLBar.blur();
  BrowserTestUtils.removeTab(tab);
});

add_task(async function test_settings() {
  await BrowserTestUtils.withNewTab("about:preferences#home", async browser => {
    let input = await TestUtils.waitForCondition(
      () => browser.contentDocument.getElementById("pacbwebNewTab-trackers"),
      "The settings are listed"
    );
    ok(input.checked, "On by default");
    input.click();
    await TestUtils.waitForCondition(
      () => !NewTab.isShown("trackers"),
      "And can be turned off"
    );
  });
});
