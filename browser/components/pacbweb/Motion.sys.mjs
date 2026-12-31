/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_SIMPLE = "pacbweb.motion.simple";
const LOW_MEMORY = 4.5 * 1024 ** 3;
const DURATION = 200;
const EASING = "cubic-bezier(0.2, 0, 0, 1)";

/** Short transitions that are skipped on slow computers and on request. */
export const Motion = {
  _oldBounds: new WeakMap(),

  init() {
    // Set on the default branch, so that a choice in about:config wins and the
    // value follows the computer the profile is used on.
    Services.prefs
      .getDefaultBranch("")
      .setBoolPref(PREF_SIMPLE, this.isSlow(Services.sysinfo));
  },

  isSlow(sysinfo) {
    let get = name => {
      try {
        return sysinfo.getProperty(name);
      } catch {
        return Infinity;
      }
    };
    return (
      get("memsize") <= LOW_MEMORY ||
      get("cpucount") <= 2 ||
      Services.prefs.getBoolPref("layers.acceleration.disabled", false)
    );
  },

  addToWindow(win) {
    if (
      Services.prefs.getBoolPref(PREF_SIMPLE, false) ||
      win.windowUtils.layerManagerType.includes("Software")
    ) {
      win.gReduceMotionOverride = true;
    }
    let { tabContainer } = win.gBrowser;
    for (let type of ["TabOpen", "TabClose", "TabMove"]) {
      tabContainer.addEventListener(type, event => this._onTabChange(event));
    }
  },

  /**
   * The strip has its new layout at once. The tabs start where they were and
   * slide to their new place, so no frame needs another layout.
   *
   * @param {CustomEvent} event
   */
  async _onTabChange({ type, target: tab }) {
    let win = tab.documentGlobal;
    let { tabContainer } = win.gBrowser;
    if (this.isReduced(win) || tabContainer.hasAttribute("movingtab")) {
      return;
    }
    let isPending = this._oldBounds.has(win);
    let oldBounds = this._oldBounds.getOrInsertComputed(win, () => new Map());
    if (type == "TabOpen") {
      oldBounds.set(tab, null);
    }
    if (isPending) {
      return;
    }
    // The strip has not been laid out since the change.
    for (let element of this._stripElements(win)) {
      if (!oldBounds.has(element)) {
        oldBounds.set(
          element,
          win.windowUtils.getBoundsWithoutFlushing(element)
        );
      }
    }
    // A closing tab leaves the strip right after its event.
    await null;
    let moves = [];
    try {
      moves = await win.promiseDocumentFlushed(() => {
        let strip = win.windowUtils.getBoundsWithoutFlushing(tabContainer);
        return [...oldBounds].map(([element, old]) => {
          let now = win.windowUtils.getBoundsWithoutFlushing(element);
          let isInView =
            now.width &&
            now.right > strip.left &&
            now.left < strip.right &&
            now.bottom > strip.top &&
            now.top < strip.bottom;
          return { element, old, now, isInView };
        });
      });
    } catch {
      // The window was closed.
    }
    this._oldBounds.delete(win);
    for (let { element, old, now, isInView } of moves) {
      if (!isInView || !element.isConnected) {
        continue;
      }
      // A tab loses its old place in the layout when it moves in the document.
      if (!old?.width) {
        let isVertical = tabContainer.verticalMode;
        let x = win.RTL_UI ? 8 : -8;
        this.enter(
          element,
          isVertical ? "translateY(-6px)" : `translateX(${x}px)`
        );
        continue;
      }
      let x = Math.round(old.left - now.left);
      let y = Math.round(old.top - now.top);
      if (x || y) {
        element.animate(
          [{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }],
          { duration: DURATION, easing: EASING }
        );
      }
    }
  },

  _stripElements(win) {
    let { visibleTabs, tabGroups } = win.gBrowser;
    let periphery = win.document.getElementById(
      "tabbrowser-arrowscrollbox-periphery"
    );
    return [
      ...visibleTabs,
      ...tabGroups.map(group => group.labelContainerElement),
      periphery,
    ].filter(element => element);
  },

  isReduced(win) {
    return (
      win.gReduceMotion ||
      Services.prefs.getBoolPref(PREF_SIMPLE, false) ||
      win.windowUtils.layerManagerType.includes("Software")
    );
  },

  /**
   * Fades an element in while it slides into place. Input is not blocked.
   *
   * @param {Element} element
   * @param {string} transform
   */
  enter(element, transform = "translateY(6px)") {
    if (!element || this.isReduced(element.documentGlobal)) {
      return null;
    }
    return element.animate(
      [
        { opacity: 0, transform },
        { opacity: 1, transform: "none" },
      ],
      { duration: DURATION, easing: EASING }
    );
  },
};
