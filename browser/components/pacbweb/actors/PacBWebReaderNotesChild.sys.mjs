/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  setTimeout: "resource://gre/modules/Timer.sys.mjs",
  clearTimeout: "resource://gre/modules/Timer.sys.mjs",
});

const HIGHLIGHT = "pacbweb-note";

/**
 * Where a quote is in a text. The article can have changed since the quote was
 * stored, so the closest match to its old place is used.
 *
 * @param {string} text
 * @param {string} quote
 * @param {number} start
 * @returns {number} -1 if it is gone.
 */
export function findQuote(text, quote, start) {
  if (text.startsWith(quote, start)) {
    return start;
  }
  let after = text.indexOf(quote, start);
  let before = text.lastIndexOf(quote, start);
  if (after < 0 || before < 0) {
    return Math.max(after, before);
  }
  return after - start < start - before ? after : before;
}

/** Highlights text in reader mode and shows the notes next to the article. */
export class PacBWebReaderNotesChild extends JSWindowActorChild {
  #items = [];
  #ranges = new Map();
  #lastRange = null;
  #saveTimer = 0;
  #elements = {};

  async handleEvent({ type }) {
    if (type != "AboutReaderContentReady" || this.#elements.panel) {
      return;
    }
    this.#build();
    try {
      this.#items = await this.sendQuery("Load");
    } catch {
      return;
    }
    if (this.document) {
      this.#showHighlights();
      this.#showList();
    }
  }

  didDestroy() {
    lazy.clearTimeout(this.#saveTimer);
  }

  get #content() {
    return this.document.querySelector(".moz-reader-content");
  }

  #create(name, l10nId, properties = {}) {
    let element = this.document.createElement(name);
    if (l10nId) {
      this.document.l10n.setAttributes(element, l10nId);
    }
    for (let [key, value] of Object.entries(properties)) {
      element[key] = value;
    }
    return element;
  }

  #build() {
    let { document } = this;
    document.head.append(
      this.#create("link", null, {
        rel: "localization",
        href: "browser/pacbweb.ftl",
      }),
      this.#create("link", null, {
        rel: "stylesheet",
        href: "chrome://browser/content/pacbweb/reader-notes.css",
      })
    );

    let button = (l10nId, onClick) => {
      let element = this.#create("button", l10nId, { type: "button" });
      element.addEventListener("click", onClick);
      return element;
    };
    let highlight = button("pacbweb-notes-highlight", () => this.#add());
    let note = button("pacbweb-notes-add", () => this.#add(true));
    // Pressing a button must not take the selection away.
    let bar = this.#create("div", null, { id: "pacbweb-notes-bar" });
    bar.append(highlight, note);
    bar.addEventListener("mousedown", event => event.preventDefault());

    let toggle = button("pacbweb-notes-toggle", () => this.#toggle());
    toggle.id = "pacbweb-notes-toggle";
    toggle.className = "toolbar-button";
    toggle.setAttribute("aria-expanded", "false");
    document.querySelector(".reader-controls").append(toggle);

    let panel = this.#create("aside", "pacbweb-notes-panel", {
      id: "pacbweb-notes-panel",
      hidden: true,
    });
    let heading = this.#create("h2", "pacbweb-notes-heading");
    let empty = this.#create("p", "pacbweb-notes-empty");
    let list = this.#create("ul");
    let save = button("pacbweb-notes-export", () => {
      this.#save();
      this.sendAsyncMessage("Export");
    });
    panel.append(heading, empty, list, save);
    panel.addEventListener("keydown", event => {
      if (event.key == "Escape") {
        event.stopPropagation();
        this.#toggle(false);
        toggle.focus();
      }
    });
    document.body.append(bar, panel);
    this.#elements = { bar, toggle, panel, empty, list, save };
    bar.hidden = true;

    document.addEventListener("selectionchange", () => this.#onSelection());
  }

  #onSelection() {
    let selection = this.contentWindow.getSelection();
    let { bar } = this.#elements;
    let range = selection.rangeCount && selection.getRangeAt(0);
    let isUsable =
      range &&
      !range.collapsed &&
      this.#content.contains(range.commonAncestorContainer) &&
      range.toString().trim();
    this.#lastRange = isUsable ? range.cloneRange() : null;
    bar.hidden = !isUsable;
    if (isUsable) {
      let { right, bottom } = range.getBoundingClientRect();
      let win = this.contentWindow;
      let left = Math.min(right, win.innerWidth - bar.offsetWidth - 8);
      bar.style.left = `${Math.max(left, 8) + win.scrollX}px`;
      bar.style.top = `${bottom + 8 + win.scrollY}px`;
    }
  }

  #toggle(isOpen = this.#elements.panel.hidden) {
    let { panel, toggle } = this.#elements;
    panel.hidden = !isOpen;
    toggle.setAttribute("aria-expanded", isOpen);
  }

  #add(withNote = false) {
    let range = this.#lastRange;
    if (!range) {
      return;
    }
    let before = this.document.createRange();
    before.selectNodeContents(this.#content);
    before.setEnd(range.startContainer, range.startOffset);
    let item = {
      id: Services.uuid.generateUUID().toString().slice(1, -1),
      quote: range.toString(),
      start: before.toString().length,
      note: "",
      created: Date.now(),
    };
    this.#items.push(item);
    this.contentWindow.getSelection().removeAllRanges();
    this.#showHighlights();
    this.#showList();
    this.#save();
    if (withNote) {
      this.#toggle(true);
      this.document
        .querySelector(`#pacbweb-notes-panel [data-id="${item.id}"] textarea`)
        .focus();
    }
  }

  #save() {
    lazy.clearTimeout(this.#saveTimer);
    this.#saveTimer = 0;
    this.sendAsyncMessage("Save", {
      title: this.document.querySelector(".reader-title").textContent,
      items: this.#items,
    });
  }

  #saveSoon() {
    lazy.clearTimeout(this.#saveTimer);
    this.#saveTimer = lazy.setTimeout(() => this.#save(), 300);
  }

  /**
   * @param {number} start
   * @param {number} end
   * @returns {Range} The part of the article between two text positions.
   */
  #rangeOf(start, end) {
    let { document } = this;
    let walker = document.createTreeWalker(
      this.#content,
      this.contentWindow.NodeFilter.SHOW_TEXT
    );
    let range = document.createRange();
    let position = 0;
    let hasStart = false;
    while (walker.nextNode()) {
      let node = walker.currentNode;
      let next = position + node.length;
      if (!hasStart && start < next) {
        range.setStart(node, start - position);
        hasStart = true;
      }
      if (hasStart && end <= next) {
        range.setEnd(node, end - position);
        break;
      }
      position = next;
    }
    return range;
  }

  #showHighlights() {
    let win = this.contentWindow;
    let text = this.#content.textContent;
    this.#ranges.clear();
    for (let { id, quote, start } of this.#items) {
      let place = findQuote(text, quote, start);
      if (place >= 0) {
        this.#ranges.set(id, this.#rangeOf(place, place + quote.length));
      }
    }
    // Drawn by the browser, so the article itself is not changed.
    win.CSS.highlights.set(
      HIGHLIGHT,
      new win.Highlight(...this.#ranges.values())
    );
  }

  #showList() {
    let { list, empty, save } = this.#elements;
    empty.hidden = !!this.#items.length;
    save.hidden = !this.#items.length;
    let items = this.#items.toSorted((a, b) => a.start - b.start);
    list.replaceChildren(
      ...items.map(item => {
        let row = this.#create("li");
        row.dataset.id = item.id;
        let range = this.#ranges.get(item.id);
        let quote = this.#create("button", null, {
          type: "button",
          className: "quote",
          textContent: item.quote,
          disabled: !range,
        });
        quote.addEventListener("click", () =>
          range.startContainer.parentElement.scrollIntoView({
            block: "center",
          })
        );
        let note = this.#create("textarea", "pacbweb-notes-text", {
          value: item.note,
          rows: 2,
        });
        note.addEventListener("input", () => {
          item.note = note.value;
          this.#saveSoon();
        });
        note.addEventListener("change", () => this.#save());
        let remove = this.#create("button", "pacbweb-notes-remove", {
          type: "button",
        });
        remove.addEventListener("click", () => {
          this.#items = this.#items.filter(({ id }) => id != item.id);
          this.#showHighlights();
          this.#showList();
          this.#save();
        });
        row.append(quote);
        if (!range) {
          row.append(this.#create("p", "pacbweb-notes-missing"));
        }
        row.append(note, remove);
        return row;
      })
    );
  }
}
