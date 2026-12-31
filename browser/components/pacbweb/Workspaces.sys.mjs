/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_LIST = "pacbweb.workspaces.list";
const VALUE = "pacbweb-workspace";
const HIDDEN_BY = "pacbweb-workspaces";
const DEFAULT_ID = "default";
const DEFAULT_ICON = "circle";
const DEFAULT_COLOR = "blue";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContextualIdentityService:
    "moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs",
  SessionStore:
    "moz-src:///browser/components/sessionstore/SessionStore.sys.mjs",
});

/**
 * @typedef {object} Workspace
 * @property {string} id A UUID, or "default".
 * @property {string} name Empty for the first workspace until it is renamed.
 * @property {string} icon A ContextualIdentityService icon name.
 * @property {string} color A ContextualIdentityService color name.
 * @property {number} userContextId The container of new tabs, 0 for none.
 */

/**
 * Splits the tabs of each window into workspaces. Tabs outside the active
 * workspace are hidden with gBrowser.hideTab(). Pinned tabs are part of every
 * workspace. The list of workspaces is shared by all windows; which one is
 * active, and which one a tab belongs to, is kept by the session store.
 */
export const Workspaces = {
  /** @type {WeakMap<Window, {active: string, busy: boolean, last: Map}>} */
  _windows: new WeakMap(),

  init() {
    Services.prefs.addObserver(PREF_LIST, this);
  },

  observe() {
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      if (this._windows.has(win)) {
        this._refresh(win);
      }
    }
  },

  /** @returns {Workspace[]} Never empty. */
  get list() {
    let list = [];
    try {
      list = JSON.parse(Services.prefs.getStringPref(PREF_LIST, "[]"));
    } catch (ex) {
      console.error(ex);
    }
    list = (Array.isArray(list) ? list : [])
      .filter(w => w && typeof w.id == "string" && w.id)
      .map(w => this._clean(w));
    return list.length ? list : [this._clean({ id: DEFAULT_ID })];
  },

  _clean({ id, name, icon, color, userContextId }) {
    let { containerIcons, containerColors } = lazy.ContextualIdentityService;
    return {
      id,
      name: typeof name == "string" ? name : "",
      icon: containerIcons.includes(icon) ? icon : DEFAULT_ICON,
      color: containerColors.includes(color) ? color : DEFAULT_COLOR,
      userContextId: Number.isInteger(userContextId) ? userContextId : 0,
    };
  },

  _save(list) {
    Services.prefs.setStringPref(PREF_LIST, JSON.stringify(list));
  },

  get(id) {
    return this.list.find(w => w.id == id) ?? null;
  },

  /**
   * @param {Partial<Workspace>} properties
   * @returns {Workspace}
   */
  create(properties) {
    let workspace = this._clean({
      ...properties,
      id: Services.uuid.generateUUID().toString().slice(1, -1),
    });
    this._save([...this.list, workspace]);
    return workspace;
  },

  update(id, properties) {
    this._save(
      this.list.map(w =>
        w.id == id ? this._clean({ ...w, ...properties, id }) : w
      )
    );
  },

  /**
   * Moves a workspace to another position in the list.
   *
   * @param {string} id
   * @param {number} index
   */
  move(id, index) {
    let list = this.list;
    let from = list.findIndex(w => w.id == id);
    if (from >= 0) {
      list.splice(index, 0, ...list.splice(from, 1));
      this._save(list);
    }
  },

  /**
   * Deletes a workspace. Its tabs go to the one before it, or the first.
   *
   * @param {string} id
   */
  remove(id) {
    let list = this.list;
    let index = list.findIndex(w => w.id == id);
    if (index < 0 || list.length == 1) {
      return;
    }
    let heir = list[index ? index - 1 : 1].id;
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      let state = this._windows.get(win);
      if (!state) {
        continue;
      }
      for (let tab of this.tabs(win, id)) {
        this._assign(tab, heir);
      }
      if (state.active == id) {
        this._setActive(win, heir);
      }
    }
    this._save(list.toSpliced(index, 1));
  },

  isEnabled(win) {
    return this._windows.has(win);
  },

  /**
   * @param {Window} win
   * @returns {string} The id of the workspace the window shows.
   */
  active(win) {
    let id = this._windows.get(win)?.active;
    return this.get(id)?.id ?? this.list[0].id;
  },

  /**
   * @param {MozTabbrowserTab} tab
   * @returns {string} The id of the workspace the tab belongs to.
   */
  of(tab) {
    let id = lazy.SessionStore.getCustomTabValue(tab, VALUE);
    return (this.get(id) ?? this.list[0]).id;
  },

  /**
   * @param {Window} win
   * @param {string} id
   * @returns {MozTabbrowserTab[]} The unpinned tabs of a workspace.
   */
  tabs(win, id) {
    return win.gBrowser.openTabs.filter(
      tab => !tab.pinned && this.of(tab) == id
    );
  },

  /**
   * @param {Window} win
   * @returns {number} The container for new tabs, 0 for none.
   */
  containerFor(win) {
    if (
      !this._windows.has(win) ||
      win.gBrowserInit?.isPrivate ||
      win.PrivateBrowsingUtils.isWindowPrivate(win) ||
      !Services.prefs.getBoolPref("privacy.userContext.enabled", false)
    ) {
      return 0;
    }
    let { userContextId } = this.get(this.active(win));
    return userContextId &&
      lazy.ContextualIdentityService.getPublicIdentityFromId(userContextId)
      ? userContextId
      : 0;
  },

  /**
   * Whether closing the last visible tab would also close tabs of other
   * workspaces, which the user does not see.
   *
   * @param {Window} win
   */
  hasHiddenTabs(win) {
    return (
      this._windows.has(win) &&
      win.gBrowser.openTabs.some(tab => tab.hidden && this._isHiddenByUs(tab))
    );
  },

  addToWindow(win) {
    if (!win.toolbar.visible || this._windows.has(win)) {
      return;
    }
    let state = { active: "", busy: false, last: new Map() };
    this._windows.set(win, state);
    for (let type of ["TabOpen", "TabSelect", "TabUnpinned", "TabGrouped"]) {
      win.gBrowser.tabContainer.addEventListener(type, this);
    }
    win.gBrowser.tabContainer.addEventListener("SSTabRestoring", this);
    win.addEventListener("SSWindowStateBusy", this);
    win.addEventListener("SSWindowStateReady", this);
    this._restore(win);
  },

  handleEvent(event) {
    let win = event.target.documentGlobal ?? event.currentTarget;
    let state = this._windows.get(win);
    if (!state) {
      return;
    }
    if (event.type == "SSWindowStateBusy") {
      state.busy = true;
      return;
    }
    if (event.type == "SSWindowStateReady") {
      state.busy = false;
      this._restore(win);
      return;
    }
    if (state.busy) {
      return;
    }
    let tab = event.target;
    switch (event.type) {
      case "TabOpen":
      case "TabUnpinned":
        this._assign(tab, this.active(win));
        break;
      case "TabGrouped":
        // A group is always in one workspace. The event comes from the group.
        if (event.detail && !event.detail.hidden) {
          this._assign(event.detail, this.active(win));
        }
        break;
      case "TabSelect":
      case "SSTabRestoring":
        // Something else, such as the address bar, can pick a hidden tab, and
        // a reopened tab gets its workspace after it was opened.
        if (tab.pinned) {
          break;
        }
        if (tab.selected) {
          state.last.set(this.of(tab), new WeakRef(tab));
          if (this.of(tab) != this.active(win)) {
            this._setActive(win, this.of(tab));
          }
        } else if (event.type == "SSTabRestoring") {
          this._refresh(win);
        }
        break;
    }
  },

  _assign(tab, id) {
    lazy.SessionStore.setCustomTabValue(tab, VALUE, id);
  },

  _restore(win) {
    // Without a stored value a tab would follow whatever workspace is first.
    for (let each of win.gBrowser.openTabs) {
      this._assign(each, this.of(each));
    }
    let tab = win.gBrowser.selectedTab;
    let id = tab.pinned
      ? lazy.SessionStore.getCustomWindowValue(win, VALUE)
      : this.of(tab);
    this._setActive(win, this.get(id)?.id ?? this.list[0].id);
  },

  _setActive(win, id) {
    this._windows.get(win).active = id;
    lazy.SessionStore.setCustomWindowValue(win, VALUE, id);
    this._refresh(win);
  },

  _isHiddenByUs(tab) {
    return lazy.SessionStore.getCustomTabValue(tab, "hiddenBy") == HIDDEN_BY;
  },

  _refresh(win) {
    let { gBrowser } = win;
    let active = this.active(win);
    let groups = new Set();
    for (let tab of gBrowser.openTabs) {
      if (tab.group) {
        groups.add(tab.group);
      }
      if (tab.pinned || this.of(tab) == active) {
        if (tab.hidden && this._isHiddenByUs(tab)) {
          gBrowser.showTab(tab);
        }
      } else if (!tab.hidden) {
        gBrowser.hideTab(tab, HIDDEN_BY);
      }
    }
    for (let group of groups) {
      group.hidden = group.tabs.every(tab => tab.hidden);
    }
    gBrowser.tabContainer._invalidateCachedVisibleTabs();
    win.dispatchEvent(new win.CustomEvent("PacBWebWorkspacesChanged"));
  },

  /**
   * Shows another workspace and the tab that was last used in it.
   *
   * @param {Window} win
   * @param {string} id
   */
  switchTo(win, id) {
    let state = this._windows.get(win);
    if (!state || !this.get(id) || id == this.active(win)) {
      return;
    }
    let { gBrowser } = win;
    let tabs = this.tabs(win, id).filter(
      tab => !tab.hidden || this._isHiddenByUs(tab)
    );
    let last = state.last.get(id)?.deref();
    let target = tabs.includes(last) ? last : tabs[0];
    this._setActive(win, id);
    if (target) {
      gBrowser.selectedTab = target;
    } else {
      gBrowser.selectedTab = this._openTab(win);
    }
    // The tab that was selected until now could not be hidden before.
    this._refresh(win);
  },

  _openTab(win) {
    return win.gBrowser.addTrustedTab(win.BROWSER_NEW_TAB_URL, {
      userContextId: this.containerFor(win),
    });
  },

  switchBy(win, offset) {
    let { list } = this;
    let index = list.findIndex(w => w.id == this.active(win)) + offset;
    this.switchTo(win, list.at(index % list.length).id);
  },

  /**
   * Moves tabs, and the split views they are part of, to a workspace.
   *
   * @param {MozTabbrowserTab[]} tabs
   * @param {string} id
   */
  moveTabs(tabs, id) {
    if (!tabs.length || !this.get(id)) {
      return;
    }
    let win = tabs[0].documentGlobal;
    let { gBrowser } = win;
    let moving = new Set(tabs.flatMap(tab => tab.splitview?.tabs ?? [tab]));
    for (let tab of moving) {
      if (tab.pinned) {
        gBrowser.unpinTab(tab);
      }
      if (tab.group && !tab.group.tabs.every(other => moving.has(other))) {
        gBrowser.ungroupTab(tab);
      }
      this._assign(tab, id);
    }
    if (id != this.active(win) && moving.has(gBrowser.selectedTab)) {
      let stay = gBrowser.visibleTabs.filter(tab => !moving.has(tab));
      gBrowser.selectedTab =
        stay.find(tab => !tab.pinned) ?? stay[0] ?? this._openTab(win);
    }
    this._refresh(win);
  },
};
