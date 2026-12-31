/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PAGES = "chrome://browser/content/pacbweb/devtools/";
// After the panels of Firefox.
const ORDINAL = 20;

const PANELS = [
  { name: "api", icon: "chrome://devtools/skin/images/tool-network.svg" },
  { name: "json", icon: "chrome://global/skin/icons/page-portrait.svg" },
  { name: "servers", icon: "chrome://devtools/skin/images/tool-storage.svg" },
  {
    name: "screens",
    icon: "chrome://devtools/skin/images/command-responsivemode.svg",
  },
];

/** What a panel may know about the inspected tab. */
class PanelContext {
  #toolbox;
  #commands;

  constructor(toolbox, commands) {
    this.#toolbox = toolbox;
    this.#commands = commands;
  }

  get #browser() {
    return this.#commands.descriptorFront.localTab?.linkedBrowser;
  }

  get url() {
    return this.#browser?.currentURI.spec ?? "";
  }

  get originAttributes() {
    let { userContextId = 0, privateBrowsingId = 0 } =
      this.#browser?.contentPrincipal.originAttributes ?? {};
    return { userContextId, privateBrowsingId };
  }

  get isPrivate() {
    return !!this.originAttributes.privateBrowsingId;
  }

  openLink(url) {
    let win = this.#toolbox.topWindow;
    let { userContextId } = this.originAttributes;
    win.openWebLinkIn(url, "tab", { userContextId, relatedToCurrent: true });
  }
}

/**
 *
 */
class Panel {
  #win;
  #toolbox;
  #commands;
  #id;

  constructor(id, win, toolbox, commands) {
    this.#id = id;
    this.#win = win;
    this.#toolbox = toolbox;
    this.#commands = commands;
  }

  get element() {
    return this.#win.document.body.firstElementChild;
  }

  async open() {
    let { element } = this;
    await this.#win.customElements.whenDefined(element.localName);
    element.context = new PanelContext(this.#toolbox, this.#commands);
    await element.updateComplete;
    this.#toolbox.on("select", this.#onSelect);
    element.start?.();
    return this;
  }

  // Panels that work in the background only do so while they are selected.
  #onSelect = id => {
    if (!this.element?.stop) {
      return;
    }
    if (id == this.#id) {
      this.element.start();
    } else {
      this.element.stop();
    }
  };

  destroy() {
    this.#toolbox.off("select", this.#onSelect);
    this.element?.remove();
    this.emit("destroyed");
  }
}

let isRegistered = false;

function registerScreens() {
  if (isRegistered) {
    return;
  }
  isRegistered = true;
  ChromeUtils.registerWindowActor("PacBWebScreens", {
    parent: {
      esModuleURI:
        "moz-src:///browser/components/pacbweb/actors/PacBWebScreensParent.sys.mjs",
    },
    child: {
      esModuleURI:
        "moz-src:///browser/components/pacbweb/actors/PacBWebScreensChild.sys.mjs",
      events: {
        scroll: { capture: true, passive: true },
      },
    },
    messageManagerGroups: ["pacbweb-screens"],
    // The parent only takes two numbers from a page, and limits them.
    safeForUntrustedWebProcess: true,
  });
}

/** @returns {object[]} The definitions for devtools/client/definitions.js. */
export function getPanelDefinitions() {
  registerScreens();
  let l10n = new Localization(["browser/pacbweb.ftl"], true);
  return PANELS.map(({ name, icon }, index) => {
    let id = `pacbweb-${name}`;
    let label = l10n.formatValueSync(`pacbweb-devtools-${name}`);
    return {
      id,
      ordinal: ORDINAL + index,
      visibilityswitch: `devtools.${id}.enabled`,
      icon,
      url: `${PAGES}${name}.html`,
      label,
      panelLabel: label,
      tooltip: l10n.formatValueSync(`pacbweb-devtools-${name}-tooltip`),
      inMenu: false,
      isToolSupported: toolbox => toolbox.commands.descriptorFront.isLocalTab,
      build: (win, toolbox, commands) => new Panel(id, win, toolbox, commands),
    };
  });
}
