/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { FirstRun } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/FirstRun.sys.mjs"
);
const { PrivacyProfiles } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PrivacyProfiles.sys.mjs"
);
const { Theme } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/Theme.sys.mjs"
);

const PREF_VERTICAL = "sidebar.verticalTabs";
const DEFAULT_ACCENT = "#39b8f5";

const $ = id => document.getElementById(id);
const result = window.arguments?.[0] ?? {};
const steps = [...document.querySelectorAll("section")];
let current = 0;

/** Each choice is applied at once, so the window behind is a live preview. */
const choices = {
  privacy: {
    get: () => PrivacyProfiles.current,
    set: value => PrivacyProfiles.apply(value),
  },
  dns: {
    get: () => FirstRun.dnsProvider,
    set: value => (FirstRun.dnsProvider = value),
  },
  layout: {
    get: () =>
      Services.prefs.getBoolPref(PREF_VERTICAL) ? "vertical" : "horizontal",
    set: value =>
      Services.prefs.setBoolPref(PREF_VERTICAL, value == "vertical"),
  },
  theme: {
    get: () => Theme.mode,
    set: value => (Theme.mode = value),
  },
};

function show(index) {
  current = index;
  steps.forEach((step, i) => (step.hidden = i != index));
  $("back").hidden = index == 0;
  document.l10n.setAttributes(
    $("next"),
    index == steps.length - 1
      ? "pacbweb-firstrun-done"
      : "pacbweb-firstrun-next"
  );
  document.l10n.setAttributes($("progress"), "pacbweb-firstrun-progress", {
    step: index + 1,
    total: steps.length,
  });
  steps[index]
    .querySelector("moz-radio[checked], moz-visual-picker-item[checked]")
    ?.focus();
}

for (let [id, { get, set }] of Object.entries(choices)) {
  $(id).value = get();
  $(id).addEventListener("change", () => set($(id).value));
}

$("accent").value = Theme.accent || DEFAULT_ACCENT;
$("accent").addEventListener("change", () => {
  Theme.accent = $("accent").value;
});
$("accent-reset").addEventListener("click", () => {
  Theme.accent = "";
  $("accent").value = DEFAULT_ACCENT;
});

$("back").addEventListener("click", () => show(current - 1));
$("next").addEventListener("click", () => {
  if (current == steps.length - 1) {
    window.close();
  } else {
    show(current + 1);
  }
});
$("skip").addEventListener("click", () => window.close());
$("import").addEventListener("click", () => {
  result.openImport = true;
  window.close();
});

show(0);
