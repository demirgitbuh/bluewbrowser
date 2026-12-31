/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const ACTOR = "PacBWebFormCheck";
// What is sold as 4 GB, with some room for how it is counted.
const LOW_MEMORY = 4.5 * 1024 ** 3;
const TIMEOUT = 2000;

// The defaults on computers with little memory.
const SMALL_PREFS = {
  "dom.ipc.processCount": 3,
  "dom.ipc.processCount.webIsolated": 1,
  "dom.ipc.processPrelaunch.fission.number": 1,
  "browser.sessionhistory.max_total_viewers": 2,
  "browser.cache.memory.capacity": 16384,
  "browser.tabs.min_inactive_duration_before_unload": 180000,
};

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  Downloads: "resource://gre/modules/Downloads.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

/**
 * Fewer processes and smaller caches on computers with little memory, and what
 * keeps TabUnloader.sys.mjs from unloading a tab.
 */
export const LowMemory = {
  init() {
    ChromeUtils.registerWindowActor(ACTOR, {
      child: {
        esModuleURI:
          "moz-src:///browser/components/pacbweb/actors/PacBWebFormCheckChild.sys.mjs",
      },
      allFrames: true,
      messageManagerGroups: ["browsers"],
      safeForUntrustedWebProcess: true,
    });
    if (this.isLow(Services.sysinfo)) {
      this.useSmallPrefs();
    }
  },

  isLow(sysinfo) {
    try {
      return sysinfo.getProperty("memsize") <= LOW_MEMORY;
    } catch {
      return false;
    }
  },

  /** Set on the default branch, so that a choice in about:config wins. */
  useSmallPrefs() {
    let branch = Services.prefs.getDefaultBranch("");
    for (let [name, value] of Object.entries(SMALL_PREFS)) {
      branch.setIntPref(name, value);
    }
  },

  /**
   * Whether the user would lose something when a tab is unloaded. Tabs with
   * sound or a call and private tabs are already kept by TabUnloader.
   *
   * @param {MozTabbrowserTab} tab
   * @returns {Promise<boolean>}
   */
  async isProtected(tab) {
    return (
      tab.pinned ||
      !!tab.splitview?.hasActiveTab ||
      (await this._isDownloading(tab)) ||
      this._hasInput(tab)
    );
  },

  async _isDownloading(tab) {
    let list = await lazy.Downloads.getList(lazy.Downloads.ALL);
    return (await list.getAll()).some(
      ({ stopped, source }) =>
        !stopped &&
        source.browsingContextId &&
        BrowsingContext.get(source.browsingContextId)?.top.embedderElement ==
          tab.linkedBrowser
    );
  },

  async _hasInput(tab) {
    let contexts =
      tab.linkedBrowser.browsingContext?.getAllBrowsingContextsInSubtree() ??
      [];
    let answers = contexts.map(async context => {
      let actor;
      try {
        actor = context.currentWindowGlobal.getActor(ACTOR);
      } catch {
        // A page without web content, such as about:blank.
        return false;
      }
      return actor.sendQuery("HasInput").catch(() => false);
    });
    // A page that does not answer is busy, and may have something to lose.
    let timeout = new Promise(resolve =>
      lazy.setTimeout(resolve, TIMEOUT, [true])
    );
    return (await Promise.race([Promise.all(answers), timeout])).some(
      answer => answer === true
    );
  },
};
