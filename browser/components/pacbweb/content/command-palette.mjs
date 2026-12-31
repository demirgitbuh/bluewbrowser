/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { CommandPalette } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/CommandPalette.sys.mjs"
);
const { Motion } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/Motion.sys.mjs"
);

const HTML = "http://www.w3.org/1999/xhtml";
const ID = "pacbweb-palette";
const ICONS = {
  tab: "chrome://global/skin/icons/defaultFavicon.svg",
  workspace: "resource://usercontext-content/circle.svg",
  command: "chrome://browser/content/pacbweb/command.svg",
  setting: "chrome://global/skin/icons/settings.svg",
};
const STYLE = "chrome://browser/content/pacbweb/command-palette.css";

/**
 * Opens the palette, or closes it when it is open.
 *
 * @param {Window} win
 */
export async function openPalette(win) {
  let doc = win.document;
  let existing = doc.getElementById(ID);
  if (existing) {
    existing.close();
    return;
  }

  let element = (tag, className, l10nId) => {
    let node = doc.createElementNS(HTML, tag);
    if (className) {
      node.className = className;
    }
    if (l10nId) {
      doc.l10n.setAttributes(node, l10nId);
    }
    return node;
  };

  let style = element("link");
  style.rel = "stylesheet";
  style.href = STYLE;

  let input = element(
    "input",
    "pacbweb-palette-input",
    "pacbweb-palette-input"
  );
  input.type = "text";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-controls", `${ID}-list`);
  input.setAttribute("aria-autocomplete", "list");
  let list = element("ul", "pacbweb-palette-list", "pacbweb-palette-results");
  list.id = `${ID}-list`;
  list.setAttribute("role", "listbox");
  let empty = element("p", "pacbweb-palette-empty", "pacbweb-palette-empty");
  empty.hidden = true;
  empty.setAttribute("role", "status");

  let dialog = element("dialog", "", "pacbweb-palette");
  dialog.id = ID;
  dialog.append(style, input, list, empty);

  let items = [];
  let results = [];
  let selected = 0;

  let select = index => {
    list.children[selected]?.removeAttribute("aria-selected");
    selected = index;
    let row = list.children[selected];
    if (row) {
      row.setAttribute("aria-selected", "true");
      row.scrollIntoView({ block: "nearest" });
      input.setAttribute("aria-activedescendant", row.id);
    } else {
      input.removeAttribute("aria-activedescendant");
    }
  };

  let update = () => {
    results = CommandPalette.search(items, input.value);
    list.replaceChildren(
      ...results.map((item, index) => {
        let row = element("li");
        row.id = `${ID}-${index}`;
        row.setAttribute("role", "option");
        let icon = element("img", "pacbweb-palette-icon");
        icon.alt = "";
        icon.src = item.icon || ICONS[item.type];
        let title = element("span", "pacbweb-palette-title");
        title.textContent = item.title;
        title.classList.toggle("wide", !item.detail);
        let type = element(
          "span",
          "pacbweb-palette-type",
          `pacbweb-palette-type-${item.type}`
        );
        row.append(icon, title);
        if (item.detail) {
          let detail = element("span", "pacbweb-palette-detail");
          detail.textContent = item.detail;
          row.append(detail);
        }
        row.append(type);
        return row;
      })
    );
    empty.hidden = !!results.length || !items.length;
    select(0);
  };

  let run = index => {
    let item = results[index];
    if (item) {
      dialog.close();
      item.run();
    }
  };

  input.addEventListener("input", update);
  input.addEventListener("keydown", event => {
    let step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[
      event.key
    ];
    if (step && results.length) {
      event.preventDefault();
      let next = selected + step;
      if (Math.abs(step) == 1) {
        next = (next + results.length) % results.length;
      }
      select(Math.max(0, Math.min(results.length - 1, next)));
    } else if (event.key == "Enter" && !event.isComposing) {
      event.preventDefault();
      run(selected);
    }
  });
  list.addEventListener("click", event => {
    let row = event.target.closest("li");
    if (row) {
      run([...list.children].indexOf(row));
    }
  });
  dialog.addEventListener("mousedown", event => {
    if (event.target == dialog) {
      dialog.close();
    } else if (event.target != input) {
      event.preventDefault();
    }
  });
  dialog.addEventListener("close", () => dialog.remove());

  doc.body.append(dialog);
  dialog.showModal();
  input.focus();
  Motion.enter(dialog, "translateY(-8px)");

  items = await CommandPalette.collect(win);
  if (dialog.open) {
    update();
  }
}
