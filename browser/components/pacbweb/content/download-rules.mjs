/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { html, repeat } from "chrome://global/content/vendor/lit.all.mjs";
import { MozLitElement } from "chrome://global/content/lit-utils.mjs";

const { DownloadControl } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/DownloadControl.sys.mjs"
);

/** The list of folder rules for downloads in the settings. */
export class PacBWebDownloadRules extends MozLitElement {
  static properties = {
    rules: { state: true },
  };

  constructor() {
    super();
    this.rules = DownloadControl.rules;
  }

  #save(rules) {
    DownloadControl.rules = rules;
    this.rules = rules;
  }

  #update(index, changes) {
    this.#save(
      this.rules.map((rule, i) => (i == index ? { ...rule, ...changes } : rule))
    );
  }

  #ruleTemplate(rule, index) {
    return html`<div class="rule" role="group">
      <moz-input-text
        data-l10n-id="pacbweb-downloads-rule-types"
        .value=${[rule.types].flat().join(", ")}
        @change=${event =>
          this.#update(index, {
            types: DownloadControl.parseTypes(event.target.value),
          })}
      ></moz-input-text>
      <moz-input-text
        data-l10n-id="pacbweb-downloads-rule-site"
        .value=${rule.site}
        @change=${event => this.#update(index, { site: event.target.value })}
      ></moz-input-text>
      <moz-input-folder
        data-l10n-id="pacbweb-downloads-rule-folder"
        .value=${rule.folder}
        @change=${event => this.#update(index, { folder: event.target.value })}
      ></moz-input-folder>
      <moz-button
        type="icon ghost"
        iconsrc="chrome://global/skin/icons/delete.svg"
        data-l10n-id="pacbweb-downloads-rule-remove"
        @click=${() => this.#save(this.rules.filter((_, i) => i != index))}
      ></moz-button>
    </div>`;
  }

  render() {
    return html`
      <link
        rel="stylesheet"
        href="chrome://browser/content/pacbweb/download-rules.css"
      />
      <p data-l10n-id="pacbweb-downloads-rules"></p>
      ${repeat(
        this.rules,
        (_, index) => index,
        (rule, index) => this.#ruleTemplate(rule, index)
      )}
      <moz-button
        id="add"
        data-l10n-id="pacbweb-downloads-rule-add"
        @click=${() =>
          this.#save([...this.rules, { types: [], site: "", folder: "" }])}
      ></moz-button>
    `;
  }
}
customElements.define("pacbweb-download-rules", PacBWebDownloadRules);
