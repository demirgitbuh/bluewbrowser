/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { DNS_PROVIDERS, FirstRun } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/FirstRun.sys.mjs"
);

add_task(async function test_providers() {
  registerCleanupFunction(() => {
    FirstRun.dnsProvider = "system";
    Services.prefs.clearUserPref("network.trr.mode");
  });
  FirstRun.dnsProvider = "mullvad";

  await BrowserTestUtils.withNewTab(
    "about:preferences#dnsOverHttps",
    async browser => {
      let doc = browser.contentDocument;
      let select = await TestUtils.waitForCondition(
        () => doc.getElementById("dohProviderSelect"),
        "The list of providers is shown"
      );
      await TestUtils.waitForCondition(
        () => select.value == DNS_PROVIDERS.mullvad,
        "The choice of the setup is selected"
      );
      Assert.deepEqual(
        [...select.querySelectorAll("moz-option")].map(({ value }) => value),
        [DNS_PROVIDERS.quad9, DNS_PROVIDERS.mullvad, "custom"],
        "The same providers as in the setup"
      );
      ok(!doc.getElementById("dohRadioDefault"), "No rollout to choose");

      doc.getElementById("dohRadioOff").click();
      await TestUtils.waitForCondition(
        () => FirstRun.dnsProvider == "system",
        "Turned off"
      );
      is(
        Services.prefs.getIntPref("network.trr.mode"),
        Ci.nsIDNSService.MODE_TRROFF,
        "Off by choice"
      );
    }
  );
});
