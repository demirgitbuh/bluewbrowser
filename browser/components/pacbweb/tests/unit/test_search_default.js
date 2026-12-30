/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { SearchEngineSelector } = ChromeUtils.importESModule(
  "moz-src:///toolkit/components/search/SearchEngineSelector.sys.mjs"
);
const { AppProvidedConfigEngine } = ChromeUtils.importESModule(
  "moz-src:///toolkit/components/search/ConfigSearchEngine.sys.mjs"
);

add_setup(() => {
  do_get_profile();
  Services.prefs.setStringPref("browser.search.appDefaultEngine", "ddg");
  registerCleanupFunction(() =>
    Services.prefs.clearUserPref("browser.search.appDefaultEngine")
  );
});

add_task(async function test_default_and_partner_codes() {
  let selector = new SearchEngineSelector(() => {});
  for (let [locale, region] of [
    ["en-US", "US"],
    ["tr", "TR"],
    ["de", "DE"],
    ["ru", "RU"],
    ["zh-CN", "CN"],
  ]) {
    let config = await selector.fetchEngineConfiguration({ locale, region });
    equal(config.appDefaultEngineId, "ddg", `Default for ${locale}-${region}`);
    for (let definition of config.engines) {
      let engine = new AppProvidedConfigEngine({ config: definition });
      let url = engine.getSubmission("test").uri.spec;
      ok(
        !/partner|moz|firefox|[?&](t|client|pc|clid|tag|form|channel)=/i.test(
          url
        ),
        url
      );
    }
  }
});
