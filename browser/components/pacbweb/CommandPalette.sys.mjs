/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const MAX_HISTORY = 3000;
const MAX_BOOKMARKS = 5000;
const MAX_RESULTS = 40;
const WEIGHTS = {
  tab: 20,
  workspace: 15,
  command: 12,
  setting: 12,
  bookmark: 6,
  history: 0,
};

const SETTINGS = {
  paneSync: "pacbweb-settings-general",
  paneHome: "pane-home-startup-title2",
  paneSearch: "pane-search-title2",
  panePrivacy: "pane-privacy-title3",
  panePasswordsAutofill: "pane-passwords-autofill-title2",
  paneAppearance: "pane-appearance-title",
  paneDownloads: "pane-downloads-title2",
  paneTabsBrowsing: "pane-tabs-browsing-title2",
  paneAccessibility: "pane-accessibility-title",
  paneLanguages: "pane-languages-title2",
  panePermissionsData: "pane-permissions-data-title2",
  paneAbout: "pane-about-firefox-title",
};

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  Theme: "moz-src:///browser/components/pacbweb/Theme.sys.mjs",
  Workspaces: "moz-src:///browser/components/pacbweb/Workspaces.sys.mjs",
  WorkspacesUI: "moz-src:///browser/components/pacbweb/WorkspacesUI.sys.mjs",
});

ChromeUtils.defineLazyGetter(
  lazy,
  "l10n",
  () =>
    new Localization([
      "branding/brand.ftl",
      "browser/pacbweb.ftl",
      "browser/preferences/preferences.ftl",
    ])
);

/**
 * @typedef {object} PaletteItem
 * @property {string} type One of the keys of WEIGHTS.
 * @property {string} title Shown first. Untrusted for tabs and Places items.
 * @property {string} [detail] Shown second, such as an address.
 * @property {string} [icon] The address of an image.
 * @property {Function} run Carries the item out.
 */

/** Finds tabs, pages, settings, workspaces and commands. Works offline. */
export const CommandPalette = {
  addToWindow(win) {
    if (!win.toolbar.visible) {
      return;
    }
    let doc = win.document;
    let command = doc.getElementById("PacBWeb:CommandPalette");
    command.addEventListener("command", () => this.open(win));

    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");
    let item = doc.createXULElement("menuitem");
    item.id = "pacbweb-menu-command-palette";
    item.setAttribute("command", command.id);
    item.setAttribute("key", "pacbweb-key-command-palette");
    doc.l10n.setAttributes(item, "pacbweb-palette-menu");
    doc.getElementById("menu_ToolsPopup").prepend(item);
  },

  open(win) {
    let { openPalette } = ChromeUtils.importESModule(
      "chrome://browser/content/pacbweb/command-palette.mjs"
    );
    return openPalette(win);
  },

  /**
   * Lowercases and removes accents, so that "i" finds "ı" and "İ".
   *
   * @param {string} text
   * @returns {string}
   */
  normalize(text) {
    return text
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replaceAll("ı", "i");
  },

  /**
   * Rates how well one word matches a text. Both must be normalized.
   *
   * @param {string} word
   * @param {string} text
   * @returns {number} 0 for no match, otherwise up to 100.
   */
  score(word, text) {
    let isStart = index => !index || !/[\p{L}\p{N}]/u.test(text[index - 1]);
    let best = 0;
    for (
      let index = text.indexOf(word);
      index >= 0 && best < 100;
      index = text.indexOf(word, index + 1)
    ) {
      best = Math.max(best, isStart(index) ? 100 : 60);
    }
    if (best || word.length < 2) {
      return best;
    }

    // The letters in order, as close together as the first ones allow.
    let points = 0;
    let previous = -1;
    let first = -1;
    for (let letter of word) {
      let index = text.indexOf(letter, previous + 1);
      if (index < 0) {
        return 0;
      }
      if (isStart(index)) {
        points += 3;
      } else if (index == previous + 1) {
        points += 2;
      }
      if (first < 0) {
        first = index;
      }
      previous = index;
    }
    let spread = (previous - first + 1) / word.length;
    if (spread > 4 && points < word.length * 2) {
      return 0;
    }
    return Math.max(1, Math.min(50, (points / word.length) * 16 - spread));
  },

  /**
   * @param {PaletteItem[]} items
   * @param {string} query
   * @returns {PaletteItem[]} The best matches, best first.
   */
  search(items, query) {
    let words = this.normalize(query).split(/\s+/).filter(Boolean);
    if (!words.length) {
      return items
        .filter(item => ["tab", "workspace", "command"].includes(item.type))
        .slice(0, MAX_RESULTS);
    }
    let matches = [];
    for (let item of items) {
      item.titleKey ??= this.normalize(item.title);
      item.detailKey ??= this.normalize(item.detail ?? "");
      let total = 0;
      for (let word of words) {
        let score = Math.max(
          this.score(word, item.titleKey),
          this.score(word, item.detailKey) * 0.7
        );
        if (!score) {
          total = 0;
          break;
        }
        total += score;
      }
      if (total) {
        matches.push([total / words.length + WEIGHTS[item.type], item]);
      }
    }
    return matches
      .sort(([a], [b]) => b - a)
      .slice(0, MAX_RESULTS)
      .map(([, item]) => item);
  },

  /**
   * @param {Window} win
   * @returns {Promise<PaletteItem[]>}
   */
  async collect(win) {
    let isPrivate = lazy.PrivateBrowsingUtils.isWindowPrivate(win);
    let lists = await Promise.all(
      [
        this._tabs(win, isPrivate),
        this._workspaces(win),
        this._commands(win),
        this._settings(win),
        this._bookmarks(win),
        isPrivate ? [] : this._history(win),
      ].map(list =>
        Promise.resolve(list).catch(ex => {
          console.error(ex);
          return [];
        })
      )
    );
    return lists.flat();
  },

  _tabs(win, isPrivate) {
    let tabs = [];
    for (let other of Services.wm.getEnumerator("navigator:browser")) {
      if (
        !other.closed &&
        other.gBrowser &&
        lazy.PrivateBrowsingUtils.isWindowPrivate(other) == isPrivate
      ) {
        tabs.push(...other.gBrowser.openTabs);
      }
    }
    return tabs
      .filter(tab => tab != win.gBrowser.selectedTab)
      .sort((a, b) => b.lastAccessed - a.lastAccessed)
      .map(tab => ({
        type: "tab",
        title: tab.label,
        detail: tab.linkedBrowser.currentURI.displaySpec,
        icon: tab.getAttribute("image"),
        run: () => {
          let target = tab.documentGlobal;
          if (target && !tab.closing) {
            target.gBrowser.selectedTab = tab;
            target.focus();
          }
        },
      }));
  },

  _workspaces(win) {
    let active = lazy.Workspaces.active(win);
    return Promise.all(
      lazy.Workspaces.list
        .filter(workspace => workspace.id != active)
        .map(async workspace => ({
          type: "workspace",
          title: await lazy.WorkspacesUI.nameOf(win, workspace),
          run: () => lazy.Workspaces.switchTo(win, workspace.id),
        }))
    );
  },

  async _settings(win) {
    let titles = await lazy.l10n.formatValues([
      ...Object.values(SETTINGS),
      "pacbweb-palette-shortcuts",
    ]);
    let items = Object.keys(SETTINGS).map((pane, index) => ({
      type: "setting",
      title: titles[index],
      run: () => win.openPreferences(pane),
    }));
    items.push({
      type: "setting",
      title: titles.at(-1),
      run: () => win.switchToTabHavingURI("about:keyboard", true),
    });
    return items;
  },

  /**
   * The commands of the menu bar, which are translated, and our own.
   *
   * @param {Window} win
   */
  async _commands(win) {
    let { gBrowser } = win;
    let tab = gBrowser.selectedTab;
    let own = {
      "pacbweb-palette-new-workspace": () => lazy.WorkspacesUI.openEditor(win),
      "pacbweb-palette-toggle-layout": () =>
        Services.prefs.setBoolPref(
          "sidebar.verticalTabs",
          !Services.prefs.getBoolPref("sidebar.verticalTabs", false)
        ),
      "pacbweb-palette-duplicate-tab": () => win.duplicateTabIn(tab, "tab"),
      [tab.pinned ? "pacbweb-palette-unpin-tab" : "pacbweb-palette-pin-tab"]:
        () => (tab.pinned ? gBrowser.unpinTab(tab) : gBrowser.pinTab(tab)),
      "pacbweb-palette-mute-tab": () => tab.toggleMuteAudio(),
    };
    for (let mode of lazy.Theme.modes) {
      own[`pacbweb-palette-theme-${mode}`] = () => {
        lazy.Theme.mode = mode;
      };
    }
    let titles = await lazy.l10n.formatValues(Object.keys(own));
    let items = Object.values(own).map((run, index) => ({
      type: "command",
      title: titles[index],
      run,
    }));

    let menuBar = win.document.getElementById("main-menubar");
    for (let item of menuBar.querySelectorAll("menuitem[data-l10n-id]")) {
      let label = item.getAttribute("label");
      if (
        label &&
        item.id != "pacbweb-menu-command-palette" &&
        !item.closest("[hidden], [disabled]")
      ) {
        items.push({
          type: "command",
          title: label.replace(/(…|\.\.\.)$/, ""),
          detail: item.closest("menu")?.getAttribute("label") ?? "",
          run: () => item.doCommand(),
        });
      }
    }
    return items;
  },

  async _places(win, type, sql, limit) {
    let db = await lazy.PlacesUtils.promiseDBConnection();
    let rows = await db.executeCached(sql, { limit });
    let items = [];
    for (let row of rows) {
      let url = row.getResultByName("url");
      if (/^(https?|file|about):/.test(url)) {
        items.push({
          type,
          title: row.getResultByName("title") || url,
          detail: url,
          icon: `page-icon:${url}`,
          run: () =>
            win.openTrustedLinkIn(
              url,
              win.gBrowser.selectedTab.isEmpty ? "current" : "tab"
            ),
        });
      }
    }
    return items;
  },

  _bookmarks(win) {
    return this._places(
      win,
      "bookmark",
      `SELECT h.url AS url, b.title AS title
       FROM moz_bookmarks b
       JOIN moz_places h ON h.id = b.fk
       WHERE b.type = 1 AND b.title NOTNULL
       GROUP BY h.id ORDER BY b.lastModified DESC LIMIT :limit`,
      MAX_BOOKMARKS
    );
  },

  _history(win) {
    return this._places(
      win,
      "history",
      `SELECT url, title FROM moz_places
       WHERE hidden = 0 AND last_visit_date NOTNULL
       ORDER BY frecency DESC LIMIT :limit`,
      MAX_HISTORY
    );
  },
};
