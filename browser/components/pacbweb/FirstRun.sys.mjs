/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_DONE = "pacbweb.firstrun.done";
const WIZARD_URL = "chrome://browser/content/pacbweb/firstrun.xhtml";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
});

/** Encrypted DNS choices offered by the wizard. "" keeps the system's DNS. */
export const DNS_PROVIDERS = {
  quad9: "https://dns.quad9.net/dns-query",
  mullvad: "https://dns.mullvad.net/dns-query",
  system: "",
};

const DNS_ONLY = Ci.nsIDNSService.MODE_TRRONLY;
const DNS_OFF = Ci.nsIDNSService.MODE_TRROFF;

/**
 * Shows the setup wizard on a new profile and keeps the browser offline until
 * it is finished or skipped, so that nothing is contacted before the user has
 * chosen a privacy profile and a DNS provider.
 */
export const FirstRun = {
  get isPending() {
    return !Services.prefs.getBoolPref(PREF_DONE, false);
  },

  /** Runs before the first window opens. */
  init() {
    if (!this.isPending) {
      this._allowAddonLookups();
      return;
    }
    this._manageOfflineStatus = Services.io.manageOfflineStatus;
    Services.io.manageOfflineStatus = false;
    Services.io.offline = true;
  },

  _allowAddonLookups() {
    Services.prefs
      .getDefaultBranch("")
      .setBoolPref("extensions.getAddons.cache.enabled", true);
  },

  async showWizard() {
    if (!this.isPending) {
      return;
    }
    let win = lazy.BrowserWindowTracker.getTopWindow();
    if (!win) {
      return;
    }
    let result = {};
    try {
      result = await win.gDialogBox.open(WIZARD_URL, result);
    } finally {
      this.finish();
    }
    if (result.openImport) {
      win.MigrationUtils.showMigrationWizard(win, {});
    }
  },

  finish() {
    Services.prefs.setBoolPref(PREF_DONE, true);
    this._allowAddonLookups();
    Services.io.offline = false;
    Services.io.manageOfflineStatus = this._manageOfflineStatus ?? true;
    for (let win of lazy.BrowserWindowTracker.orderedWindows) {
      for (let browser of win.gBrowser.browsers) {
        if (
          browser.documentURI?.spec.startsWith("about:neterror?e=netOffline")
        ) {
          browser.reload();
        }
      }
    }
  },

  get dnsProvider() {
    if (Services.prefs.getIntPref("network.trr.mode") != DNS_ONLY) {
      return "system";
    }
    let uri = Services.prefs.getStringPref("network.trr.uri");
    return (
      Object.keys(DNS_PROVIDERS).find(name => DNS_PROVIDERS[name] == uri) ??
      "system"
    );
  },

  set dnsProvider(name) {
    let uri = DNS_PROVIDERS[name];
    if (uri) {
      // TRR-only: a failing resolver shows an error page instead of silently
      // sending the lookup to the network's own DNS server.
      Services.prefs.setStringPref("network.trr.uri", uri);
      Services.prefs.setIntPref("network.trr.mode", DNS_ONLY);
    } else {
      Services.prefs.clearUserPref("network.trr.uri");
      Services.prefs.setIntPref("network.trr.mode", DNS_OFF);
    }
  },
};
