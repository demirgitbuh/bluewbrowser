/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";

export const DEFAULT_ACCENT = "#39b8f5";

const PREF_MODE = "pacbweb.theme.mode";
const PREF_ACCENT = "pacbweb.theme.accent";
const PREF_BLACK = "pacbweb.theme.black";
const PREF_DARK = "ui.systemUsesDarkTheme";

const MIN_CONTRAST = 4.5;
// The palette's lightest and darkest surfaces, from content/tokens.css.
const LIGHT_SURFACES = ["#f5f9fc", "#ffffff"];
const DARK_SURFACES = ["#0b0f14", "#131a22"];
const ON_ACCENT = ["#0b0f14", "#ffffff"];

const lazy = {};
XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "styleSheetService",
  "@mozilla.org/content/style-sheet-service;1",
  Ci.nsIStyleSheetService
);

function parse(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}

function format(rgb) {
  return (
    "#" + rgb.map(c => Math.round(c).toString(16).padStart(2, "0")).join("")
  );
}

function luminance(hex) {
  let [r, g, b] = parse(hex).map(c => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Applies the colour theme: dark, black, light or system, plus an optional
 * accent colour.
 */
export const Theme = {
  modes: ["dark", "light", "black", "system"],

  get mode() {
    let mode = Services.prefs.getStringPref(PREF_MODE, "dark");
    return this.modes.includes(mode) ? mode : "dark";
  },

  set mode(mode) {
    if (!this.modes.includes(mode)) {
      throw new Error(`Unknown theme: ${mode}`);
    }
    Services.prefs.setStringPref(PREF_MODE, mode);
  },

  /** The accent colour the user picked as #rrggbb, or "" for the default. */
  get accent() {
    let accent = Services.prefs.getStringPref(PREF_ACCENT, "").toLowerCase();
    return /^#[0-9a-f]{6}$/.test(accent) ? accent : "";
  },

  set accent(accent) {
    if (accent) {
      Services.prefs.setStringPref(PREF_ACCENT, accent);
    } else {
      Services.prefs.clearUserPref(PREF_ACCENT);
    }
  },

  init() {
    Services.prefs.addObserver(PREF_MODE, this);
    Services.prefs.addObserver(PREF_ACCENT, this);
    this.applyMode();
    this.applyAccent();
  },

  uninit() {
    Services.prefs.removeObserver(PREF_MODE, this);
    Services.prefs.removeObserver(PREF_ACCENT, this);
  },

  observe(_subject, _topic, pref) {
    if (pref == PREF_MODE) {
      this.applyMode();
    } else {
      this.applyAccent();
    }
  },

  applyMode() {
    let mode = this.mode;
    if (mode == "system") {
      Services.prefs.clearUserPref(PREF_DARK);
    } else {
      Services.prefs.setIntPref(PREF_DARK, mode == "light" ? 0 : 1);
    }
    Services.prefs.setBoolPref(PREF_BLACK, mode == "black");
  },

  contrast(a, b) {
    let [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
  },

  /**
   * Moves a colour toward black or white in small steps until it is readable
   * on every given surface.
   *
   * @param {string} color
   * @param {string[]} surfaces
   * @param {string} toward
   */
  adjust(color, surfaces, toward) {
    let from = parse(color);
    let to = parse(toward);
    for (let step = 0; step < 100; step++) {
      let mixed = format(from.map((c, i) => c + ((to[i] - c) * step) / 100));
      if (surfaces.every(s => this.contrast(mixed, s) >= MIN_CONTRAST)) {
        return mixed;
      }
    }
    return toward;
  },

  /**
   * The accent and the text colour on it, for light and dark surfaces.
   *
   * @param {string} accent
   */
  tones(accent) {
    let light = this.adjust(accent, LIGHT_SURFACES, "#000000");
    let dark = this.adjust(accent, DARK_SURFACES, "#ffffff");
    let on = color =>
      ON_ACCENT.reduce((a, b) =>
        this.contrast(a, color) >= this.contrast(b, color) ? a : b
      );
    return { light, onLight: on(light), dark, onDark: on(dark) };
  },

  applyAccent() {
    let sheets = lazy.styleSheetService;
    if (this._sheet) {
      sheets.unregisterSheet(this._sheet, sheets.USER_SHEET);
      this._sheet = null;
    }
    if (!this.accent) {
      return;
    }
    let { light, onLight, dark, onDark } = this.tones(this.accent);
    // Web pages can open about:blank and about:srcdoc, so they are left out:
    // the accent colour must not be readable from a site.
    let css = `@-moz-document url-prefix("chrome://"),
      regexp("about:(?!blank|srcdoc).*") {
      :root {
        --pacbweb-accent-light: ${light} !important;
        --pacbweb-on-accent-light: ${onLight} !important;
        --pacbweb-accent-dark: ${dark} !important;
        --pacbweb-on-accent-dark: ${onDark} !important;
      }
    }`;
    this._sheet = Services.io.newURI(
      "data:text/css;charset=utf-8," + encodeURIComponent(css)
    );
    sheets.loadAndRegisterSheet(this._sheet, sheets.USER_SHEET);
  },
};
