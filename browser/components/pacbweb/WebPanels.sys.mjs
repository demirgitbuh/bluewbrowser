/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { NewTab } from "moz-src:///browser/components/pacbweb/NewTab.sys.mjs";

const FILE = "pacbweb-web-panels.json";
const PREF_SLEEP = "pacbweb.webPanels.sleepMinutes";
const VIEW_PREFIX = "pacbweb-web-panel-";
const BOX_ID = "pacbweb-web-panels";
const EDITOR_ID = "pacbweb-web-panel-editor";
const HTML = "http://www.w3.org/1999/xhtml";
const MAX_ICON = 64 * 1024;
const OWN_CONTAINER = "own";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContextualIdentityService:
    "moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs",
  JSONFile: "resource://gre/modules/JSONFile.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
});

/**
 * @typedef {object} WebPanel
 * @property {string} id A UUID.
 * @property {string} url The page it starts with.
 * @property {string} name Shown in the sidebar.
 * @property {string} icon A data: address, or empty.
 * @property {boolean} mobile Ask the site for its mobile version.
 * @property {boolean} muted Whether its sound is off.
 * @property {number} userContextId 0 for none.
 * @property {boolean} ownsContainer Whether the container was made for it.
 */

/**
 * Sites that stay in the sidebar. A site is loaded when its panel is first
 * opened, keeps running for a while after the panel is closed, and is then
 * unloaded.
 */
export const WebPanels = {
  FILE,

  /** Writes changes that are not saved yet. */
  async flush() {
    if (this._file?.dataReady) {
      await this._file._save();
    }
  },

  /** @type {WeakMap<Window, Map<string, {browser: Element, timer: number}>>} */
  _windows: new WeakMap(),
  _file: null,

  async _load() {
    if (!this._file) {
      this._file = new lazy.JSONFile({
        path: PathUtils.join(PathUtils.profileDir, FILE),
        dataPostProcessor: data => ({
          version: 1,
          panels: (Array.isArray(data.panels) ? data.panels : [])
            .map(panel => this._clean(panel))
            .filter(panel => panel),
        }),
      });
    }
    await this._file.load();
  },

  _clean(panel) {
    let url = NewTab.parseAddress(panel?.url);
    if (!url || !/^[\w-]{1,64}$/.test(panel.id)) {
      return null;
    }
    let icon = String(panel.icon ?? "");
    return {
      id: panel.id,
      url: url.href,
      name:
        String(panel.name ?? "")
          .trim()
          .slice(0, 80) || url.host,
      icon:
        icon.startsWith("data:image/") && icon.length < MAX_ICON ? icon : "",
      mobile: !!panel.mobile,
      muted: !!panel.muted,
      userContextId: Number.isInteger(panel.userContextId)
        ? panel.userContextId
        : 0,
      ownsContainer: !!panel.ownsContainer,
    };
  },

  /** @returns {WebPanel[]} */
  get list() {
    return this._file?.dataReady ? this._file.data.panels : [];
  },

  get(id) {
    return this.list.find(panel => panel.id == id) ?? null;
  },

  viewOf(id) {
    return VIEW_PREFIX + id;
  },

  _save(panels) {
    this._file.data.panels = panels;
    this._file.saveSoon();
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      if (this._windows.has(win)) {
        this._refresh(win);
      }
    }
  },

  async add({ container = OWN_CONTAINER, ...properties }) {
    await this._load();
    let panel = this._clean({
      ...properties,
      id: Services.uuid.generateUUID().toString().slice(1, -1),
    });
    if (!panel) {
      throw new Error("Not a web address");
    }
    this._setContainer(panel, container);
    this._save([...this.list, panel]);
    return panel;
  },

  update(id, { container, ...properties }) {
    let old = this.get(id);
    let panel = this._clean({ ...old, ...properties, id });
    if (!old || !panel) {
      return;
    }
    if (container !== undefined) {
      this._setContainer(panel, container);
    }
    if (old.url != panel.url) {
      panel.icon = "";
    }
    if (
      old.url != panel.url ||
      old.mobile != panel.mobile ||
      old.userContextId != panel.userContextId
    ) {
      this._eachWindow(win => this.sleep(win, id));
    }
    this._save(this.list.map(item => (item.id == id ? panel : item)));
  },

  remove(id) {
    let panel = this.get(id);
    if (!panel) {
      return;
    }
    this._eachWindow(win => {
      let { SidebarController } = win;
      if (SidebarController.currentID == this.viewOf(id)) {
        SidebarController.hide();
      }
      this.sleep(win, id);
    });
    this._save(this.list.filter(item => item.id != id));
    if (panel.ownsContainer) {
      // This deletes the site data in it as well.
      lazy.ContextualIdentityService.remove(panel.userContextId);
    }
  },

  _setContainer(panel, container) {
    if (container != OWN_CONTAINER) {
      panel.userContextId = Number(container) || 0;
      panel.ownsContainer = false;
    } else if (!panel.ownsContainer) {
      let { userContextId } = lazy.ContextualIdentityService.create(
        panel.name,
        "circle",
        "blue"
      );
      panel.userContextId = userContextId;
      panel.ownsContainer = true;
    }
  },

  _eachWindow(callback) {
    for (let win of Services.wm.getEnumerator("navigator:browser")) {
      if (this._windows.has(win)) {
        callback(win);
      }
    }
  },

  async addToWindow(win) {
    if (!win.toolbar.visible || this._windows.has(win)) {
      return;
    }
    this._windows.set(win, new Map());
    let doc = win.document;
    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");

    let addItem = id => {
      let item = doc.createXULElement("menuitem");
      item.id = id;
      doc.l10n.setAttributes(item, "pacbweb-web-panel-add");
      item.addEventListener("command", () => this.openEditor(win));
      return item;
    };
    doc
      .getElementById("menu_ToolsPopup")
      .prepend(addItem("pacbweb-menu-add-web-panel"));
    let launcherItem = addItem("pacbweb-sidebar-add-web-panel");
    let launcherMenu = doc.getElementById("sidebar-context-menu");
    launcherMenu.append(launcherItem);
    launcherMenu.addEventListener("popupshowing", () => {
      launcherItem.hidden = doc.getElementById(
        "sidebar-context-menu-customize-sidebar"
      ).hidden;
    });

    let box = win.SidebarController._box;
    box.addEventListener("sidebar-show", event =>
      this._show(win, event.detail.viewId)
    );
    box.addEventListener("sidebar-hide", () => this._show(win, null));
    win.addEventListener(
      "unload",
      () => {
        for (let { timer } of this._windows.get(win).values()) {
          lazy.clearTimeout(timer);
        }
        this._windows.delete(win);
      },
      { once: true }
    );

    await Promise.all([this._load(), win.SidebarController.promiseInitialized]);
    if (!win.closed) {
      this._refresh(win);
    }
  },

  _iconOf({ icon, name }) {
    if (icon) {
      return icon;
    }
    let letter = [...name][0].toUpperCase().replace(/[<>&"']/, "•");
    return `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="#39b8f5"/><text x="8" y="12" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="11" fill="#0b0f14">${letter}</text></svg>`
    )}`;
  },

  /**
   * Brings the buttons of the sidebar in line with the list.
   *
   * @param {Window} win
   */
  _refresh(win) {
    let { SidebarController } = win;
    let { sidebars, toolsAndExtensions } = SidebarController;
    let views = new Set(this.list.map(({ id }) => this.viewOf(id)));
    for (let view of [...sidebars.keys()]) {
      if (view.startsWith(VIEW_PREFIX) && !views.has(view)) {
        win.document.getElementById(sidebars.get(view).menuId)?.remove();
        sidebars.delete(view);
        toolsAndExtensions.delete(view);
      }
    }
    for (let panel of this.list) {
      let view = this.viewOf(panel.id);
      let iconUrl = this._iconOf(panel);
      let sidebar = sidebars.get(view);
      if (!sidebar) {
        sidebar = {
          url: "chrome://browser/content/blanktab.html",
          menuId: `menu_${view}`,
          name: view,
          classAttribute: "menuitem-iconic webextension-menuitem",
        };
        sidebars.set(view, sidebar);
        win.document
          .getElementById("viewSidebarMenu")
          .append(SidebarController.createMenuItem(view, sidebar));
        toolsAndExtensions.set(view, {
          view,
          name: view,
          contextMenu: "pacbweb-web-panel",
          // The list of shown tools is only about the built-in ones.
          get disabled() {
            return false;
          },
          set disabled(_value) {},
        });
      }
      sidebar.title = sidebar.label = panel.name;
      sidebar.iconUrl = iconUrl;
      Object.assign(toolsAndExtensions.get(view), {
        iconUrl,
        tooltiptext: panel.name,
      });
      let item = win.document.getElementById(sidebar.menuId);
      item.setAttribute("label", panel.name);
      item.style.setProperty(
        "--webextension-menuitem-image",
        `url("${iconUrl}")`
      );
      let awake = this._windows.get(win)?.get(panel.id);
      if (awake) {
        this._setMuted(awake.browser, panel.muted);
      }
      if (SidebarController.currentID == view) {
        SidebarController.panelHeader.setView(view);
        this._show(win, view);
      }
    }
    win.dispatchEvent(new win.CustomEvent("SidebarItemChanged"));
  },

  /**
   * @param {Window} win
   * @param {?string} view The sidebar view that is now open.
   */
  _show(win, view) {
    let panel = view?.startsWith(VIEW_PREFIX)
      ? this.get(view.slice(VIEW_PREFIX.length))
      : null;
    let state = this._windows.get(win);
    let box = win.document.getElementById(BOX_ID);
    if (panel && !box) {
      box = this._buildBox(win);
    }
    if (panel && !state.has(panel.id)) {
      state.set(panel.id, { browser: this._createBrowser(win, box, panel) });
    }
    for (let [id, item] of state) {
      let isShown = id == panel?.id;
      item.browser.hidden = !isShown;
      item.browser.docShellIsActive = isShown;
      lazy.clearTimeout(item.timer);
      if (!isShown) {
        this._sleepLater(win, id, item);
      }
    }
    if (box) {
      box.hidden = !panel;
      box.panelId = panel?.id;
    }
    if (panel) {
      let mute = box.querySelector(".pacbweb-web-panel-mute");
      mute.toggleAttribute("checked", panel.muted);
      mute.setAttribute("aria-pressed", panel.muted);
    }
  },

  _sleepLater(win, id, item) {
    let minutes = Services.prefs.getIntPref(PREF_SLEEP, 10);
    if (minutes < 0) {
      return;
    }
    item.timer = lazy.setTimeout(() => {
      let controller = item.browser.browsingContext?.mediaController;
      if (controller?.isAudible && !controller.isMuted) {
        this._sleepLater(win, id, item);
      } else {
        this.sleep(win, id);
      }
    }, minutes * 60000);
  },

  /**
   * Unloads a site. It is loaded again when its panel is opened.
   *
   * @param {Window} win
   * @param {string} id
   */
  sleep(win, id) {
    let state = this._windows.get(win);
    let item = state?.get(id);
    if (item) {
      lazy.clearTimeout(item.timer);
      state.delete(id);
      item.browser.remove();
    }
  },

  isAwake(win, id) {
    return !!this._windows.get(win)?.has(id);
  },

  _setMuted(browser, muted) {
    let controller = browser.browsingContext?.mediaController;
    if (controller && controller.isMuted != muted) {
      if (muted) {
        controller.mute();
      } else {
        controller.unmute();
      }
    }
  },

  get mobileUserAgent() {
    let version = `${parseInt(Services.appinfo.version, 10)}.0`;
    return `Mozilla/5.0 (Android 15; Mobile; rv:${version}) Gecko/${version} Firefox/${version}`;
  },

  _createBrowser(win, box, panel) {
    let browser = win.document.createXULElement("browser");
    for (let [name, value] of Object.entries({
      type: "content",
      remote: "true",
      maychangeremoteness: "true",
      nodefaultsrc: "true",
      disableglobalhistory: "true",
      // Gives it logins, dialogs and the add-ons that act on pages.
      messagemanagergroup: "chatbot-browser",
      context: "contentAreaContextMenu",
      tooltip: "aHTMLTooltip",
      autocompletepopup: "PopupAutoComplete",
      "pacbweb-web-panel": panel.id,
    })) {
      browser.setAttribute(name, value);
    }
    if (panel.userContextId) {
      browser.setAttribute("usercontextid", panel.userContextId);
    }
    // Another process means another browsing context.
    let applyState = () => {
      if (panel.mobile && browser.browsingContext) {
        browser.browsingContext.customUserAgent = this.mobileUserAgent;
      }
      this._setMuted(browser, !!this.get(panel.id)?.muted);
    };
    browser.addEventListener("DidChangeBrowserRemoteness", applyState);
    browser.addEventListener("DOMWindowClose", event => {
      event.stopPropagation();
      event.preventDefault();
    });
    box.append(browser);
    applyState();
    this._goHome(browser, panel);
    return browser;
  },

  _goHome(browser, { url }) {
    browser.fixupAndLoadURIString(url, {
      triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal({
        userContextId: browser.getAttribute("usercontextid") | 0,
      }),
    });
  },

  _buildBox(win) {
    let doc = win.document;
    let box = doc.createXULElement("vbox");
    box.id = BOX_ID;
    let bar = doc.createXULElement("hbox");
    bar.className = "pacbweb-web-panel-bar";
    bar.setAttribute("role", "toolbar");
    let current = () => ({
      panel: this.get(box.panelId),
      browser: this._windows.get(win).get(box.panelId).browser,
    });
    for (let [name, action] of Object.entries({
      back: ({ browser }) => browser.goBack(),
      reload: ({ browser }) => browser.reload(),
      home: ({ browser, panel }) => this._goHome(browser, panel),
      mute: ({ panel }) => this.update(panel.id, { muted: !panel.muted }),
      tab: ({ browser, panel }) =>
        win.openTrustedLinkIn(browser.currentURI.spec, "tab", {
          userContextId: panel.userContextId,
        }),
      edit: ({ panel }) => this.openEditor(win, panel.id),
    })) {
      let button = doc.createXULElement("toolbarbutton");
      button.className = `toolbarbutton-1 tabbable pacbweb-web-panel-${name}`;
      doc.l10n.setAttributes(button, `pacbweb-web-panel-${name}`);
      button.addEventListener("command", () => action(current()));
      bar.append(button);
    }
    box.append(bar);
    doc.querySelector(".sidebar-browser-stack").append(box);
    return box;
  },

  /**
   * Fills the menu of a panel's button.
   *
   * @param {Element} menu
   * @param {string} view
   */
  buildMenu(menu, view) {
    let win = menu.documentGlobal;
    let id = view.slice(VIEW_PREFIX.length);
    for (let [name, action] of [
      ["menu-edit", () => this.openEditor(win, id)],
      ["menu-sleep", () => this._sleepNow(win, id)],
      ["menu-remove", () => this._confirmRemove(win, id)],
    ]) {
      let item = win.document.createXULElement("menuitem");
      item.id = `pacbweb-web-panel-${name}`;
      win.document.l10n.setAttributes(item, `pacbweb-web-panel-${name}`);
      item.disabled = name == "menu-sleep" && !this.isAwake(win, id);
      item.addEventListener("command", action);
      menu.appendChild(item);
    }
  },

  _sleepNow(win, id) {
    if (win.SidebarController.currentID == this.viewOf(id)) {
      win.SidebarController.hide();
    }
    this.sleep(win, id);
  },

  async _confirmRemove(win, id) {
    let panel = this.get(id);
    let [title, text, remove] = await win.document.l10n.formatValues([
      { id: "pacbweb-web-panel-remove-title", args: { name: panel.name } },
      panel.ownsContainer
        ? "pacbweb-web-panel-remove-container"
        : "pacbweb-web-panel-remove-text",
      "pacbweb-web-panel-remove",
    ]);
    let { prompt } = Services;
    let flags =
      prompt.BUTTON_POS_0 * prompt.BUTTON_TITLE_IS_STRING +
      prompt.BUTTON_POS_1 * prompt.BUTTON_TITLE_CANCEL;
    let result = await prompt.asyncConfirmEx(
      win.browsingContext,
      prompt.MODAL_TYPE_INTERNAL_WINDOW,
      title,
      text,
      flags,
      remove,
      null,
      null,
      null,
      false
    );
    if (result.get("buttonNumClicked") == 0) {
      this.remove(id);
    }
  },

  /**
   * @param {Window} win
   * @param {string} [id] A new panel if empty.
   */
  openEditor(win, id) {
    let doc = win.document;
    doc.getElementById(EDITOR_ID)?.remove();
    let panel = id ? this.get(id) : null;
    let { selectedBrowser, selectedTab } = win.gBrowser;
    let isPage = /^https?$/.test(selectedBrowser.currentURI.scheme);
    let values = panel ?? {
      url: isPage ? selectedBrowser.currentURI.spec : "",
      name: isPage ? selectedTab.label : "",
    };

    let popup = doc.createXULElement("panel");
    popup.id = EDITOR_ID;
    popup.setAttribute("type", "arrow");
    popup.setAttribute("role", "dialog");
    popup.setAttribute("aria-labelledby", "pacbweb-web-panel-title");
    let element = (name, l10nId) => {
      let node = doc.createElementNS(HTML, name);
      if (l10nId) {
        doc.l10n.setAttributes(node, l10nId);
      }
      return node;
    };
    let form = element("form");
    form.className = "pacbweb-panel";
    let title = element(
      "h1",
      id ? "pacbweb-web-panel-edit-title" : "pacbweb-web-panel-new-title"
    );
    title.id = "pacbweb-web-panel-title";
    let url = element("moz-input-text", "pacbweb-web-panel-url");
    url.value = values.url;
    let name = element("moz-input-text", "pacbweb-web-panel-name");
    name.value = values.name;
    let mobile = element("moz-checkbox", "pacbweb-web-panel-mobile");
    mobile.checked = !!values.mobile;
    let container = element("moz-select", "pacbweb-web-panel-container");
    let option = (value, l10nId, label) => {
      let node = element("moz-option", l10nId);
      node.setAttribute("value", value);
      if (label) {
        node.setAttribute("label", label);
      }
      container.append(node);
    };
    option(OWN_CONTAINER, "pacbweb-web-panel-own-container");
    option("0", "pacbweb-workspace-no-container");
    for (let {
      userContextId,
    } of lazy.ContextualIdentityService.getPublicIdentities()) {
      if (!panel?.ownsContainer || userContextId != panel.userContextId) {
        option(
          String(userContextId),
          null,
          lazy.ContextualIdentityService.getUserContextLabel(userContextId)
        );
      }
    }
    container.value =
      !panel || panel.ownsContainer
        ? OWN_CONTAINER
        : String(panel.userContextId);

    let group = element("moz-button-group");
    let save = element("moz-button", "pacbweb-workspace-save");
    save.type = "primary";
    let cancel = element("moz-button", "pacbweb-workspace-cancel");
    group.append(save, cancel);
    form.append(title, url, name, mobile, container, group);
    popup.append(form);

    let validate = () => {
      save.disabled = !NewTab.parseAddress(url.value);
    };
    let commit = async () => {
      let address = NewTab.parseAddress(url.value);
      if (!address) {
        return;
      }
      let properties = {
        url: address.href,
        name: name.value,
        mobile: mobile.checked,
        container: container.value,
      };
      popup.hidePopup();
      if (id) {
        this.update(id, properties);
        return;
      }
      if (isPage && address.href == selectedBrowser.currentURI.spec) {
        properties.icon = win.gBrowser.getIcon(selectedTab);
      }
      let added = await this.add(properties);
      await win.SidebarController.show(this.viewOf(added.id));
    };
    form.addEventListener("input", validate);
    form.addEventListener("submit", event => {
      event.preventDefault();
      commit();
    });
    form.addEventListener("keydown", event => {
      if (event.key == "Enter" && [url, name].includes(event.target)) {
        event.preventDefault();
        commit();
      }
    });
    save.addEventListener("click", commit);
    cancel.addEventListener("click", () => popup.hidePopup());
    validate();
    popup.addEventListener("popupshown", event => {
      if (event.target == popup) {
        url.focus();
      }
    });
    popup.addEventListener("popuphidden", event => {
      if (event.target == popup) {
        popup.remove();
      }
    });
    doc.getElementById("mainPopupSet").append(popup);
    let anchor = ["sidebar-button", "PanelUI-menu-button"]
      .map(item => doc.getElementById(item))
      .find(item => item?.checkVisibility());
    popup.openPopup(anchor, "bottomleft topleft");
  },
};
