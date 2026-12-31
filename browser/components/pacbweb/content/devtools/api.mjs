/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint-disable no-shadow */

import { html, live } from "chrome://global/content/vendor/lit.all.mjs";
import {
  copyText,
  PanelElement,
  useFile,
} from "chrome://browser/content/pacbweb/devtools/common.mjs";
import { formatJSON } from "chrome://browser/content/pacbweb/devtools/json-tools.mjs";

const {
  AUTH_TYPES,
  BODY_TYPES,
  METHODS,
  cleanRequest,
  resolveVariables,
  sendRequest,
} = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/devtools/ApiRequest.sys.mjs"
);
const { ApiStore } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/devtools/ApiStore.sys.mjs"
);
const { parseCurl, toCurl } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/devtools/Curl.sys.mjs"
);

// Longer texts make the page slow.
const MAX_SHOWN = 500_000;

/** Sends requests to an API and shows the responses. */
class PacBWebApi extends PanelElement {
  static properties = {
    request: { state: true },
    response: { state: true },
    controller: { state: true },
    side: { state: true },
    tab: { state: true },
    responseTab: { state: true },
    dialog: { state: true },
    notice: { state: true },
  };

  constructor() {
    super();
    this.request = cleanRequest();
    this.response = null;
    this.controller = null;
    this.side = "collections";
    this.tab = "headers";
    this.responseTab = "body";
    this.dialog = "";
    this.notice = null;
    this.observer = () => this.requestUpdate();
  }

  connectedCallback() {
    super.connectedCallback();
    Services.obs.addObserver(this.observer, ApiStore.TOPIC);
    ApiStore.load().then(
      () => this.requestUpdate(),
      error => this.showError(error)
    );
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    Services.obs.removeObserver(this.observer, ApiStore.TOPIC);
    this.controller?.abort();
  }

  #change(changes) {
    this.request = { ...this.request, ...changes };
  }

  // Runs an action of a button, and shows what went wrong.
  async #try(action) {
    this.error = null;
    this.notice = null;
    try {
      await action();
    } catch (error) {
      this.showError(error);
    }
  }

  async send() {
    if (this.controller) {
      this.controller.abort();
      return;
    }
    let controller = (this.controller = new AbortController());
    this.response = null;
    await this.#try(async () => {
      let request = this.request;
      let { originAttributes, isPrivate } = this.context;
      try {
        let response = await sendRequest(
          resolveVariables(request, ApiStore.variables),
          { originAttributes, signal: controller.signal }
        );
        this.response = response;
        if (!isPrivate) {
          await ApiStore.addToHistory(request, response);
        }
      } catch (error) {
        if (error.name != "AbortError") {
          throw error;
        }
      }
    });
    this.controller = null;
  }

  #open(request) {
    this.request = cleanRequest(request);
    this.response = null;
    this.error = null;
    this.notice = null;
  }

  #fieldsTemplate(fields, onChange, { secret } = {}) {
    let update = (index, changes) =>
      onChange(
        index < fields.length
          ? fields.with(index, { ...fields[index], ...changes })
          : [...fields, { name: "", value: "", enabled: true, ...changes }]
      );
    let rows = [...fields, { name: "", value: "", enabled: true }];
    return html`<div class="fields">
      ${rows.map(
        (field, index) =>
          html`<input
              type="checkbox"
              data-l10n-id=${secret
                ? "pacbweb-api-field-secret"
                : "pacbweb-api-field-enabled"}
              .checked=${live(secret ? !!field.secret : field.enabled)}
              ?disabled=${index == fields.length}
              @change=${({ target }) =>
                update(index, {
                  [secret ? "secret" : "enabled"]: target.checked,
                })}
            />
            <input
              class="name"
              spellcheck="false"
              data-l10n-id="pacbweb-api-field-name"
              .value=${live(field.name)}
              @change=${({ target }) => update(index, { name: target.value })}
            />
            <input
              class="value"
              spellcheck="false"
              autocomplete="off"
              type=${field.secret ? "password" : "text"}
              data-l10n-id="pacbweb-api-field-value"
              .value=${live(field.value)}
              @change=${({ target }) => update(index, { value: target.value })}
            />
            <button
              class="icon delete"
              data-l10n-id="pacbweb-api-remove"
              ?disabled=${index == fields.length}
              @click=${() => onChange(fields.toSpliced(index, 1))}
            ></button>`
      )}
    </div>`;
  }

  #bodyTemplate() {
    let { bodyType, body, form } = this.request;
    return html`<div class="row">
        <select
          id="body-type"
          data-l10n-id="pacbweb-api-body-type"
          .value=${live(bodyType)}
          @change=${({ target }) => this.#change({ bodyType: target.value })}
        >
          ${BODY_TYPES.map(
            type =>
              html`<option
                value=${type}
                ?selected=${type == bodyType}
                data-l10n-id="pacbweb-api-body-${type}"
              ></option>`
          )}
        </select>
        <button
          ?hidden=${bodyType != "json"}
          data-l10n-id="pacbweb-json-format"
          @click=${() =>
            this.#try(() =>
              this.#change({ body: formatJSON(this.request.body) })
            )}
        ></button>
      </div>
      ${["json", "text"].includes(bodyType)
        ? html`<textarea
            id="body"
            rows="8"
            spellcheck="false"
            data-l10n-id="pacbweb-api-body"
            .value=${live(body)}
            @input=${({ target }) => this.#change({ body: target.value })}
          ></textarea>`
        : ""}
      ${["form", "multipart"].includes(bodyType)
        ? this.#fieldsTemplate(form, fields => this.#change({ form: fields }))
        : ""}`;
  }

  #authTemplate() {
    let { auth } = this.request;
    let change = changes => this.#change({ auth: { ...auth, ...changes } });
    let hasName = ["basic", "header"].includes(auth.type);
    return html`<div class="row">
      <select
        id="auth-type"
        data-l10n-id="pacbweb-api-auth-type"
        @change=${({ target }) => change({ type: target.value })}
      >
        ${AUTH_TYPES.map(
          type =>
            html`<option
              value=${type}
              ?selected=${type == auth.type}
              data-l10n-id="pacbweb-api-auth-${type}"
            ></option>`
        )}
      </select>
      ${hasName
        ? html`<input
            id="auth-name"
            class="grow"
            autocomplete="off"
            spellcheck="false"
            data-l10n-id=${auth.type == "basic"
              ? "pacbweb-api-auth-user"
              : "pacbweb-api-auth-header-name"}
            .value=${live(auth.name)}
            @input=${({ target }) => change({ name: target.value })}
          />`
        : ""}
      ${auth.type != "none"
        ? html`<input
            id="auth-value"
            class="grow"
            type="password"
            autocomplete="off"
            data-l10n-id=${auth.type == "basic"
              ? "pacbweb-api-auth-password"
              : "pacbweb-api-auth-value"}
            .value=${live(auth.value)}
            @input=${({ target }) => change({ value: target.value })}
          />`
        : ""}
    </div>`;
  }

  #optionsTemplate() {
    return ["cookies", "redirects"].map(
      name =>
        html`<label class="row"
          ><input
            type="checkbox"
            id="option-${name}"
            .checked=${live(this.request[name])}
            @change=${({ target }) =>
              this.#change({ [name]: target.checked })} /><span
            data-l10n-id="pacbweb-api-option-${name}"
          ></span
        ></label>`
    );
  }

  #sideTemplate() {
    if (this.side == "history") {
      return html`<button
          data-l10n-id="pacbweb-api-history-clear"
          ?disabled=${!ApiStore.history.length}
          @click=${() => this.#try(() => ApiStore.clearHistory())}
        ></button>
        <ul class="list" id="history">
          ${ApiStore.history.map(
            item =>
              html`<li>
                <button
                  title=${item.request.url}
                  @click=${() => this.#open(item.request)}
                >
                  ${item.status} ${item.request.method} ${item.request.url}
                </button>
              </li>`
          )}
        </ul>`;
    }
    return html`<div class="row">
        <button
          data-l10n-id="pacbweb-api-collection-add"
          @click=${() => this.#ask("collection")}
        ></button>
        <button
          data-l10n-id="pacbweb-api-import"
          @click=${() =>
            this.#try(async () => {
              let text = await useFile({ title: "pacbweb-api-import-title" });
              if (text !== null) {
                await ApiStore.importCollection(text);
              }
            })}
        ></button>
      </div>
      ${ApiStore.collections.map(
        collection =>
          html`<div class="row">
              <h2 class="grow">${collection.name}</h2>
              <button
                data-l10n-id="pacbweb-api-export"
                @click=${() =>
                  this.#try(() =>
                    useFile({
                      title: "pacbweb-api-export-title",
                      name: "collection.json",
                      text: ApiStore.exportCollection(collection.id),
                    })
                  )}
              ></button>
              <button
                class="icon delete"
                data-l10n-id="pacbweb-api-collection-remove"
                data-l10n-args=${JSON.stringify({ name: collection.name })}
                @click=${() => this.#removeCollection(collection)}
              ></button>
            </div>
            <ul class="list">
              ${collection.requests.map(
                item =>
                  html`<li>
                    <button
                      title=${item.request.url}
                      @click=${() => this.#open(item.request)}
                    >
                      ${item.request.method} ${item.name}
                    </button>
                    <button
                      class="icon delete"
                      data-l10n-id="pacbweb-api-remove"
                      @click=${() =>
                        this.#try(() =>
                          ApiStore.removeRequest(collection.id, item.id)
                        )}
                    ></button>
                  </li>`
              )}
            </ul>`
      )}`;
  }

  async #removeCollection({ id, name, requests }) {
    if (requests.length) {
      let [title, text] = await document.l10n.formatValues([
        "pacbweb-api-collection-remove-title",
        {
          id: "pacbweb-api-collection-remove-text",
          args: { name, count: requests.length },
        },
      ]);
      if (!Services.prompt.confirm(window, title, text)) {
        return;
      }
    }
    await this.#try(() => ApiStore.removeCollection(id));
  }

  // Shows a small form in place of the tabs.
  #ask(dialog) {
    this.dialog = this.dialog == dialog ? "" : dialog;
    this.updateComplete.then(() =>
      this.querySelector("#dialog :is(input, textarea)")?.focus()
    );
  }

  #dialogTemplate() {
    let field = id => this.querySelector(`#${id}`).value;
    let close = () => (this.dialog = "");
    let cancel = html`<button
      data-l10n-id="pacbweb-api-cancel"
      @click=${close}
    ></button>`;
    switch (this.dialog) {
      case "collection":
        return html`<div class="card row" id="dialog">
          <input
            id="dialog-name"
            class="grow"
            data-l10n-id="pacbweb-api-collection-name"
          />
          <button
            class="primary"
            data-l10n-id="pacbweb-api-add"
            @click=${() =>
              this.#try(async () => {
                if (field("dialog-name").trim()) {
                  await ApiStore.addCollection(field("dialog-name"));
                  close();
                }
              })}
          ></button>
          ${cancel}
        </div>`;
      case "save":
        return html`<div class="card row" id="dialog">
          <input
            id="dialog-name"
            class="grow"
            data-l10n-id="pacbweb-api-request-name"
          />
          <select
            id="dialog-collection"
            data-l10n-id="pacbweb-api-request-collection"
          >
            ${ApiStore.collections.map(
              ({ id, name }) => html`<option value=${id}>${name}</option>`
            )}
          </select>
          <button
            class="primary"
            data-l10n-id="pacbweb-api-save"
            @click=${() =>
              this.#try(async () => {
                if (field("dialog-name").trim()) {
                  await ApiStore.saveRequest(
                    field("dialog-collection"),
                    field("dialog-name"),
                    this.request
                  );
                  close();
                }
              })}
          ></button>
          ${cancel}
        </div>`;
      case "curl":
        return html`<div class="card" id="dialog">
          <textarea
            id="dialog-curl"
            spellcheck="false"
            data-l10n-id="pacbweb-api-curl-text"
          ></textarea>
          <div class="row">
            <button
              class="primary"
              data-l10n-id="pacbweb-api-curl-use"
              @click=${() =>
                this.#try(() => {
                  let { request, ignored } = parseCurl(field("dialog-curl"));
                  this.#open(request);
                  if (ignored.length) {
                    this.notice = {
                      id: "pacbweb-api-curl-ignored",
                      args: { options: ignored.join(", ") },
                    };
                  }
                  close();
                })}
            ></button>
            ${cancel}
          </div>
        </div>`;
      case "environments":
        return this.#environmentsTemplate(cancel);
    }
    return "";
  }

  #environmentsTemplate() {
    let { environment } = ApiStore;
    return html`<div class="card" id="dialog">
      <div class="row">
        <input
          id="dialog-name"
          class="grow"
          data-l10n-id="pacbweb-api-environment-name"
        />
        <button
          data-l10n-id="pacbweb-api-environment-add"
          @click=${() =>
            this.#try(async () => {
              let input = this.querySelector("#dialog-name");
              if (input.value.trim()) {
                await ApiStore.addEnvironment(input.value);
                input.value = "";
              }
            })}
        ></button>
        <button
          ?hidden=${!environment}
          data-l10n-id="pacbweb-api-environment-remove"
          data-l10n-args=${JSON.stringify({ name: environment?.name ?? "" })}
          @click=${() =>
            this.#try(() => ApiStore.removeEnvironment(environment.id))}
        ></button>
        <button
          data-l10n-id="pacbweb-api-close"
          @click=${() => (this.dialog = "")}
        ></button>
      </div>
      <p class="secondary" data-l10n-id="pacbweb-api-environment-help"></p>
      ${environment
        ? this.#fieldsTemplate(
            this.draft ?? environment.variables,
            // A variable without a name is kept here until it has one.
            variables => {
              this.draft = variables;
              this.#try(async () => {
                await ApiStore.updateEnvironment(environment.id, { variables });
                this.requestUpdate();
              });
            },
            { secret: true }
          )
        : ""}
    </div>`;
  }

  #responseTemplate() {
    let { response } = this;
    if (!response) {
      return html`<p
        class="secondary"
        data-l10n-id=${this.controller
          ? "pacbweb-api-waiting"
          : "pacbweb-api-no-response"}
      ></p>`;
    }
    let isGood = response.status < 400;
    return html`<div class="row" id="result">
        <strong class=${isGood ? "good" : "error"} id="status"
          >${response.status} ${response.statusText}</strong
        >
        <span
          class="secondary"
          data-l10n-id="pacbweb-api-response-info"
          data-l10n-args=${JSON.stringify({
            time: Math.round(response.duration),
            size: (response.body.length / 1024).toFixed(1),
          })}
        ></span>
      </div>
      ${response.redirects.length
        ? html`<p class="secondary">${response.url}</p>`
        : ""}
      ${this.tabsTemplate("responseTab", [
        ["body", "pacbweb-api-tab-body"],
        ["headers", "pacbweb-api-tab-headers"],
      ])}
      ${this.responseTab == "headers"
        ? html`<table>
            <tbody>
              ${response.headers.map(
                ([name, value]) =>
                  html`<tr>
                    <th scope="row">${name}</th>
                    <td>${value}</td>
                  </tr>`
              )}
            </tbody>
          </table>`
        : this.#responseBodyTemplate(response)}`;
  }

  #responseBodyTemplate({ text, contentType, body, isTruncated }) {
    if (text === null) {
      return html`<p
        class="secondary"
        data-l10n-id="pacbweb-api-response-binary"
        data-l10n-args=${JSON.stringify({ type: contentType })}
      ></p>`;
    }
    if (!body.length) {
      return html`<p
        class="secondary"
        data-l10n-id="pacbweb-api-response-empty"
      ></p>`;
    }
    let shown = text;
    if (/\bjson\b/i.test(contentType) || /^\s*[{[]/.test(text)) {
      try {
        shown = formatJSON(text);
      } catch {}
    }
    let isCut = isTruncated || shown.length > MAX_SHOWN;
    return html`<div class="row">
        <button
          data-l10n-id="pacbweb-api-copy"
          @click=${() => copyText(shown)}
        ></button>
        <span
          class="secondary"
          ?hidden=${!isCut}
          data-l10n-id="pacbweb-api-response-cut"
        ></span>
      </div>
      <pre id="response-body">${shown.slice(0, MAX_SHOWN)}</pre>`;
  }

  render() {
    let { request, notice } = this;
    return html`<div class="panel">
      ${this.errorTemplate()}
      ${notice
        ? html`<p
            role="status"
            data-l10n-id=${notice.id}
            data-l10n-args=${JSON.stringify(notice.args)}
          ></p>`
        : ""}
      <div class="api">
        <section class="card">
          ${this.tabsTemplate("side", [
            ["collections", "pacbweb-api-collections"],
            ["history", "pacbweb-api-history"],
          ])}
          ${this.#sideTemplate()}
        </section>
        <section class="card">
          <form
            class="row"
            @submit=${event => {
              event.preventDefault();
              this.send();
            }}
          >
            <select
              id="method"
              data-l10n-id="pacbweb-api-method"
              @change=${({ target }) => this.#change({ method: target.value })}
            >
              ${[...new Set([...METHODS, request.method])].map(
                method =>
                  html`<option
                    value=${method}
                    .selected=${live(method == request.method)}
                  >
                    ${method}
                  </option>`
              )}
            </select>
            <input
              id="url"
              class="grow"
              dir="ltr"
              spellcheck="false"
              placeholder="https://example.com/{{path}}"
              data-l10n-id="pacbweb-api-url"
              .value=${live(request.url)}
              @input=${({ target }) => this.#change({ url: target.value })}
            />
            <button
              id="send"
              type="submit"
              class="primary"
              data-l10n-id=${this.controller
                ? "pacbweb-api-stop"
                : "pacbweb-api-send"}
            ></button>
          </form>
          <div class="row">
            <select
              id="environment"
              class="grow"
              data-l10n-id="pacbweb-api-environment"
              @change=${({ target }) => {
                this.draft = null;
                this.#try(() => ApiStore.selectEnvironment(target.value));
              }}
            >
              <option
                value=""
                data-l10n-id="pacbweb-api-environment-none"
                .selected=${live(!ApiStore.environment)}
              ></option>
              ${ApiStore.environments.map(
                ({ id, name }) =>
                  html`<option
                    value=${id}
                    .selected=${live(id == ApiStore.environmentId)}
                  >
                    ${name}
                  </option>`
              )}
            </select>
            <button
              data-l10n-id="pacbweb-api-environments"
              @click=${() => {
                this.draft = null;
                this.#ask("environments");
              }}
            ></button>
            <button
              data-l10n-id="pacbweb-api-save-request"
              ?disabled=${!ApiStore.collections.length}
              @click=${() => this.#ask("save")}
            ></button>
            <button
              data-l10n-id="pacbweb-api-curl-import"
              @click=${() => this.#ask("curl")}
            ></button>
            <button
              data-l10n-id="pacbweb-api-curl-export"
              ?disabled=${!request.url}
              @click=${() =>
                this.#try(async () => {
                  await copyText(toCurl(request));
                  this.notice = { id: "pacbweb-api-copied", args: {} };
                })}
            ></button>
          </div>
          ${this.#dialogTemplate()}
          ${this.tabsTemplate("tab", [
            ["headers", "pacbweb-api-tab-headers"],
            ["body", "pacbweb-api-tab-body"],
            ["auth", "pacbweb-api-tab-auth"],
            ["options", "pacbweb-api-tab-options"],
          ])}
          ${this.tab == "headers"
            ? this.#fieldsTemplate(request.headers, headers =>
                this.#change({ headers })
              )
            : ""}
          ${this.tab == "body" ? this.#bodyTemplate() : ""}
          ${this.tab == "auth" ? this.#authTemplate() : ""}
          ${this.tab == "options" ? this.#optionsTemplate() : ""}
        </section>
        <section class="card response" aria-live="polite">
          ${this.#responseTemplate()}
        </section>
      </div>
    </div>`;
  }
}
customElements.define("pacbweb-api", PacBWebApi);
