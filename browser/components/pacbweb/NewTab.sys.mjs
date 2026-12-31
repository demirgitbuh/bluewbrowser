/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const BRANCH = "pacbweb.newtab.";
const PIECES = ["clock", "search", "shortcuts", "trackers"];
const WALLPAPERS = ["dunes", "orbit", "ridge", "tiles"];
const WALLPAPER_FILE = "pacbweb-wallpaper";
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_SHORTCUTS = 24;

const lazy = {};
ChromeUtils.defineLazyGetter(lazy, "trackingDB", () =>
  Cc["@mozilla.org/tracking-db-service;1"].getService(Ci.nsITrackingDBService)
);

/**
 * @typedef {object} Shortcut
 * @property {string} title Shown below the icon.
 * @property {string} url An http or https address.
 */

/** The data behind about:newtab and about:home. It never uses the network. */
export const NewTab = {
  PIECES,
  WALLPAPERS,
  WALLPAPER_FILE,

  init() {
    ChromeUtils.registerWindowActor("PacBWebNewTab", {
      parent: {
        esModuleURI:
          "moz-src:///browser/components/pacbweb/actors/PacBWebNewTabParent.sys.mjs",
      },
      child: {
        esModuleURI:
          "moz-src:///browser/components/pacbweb/actors/PacBWebNewTabChild.sys.mjs",
        events: {
          "PacBWebNewTab:Send": { capture: true, wantUntrusted: true },
        },
      },
      matches: ["about:home*", "about:newtab*"],
      remoteTypes: ["privilegedabout"],
    });
  },

  get wallpaperPath() {
    return PathUtils.join(PathUtils.profileDir, WALLPAPER_FILE);
  },

  get wallpaper() {
    let value = Services.prefs.getStringPref(`${BRANCH}wallpaper`, "none");
    return value == "custom" || WALLPAPERS.includes(value) ? value : "none";
  },

  set wallpaper(value) {
    Services.prefs.setStringPref(`${BRANCH}wallpaper`, value);
  },

  /** @returns {Shortcut[]} */
  get shortcuts() {
    try {
      return this._validate(
        JSON.parse(Services.prefs.getStringPref(`${BRANCH}shortcuts.list`, ""))
      );
    } catch {
      return [];
    }
  },

  set shortcuts(list) {
    Services.prefs.setStringPref(
      `${BRANCH}shortcuts.list`,
      JSON.stringify(this._validate(list))
    );
  },

  _validate(list) {
    if (!Array.isArray(list)) {
      return [];
    }
    let valid = [];
    for (let item of list) {
      let url = this.parseAddress(item?.url);
      if (url) {
        let title = String(item.title ?? "").trim();
        valid.push({ title: (title || url.host).slice(0, 80), url: url.href });
      }
    }
    return valid.slice(0, MAX_SHORTCUTS);
  },

  /**
   * @param {string} text An address, with or without https://.
   * @returns {URL|null}
   */
  parseAddress(text) {
    text = String(text ?? "").trim();
    if (!text) {
      return null;
    }
    let url =
      URL.parse(text) ??
      (/\s/.test(text) ? null : URL.parse(`https://${text}`));
    if (url && !/^https?:$/.test(url.protocol)) {
      // "localhost:3000" is read as a scheme.
      url = /^(localhost|[^/:]*\.[^/:]*):\d/.test(text)
        ? URL.parse(`http://${text}`)
        : null;
    }
    return url && /^https?:$/.test(url.protocol) && url.host ? url : null;
  },

  isShown(piece) {
    return Services.prefs.getBoolPref(`${BRANCH}${piece}`, true);
  },

  show(piece, isShown) {
    if (PIECES.includes(piece)) {
      Services.prefs.setBoolPref(`${BRANCH}${piece}`, !!isShown);
    }
  },

  async getState() {
    let pieces = Object.fromEntries(
      PIECES.map(piece => [piece, this.isShown(piece)])
    );
    let trackers = 0;
    if (pieces.trackers) {
      try {
        trackers = await lazy.trackingDB.sumAllEvents();
      } catch (ex) {
        console.error(ex);
      }
    }
    return {
      pieces,
      trackers,
      shortcuts: this.shortcuts,
      wallpaper: this.wallpaper,
      wallpapers: WALLPAPERS,
    };
  },

  /** @returns {Promise<File|null>} The picture the user chose. */
  async getWallpaperFile() {
    try {
      return await File.createFromFileName(this.wallpaperPath);
    } catch {
      return null;
    }
  },

  /**
   * Copies a picture into the profile and uses it.
   *
   * @param {string} path
   * @returns {Promise<boolean>} Whether the file is a usable picture.
   */
  async setWallpaperFile(path) {
    let { size } = await IOUtils.stat(path);
    if (!size || size > MAX_FILE_SIZE) {
      return false;
    }
    let bytes = await IOUtils.read(path, { maxBytes: 16 });
    if (!this._isPicture(bytes)) {
      return false;
    }
    // The pages only notice a new picture when the preference changes.
    this.wallpaper = "none";
    await IOUtils.copy(path, this.wallpaperPath);
    this.wallpaper = "custom";
    return true;
  },

  _isPicture(bytes) {
    let text = String.fromCharCode(...bytes);
    return (
      text.startsWith("\x89PNG\r\n\x1a\n") ||
      text.startsWith("\xff\xd8\xff") ||
      text.startsWith("GIF8") ||
      (text.startsWith("RIFF") && text.slice(8, 12) == "WEBP") ||
      text.slice(4, 12) == "ftypavif"
    );
  },

  /**
   * @param {BrowsingContext} browsingContext Where the file picker opens.
   */
  async pickWallpaper(browsingContext) {
    let [title, failed] = await new Localization([
      "browser/pacbweb.ftl",
    ]).formatValues([
      "pacbweb-newtab-wallpaper-pick",
      "pacbweb-newtab-wallpaper-failed",
    ]);
    let picker = Cc["@mozilla.org/filepicker;1"].createInstance(
      Ci.nsIFilePicker
    );
    picker.init(browsingContext, title, Ci.nsIFilePicker.modeOpen);
    picker.appendFilters(Ci.nsIFilePicker.filterImages);
    let result = await new Promise(resolve => picker.open(resolve));
    if (
      result == Ci.nsIFilePicker.returnOK &&
      !(await this.setWallpaperFile(picker.file.path))
    ) {
      Services.prompt.alertBC(
        browsingContext,
        Services.prompt.MODAL_TYPE_TAB,
        title,
        failed
      );
    }
  },
};
