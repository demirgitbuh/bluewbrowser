/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const $ = id => document.getElementById(id);

let state = null;
let customWallpaper = null;
let edited = -1;
let clockTimer = 0;

function send(message, data) {
  window.dispatchEvent(
    new CustomEvent("PacBWebNewTab:Send", { detail: { name: message, data } })
  );
}

function updateClock() {
  clearTimeout(clockTimer);
  if (!state?.pieces.clock || document.visibilityState != "visible") {
    return;
  }
  let now = new Date();
  $("time").textContent = now.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  $("time").dateTime = now.toISOString();
  $("date").textContent = now.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  clockTimer = setTimeout(updateClock, 60000 - (now.getTime() % 60000) + 50);
}

function moveShortcut(from, to) {
  let list = [...state.shortcuts];
  let [item] = list.splice(from, 1);
  list.splice(to, 0, item);
  send("SetShortcuts", list);
}

function createShortcut({ title, url }, index) {
  let item = document.createElement("li");
  item.draggable = true;

  let link = document.createElement("a");
  link.href = url;
  link.draggable = false;
  let icon = document.createElement("img");
  icon.src = `page-icon:${url}`;
  icon.alt = "";
  let label = document.createElement("span");
  label.textContent = title;
  link.append(icon, label);

  let edit = document.createElement("button");
  edit.type = "button";
  edit.className = "ghost-button edit";
  document.l10n.setAttributes(edit, "pacbweb-newtab-shortcut-edit", { title });
  edit.addEventListener("click", () => openEditor(index));

  item.append(link, edit);
  item.addEventListener("dragstart", event => {
    event.dataTransfer.setData("application/x-pacbweb-shortcut", String(index));
    event.dataTransfer.effectAllowed = "move";
  });
  item.addEventListener("dragover", event => {
    if (event.dataTransfer.types.includes("application/x-pacbweb-shortcut")) {
      event.preventDefault();
    }
  });
  item.addEventListener("drop", event => {
    let from = event.dataTransfer.getData("application/x-pacbweb-shortcut");
    if (from) {
      event.preventDefault();
      moveShortcut(Number(from), index);
    }
  });
  item.addEventListener("keydown", event => {
    let step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || !event.altKey || !event.shiftKey) {
      return;
    }
    event.preventDefault();
    let target = index + (document.dir == "rtl" ? -step : step);
    if (target >= 0 && target < state.shortcuts.length) {
      focusAfterUpdate = target;
      moveShortcut(index, target);
    }
  });
  return item;
}

let focusAfterUpdate = -1;

function updateShortcuts() {
  let list = $("shortcuts").querySelector("ul");
  let add = document.createElement("li");
  let button = document.createElement("button");
  button.type = "button";
  button.id = "add";
  document.l10n.setAttributes(button, "pacbweb-newtab-shortcut-add");
  button.addEventListener("click", () => openEditor(-1));
  add.append(button);
  list.replaceChildren(...state.shortcuts.map(createShortcut), add);
  if (focusAfterUpdate >= 0) {
    list.children[focusAfterUpdate]?.querySelector("a")?.focus();
    focusAfterUpdate = -1;
  }
}

function openEditor(index) {
  edited = index;
  let item = state.shortcuts[index];
  document.l10n.setAttributes(
    $("editor-title"),
    item ? "pacbweb-newtab-shortcut-edit-title" : "pacbweb-newtab-shortcut-add"
  );
  $("editor-name").value = item?.title ?? "";
  $("editor-address").value = item?.url ?? "";
  $("editor-remove").hidden = !item;
  $("editor-error").hidden = true;
  $("editor").showModal();
  $(item ? "editor-name" : "editor-address").focus();
}

function parseAddress(text) {
  text = text.trim();
  let url = /^https?:\/\//i.test(text)
    ? URL.parse(text)
    : URL.parse(
        `${/^(localhost|127\.|\[::1\])/.test(text) ? "http" : "https"}://${text}`
      );
  return url?.host && !/\s/.test(text) ? url.href : null;
}

function setUpEditor() {
  $("editor")
    .querySelector("form")
    .addEventListener("submit", event => {
      let url = parseAddress($("editor-address").value);
      if (!url) {
        event.preventDefault();
        $("editor-error").hidden = false;
        $("editor-address").focus();
        return;
      }
      let list = [...state.shortcuts];
      let item = { title: $("editor-name").value, url };
      if (edited < 0) {
        list.push(item);
      } else {
        list[edited] = item;
      }
      send("SetShortcuts", list);
    });
  $("editor-cancel").addEventListener("click", () => $("editor").close());
  $("editor-remove").addEventListener("click", () => {
    send("SetShortcuts", state.shortcuts.toSpliced(edited, 1));
    $("editor").close();
  });
}

function updatePanel() {
  if (!$("pieces").childElementCount) {
    for (let piece of Object.keys(state.pieces)) {
      let label = document.createElement("label");
      let input = document.createElement("input");
      input.type = "checkbox";
      input.dataset.piece = piece;
      input.addEventListener("change", () =>
        send("SetPiece", { piece, isShown: input.checked })
      );
      let text = document.createElement("span");
      document.l10n.setAttributes(text, `pacbweb-newtab-show-${piece}`);
      label.append(input, text);
      $("pieces").append(label);
    }
    for (let id of ["none", ...state.wallpapers]) {
      let label = document.createElement("label");
      let input = document.createElement("input");
      input.type = "radio";
      input.name = "wallpaper";
      input.value = id;
      document.l10n.setAttributes(input, `pacbweb-newtab-wallpaper-${id}`);
      input.addEventListener("change", () => send("SetWallpaper", id));
      label.className = "wallpaper";
      label.dataset.wallpaper = id;
      label.append(input);
      $("wallpapers").append(label);
    }
    $("pick").addEventListener("click", () => send("PickWallpaper"));
  }
  for (let input of $("pieces").querySelectorAll("input")) {
    input.checked = state.pieces[input.dataset.piece];
  }
  for (let input of $("wallpapers").querySelectorAll("input")) {
    input.checked = state.wallpaper == input.value;
  }
}

function updateWallpaper() {
  let root = document.documentElement;
  root.dataset.wallpaper = state.wallpaper;
  if (state.wallpaper == "custom") {
    send("GetWallpaper");
  } else if (customWallpaper) {
    URL.revokeObjectURL(customWallpaper);
    customWallpaper = null;
    document.body.style.removeProperty("background-image");
  }
}

function showCustomWallpaper(file) {
  if (customWallpaper) {
    URL.revokeObjectURL(customWallpaper);
    customWallpaper = null;
  }
  if (file && state.wallpaper == "custom") {
    customWallpaper = URL.createObjectURL(file);
    document.body.style.backgroundImage = `url("${customWallpaper}")`;
  }
}

function update(newState) {
  let previous = state;
  state = newState;
  for (let [piece, isShown] of Object.entries(state.pieces)) {
    $(piece).hidden = !isShown;
  }
  updateClock();
  updatePanel();
  if (JSON.stringify(previous?.shortcuts) != JSON.stringify(state.shortcuts)) {
    updateShortcuts();
  }
  if (previous?.wallpaper != state.wallpaper) {
    updateWallpaper();
  }
  document.l10n.setAttributes($("trackers"), "pacbweb-newtab-trackers", {
    count: state.trackers,
  });
  document.body.hidden = false;
}

window.addEventListener("PacBWebNewTab:Receive", ({ detail }) => {
  if (detail.name == "State") {
    update(detail.data);
  } else if (detail.name == "Wallpaper") {
    showCustomWallpaper(detail.data);
  }
});
document.addEventListener("visibilitychange", () => {
  updateClock();
  if (document.visibilityState == "visible") {
    send("GetState");
  }
});
setUpEditor();
send("GetState");
