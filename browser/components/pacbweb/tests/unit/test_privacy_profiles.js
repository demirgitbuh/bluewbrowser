/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { PrivacyProfiles } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PrivacyProfiles.sys.mjs"
);
const { ContentBlockingPrefs } = ChromeUtils.importESModule(
  "moz-src:///browser/components/protections/ContentBlockingPrefs.sys.mjs"
);

const bool = name => Services.prefs.getBoolPref(name);

function reset() {
  Services.prefs.clearUserPref("pacbweb.privacy.profile");
  Services.prefs.clearUserPref("pacbweb.privacy.appliedProfile");
}

add_setup(() => {
  reset();
  registerCleanupFunction(() => ContentBlockingPrefs.uninit());
});

add_task(function test_first_start_applies_balanced() {
  PrivacyProfiles.init();
  // ContentBlockingPrefs starts after the profiles and applies the category.
  ContentBlockingPrefs.init();

  equal(PrivacyProfiles.current, "balanced");
  ok(!PrivacyProfiles.isCustomized, "Values match the profile");
  equal(
    Services.prefs.getStringPref("browser.contentblocking.category"),
    "strict"
  );
  ok(bool("privacy.trackingprotection.enabled"), "Trackers are blocked");
  ok(bool("privacy.fingerprintingProtection"), "FPP is on");
  equal(Services.prefs.getIntPref("network.cookie.cookieBehavior"), 5);
  ok(!bool("privacy.resistFingerprinting"));
  ok(!bool("privacy.sanitize.sanitizeOnShutdown"));
  ok(bool("media.eme.enabled"));
});

add_task(function test_strict() {
  PrivacyProfiles.apply("strict");
  ok(bool("privacy.resistFingerprinting"));
  ok(!bool("privacy.resistFingerprinting.letterboxing"));
  ok(!bool("webgl.require-permission"));
  ok(bool("media.eme.enabled"));
  ok(bool("privacy.sanitize.sanitizeOnShutdown"));
  ok(bool("privacy.clearOnShutdown_v2.cookiesAndStorage"));
  ok(!bool("privacy.clearOnShutdown_v2.browsingHistoryAndDownloads"));
  ok(!bool("privacy.clearOnShutdown_v2.cache"));
  equal(
    Services.prefs.getStringPref("browser.contentblocking.category"),
    "strict",
    "RFP does not turn the category into custom"
  );
});

add_task(function test_maximum() {
  PrivacyProfiles.apply("maximum");
  for (let pref of [
    "privacy.resistFingerprinting",
    "privacy.resistFingerprinting.letterboxing",
    "webgl.require-permission",
    "privacy.sanitize.sanitizeOnShutdown",
    "privacy.clearOnShutdown_v2.cookiesAndStorage",
    "privacy.clearOnShutdown_v2.browsingHistoryAndDownloads",
    "privacy.clearOnShutdown_v2.formdata",
    "privacy.clearOnShutdown_v2.cache",
  ]) {
    ok(bool(pref), pref);
  }
  ok(!bool("media.eme.enabled"));
});

add_task(function test_user_changes_survive_a_restart() {
  PrivacyProfiles.apply("maximum");
  Services.prefs.setBoolPref("media.eme.enabled", true);
  ok(PrivacyProfiles.isCustomized);
  PrivacyProfiles.init();
  ok(bool("media.eme.enabled"), "init() keeps the user's value");
});

add_task(function test_selection_changed_outside_settings() {
  PrivacyProfiles.apply("balanced");
  Services.prefs.setStringPref("pacbweb.privacy.profile", "strict");
  PrivacyProfiles.init();
  ok(bool("privacy.resistFingerprinting"));

  Services.prefs.setStringPref("pacbweb.privacy.profile", "bogus");
  equal(PrivacyProfiles.current, "balanced");
  Assert.throws(() => PrivacyProfiles.apply("bogus"), /Unknown privacy/);
});

add_task(function test_site_isolation_is_locked() {
  ok(Services.prefs.prefIsLocked("fission.autostart"));
  ok(Services.prefs.getDefaultBranch("").getBoolPref("fission.autostart"));
});
