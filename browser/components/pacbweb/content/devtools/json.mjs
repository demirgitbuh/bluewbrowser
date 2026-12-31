/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint-disable no-shadow */

import { html, live } from "chrome://global/content/vendor/lit.all.mjs";
import {
  copyText,
  PanelElement,
} from "chrome://browser/content/pacbweb/devtools/common.mjs";
import {
  decodeJWT,
  diffJSON,
  formatJSON,
  getValidity,
  isContainer,
  parseJSON,
  verifyJWT,
} from "chrome://browser/content/pacbweb/devtools/json-tools.mjs";

// How many entries of an object or changes are shown at first.
const PAGE = 200;

/** Formats, browses and compares JSON, and decodes tokens. Works offline. */
class PacBWebJson extends PanelElement {
  static properties = {
    tab: { state: true },
    text: { state: true },
    tree: { state: true },
    other: { state: true },
    changes: { state: true },
    token: { state: true },
    key: { state: true },
    isBase64: { state: true },
    verdict: { state: true },
  };

  // What is unfolded in the tree, and how many entries of it are shown.
  #open = new Map();

  constructor() {
    super();
    this.tab = "json";
    this.text = "";
    this.tree = undefined;
    this.other = "";
    this.changes = null;
    this.token = "";
    this.key = "";
    this.isBase64 = false;
    this.verdict = "";
  }

  willUpdate(changed) {
    if (changed.has("tab")) {
      this.error = null;
    }
    if (
      ["token", "key", "isBase64"].some(name => changed.has(name)) &&
      this.tab == "jwt"
    ) {
      this.#verify();
    }
  }

  #try(action) {
    this.error = null;
    try {
      action();
    } catch (error) {
      this.showError(error);
    }
  }

  async #verify() {
    let { token, key, isBase64 } = this;
    let verdict = "";
    if (token.trim() && key.trim()) {
      try {
        verdict = (await verifyJWT(decodeJWT(token), key, isBase64))
          ? { id: "pacbweb-jwt-valid", isGood: true }
          : { id: "pacbweb-jwt-invalid" };
      } catch (error) {
        verdict = {
          id: error.l10nId ?? "pacbweb-jwt-error-key",
          args: error.l10nArgs,
        };
      }
    }
    if (
      token == this.token &&
      key == this.key &&
      isBase64 == this.isBase64 &&
      JSON.stringify(verdict) != JSON.stringify(this.verdict)
    ) {
      this.verdict = verdict;
    }
  }

  #setText(text) {
    this.text = text;
    this.tree = undefined;
    this.#open.clear();
  }

  #jsonTemplate() {
    return html`<div class="row">
        <button
          id="format"
          class="primary"
          data-l10n-id="pacbweb-json-format"
          @click=${() => this.#try(() => this.#setText(formatJSON(this.text)))}
        ></button>
        <button
          id="minify"
          data-l10n-id="pacbweb-json-minify"
          @click=${() =>
            this.#try(() => this.#setText(formatJSON(this.text, 0)))}
        ></button>
        <button
          id="show-tree"
          data-l10n-id="pacbweb-json-tree"
          @click=${() =>
            this.#try(() => {
              this.#open.clear();
              this.#open.set("$", PAGE);
              this.tree = { value: parseJSON(this.text) };
            })}
        ></button>
        <button
          data-l10n-id="pacbweb-api-copy"
          @click=${() => copyText(this.text)}
        ></button>
      </div>
      <div class="split">
        <textarea
          id="json"
          rows="16"
          spellcheck="false"
          data-l10n-id="pacbweb-json-input"
          .value=${live(this.text)}
          @input=${({ target }) => this.#setText(target.value)}
        ></textarea>
        ${this.tree
          ? html`<div class="tree card" id="tree">
              ${this.#nodeTemplate("$", null, this.tree.value)}
            </div>`
          : ""}
      </div>`;
  }

  #nodeTemplate(path, key, value) {
    let label =
      key === null ? "" : html`<span class="key">${key}</span><span>: </span>`;
    if (!isContainer(value)) {
      return html`<div>${label}<span>${JSON.stringify(value)}</span></div>`;
    }
    let keys = Object.keys(value);
    let summary = Array.isArray(value)
      ? `[${keys.length}]`
      : `{${keys.length}}`;
    let shown = this.#open.get(path) ?? 0;
    // The children are only made once they are unfolded.
    return html`<details
      ?open=${!!shown}
      @toggle=${event => {
        event.stopPropagation();
        if (event.target.open != this.#open.has(path)) {
          if (event.target.open) {
            this.#open.set(path, PAGE);
          } else {
            this.#open.delete(path);
          }
          this.requestUpdate();
        }
      }}
    >
      <summary>${label}<span class="secondary">${summary}</span></summary>
      <div>
        ${shown
          ? keys
              .slice(0, shown)
              .map(name =>
                this.#nodeTemplate(
                  `${path}/${encodeURIComponent(name)}`,
                  name,
                  value[name]
                )
              )
          : ""}
        <button
          ?hidden=${!shown || shown >= keys.length}
          data-l10n-id="pacbweb-json-more"
          @click=${() => {
            this.#open.set(path, shown + PAGE);
            this.requestUpdate();
          }}
        ></button>
      </div>
    </details>`;
  }

  #diffTemplate() {
    let { changes } = this;
    let toCell = value => (value === undefined ? "" : JSON.stringify(value));
    return html`<div class="split">
        <textarea
          id="left"
          rows="8"
          spellcheck="false"
          data-l10n-id="pacbweb-json-left"
          .value=${live(this.text)}
          @input=${({ target }) => {
            this.#setText(target.value);
            this.changes = null;
          }}
        ></textarea>
        <textarea
          id="right"
          rows="8"
          spellcheck="false"
          data-l10n-id="pacbweb-json-right"
          .value=${live(this.other)}
          @input=${({ target }) => {
            this.other = target.value;
            this.changes = null;
          }}
        ></textarea>
      </div>
      <div class="row">
        <button
          id="compare"
          class="primary"
          data-l10n-id="pacbweb-json-compare"
          @click=${() =>
            this.#try(() => {
              this.changes = null;
              this.changes = diffJSON(
                parseJSON(this.text),
                parseJSON(this.other)
              );
            })}
        ></button>
        ${changes
          ? html`<span
              role="status"
              data-l10n-id="pacbweb-json-changes"
              data-l10n-args=${JSON.stringify({ count: changes.length })}
            ></span>`
          : ""}
      </div>
      ${changes?.length
        ? html`<table id="changes">
            <thead>
              <tr>
                <th data-l10n-id="pacbweb-json-change"></th>
                <th data-l10n-id="pacbweb-json-path"></th>
                <th data-l10n-id="pacbweb-json-left-value"></th>
                <th data-l10n-id="pacbweb-json-right-value"></th>
              </tr>
            </thead>
            <tbody>
              ${changes.slice(0, PAGE * 5).map(
                ({ path, type, left, right }) =>
                  html`<tr>
                    <td data-l10n-id="pacbweb-json-${type}"></td>
                    <td>${path}</td>
                    <td>${toCell(left)}</td>
                    <td>${toCell(right)}</td>
                  </tr>`
              )}
            </tbody>
          </table>`
        : ""}`;
  }

  #jwtTemplate() {
    let token, problem;
    if (this.token.trim()) {
      try {
        token = decodeJWT(this.token);
      } catch (error) {
        problem = error;
      }
    }
    let { dates, state } = getValidity(token?.payload);
    let { verdict } = this;
    return html`<div class="split">
      <div class="card">
        <textarea
          id="token"
          rows="6"
          spellcheck="false"
          data-l10n-id="pacbweb-jwt-token"
          .value=${live(this.token)}
          @input=${({ target }) => (this.token = target.value)}
        ></textarea>
        ${problem
          ? html`<p
              class="error"
              role="alert"
              data-l10n-id=${problem.l10nId ?? "pacbweb-jwt-error-format"}
            ></p>`
          : ""}
        <textarea
          id="key"
          rows="4"
          spellcheck="false"
          data-l10n-id="pacbweb-jwt-key"
          .value=${live(this.key)}
          @input=${({ target }) => (this.key = target.value)}
        ></textarea>
        <label class="row"
          ><input
            type="checkbox"
            id="base64"
            .checked=${live(this.isBase64)}
            @change=${({ target }) => (this.isBase64 = target.checked)} /><span
            data-l10n-id="pacbweb-jwt-base64"
          ></span
        ></label>
        ${verdict
          ? html`<p
              id="verdict"
              role="status"
              class=${verdict.isGood ? "good" : "error"}
              data-l10n-id=${verdict.id}
              data-l10n-args=${JSON.stringify(verdict.args ?? {})}
            ></p>`
          : html`<p
              class="secondary"
              data-l10n-id="pacbweb-jwt-not-checked"
            ></p>`}
      </div>
      ${token
        ? html`<div class="card">
            <h2 data-l10n-id="pacbweb-jwt-header"></h2>
            <pre id="header">${token.headerText}</pre>
            <h2 data-l10n-id="pacbweb-jwt-payload"></h2>
            <pre id="payload">${token.payloadText}</pre>
            ${dates.map(
              ({ name, date }) =>
                html`<p
                  class="secondary"
                  data-l10n-id="pacbweb-jwt-${name}"
                  data-l10n-args=${JSON.stringify({ date: date.getTime() })}
                ></p>`
            )}
            ${state
              ? html`<p
                  id="validity"
                  class=${state == "valid" ? "good" : "error"}
                  data-l10n-id="pacbweb-jwt-state-${state}"
                ></p>`
              : ""}
          </div>`
        : ""}
    </div>`;
  }

  render() {
    return html`<div class="panel">
      ${this.tabsTemplate("tab", [
        ["json", "pacbweb-json-tab-json"],
        ["diff", "pacbweb-json-tab-diff"],
        ["jwt", "pacbweb-json-tab-jwt"],
      ])}
      ${this.errorTemplate()} ${this.tab == "json" ? this.#jsonTemplate() : ""}
      ${this.tab == "diff" ? this.#diffTemplate() : ""}
      ${this.tab == "jwt" ? this.#jwtTemplate() : ""}
    </div>`;
  }
}
customElements.define("pacbweb-json", PacBWebJson);
