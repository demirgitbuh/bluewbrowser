/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  JSONFile: "resource://gre/modules/JSONFile.sys.mjs",
});
ChromeUtils.defineLazyGetter(
  lazy,
  "l10n",
  () => new Localization(["browser/pacbweb.ftl"])
);

const FILE = "pacbweb-reader-notes.json";
const TOPIC = "pacbweb-reader-notes-changed";
const MAX_ITEMS = 2000;
const MAX_TEXT = 20000;
const MAX_TITLE = 1000;

/**
 * @typedef {object} Note
 * @property {string} id A UUID.
 * @property {string} quote The highlighted text.
 * @property {number} start Where it starts in the text of the article.
 * @property {string} note What the user wrote about it, can be empty.
 * @property {number} created When it was made, in milliseconds.
 */

/** Highlights and notes in reader mode. They are only stored in the profile. */
export const ReaderNotes = {
  TOPIC,
  FILE,

  /** Writes changes that are not saved yet. */
  async flush() {
    if (this._file?.dataReady) {
      await this._file._save();
    }
  },

  _private: new Map(),

  init() {
    ChromeUtils.registerWindowActor("PacBWebReaderNotes", {
      parent: {
        esModuleURI:
          "moz-src:///browser/components/pacbweb/actors/PacBWebReaderNotesParent.sys.mjs",
      },
      child: {
        esModuleURI:
          "moz-src:///browser/components/pacbweb/actors/PacBWebReaderNotesChild.sys.mjs",
        events: {
          AboutReaderContentReady: { wantUntrusted: true },
        },
      },
      matches: ["about:reader*"],
      messageManagerGroups: ["browsers"],
      safeForUntrustedWebProcess: true,
    });
    Services.obs.addObserver(
      () => this._private.clear(),
      "last-pb-context-exited"
    );
  },

  addToWindow(win) {
    if (!win.toolbar.visible) {
      return;
    }
    let doc = win.document;
    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");
    let item = doc.createXULElement("menuitem");
    item.id = "pacbweb-menu-export-notes";
    doc.l10n.setAttributes(item, "pacbweb-notes-export-all");
    item.addEventListener("command", () => this.exportAll(win));
    let popup = doc.getElementById("menu_ToolsPopup");
    popup.prepend(item);
    popup.addEventListener("popupshowing", event => {
      if (event.target == popup) {
        item.disabled = true;
        this.count().then(count => {
          item.disabled = !count;
        });
      }
    });
  },

  _file: null,

  async _store() {
    if (!this._file) {
      this._file = new lazy.JSONFile({
        path: PathUtils.join(PathUtils.profileDir, FILE),
        dataPostProcessor: data => ({
          version: 1,
          articles: { ...data.articles },
        }),
      });
    }
    await this._file.load();
    return this._file;
  },

  /**
   * The address that notes are stored for.
   *
   * @param {string} url The address of the reader page.
   * @returns {string?} null when there is no web page behind it.
   */
  articleURL(url) {
    let address = URL.parse(url)?.searchParams.get("url");
    let article = address && URL.parse(address);
    if (!article || !/^(https?|file):$/.test(article.protocol)) {
      return null;
    }
    article.hash = "";
    return article.href;
  },

  _clean(items) {
    if (!Array.isArray(items)) {
      return [];
    }
    return items
      .slice(0, MAX_ITEMS)
      .filter(item => typeof item?.quote == "string" && item.quote.trim())
      .map(({ id, quote, start, note, created }) => ({
        id: /^[\w-]{1,64}$/.test(id)
          ? id
          : Services.uuid.generateUUID().toString().slice(1, -1),
        quote: quote.slice(0, MAX_TEXT),
        start: Number.isInteger(start) && start >= 0 ? start : 0,
        note: String(note ?? "").slice(0, MAX_TEXT),
        created: Number.isFinite(created) ? created : Date.now(),
      }));
  },

  /**
   * @param {string} url From articleURL().
   * @param {boolean} isPrivate
   * @returns {Promise<Note[]>}
   */
  async load(url, isPrivate) {
    if (isPrivate) {
      return this._private.get(url)?.items ?? [];
    }
    let { data } = await this._store();
    return this._clean(data.articles[url]?.items);
  },

  async save(url, isPrivate, { title, items }) {
    items = this._clean(items);
    title = String(title ?? "").slice(0, MAX_TITLE);
    if (isPrivate) {
      this._private.set(url, { title, items });
      return;
    }
    let file = await this._store();
    if (items.length) {
      file.data.articles[url] = { title, items };
    } else {
      delete file.data.articles[url];
    }
    file.saveSoon();
    Services.obs.notifyObservers(null, TOPIC, url);
  },

  async count() {
    let { data } = await this._store();
    return Object.keys(data.articles).length;
  },

  /**
   * @param {string} text
   * @returns {string} The text without characters that Markdown would act on.
   */
  _escape(text) {
    return text.replace(/[\\`*_[\]<>#|~]/g, "\\$&");
  },

  toMarkdown(url, { title, items }) {
    let quoted = text =>
      this._escape(text.trim())
        .split(/\r?\n/)
        .map(line => `> ${line.trim()}`)
        .join("\n");
    let parts = [
      `# ${this._escape(title.trim().replace(/\s+/g, " ")) || url}`,
      `<${url.replace(/[<>]/g, encodeURIComponent)}>`,
    ];
    for (let { quote, note } of items.toSorted((a, b) => a.start - b.start)) {
      parts.push(quoted(quote));
      if (note.trim()) {
        parts.push(note.trim());
      }
    }
    return parts.join("\n\n") + "\n";
  },

  async exportArticle(win, url, isPrivate) {
    let article = isPrivate
      ? this._private.get(url)
      : (await this._store()).data.articles[url];
    if (article) {
      await this._saveAs(win, article.title, this.toMarkdown(url, article));
    }
  },

  async exportAll(win) {
    let { data } = await this._store();
    let [title] = await lazy.l10n.formatValues(["pacbweb-notes-file-name"]);
    await this._saveAs(
      win,
      title,
      Object.entries(data.articles)
        .map(([url, article]) => this.toMarkdown(url, article))
        .join("\n---\n\n")
    );
  },

  async _saveAs(win, name, text) {
    let picker = Cc["@mozilla.org/filepicker;1"].createInstance(
      Ci.nsIFilePicker
    );
    let title = await lazy.l10n.formatValue("pacbweb-notes-save-title");
    picker.init(win.browsingContext, title, Ci.nsIFilePicker.modeSave);
    picker.appendFilter("Markdown", "*.md");
    picker.defaultExtension = "md";
    picker.defaultString =
      (name.replace(/[\p{C}\\/:*?"<>|]+/gu, " ").trim() || "notes").slice(
        0,
        80
      ) + ".md";
    let result = await new Promise(resolve => picker.open(resolve));
    if (result != Ci.nsIFilePicker.returnCancel) {
      await IOUtils.writeUTF8(picker.file.path, text);
    }
  },
};
