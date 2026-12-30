/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_DONE = "pacbweb.ublock.privateBrowsing";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ExtensionPermissions: "resource://gre/modules/ExtensionPermissions.sys.mjs",
});

export const UBLOCK_ID = "uBlock0@raymondhill.net";

/** Lets the bundled uBlock Origin work in private windows, once per profile. */
export const UBlock = {
  async init() {
    if (
      Services.prefs.getBoolPref(PREF_DONE, false) ||
      !Services.prefs.getBoolPref("extensions.installDistroAddons", true)
    ) {
      return;
    }
    Services.prefs.setBoolPref(PREF_DONE, true);
    await lazy.ExtensionPermissions.add(UBLOCK_ID, {
      permissions: ["internal:privateBrowsingAllowed"],
      origins: [],
    });
  },
};
