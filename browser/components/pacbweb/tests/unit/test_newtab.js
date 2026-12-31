/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { NewTab } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/NewTab.sys.mjs"
);

do_get_profile();

add_task(function test_addresses() {
  for (let [text, expected] of [
    ["example.com", "https://example.com/"],
    [" http://example.com/a b", "http://example.com/a%20b"],
    ["localhost:3000", "http://localhost:3000/"],
    ["javascript:alert(1)", undefined],
    ["file:///etc/passwd", undefined],
    ["about:config", undefined],
    ["data:text/html,x", undefined],
    ["", undefined],
    ["two words", undefined],
  ]) {
    Assert.equal(NewTab.parseAddress(text)?.href, expected, `"${text}"`);
  }
});

add_task(function test_shortcuts() {
  Assert.deepEqual(NewTab.shortcuts, [], "None by default");
  NewTab.shortcuts = [
    { title: "", url: "https://example.com/a" },
    { title: "Bad", url: "javascript:1" },
    { title: "Named", url: "https://example.org/" },
  ];
  Assert.deepEqual(NewTab.shortcuts, [
    { title: "example.com", url: "https://example.com/a" },
    { title: "Named", url: "https://example.org/" },
  ]);
  Services.prefs.setStringPref("pacbweb.newtab.shortcuts.list", "{broken");
  Assert.deepEqual(NewTab.shortcuts, [], "A damaged value is ignored");
});

add_task(async function test_wallpaper_file() {
  let text = PathUtils.join(PathUtils.tempDir, "pacbweb-not-a-picture.png");
  await IOUtils.writeUTF8(text, "<svg onload='alert(1)'/>");
  Assert.ok(!(await NewTab.setWallpaperFile(text)), "Only pictures");
  Assert.equal(NewTab.wallpaper, "none");

  let picture = PathUtils.join(PathUtils.tempDir, "pacbweb-picture.gif");
  await IOUtils.write(
    picture,
    Uint8Array.from("GIF89a and more", c => c.charCodeAt(0))
  );
  Assert.ok(await NewTab.setWallpaperFile(picture), "A picture is copied");
  Assert.equal(NewTab.wallpaper, "custom");
  Assert.equal((await NewTab.getWallpaperFile()).size, 15);
  await IOUtils.remove(text);
  await IOUtils.remove(picture);
});
