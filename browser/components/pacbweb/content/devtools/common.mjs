/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint-disable no-shadow */

import { html } from "chrome://global/content/vendor/lit.all.mjs";
import { MozLitElement } from "chrome://global/content/lit-utils.mjs";

/** A panel that is rendered into the document itself. */
export class PanelElement extends MozLitElement {
  static properties = {
    error: { state: true },
  };

  constructor() {
    super();
    this.error = null;
  }

  createRenderRoot() {
    return this;
  }

  // Shows an error with a Fluent ID, and reports any other one.
  showError(error) {
    if (!error.l10nId) {
      console.error(error);
    }
    this.error = {
      id: error.l10nId ?? "pacbweb-devtools-error",
      args: error.l10nArgs ?? { message: String(error.message ?? error) },
    };
  }

  errorTemplate() {
    return html`<p
      class="error"
      role="alert"
      ?hidden=${!this.error}
      data-l10n-id=${this.error?.id ?? "pacbweb-devtools-no-error"}
      data-l10n-args=${JSON.stringify(this.error?.args ?? {})}
    ></p>`;
  }

  /**
   * @param {string} name Of the property with the selected tab.
   * @param {Array<[string, string]>} tabs Values and Fluent IDs.
   */
  tabsTemplate(name, tabs) {
    let select = (event, step) => {
      let index = tabs.findIndex(([value]) => value == this[name]) + step;
      this[name] = tabs.at(index % tabs.length)[0];
      this.updateComplete.then(() =>
        event.target.parentNode?.querySelector("[aria-selected=true]")?.focus()
      );
    };
    return html`<div
      role="tablist"
      @keydown=${event => {
        let next = document.dir == "rtl" ? "ArrowLeft" : "ArrowRight";
        if (["ArrowLeft", "ArrowRight"].includes(event.key)) {
          select(event, event.key == next ? 1 : -1);
          event.preventDefault();
        }
      }}
    >
      ${tabs.map(
        ([value, l10nId]) =>
          html`<button
            role="tab"
            data-tab=${value}
            aria-selected=${this[name] == value}
            tabindex=${this[name] == value ? 0 : -1}
            data-l10n-id=${l10nId}
            @click=${() => (this[name] = value)}
          ></button>`
      )}
    </div>`;
  }
}

export async function copyText(text) {
  await navigator.clipboard.writeText(text);
}

/**
 * Asks for a file and reads or writes it.
 *
 * @param {object} options
 * @param {string} options.title A Fluent ID.
 * @param {string} [options.name] The suggested name when saving.
 * @param {string} [options.text] What to save; without it a file is opened.
 * @returns {Promise<?string>} The text of an opened file.
 */
export async function useFile({ title, name, text }) {
  let picker = Cc["@mozilla.org/filepicker;1"].createInstance(Ci.nsIFilePicker);
  let isSaving = text !== undefined;
  picker.init(
    window.browsingContext,
    await document.l10n.formatValue(title),
    isSaving ? Ci.nsIFilePicker.modeSave : Ci.nsIFilePicker.modeOpen
  );
  picker.appendFilter("JSON", "*.json");
  picker.defaultExtension = "json";
  if (name) {
    picker.defaultString = name;
  }
  let result = await new Promise(resolve => picker.open(resolve));
  if (result == Ci.nsIFilePicker.returnCancel) {
    return null;
  }
  if (isSaving) {
    await IOUtils.writeUTF8(picker.file.path, text);
    return null;
  }
  return IOUtils.readUTF8(picker.file.path);
}
