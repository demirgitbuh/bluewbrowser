/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_MAX_ACTIVE = "pacbweb.downloads.maxActive";
const PREF_SPEED = "pacbweb.downloads.maxKilobytesPerSecond";
const PREF_RULES = "pacbweb.downloads.folderRules";
// Shorter breaks cost more than they smooth.
const MIN_BREAK_MS = 50;

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

/**
 * @typedef {object} FolderRule
 * @property {string[]} types File extensions without the dot, empty for all.
 * @property {string} site A host with its subdomains, empty for all.
 * @property {string} folder The full path of the folder.
 */

/**
 * A queue, a speed limit and folder rules for downloads. A download that waits
 * for its turn is a paused one with the pacbwebWaiting property.
 */
export const DownloadControl = {
  _list: null,
  _isChecking: false,
  _mustCheckAgain: false,
  /** @type {Map<Download, {bytes: number, request: ?nsIRequest, timer: number}>} */
  _transfers: new Map(),
  /** When the bytes received so far would have arrived at the allowed speed. */
  _dueTime: 0,

  async init() {
    Services.prefs.addObserver(PREF_MAX_ACTIVE, () => this._check());
    this._list = await lazy.Downloads.getList(lazy.Downloads.ALL);
    await this._list.addView(this);
  },

  get maxActive() {
    return Math.max(Services.prefs.getIntPref(PREF_MAX_ACTIVE, 0), 0);
  },

  get bytesPerSecond() {
    return Math.max(Services.prefs.getIntPref(PREF_SPEED, 0), 0) * 1024;
  },

  onDownloadAdded(download) {
    this.onDownloadChanged(download);
  },

  onDownloadChanged(download) {
    if (download.stopped || download.canceled) {
      this._endTransfer(download);
    } else if (download.pacbwebWaiting && !this._isChecking) {
      // The user has resumed it.
      download.pacbwebWaiting = false;
    }
    this._check();
  },

  onDownloadRemoved(download) {
    this._endTransfer(download);
    this._check();
  },

  // Queue

  /**
   * Called before the user cancels a download.
   *
   * @param {Download} download
   */
  forget(download) {
    download.pacbwebWaiting = false;
  },

  _canWait({ source, saver }) {
    let request = saver.request;
    if (
      request instanceof Ci.nsIHttpChannel &&
      request.requestMethod != "GET"
    ) {
      return false;
    }
    return /^https?:/.test(source.url);
  },

  /**
   * Pauses the newest downloads over the limit, or starts those that wait.
   */
  async _check() {
    if (!this._list || this._isChecking) {
      this._mustCheckAgain = true;
      return;
    }
    this._isChecking = true;
    this._mustCheckAgain = false;
    try {
      let all = await this._list.getAll();
      let active = all.filter(item => !item.stopped && !item.canceled);
      let limit = this.maxActive || Infinity;
      if (active.length > limit) {
        let extra = active
          .slice(limit)
          .filter(item => this._canWait(item) && !item.succeeded);
        for (let download of extra) {
          download.pacbwebWaiting = true;
          await download.cancel();
        }
      } else {
        let waiting = all.filter(
          item => item.pacbwebWaiting && item.stopped && !item.succeeded
        );
        for (let download of waiting.slice(0, limit - active.length)) {
          download.pacbwebWaiting = false;
          download.start().catch(() => {});
        }
      }
    } finally {
      this._isChecking = false;
    }
    if (this._mustCheckAgain) {
      this._check();
    }
  },

  // Speed limit

  /**
   * Called for all data that a download receives. Stops reading from the
   * network for as long as the data came in too early.
   *
   * @param {Download} download
   * @param {number} bytes The size received so far.
   */
  onBytes(download, bytes) {
    let limit = this.bytesPerSecond;
    let transfer = this._transfers.get(download);
    if (!limit) {
      if (transfer) {
        this._endTransfer(download);
      }
      return;
    }
    if (!transfer) {
      transfer = { bytes, request: null, timer: 0 };
      this._transfers.set(download, transfer);
    }
    let received = Math.max(bytes - transfer.bytes, 0);
    transfer.bytes = bytes;
    let now = ChromeUtils.now();
    this._dueTime = Math.max(this._dueTime, now) + (received / limit) * 1000;
    let wait = this._dueTime - now;
    let request = download.saver.copySaver?.request ?? download.saver.request;
    if (wait < MIN_BREAK_MS || transfer.request || !request) {
      return;
    }
    try {
      request.suspend();
    } catch {
      // Not every kind of request can be suspended.
      return;
    }
    transfer.request = request;
    transfer.timer = lazy.setTimeout(() => this._resume(transfer), wait);
  },

  _resume(transfer) {
    lazy.clearTimeout(transfer.timer);
    let { request } = transfer;
    transfer.request = null;
    try {
      request?.resume();
    } catch {
      // It has ended.
    }
  },

  _endTransfer(download) {
    let transfer = this._transfers.get(download);
    if (transfer) {
      this._transfers.delete(download);
      this._resume(transfer);
    }
  },

  // Folder rules

  /** @returns {FolderRule[]} */
  get rules() {
    try {
      let rules = JSON.parse(Services.prefs.getStringPref(PREF_RULES, "[]"));
      return (Array.isArray(rules) ? rules : []).map(rule => this._clean(rule));
    } catch {
      return [];
    }
  },

  set rules(rules) {
    Services.prefs.setStringPref(
      PREF_RULES,
      JSON.stringify(rules.map(rule => this._clean(rule)))
    );
  },

  _clean(rule) {
    let site = String(rule?.site ?? "")
      .trim()
      .toLowerCase();
    return {
      types: this.parseTypes(rule?.types),
      site: URL.parse(site)?.host || site.replace(/^\*?\.|\/.*$/g, ""),
      folder: String(rule?.folder ?? ""),
    };
  },

  /**
   * @param {string|string[]} types For example "pdf, .epub".
   * @returns {string[]}
   */
  parseTypes(types) {
    return String(types ?? "")
      .toLowerCase()
      .split(/[\s,;]+/)
      .map(type => type.replace(/^\*?\./, ""))
      .filter(type => type);
  },

  /**
   * The folder that a rule gives for a file. The first match counts.
   *
   * @param {string} fileName
   * @param {?nsIURI} uri
   * @returns {Promise<?string>} null when there is no rule for it, or when its
   *   folder is gone.
   */
  async folderFor(fileName, uri) {
    let name = String(fileName ?? "").toLowerCase();
    let host = "";
    try {
      host = uri.host;
    } catch {
      // Addresses such as data: have no host.
    }
    let rule = this.rules.find(
      ({ types, site, folder }) =>
        folder &&
        (types.length || site) &&
        (!types.length || types.some(type => name.endsWith(`.${type}`))) &&
        (!site || host == site || host.endsWith(`.${site}`))
    );
    if (!rule) {
      return null;
    }
    try {
      let { type } = await IOUtils.stat(rule.folder);
      return type == "directory" ? rule.folder : null;
    } catch {
      return null;
    }
  },
};
