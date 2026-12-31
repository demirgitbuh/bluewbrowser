/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF_SIMPLE = "pacbweb.motion.simple";
const LOW_MEMORY = 4.5 * 1024 ** 3;
const DURATION = 200;
const EASING = "cubic-bezier(0.2, 0, 0, 1)";

/** Short transitions that are skipped on slow computers and on request. */
export const Motion = {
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
