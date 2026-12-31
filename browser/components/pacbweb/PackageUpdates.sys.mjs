/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

const PREF_ENABLED = "pacbweb.update.check";
const TIMER = "pacbweb-package-update-timer";
const INTERVAL_SECONDS = 24 * 60 * 60;
const NOTIFICATION = "pacbweb-package-update";
const KEY_URL = "chrome://browser/content/pacbweb/update-key.txt";
const WRITE_SIZE = 4 * 1024 * 1024;
const ALGORITHM = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-384" };

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  BrowserWindowTracker: "resource:///modules/BrowserWindowTracker.sys.mjs",
  FirstRun: "moz-src:///browser/components/pacbweb/FirstRun.sys.mjs",
});

XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "TimerManager",
  "@mozilla.org/updates/timer-manager;1",
  Ci.nsIUpdateTimerManager
);

/**
 * Updates for the packages that Firefox's updater cannot change. The release
 * page holds packages.json, which lists the newest packages, and its signature.
 *
 * An AppImage is replaced by the new one, which runs at the next start. The
 * other packages belong to a package manager, so only a notice is shown.
 */
export const PackageUpdates = {
  KEY_URL,
  BASE_URL: "https://github.com/demirgitbuh/pacbweb/releases/latest/download/",

  /** "appimage", "deb", "flatpak" or "" when Firefox's updater is used. */
  async getPackageType() {
    let path = PathUtils.join(
      Services.dirsvc.get("GreD", Ci.nsIFile).path,
      "is-packaged-app"
    );
    try {
      return (await IOUtils.readUTF8(path)).trim();
    } catch {
      return "";
    }
  },

  async init() {
    if (
      !(await this.getPackageType()) ||
      !Services.policies.isAllowed("appUpdate")
    ) {
      return;
    }
    lazy.TimerManager.registerTimer(
      TIMER,
      () => this.check().catch(console.error),
      INTERVAL_SECONDS
    );
  },

  async check() {
    if (
      !Services.prefs.getBoolPref(PREF_ENABLED, true) ||
      lazy.FirstRun.isPending ||
      this._installed
    ) {
      return;
    }
    let release = await this.fetchRelease();
    if (!this.isNewer(release)) {
      return;
    }
    let appImage = Services.env.get("APPIMAGE");
    if ((await this.getPackageType()) == "appimage" && appImage) {
      try {
        await this.install(release.appimage, appImage);
        this._installed = true;
        await this.notify("pacbweb-update-installed", release.version);
        return;
      } catch (e) {
        console.error(e);
      }
    }
    await this.notify("pacbweb-update-available", release.version, true);
  },

  /** Returns the release list, or throws if its signature is not ours. */
  async fetchRelease() {
    let [list, signature] = await Promise.all(
      ["packages.json", "packages.json.sig"].map(async name => {
        let response = await this._fetch(this.BASE_URL + name);
        return new Uint8Array(await response.arrayBuffer());
      })
    );
    if (!(await this.verify(list, signature))) {
      throw new Error("The signature of the release list is wrong");
    }
    return JSON.parse(new TextDecoder().decode(list));
  },

  async verify(data, signature) {
    let key = await (await fetch(this.KEY_URL)).text();
    let publicKey = await crypto.subtle.importKey(
      "spki",
      Uint8Array.fromBase64(key.trim()),
      ALGORITHM,
      false,
      ["verify"]
    );
    return crypto.subtle.verify(ALGORITHM, publicKey, signature, data);
  },

  isNewer({ buildID }) {
    return /^\d{14}$/.test(buildID) && buildID > Services.appinfo.appBuildID;
  },

  /**
   * Downloads a package next to `target`, checks it and replaces `target`.
   *
   * @param {object} details The url, size and sha256 of the package.
   * @param {string} target
   */
  async install(details, target) {
    let { url, size, sha256 } = details;
    let partial = `${target}.part`;
    let hash = Cc["@mozilla.org/security/hash;1"].createInstance(
      Ci.nsICryptoHash
    );
    hash.init(Ci.nsICryptoHash.SHA256);
    try {
      let response = await this._fetch(url);
      let received = 0;
      let waiting = [];
      let waitingSize = 0;
      let write = async () => {
        let chunk = new Uint8Array(await new Blob(waiting).arrayBuffer());
        waiting = [];
        waitingSize = 0;
        hash.update(chunk, chunk.length);
        await IOUtils.write(partial, chunk, { mode: "append" });
      };
      await IOUtils.write(partial, new Uint8Array());
      for await (let chunk of response.body) {
        received += chunk.length;
        if (received > size) {
          throw new Error("The package is larger than announced");
        }
        waiting.push(chunk);
        waitingSize += chunk.length;
        if (waitingSize >= WRITE_SIZE) {
          await write();
        }
      }
      await write();
      let digest = Uint8Array.fromBase64(hash.finish(true)).toHex();
      if (received != size || digest != sha256) {
        throw new Error("The package does not match the release list");
      }
      await IOUtils.setPermissions(partial, 0o755, false);
      await IOUtils.move(partial, target);
    } catch (e) {
      await IOUtils.remove(partial, { ignoreAbsent: true });
      throw e;
    }
  },

  async notify(l10nId, version, openPage = false) {
    let win = lazy.BrowserWindowTracker.getTopWindow();
    if (!win || win.gNotificationBox.getNotificationWithValue(NOTIFICATION)) {
      return;
    }
    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");
    let buttons = [];
    if (openPage) {
      buttons.push({
        "l10n-id": "pacbweb-update-open",
        primary: true,
        callback: () => {
          win.openTrustedLinkIn(
            Services.urlFormatter.formatURLPref("app.update.url.manual"),
            "tab"
          );
        },
      });
    }
    await win.gNotificationBox.appendNotification(
      NOTIFICATION,
      {
        label: { "l10n-id": l10nId, "l10n-args": { version } },
        priority: win.gNotificationBox.PRIORITY_INFO_HIGH,
      },
      buttons
    );
  },

  async _fetch(url) {
    let response = await fetch(url, {
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) {
      throw new Error(`${url}: ${response.status}`);
    }
    return response;
  },
};
