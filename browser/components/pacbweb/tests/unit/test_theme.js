/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { Theme } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/Theme.sys.mjs"
);

add_task(function test_accent_contrast() {
  let steps = ["00", "33", "66", "99", "cc", "ff"];
  for (let r of steps) {
    for (let g of steps) {
      for (let b of steps) {
        let accent = `#${r}${g}${b}`;
        let { light, onLight, dark, onDark } = Theme.tones(accent);
        let worst = Math.min(
          Theme.contrast(light, "#f5f9fc"),
          Theme.contrast(light, "#ffffff"),
          Theme.contrast(light, onLight),
          Theme.contrast(dark, "#0b0f14"),
          Theme.contrast(dark, "#131a22"),
          Theme.contrast(dark, "#000000"),
          Theme.contrast(dark, "#0a0d11"),
          Theme.contrast(dark, onDark)
        );
        Assert.greaterOrEqual(worst, 4.5, `${accent} stays readable`);
      }
    }
  }
});

add_task(function test_default_palette_contrast() {
  for (let [text, surfaces] of [
    ["#e8f1f8", ["#0b0f14", "#131a22", "#000000", "#0a0d11"]],
    ["#8fa3b5", ["#0b0f14", "#131a22", "#000000", "#0a0d11"]],
    ["#39b8f5", ["#0b0f14", "#131a22", "#000000", "#0a0d11"]],
    ["#0b1620", ["#f5f9fc", "#ffffff"]],
    ["#4f6373", ["#f5f9fc", "#ffffff"]],
    ["#0b6fa4", ["#f5f9fc", "#ffffff"]],
  ]) {
    for (let surface of surfaces) {
      Assert.greaterOrEqual(Theme.contrast(text, surface), 4.5, text + surface);
    }
  }
});

add_task(function test_modes() {
  registerCleanupFunction(() => {
    Theme.uninit();
    Theme.accent = "";
    Theme.mode = "dark";
  });
  Theme.init();
  let dark = () => Services.prefs.getIntPref("ui.systemUsesDarkTheme");
  let black = () => Services.prefs.getBoolPref("pacbweb.theme.black");

  Theme.mode = "light";
  equal(dark(), 0);
  Theme.mode = "black";
  equal(dark(), 1);
  ok(black());
  Theme.mode = "dark";
  equal(dark(), 1);
  ok(!black());
  Theme.mode = "system";
  equal(
    Services.prefs.getIntPref("ui.systemUsesDarkTheme", -1),
    -1,
    "Nothing overrides the system's choice"
  );
  Assert.throws(() => (Theme.mode = "pink"), /Unknown theme/);

  Services.prefs.setStringPref("pacbweb.theme.accent", "red; } * {");
  equal(Theme.accent, "", "Only #rrggbb is accepted");
  Theme.accent = "#FF00AA";
  equal(Theme.accent, "#ff00aa");
});
