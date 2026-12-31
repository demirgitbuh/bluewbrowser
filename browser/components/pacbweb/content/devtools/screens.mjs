/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* eslint-disable no-shadow */

import { html, live } from "chrome://global/content/vendor/lit.all.mjs";
import { PanelElement } from "chrome://browser/content/pacbweb/devtools/common.mjs";

const { WebPanels } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/WebPanels.sys.mjs"
);

const SCREENS = [
  { id: "phone", width: 390, height: 844, dppx: 3, isMobile: true },
  { id: "tablet", width: 820, height: 1180, dppx: 2, isMobile: true },
  { id: "desktop", width: 1440, height: 900, dppx: 1, isMobile: false },
];
const MIN_SCALE = 0.2;

/** Shows a page on a phone, a tablet and a desktop next to each other. */
class PacBWebScreens extends PanelElement {
  static properties = {
    address: { state: true },
    syncScroll: { state: true },
    syncNavigation: { state: true },
  };

  // Browsers by screen ID, with whether a load that was started here runs.
  #screens = new Map();

  constructor() {
    super();
    this.address = "";
    this.isActive = false;
    this.syncScroll = true;
    this.syncNavigation = true;
    this.hiddenScreens = new Set();
    this.resizes = new ResizeObserver(() => this.#fit());
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.resizes.disconnect();
    for (let { browser } of this.#screens.values()) {
      browser.remove();
    }
    this.#screens.clear();
  }

  start() {
    this.isActive = true;
    if (!this.address) {
      this.resizes.observe(this.querySelector(".screens"));
      this.load(this.context.url);
    }
    this.#activate();
  }

  stop() {
    this.isActive = false;
    this.#activate();
  }

  /** Pages of a hidden panel are treated like those of a background tab. */
  #activate() {
    for (let { browser } of this.#screens.values()) {
      browser.docShellIsActive = this.isActive;
    }
  }

  #create(screen) {
    let { userContextId, privateBrowsingId } = this.context.originAttributes;
    let browser = document.createXULElement("browser");
    for (let [name, value] of Object.entries({
      type: "content",
      remote: "true",
      maychangeremoteness: "true",
      nodefaultsrc: "true",
      disableglobalhistory: "true",
      messagemanagergroup: "pacbweb-screens",
    })) {
      browser.setAttribute(name, value);
    }
    if (userContextId) {
      browser.setAttribute("usercontextid", userContextId);
    }
    this.querySelector(`#screen-${screen.id} .viewport`).append(browser);
    if (browser.browsingContext.usePrivateBrowsing !== !!privateBrowsingId) {
      browser.remove();
      throw new Error("The preview does not match the privacy of the window");
    }
    let state = { screen, browser, isLoading: false };
    state.listener = {
      QueryInterface: ChromeUtils.generateQI([
        "nsIWebProgressListener",
        "nsISupportsWeakReference",
      ]),
      onLocationChange: (progress, _request, location) => {
        if (progress.isTopLevel) {
          this.#apply(state);
          this.#onNavigated(state, location);
        }
      },
      onStateChange: (progress, _request, flags) => {
        if (
          progress.isTopLevel &&
          flags & Ci.nsIWebProgressListener.STATE_STOP &&
          flags & Ci.nsIWebProgressListener.STATE_IS_NETWORK
        ) {
          state.isLoading = false;
        }
      },
    };
    browser.addProgressListener(
      state.listener,
      Ci.nsIWebProgress.NOTIFY_LOCATION | Ci.nsIWebProgress.NOTIFY_STATE_NETWORK
    );
    // Another process can mean another browsing context.
    browser.addEventListener("DidChangeBrowserRemoteness", () =>
      this.#apply(state)
    );
    browser.pacbwebOnScroll = position => this.#onScrolled(state, position);
    this.#screens.set(screen.id, state);
    this.#apply(state);
    return state;
  }

  // Makes a browser behave like its device.
  #apply({ screen, browser }) {
    let context = browser.browsingContext;
    if (!context) {
      return;
    }
    if (screen.isMobile) {
      context.customUserAgent = WebPanels.mobileUserAgent;
      context.touchEventsOverride = "enabled";
      // Turns the viewport of the page and overlay scrollbars on.
      context.inRDMPane = true;
    }
    context.overrideDPPX = screen.dppx;
    browser.docShellIsActive = this.isActive;
    this.#fit();
  }

  get #scale() {
    let box = this.querySelector(".screens");
    // The names of the screens are above them.
    let height = (box?.clientHeight ?? 0) - 48;
    let shown = SCREENS.filter(({ id }) => !this.hiddenScreens.has(id));
    let tallest = Math.max(...shown.map(screen => screen.height), 1);
    return Math.min(Math.max(height / tallest, MIN_SCALE), 1);
  }

  /** Fits every screen into the panel. The page keeps the size of the device. */
  #fit() {
    let scale = this.#scale;
    for (let { screen, browser } of this.#screens.values()) {
      browser.style.width = `${screen.width * scale}px`;
      browser.style.height = `${screen.height * scale}px`;
      if (browser.browsingContext) {
        browser.browsingContext.fullZoom = scale;
      }
    }
  }

  load(address) {
    this.error = null;
    let text = address?.trim() ?? "";
    if (text && !/^[a-z][a-z0-9+.-]*:/i.test(text)) {
      text = `https://${text}`;
    } else if (/^localhost:\d/i.test(text)) {
      text = `http://${text}`;
    }
    let url = URL.parse(text);
    if (!url || !/^https?:$/.test(url.protocol)) {
      this.address = "";
      if (text && address != this.context.url) {
        this.showError({ l10nId: "pacbweb-api-error-url" });
      }
      return;
    }
    this.address = url.href;
    for (let screen of SCREENS) {
      if (!this.hiddenScreens.has(screen.id)) {
        this.#load(screen, url.href);
      }
    }
  }

  #load(screen, url) {
    try {
      let state = this.#screens.get(screen.id) ?? this.#create(screen);
      state.isLoading = true;
      state.browser.fixupAndLoadURIString(url, {
        triggeringPrincipal: Services.scriptSecurityManager.createNullPrincipal(
          { ...this.context.originAttributes }
        ),
      });
    } catch (error) {
      this.showError(error);
    }
  }

  #onNavigated(state, location) {
    // The page that a load ends on can differ, such as a mobile address.
    if (
      state.isLoading ||
      !this.syncNavigation ||
      !/^https?$/.test(location.scheme) ||
      location.spec == this.address
    ) {
      return;
    }
    this.address = location.spec;
    for (let other of this.#screens.values()) {
      if (other != state) {
        this.#load(other.screen, location.spec);
      }
    }
  }

  #onScrolled(state, position) {
    if (!this.syncScroll) {
      return;
    }
    for (let other of this.#screens.values()) {
      if (other != state) {
        other.browser.browsingContext?.currentWindowGlobal
          ?.getActor("PacBWebScreens")
          .scrollTo(position);
      }
    }
  }

  #toggle(screen, isShown) {
    if (isShown) {
      this.hiddenScreens.delete(screen.id);
      if (this.address) {
        this.#load(screen, this.address);
      }
    } else {
      this.hiddenScreens.add(screen.id);
      let state = this.#screens.get(screen.id);
      if (state) {
        state.browser.remove();
        this.#screens.delete(screen.id);
      }
    }
    this.requestUpdate();
    this.updateComplete.then(() => this.#fit());
  }

  render() {
    return html`<div class="panel">
      <form
        class="row"
        @submit=${event => {
          event.preventDefault();
          this.load(this.querySelector("#address").value);
        }}
      >
        <input
          id="address"
          class="grow"
          dir="ltr"
          spellcheck="false"
          data-l10n-id="pacbweb-screens-address"
          .value=${live(this.address)}
        />
        <button
          type="submit"
          class="primary"
          data-l10n-id="pacbweb-screens-load"
        ></button>
        <button
          type="button"
          data-l10n-id="pacbweb-screens-current"
          @click=${() => this.load(this.context.url)}
        ></button>
        ${["syncScroll", "syncNavigation"].map(
          name =>
            html`<label
              ><input
                type="checkbox"
                id=${name}
                .checked=${live(this[name])}
                @change=${({ target }) => (this[name] = target.checked)} />
              <span
                data-l10n-id=${name == "syncScroll"
                  ? "pacbweb-screens-sync-scroll"
                  : "pacbweb-screens-sync-navigation"}
              ></span
            ></label>`
        )}
      </form>
      ${this.errorTemplate()}
      <div class="screens">
        ${SCREENS.map(
          screen =>
            html`<section class="screen" id="screen-${screen.id}">
              <label
                ><input
                  type="checkbox"
                  .checked=${live(!this.hiddenScreens.has(screen.id))}
                  @change=${({ target }) =>
                    this.#toggle(screen, target.checked)} />
                <span
                  data-l10n-id="pacbweb-screens-${screen.id}"
                  data-l10n-args=${JSON.stringify({
                    width: String(screen.width),
                    height: String(screen.height),
                  })}
                ></span
              ></label>
              <div
                class="viewport"
                ?hidden=${this.hiddenScreens.has(screen.id)}
              ></div>
            </section>`
        )}
      </div>
    </div>`;
  }
}
customElements.define("pacbweb-screens", PacBWebScreens);
