/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const VALUE = "pacbweb-split-layout";
const TYPES = ["columns", "rows", "grid"];
const MAX_TABS = 4;
const MIN_SIZE = 140;
const KEY_STEP = 0.05;

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  SessionStore:
    "moz-src:///browser/components/sessionstore/SessionStore.sys.mjs",
});

/**
 * @typedef {object} Layout
 * @property {string} type One of TYPES.
 * @property {number[]} x The share of each column.
 * @property {number[]} y The share of each row.
 */

/**
 * Lets Firefox's split view hold up to four tabs in columns, rows or a grid.
 *
 * Two tabs side by side keep Firefox's own layout and splitter. The layout is
 * stored on the tabs, together with the id of their split view.
 */
export const SplitLayout = {
  MAX_TABS,

  addToWindow(win) {
    let { gBrowser, document: doc } = win;
    if (!win.toolbar.visible) {
      return;
    }
    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");
    for (let type of [
      "TabSplitViewActivate",
      "TabSplitViewDeactivate",
      "SSWindowStateReady",
      "SSTabRestoring",
    ]) {
      win.addEventListener(type, this);
    }
    gBrowser.tabContainer.addEventListener("SplitViewTabChange", this);
    doc
      .getElementById("split-view-menu")
      .addEventListener("popupshowing", this);
    doc.getElementById("tabContextMenu").addEventListener("popupshowing", this);
    for (let splitview of gBrowser.splitViews) {
      this._count(splitview);
    }
    this._update(win);
  },

  handleEvent(event) {
    let { target } = event;
    let win = event.currentTarget.documentGlobal ?? event.currentTarget;
    if (event.type == "popupshowing") {
      if (target.id == "split-view-menu") {
        this._fillMenu(target);
      } else if (target.id == "tabContextMenu") {
        this._fillTabMenu(target);
      }
      return;
    }
    if (event.type == "SplitViewTabChange") {
      this._count(target);
    }
    this._update(win);
  },

  /**
   * @param {MozTabSplitViewWrapper} splitview
   * @returns {string[]} The layouts that make sense for its number of tabs.
   */
  typesFor(splitview) {
    return splitview.tabs.length > 2 ? TYPES : TYPES.slice(0, 2);
  },

  /**
   * @param {MozTabSplitViewWrapper} splitview
   * @returns {Layout}
   */
  get(splitview) {
    let { length } = splitview.tabs;
    let stored = null;
    for (let tab of splitview.tabs) {
      try {
        let value = JSON.parse(lazy.SessionStore.getCustomTabValue(tab, VALUE));
        if (value.id === splitview.splitViewId) {
          stored = value;
          break;
        }
      } catch {
        // No value is stored on this tab.
      }
    }
    let type = this.typesFor(splitview).includes(stored?.type)
      ? stored.type
      : ["columns", "grid"][Number(length == MAX_TABS)];
    let sizes = (value, count) =>
      Array.isArray(value) &&
      value.length == count &&
      value.every(size => Number.isFinite(size) && size > 0)
        ? value
        : Array(count).fill(1 / count);
    let [columns, rows] = {
      columns: [length, 1],
      rows: [1, length],
      grid: [2, 2],
    }[type];
    return { type, x: sizes(stored?.x, columns), y: sizes(stored?.y, rows) };
  },

  /**
   * @param {MozTabSplitViewWrapper} splitview
   * @param {object} layout A new type, or new sizes for the current one.
   */
  set(splitview, layout) {
    let current = this.get(splitview);
    let value = JSON.stringify({
      ...(layout.type && layout.type != current.type ? {} : current),
      ...layout,
      id: splitview.splitViewId,
    });
    for (let tab of splitview.tabs) {
      lazy.SessionStore.setCustomTabValue(tab, VALUE, value);
    }
    this._update(splitview.documentGlobal);
  },

  hasRoom(splitview, count = 1) {
    return !!splitview && splitview.tabs.length + count <= MAX_TABS;
  },

  /**
   * Adds tabs to a split view, or a list to choose a tab from.
   *
   * @param {MozTabSplitViewWrapper} splitview
   * @param {MozTabbrowserTab[]} [tabs]
   */
  add(splitview, tabs) {
    if (!this.hasRoom(splitview, tabs?.length ?? 1)) {
      return;
    }
    let { gBrowser } = splitview.documentGlobal;
    tabs ??= [gBrowser.addTrustedTab("about:opentabs")];
    splitview.addTabs(tabs);
    gBrowser.selectedTab = tabs.at(-1);
  },

  _count(splitview) {
    let { length } = splitview.tabs;
    if (length > 2) {
      splitview.setAttribute("pacbweb-count", length);
    } else {
      splitview.removeAttribute("pacbweb-count");
    }
  },

  _update(win) {
    let { gBrowser } = win;
    let { tabpanels, activeSplitView: splitview } = gBrowser;
    let button = win.document.getElementById("split-view-button");
    let count = splitview?.tabs.length ?? 0;
    let layout = count > 1 ? this.get(splitview) : null;
    if (!layout || (count == 2 && layout.type == "columns")) {
      tabpanels.removeAttribute("pacbweb-split");
      tabpanels.removeAttribute("pacbweb-split-count");
      tabpanels.style.removeProperty("grid-template");
      button?.removeAttribute("pacbweb-layout");
      for (let handle of tabpanels.querySelectorAll(
        ":scope > .pacbweb-split-handle"
      )) {
        handle.hidden = true;
      }
      return;
    }

    tabpanels.setAttribute("pacbweb-split", layout.type);
    tabpanels.setAttribute("pacbweb-split-count", count);
    button?.setAttribute("pacbweb-layout", layout.type);
    splitview.tabs.forEach((tab, index) => tab.updateSplitViewAriaLabel(index));
    this._applySizes(tabpanels, layout);

    let needed = [
      ...layout.x.slice(1).map((_, index) => ["x", index]),
      ...layout.y.slice(1).map((_, index) => ["y", index]),
    ];
    let handles = [
      ...tabpanels.querySelectorAll(":scope > .pacbweb-split-handle"),
    ];
    while (handles.length < needed.length) {
      handles.push(this._createHandle(tabpanels));
    }
    handles.forEach((handle, position) => {
      let [axis, index] = needed[position] ?? [];
      handle.hidden = !axis;
      if (axis) {
        handle.dataset.axis = axis;
        handle.dataset.index = index;
        handle.setAttribute(
          "aria-orientation",
          axis == "x" ? "vertical" : "horizontal"
        );
        let first = layout[axis][index];
        handle.setAttribute(
          "aria-valuenow",
          Math.round((first / (first + layout[axis][index + 1])) * 100)
        );
        handle.style.gridArea =
          axis == "x"
            ? `1 / ${index + 2} / -1`
            : `${index + 2} / 1 / auto / -1`;
      }
    });
  },

  _applySizes(tabpanels, { x, y }) {
    let tracks = sizes => sizes.map(size => `minmax(0, ${size}fr)`).join(" ");
    tabpanels.style.gridTemplate = `${tracks(y)} / ${tracks(x)}`;
  },

  _createHandle(tabpanels) {
    let win = tabpanels.documentGlobal;
    let handle = win.document.createElement("div");
    handle.className = "pacbweb-split-handle";
    handle.tabIndex = 0;
    handle.setAttribute("role", "separator");
    win.document.l10n.setAttributes(handle, "pacbweb-split-handle");

    let splitview = () => win.gBrowser.activeSplitView;
    let isReversed = () => handle.dataset.axis == "x" && win.RTL_UI;
    // Moves the border by a share of the whole width or height.
    let moved = (layout, share) => {
      let { axis } = handle.dataset;
      let index = Number(handle.dataset.index);
      let sizes = [...layout[axis]];
      let total = sizes.reduce((sum, size) => sum + size, 0);
      let rect = tabpanels.getBoundingClientRect();
      let min =
        Math.min(MIN_SIZE / (axis == "x" ? rect.width : rect.height), 0.2) *
        total;
      let both = sizes[index] + sizes[index + 1];
      sizes[index] = Math.max(
        min,
        Math.min(both - min, sizes[index] + share * total)
      );
      sizes[index + 1] = both - sizes[index];
      return { ...layout, [axis]: sizes };
    };

    handle.addEventListener("pointerdown", event => {
      if (event.button || !splitview()) {
        return;
      }
      event.preventDefault();
      handle.focus({ focusVisible: false });
      handle.setPointerCapture(event.pointerId);
      tabpanels.toggleAttribute("pacbweb-resizing", true);
      let target = splitview();
      let start = this.get(target);
      let layout = start;
      let isX = handle.dataset.axis == "x";
      let origin = isX ? event.clientX : event.clientY;
      let rect = tabpanels.getBoundingClientRect();

      let onMove = move => {
        let share = isX
          ? (move.clientX - origin) / rect.width
          : (move.clientY - origin) / rect.height;
        layout = moved(start, isReversed() ? -share : share);
        this._applySizes(tabpanels, layout);
      };
      let onEnd = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("lostpointercapture", onEnd);
        tabpanels.removeAttribute("pacbweb-resizing");
        if (layout != start && target.isConnected) {
          this.set(target, layout);
        }
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("lostpointercapture", onEnd);
    });
    handle.addEventListener("dblclick", () => {
      this.set(splitview(), { [handle.dataset.axis]: null });
    });
    handle.addEventListener("keydown", event => {
      let isX = handle.dataset.axis == "x";
      let direction = (
        isX ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 }
      )[event.key];
      if (direction) {
        event.preventDefault();
        this.set(
          splitview(),
          moved(
            this.get(splitview()),
            direction * KEY_STEP * (isReversed() ? -1 : 1)
          )
        );
      } else if (event.key == "Enter") {
        event.preventDefault();
        this.set(splitview(), { [handle.dataset.axis]: null });
      }
    });
    tabpanels.append(handle);
    return handle;
  },

  _fillMenu(menu) {
    let doc = menu.ownerDocument;
    let win = menu.documentGlobal;
    let splitview = win.gBrowser.activeSplitView;
    if (!splitview) {
      return;
    }
    menu.querySelectorAll(".pacbweb-split-item").forEach(item => item.remove());
    let { type: current } = this.get(splitview);
    let items = [];
    let item = (tag, id, run) => {
      let node = doc.createXULElement(tag);
      node.className = "pacbweb-split-item";
      if (id) {
        doc.l10n.setAttributes(node, id);
        node.addEventListener("command", run);
      }
      items.push(node);
      return node;
    };
    let add = item("menuitem", "pacbweb-split-add", () => this.add(splitview));
    add.disabled = !this.hasRoom(splitview);
    item("menuseparator");
    for (let type of this.typesFor(splitview)) {
      let node = item("menuitem", `pacbweb-split-${type}`, () =>
        this.set(splitview, { type })
      );
      node.setAttribute("type", "radio");
      node.setAttribute("name", "pacbweb-split-layout");
      node.toggleAttribute("checked", type == current);
    }
    item("menuseparator");
    menu.prepend(...items);

    let close = menu.querySelector("[command=splitViewCmd_closeTabs]");
    doc.l10n.setAttributes(
      close,
      splitview.tabs.length > 2
        ? "pacbweb-split-close-all"
        : "split-view-menuitem-close-both-tabs"
    );
  },

  _fillTabMenu(menu) {
    let win = menu.documentGlobal;
    let { contextTab, contextTabs } = win.TabContextMenu;
    let item = win.document.getElementById("pacbweb-context-split-add");
    if (!item) {
      item = win.document.createXULElement("menuitem");
      item.id = "pacbweb-context-split-add";
      item.addEventListener("command", () => {
        let menuTabs = win.TabContextMenu.contextTabs;
        let own = win.TabContextMenu.contextTab.splitview;
        if (own) {
          this.add(own);
        } else {
          this.add(win.gBrowser.activeSplitView, menuTabs);
        }
      });
      win.document.getElementById("context_moveTabToSplitView").after(item);
    }
    let isSplit = !!contextTab?.splitview;
    let canAdd = isSplit
      ? contextTabs.length == 1 && this.hasRoom(contextTab.splitview)
      : !!contextTabs?.length &&
        !contextTabs.some(tab => tab.pinned || tab.splitview) &&
        this.hasRoom(win.gBrowser.activeSplitView, contextTabs.length);
    item.hidden = !canAdd;
    win.document.l10n.setAttributes(
      item,
      isSplit ? "pacbweb-split-add" : "pacbweb-split-add-tab"
    );
  },
};
