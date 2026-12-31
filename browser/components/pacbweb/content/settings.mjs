/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/** Settings groups that PacBWeb adds to about:preferences. */

import { Preferences } from "chrome://global/content/preferences/Preferences.mjs";
import { SettingGroupManager } from "chrome://browser/content/preferences/config/SettingGroupManager.mjs";

// eslint-disable-next-line import-x/no-unassigned-import
import "chrome://browser/content/pacbweb/download-rules.mjs";

const { NewTab } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/NewTab.sys.mjs"
);
const { PrivacyProfiles } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PrivacyProfiles.sys.mjs"
);
const { DEFAULT_ACCENT, Theme } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/Theme.sys.mjs"
);

function observePrefs(prefs) {
  return emitChange => {
    let observer = () => emitChange();
    for (let pref of prefs) {
      Services.prefs.addObserver(pref, observer);
    }
    return () => {
      for (let pref of prefs) {
        Services.prefs.removeObserver(pref, observer);
      }
    };
  };
}

Preferences.addSetting({
  id: "pacbwebPrivacyProfile",
  setup: observePrefs(PrivacyProfiles.prefs),
  get: () => PrivacyProfiles.current,
  set: value => PrivacyProfiles.apply(value),
});
Preferences.addSetting({
  id: "pacbwebPrivacyCustomized",
  deps: ["pacbwebPrivacyProfile"],
  visible: () => PrivacyProfiles.isCustomized,
});
Preferences.addSetting({
  id: "pacbwebPrivacyRestore",
  deps: ["pacbwebPrivacyProfile"],
  visible: () => PrivacyProfiles.isCustomized,
  onUserClick: () => PrivacyProfiles.apply(PrivacyProfiles.current),
});
Preferences.addSetting({ id: "pacbwebMaliciousSites" });

Preferences.addSetting({
  id: "pacbwebThemeMode",
  setup: observePrefs(["pacbweb.theme.mode"]),
  get: () => Theme.mode,
  set: value => (Theme.mode = value),
});
Preferences.addSetting({
  id: "pacbwebThemeAccent",
  setup: observePrefs(["pacbweb.theme.accent"]),
  get: () => Theme.accent || DEFAULT_ACCENT,
  set: value => (Theme.accent = value),
});
Preferences.addSetting({
  id: "pacbwebThemeAccentReset",
  deps: ["pacbwebThemeAccent"],
  visible: () => !!Theme.accent,
  onUserClick: () => (Theme.accent = ""),
});

Preferences.addAll([
  ...NewTab.PIECES.map(piece => ({
    id: `pacbweb.newtab.${piece}`,
    type: "bool",
  })),
  { id: "pacbweb.newtab.wallpaper", type: "string" },
]);
for (let piece of NewTab.PIECES) {
  Preferences.addSetting({
    id: `pacbwebNewTab-${piece}`,
    pref: `pacbweb.newtab.${piece}`,
  });
}
Preferences.addSetting({
  id: "pacbwebNewTabWallpaper",
  pref: "pacbweb.newtab.wallpaper",
});
Preferences.addSetting({
  id: "pacbwebNewTabWallpaperPick",
  onUserClick: () => NewTab.pickWallpaper(window.browsingContext.top),
});

const PREF_SIGNATURES = "xpinstall.signatures.required";
let refreshUnsignedAddons;
Preferences.addSetting({
  id: "pacbwebUnsignedAddons",
  setup: emitChange => {
    refreshUnsignedAddons = emitChange;
    return observePrefs([PREF_SIGNATURES])(emitChange);
  },
  get: () => !Services.prefs.getBoolPref(PREF_SIGNATURES, true),
  set: async value => {
    if (value && !(await confirmUnsignedAddons())) {
      refreshUnsignedAddons();
      return;
    }
    Services.prefs.setBoolPref(PREF_SIGNATURES, !value);
  },
});
Preferences.addSetting({
  id: "pacbwebUnsignedAddonsWarning",
  deps: ["pacbwebUnsignedAddons"],
  visible: ({ pacbwebUnsignedAddons }) => pacbwebUnsignedAddons.value,
});

async function confirmUnsignedAddons() {
  let [title, text, button] = await document.l10n.formatValues([
    "pacbweb-unsigned-addons-confirm-title",
    "pacbweb-unsigned-addons-confirm-text",
    "pacbweb-unsigned-addons-confirm-button",
  ]);
  let prompts = Services.prompt;
  let result = await prompts.asyncConfirmEx(
    window.browsingContext,
    prompts.MODAL_TYPE_CONTENT,
    title,
    text,
    prompts.BUTTON_TITLE_IS_STRING * prompts.BUTTON_POS_0 +
      prompts.BUTTON_TITLE_CANCEL * prompts.BUTTON_POS_1 +
      prompts.BUTTON_POS_1_DEFAULT,
    button,
    null,
    null,
    null,
    false
  );
  return result.getProperty("buttonNumClicked") == 0;
}

Preferences.addAll([{ id: "pacbweb.vim.enabled", type: "bool" }]);
Preferences.addSetting({ id: "pacbwebVim", pref: "pacbweb.vim.enabled" });

Preferences.addAll([
  { id: "pacbweb.downloads.maxActive", type: "int" },
  { id: "pacbweb.downloads.maxKilobytesPerSecond", type: "int" },
]);
for (let [id, pref, max] of [
  ["pacbwebDownloadsActive", "pacbweb.downloads.maxActive", 99],
  [
    "pacbwebDownloadsSpeed",
    "pacbweb.downloads.maxKilobytesPerSecond",
    10000000,
  ],
]) {
  Preferences.addSetting({
    id,
    pref,
    set: value => Math.min(Math.max(parseInt(value, 10) || 0, 0), max),
  });
}
Preferences.addSetting({ id: "pacbwebDownloadsRules" });

SettingGroupManager.registerGroups({
  pacbwebDownloads: {
    l10nId: "pacbweb-downloads-settings",
    headingLevel: 2,
    items: [
      {
        id: "pacbwebDownloadsActive",
        l10nId: "pacbweb-downloads-active",
        control: "moz-input-number",
        controlAttrs: { min: 0, max: 99 },
      },
      {
        id: "pacbwebDownloadsSpeed",
        l10nId: "pacbweb-downloads-speed",
        control: "moz-input-number",
        controlAttrs: { min: 0 },
      },
      {
        id: "pacbwebDownloadsRules",
        control: "pacbweb-download-rules",
      },
    ],
  },
  pacbwebVim: {
    l10nId: "pacbweb-vim-settings",
    headingLevel: 2,
    items: [{ id: "pacbwebVim", l10nId: "pacbweb-vim-settings-enabled" }],
  },
  home: {
    l10nId: "pacbweb-newtab-settings",
    headingLevel: 2,
    items: [
      ...NewTab.PIECES.map(piece => ({
        id: `pacbwebNewTab-${piece}`,
        l10nId: `pacbweb-newtab-settings-${piece}`,
      })),
      {
        id: "pacbwebNewTabWallpaper",
        l10nId: "pacbweb-newtab-settings-wallpaper",
        control: "moz-select",
        options: ["none", ...NewTab.WALLPAPERS, "custom"].map(value => ({
          value,
          l10nId: `pacbweb-newtab-settings-wallpaper-${value}`,
        })),
      },
      {
        id: "pacbwebNewTabWallpaperPick",
        l10nId: "pacbweb-newtab-settings-wallpaper-pick",
        control: "moz-button",
      },
    ],
  },
  pacbwebPrivacy: {
    l10nId: "pacbweb-settings-privacy",
    iconSrc: "chrome://browser/skin/preferences/category-privacy-security.svg",
    headingLevel: 2,
    items: [
      {
        id: "pacbwebPrivacyProfile",
        control: "moz-radio-group",
        l10nId: "pacbweb-privacy-profile",
        options: PrivacyProfiles.names.map(profile => ({
          value: profile,
          l10nId: `pacbweb-privacy-${profile}`,
        })),
      },
      {
        id: "pacbwebPrivacyCustomized",
        control: "moz-message-bar",
        l10nId: "pacbweb-privacy-customized",
        controlAttrs: { role: "status" },
      },
      {
        id: "pacbwebPrivacyRestore",
        control: "moz-button",
        l10nId: "pacbweb-privacy-restore",
      },
    ],
  },
  pacbwebAddons: {
    l10nId: "pacbweb-addons-settings",
    headingLevel: 2,
    items: [
      { id: "pacbwebUnsignedAddons", l10nId: "pacbweb-unsigned-addons" },
      {
        id: "pacbwebUnsignedAddonsWarning",
        control: "moz-message-bar",
        l10nId: "pacbweb-unsigned-addons-warning",
        controlAttrs: { type: "warning" },
      },
    ],
  },
  pacbwebTheme: {
    l10nId: "pacbweb-settings-theme",
    iconSrc: "chrome://browser/skin/customize.svg",
    headingLevel: 2,
    items: [
      {
        id: "pacbwebThemeMode",
        control: "moz-radio-group",
        l10nId: "pacbweb-theme",
        options: Theme.modes.map(mode => ({
          value: mode,
          l10nId: `pacbweb-theme-${mode}`,
        })),
      },
      {
        id: "pacbwebThemeAccent",
        control: "moz-input-color",
        l10nId: "pacbweb-theme-accent",
      },
      {
        id: "pacbwebThemeAccentReset",
        control: "moz-button",
        l10nId: "pacbweb-theme-accent-reset",
      },
    ],
  },
});
