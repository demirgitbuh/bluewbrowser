/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_SHOWN = "pacbweb.passwords.primaryPasswordSuggested";
const TOPIC = "passwordmgr-storage-changed";
const NOTIFICATION = "pacbweb-primary-password";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  LoginHelper: "resource://gre/modules/LoginHelper.sys.mjs",
});

/** Suggests a primary password once, after the first password is saved. */
export const PasswordHint = {
  init() {
    if (!Services.prefs.getBoolPref(PREF_SHOWN, false)) {
      Services.obs.addObserver(this, TOPIC);
    }
  },

  observe(subject, topic, data) {
    if (data != "addLogin") {
      return;
    }
    if (lazy.LoginHelper.isPrimaryPasswordSet()) {
      return;
    }
    let win = lazy.BrowserWindowTracker.getTopWindow({ private: false });
    if (!win) {
      return;
    }
    Services.obs.removeObserver(this, TOPIC);
    Services.prefs.setBoolPref(PREF_SHOWN, true);
    this.show(win).catch(console.error);
  },

  show(win) {
    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");
    let box = win.gNotificationBox;
    return box.appendNotification(
      NOTIFICATION,
      {
        label: { "l10n-id": "pacbweb-primary-password-message" },
        priority: box.PRIORITY_INFO_HIGH,
      },
      [
        {
          "l10n-id": "pacbweb-primary-password-button",
          primary: true,
          callback: () => {
            win.openDialog(
              "chrome://mozapps/content/preferences/changemp.xhtml",
              "",
              "centerscreen,chrome,modal,titlebar"
            );
          },
        },
      ]
    );
  },
};
