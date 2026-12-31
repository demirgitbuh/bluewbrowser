/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint-disable no-shadow */

import { html } from "chrome://global/content/vendor/lit.all.mjs";
import { PanelElement } from "chrome://browser/content/pacbweb/devtools/common.mjs";

const { LocalServers } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/devtools/LocalServers.sys.mjs"
);

const INTERVAL = 3000;

/** Lists the servers on this computer while the panel is selected. */
class PacBWebServers extends PanelElement {
  static properties = {
    servers: { state: true },
  };

  #timer = 0;

  constructor() {
    super();
    this.servers = null;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stop();
  }

  start() {
    this.stop();
    this.#refresh();
    this.#timer = setInterval(() => this.#refresh(), INTERVAL);
  }

  stop() {
    clearInterval(this.#timer);
    this.#timer = 0;
  }

  async #refresh() {
    try {
      let servers = await LocalServers.list();
      if (JSON.stringify(servers) != JSON.stringify(this.servers)) {
        this.servers = servers;
      }
      this.error = null;
    } catch (error) {
      this.showError(error);
      this.stop();
    }
  }

  #open(scheme, { host, port }) {
    let name = host.includes(":") ? `[${host}]` : host;
    this.context.openLink(`${scheme}://${name}:${port}/`);
  }

  render() {
    let { servers } = this;
    return html`<div class="panel">
      ${this.errorTemplate()}
      <p class="secondary" data-l10n-id="pacbweb-servers-help"></p>
      ${servers?.length
        ? html`<div class="card">
            <table>
              <thead>
                <tr>
                  <th data-l10n-id="pacbweb-servers-address"></th>
                  <th data-l10n-id="pacbweb-servers-program"></th>
                  <th data-l10n-id="pacbweb-servers-reach"></th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${servers.map(
                  server =>
                    html`<tr data-port=${server.port} data-host=${server.host}>
                      <td>${server.host} : <strong>${server.port}</strong></td>
                      <td>
                        ${server.process ||
                        html`<span
                          class="secondary"
                          data-l10n-id="pacbweb-servers-unknown"
                        ></span>`}
                      </td>
                      <td
                        data-l10n-id=${server.isPublic
                          ? "pacbweb-servers-public"
                          : "pacbweb-servers-local"}
                      ></td>
                      <td>
                        <button
                          class="primary"
                          data-l10n-id="pacbweb-servers-open"
                          @click=${() => this.#open("http", server)}
                        ></button>
                        <button
                          data-l10n-id="pacbweb-servers-open-https"
                          @click=${() => this.#open("https", server)}
                        ></button>
                      </td>
                    </tr>`
                )}
              </tbody>
            </table>
          </div>`
        : html`<p
            data-l10n-id=${servers
              ? "pacbweb-servers-none"
              : "pacbweb-servers-loading"}
          ></p>`}
    </div>`;
  }
}
customElements.define("pacbweb-servers", PacBWebServers);
