/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { CommandPalette } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/CommandPalette.sys.mjs"
);

function find(query, items) {
  return CommandPalette.search(items, query).map(item => item.title);
}

add_task(function test_normalize() {
  for (let word of ["Işık", "IŞIK", "ışık", "ISIK"]) {
    Assert.equal(CommandPalette.normalize(word), "isik", word);
  }
  Assert.equal(CommandPalette.normalize("İstanbul"), "istanbul");
});

add_task(function test_order() {
  let items = [
    { type: "history", title: "Reddit", detail: "https://www.reddit.com/" },
    { type: "history", title: "Credit cards", detail: "https://bank.example/" },
    { type: "tab", title: "Red Hat", detail: "https://redhat.example/" },
    { type: "command", title: "Restart", detail: "Tools" },
  ];
  Assert.deepEqual(
    find("red", items),
    ["Red Hat", "Reddit", "Credit cards"],
    "Open tabs first, then starts of words, then parts of words"
  );
  Assert.deepEqual(find("cards bank", items), ["Credit cards"], "Every word");
  Assert.deepEqual(find("zzz", items), [], "No match");
  Assert.deepEqual(find("(.*", items), [], "Not a regular expression");
});

add_task(function test_fuzzy() {
  let items = [
    { type: "command", title: "Switch between vertical and horizontal tabs" },
    { type: "command", title: "Downloads" },
    { type: "setting", title: "Privacy and security" },
  ];
  Assert.deepEqual(find("dwnlds", items), ["Downloads"], "Missing letters");
  Assert.deepEqual(find("pas", items), ["Privacy and security"], "Initials");
});

add_task(function test_empty_and_limit() {
  let items = Array.from({ length: 100 }, (_, i) => ({
    type: i % 2 ? "history" : "tab",
    title: `Page ${i}`,
  }));
  Assert.ok(
    CommandPalette.search(items, " ").every(item => item.type == "tab"),
    "History is not listed before something is typed"
  );
  Assert.equal(CommandPalette.search(items, "page").length, 40, "Limited");
});
