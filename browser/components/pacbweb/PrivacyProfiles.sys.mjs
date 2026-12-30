/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_PROFILE = "pacbweb.privacy.profile";
const PREF_APPLIED = "pacbweb.privacy.appliedProfile";

const SHUTDOWN = "privacy.clearOnShutdown_v2.";

const BALANCED = {
  "browser.contentblocking.category": "strict",
  "privacy.resistFingerprinting": false,
  "privacy.resistFingerprinting.letterboxing": false,
  "webgl.require-permission": false,
  "media.eme.enabled": true,
  "privacy.sanitize.sanitizeOnShutdown": false,
  [SHUTDOWN + "cookiesAndStorage"]: true,
  [SHUTDOWN + "browsingHistoryAndDownloads"]: false,
  [SHUTDOWN + "formdata"]: false,
  [SHUTDOWN + "cache"]: false,
  [SHUTDOWN + "siteSettings"]: false,
};

const PROFILES = {
  balanced: BALANCED,
  strict: {
    ...BALANCED,
    "privacy.resistFingerprinting": true,
    "privacy.sanitize.sanitizeOnShutdown": true,
  },
  maximum: {
    ...BALANCED,
    "privacy.resistFingerprinting": true,
    "privacy.resistFingerprinting.letterboxing": true,
    "webgl.require-permission": true,
    "media.eme.enabled": false,
    "privacy.sanitize.sanitizeOnShutdown": true,
    [SHUTDOWN + "browsingHistoryAndDownloads"]: true,
    [SHUTDOWN + "formdata"]: true,
    [SHUTDOWN + "cache"]: true,
  },
};

function readPref(name) {
  switch (Services.prefs.getPrefType(name)) {
    case Services.prefs.PREF_BOOL:
      return Services.prefs.getBoolPref(name);
    case Services.prefs.PREF_STRING:
      return Services.prefs.getStringPref(name);
  }
  return undefined;
}

/**
 * The three privacy profiles. A profile is a set of ordinary prefs, so every
 * value stays visible and editable in the settings after it is applied.
 */
export const PrivacyProfiles = {
  names: Object.keys(PROFILES),
  prefs: [PREF_PROFILE, ...Object.keys(BALANCED)],

  /** The selected profile. Unknown values fall back to "balanced". */
  get current() {
    let name = Services.prefs.getStringPref(PREF_PROFILE, "balanced");
    return Object.hasOwn(PROFILES, name) ? name : "balanced";
  },

  /** Whether the user changed one of the selected profile's values. */
  get isCustomized() {
    return Object.entries(PROFILES[this.current]).some(
      ([pref, value]) => readPref(pref) !== value
    );
  },

  /**
   * Applies the selected profile on the first start, or when the selection was
   * changed outside the settings. Later edits by the user are left alone.
   */
  init() {
    if (Services.prefs.getStringPref(PREF_APPLIED, "") != this.current) {
      this.apply(this.current);
    }
  },

  /**
   * @param {"balanced"|"strict"|"maximum"} name
   */
  apply(name) {
    if (!Object.hasOwn(PROFILES, name)) {
      throw new Error(`Unknown privacy profile: ${name}`);
    }
    // The old shutdown prefs would otherwise be migrated over these values.
    Services.prefs.setBoolPref(
      "privacy.sanitize.clearOnShutdown.hasMigratedToNewPrefs3",
      true
    );
    for (let [pref, value] of Object.entries(PROFILES[name])) {
      if (Services.prefs.prefIsLocked(pref)) {
        continue;
      }
      if (typeof value == "boolean") {
        Services.prefs.setBoolPref(pref, value);
      } else {
        // The user value has to exist: ContentBlockingPrefs ignores defaults.
        Services.prefs.setStringPref(pref, value);
      }
    }
    Services.prefs.setStringPref(PREF_PROFILE, name);
    Services.prefs.setStringPref(PREF_APPLIED, name);
  },
};
