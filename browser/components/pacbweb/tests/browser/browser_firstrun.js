/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { FirstRun, DNS_PROVIDERS } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/FirstRun.sys.mjs"
);

const WIZARD_URL = "chrome://browser/content/pacbweb/firstrun.xhtml";
const CHANGED_PREFS = [
  "network.trr.mode",
  "network.trr.uri",
  "pacbweb.firstrun.done",
  "pacbweb.privacy.appliedProfile",
  "pacbweb.privacy.profile",
  "pacbweb.theme.accent",
  "pacbweb.theme.mode",
  "sidebar.verticalTabs",
];

async function openWizard() {
  Services.prefs.setBoolPref("pacbweb.firstrun.done", false);
  FirstRun.init();
  ok(Services.io.offline, "The browser is offline until the wizard ends");
  let opened = BrowserTestUtils.promiseAlertDialogOpen(null, WIZARD_URL, {
    isSubDialog: true,
  });
  let closed = FirstRun.showWizard();
  let win = await opened;
  await win.document.l10n.ready;
  return { win, closed };
}

function choose(win, id, value) {
  win.document.querySelector(`#${id} [value="${value}"]`).click();
}

add_setup(() => {
  let saved = CHANGED_PREFS.filter(p => Services.prefs.prefHasUserValue(p)).map(
    p => [
      p,
      Services.prefs.getPrefType(p) == Services.prefs.PREF_BOOL
        ? Services.prefs.getBoolPref(p)
        : Services.prefs.getStringPref(p),
    ]
  );
  registerCleanupFunction(async () => {
    const { PrivacyProfiles } = ChromeUtils.importESModule(
      "moz-src:///browser/components/pacbweb/PrivacyProfiles.sys.mjs"
    );
    PrivacyProfiles.apply("balanced");
    for (let pref of CHANGED_PREFS) {
      Services.prefs.clearUserPref(pref);
    }
    for (let [pref, value] of saved) {
      if (typeof value == "boolean") {
        Services.prefs.setBoolPref(pref, value);
      } else {
        Services.prefs.setStringPref(pref, value);
      }
    }
  });
});

add_task(async function test_choices_are_applied() {
  let { win, closed } = await openWizard();
  let doc = win.document;
  let next = doc.getElementById("next");
  let visible = () =>
    [...doc.querySelectorAll("section:not([hidden])")].map(s => s.dataset.step);

  Assert.deepEqual(visible(), ["privacy"]);
  is(
    doc.getElementById("privacy").value,
    "balanced",
    "Balanced is preselected"
  );
  choose(win, "privacy", "strict");
  is(Services.prefs.getStringPref("pacbweb.privacy.profile"), "strict");

  next.click();
  Assert.deepEqual(visible(), ["dns"]);
  choose(win, "dns", "quad9");
  is(Services.prefs.getIntPref("network.trr.mode"), 3);
  is(Services.prefs.getStringPref("network.trr.uri"), DNS_PROVIDERS.quad9);

  next.click();
  Assert.deepEqual(visible(), ["layout"]);
  choose(win, "layout", "vertical");
  ok(Services.prefs.getBoolPref("sidebar.verticalTabs"));
  await TestUtils.waitForCondition(
    () => gBrowser.tabContainer.verticalMode,
    "The window behind shows vertical tabs"
  );
  choose(win, "layout", "horizontal");
  await TestUtils.waitForCondition(() => !gBrowser.tabContainer.verticalMode);

  next.click();
  Assert.deepEqual(visible(), ["theme"]);
  choose(win, "theme", "black");
  ok(Services.prefs.getBoolPref("pacbweb.theme.black"));
  is(Services.prefs.getIntPref("ui.systemUsesDarkTheme"), 1);

  next.click();
  Assert.deepEqual(visible(), ["import"]);
  ok(Services.io.offline, "Still offline on the last step");
  next.click();
  await closed;

  ok(!Services.io.offline, "Online after the wizard");
  ok(Services.prefs.getBoolPref("pacbweb.firstrun.done"));
});

add_task(async function test_skip() {
  let { win, closed } = await openWizard();
  win.document.getElementById("skip").click();
  await closed;
  ok(!Services.io.offline, "Online after skipping");
  ok(!FirstRun.isPending, "The wizard does not come back");
});
