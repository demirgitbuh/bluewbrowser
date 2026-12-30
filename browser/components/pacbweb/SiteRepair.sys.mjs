/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { ContentBlockingAllowList } from "moz-src:///toolkit/components/antitracking/ContentBlockingAllowList.sys.mjs";

const PERMISSION = "pacbweb-site-repair";
const PREF_EXEMPT = "privacy.resistFingerprinting.exemptedDomains";
const BUTTON_ID = "pacbweb-site-repair-button";
const PANEL_ID = "pacbweb-site-repair-panel";
const HTML = "http://www.w3.org/1999/xhtml";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
});

/**
 * Each protection that can be relaxed for one site. The permission stores the
 * bits of the ones that were changed, so undoing touches nothing else.
 */
const PROTECTIONS = {
  tracking: {
    bit: 1,
    isOn: browser => !ContentBlockingAllowList.includes(browser),
    relax: browser => ContentBlockingAllowList.add(browser),
    restore: browser => ContentBlockingAllowList.remove(browser),
  },
  fingerprinting: {
    bit: 2,
    isOn: () => Services.prefs.getBoolPref("privacy.resistFingerprinting"),
  },
  webgl: {
    bit: 4,
    isOn: browser =>
      Services.prefs.getBoolPref("webgl.require-permission", false) &&
      Services.perms.testPermissionFromPrincipal(
        browser.contentPrincipal,
        "webgl"
      ) != Services.perms.ALLOW_ACTION,
    relax: browser =>
      Services.perms.addFromPrincipal(
        browser.contentPrincipal,
        "webgl",
        Services.perms.ALLOW_ACTION,
        expiryFor(browser)
      ),
    restore: browser =>
      Services.perms.removeFromPrincipal(browser.contentPrincipal, "webgl"),
  },
};

function expiryFor(browser) {
  return lazy.PrivateBrowsingUtils.isBrowserPrivate(browser)
    ? Services.perms.EXPIRE_SESSION
    : Services.perms.EXPIRE_NEVER;
}

/** Relaxes the protections that break a site, for that site only. */
export const SiteRepair = {
  init() {
    Services.obs.addObserver(this, "last-pb-context-exited");
    this._updateExemptions();
  },

  observe() {
    for (let permission of Services.perms.getAllByTypes([PERMISSION])) {
      if (permission.principal.privateBrowsingId) {
        Services.perms.removePermission(permission);
      }
    }
    this._updateExemptions();
  },

  canHandle(browser) {
    return (
      ContentBlockingAllowList.canHandle(browser) &&
      /^https?$/.test(browser.currentURI.scheme)
    );
  },

  _changedBits(browser) {
    return Services.perms.testExactPermissionFromPrincipal(
      browser.contentPrincipal,
      PERMISSION
    );
  },

  /**
   * The protections that relax() turned off for this site.
   *
   * @param {MozBrowser} browser
   */
  changed(browser) {
    let bits = this._changedBits(browser);
    return Object.keys(PROTECTIONS).filter(
      name => bits & PROTECTIONS[name].bit
    );
  },

  /**
   * The protections that are on for this site and that relax() can change.
   *
   * @param {MozBrowser} browser
   */
  active(browser) {
    let changed = this.changed(browser);
    return Object.keys(PROTECTIONS).filter(
      name => !changed.includes(name) && PROTECTIONS[name].isOn(browser)
    );
  },

  relax(browser) {
    let bits = this._changedBits(browser);
    for (let name of this.active(browser)) {
      PROTECTIONS[name].relax?.(browser);
      bits |= PROTECTIONS[name].bit;
    }
    Services.perms.addFromPrincipal(
      browser.contentPrincipal,
      PERMISSION,
      bits,
      expiryFor(browser)
    );
    this._updateExemptions();
  },

  restore(browser) {
    for (let name of this.changed(browser)) {
      PROTECTIONS[name].restore?.(browser);
    }
    Services.perms.removeFromPrincipal(browser.contentPrincipal, PERMISSION);
    this._updateExemptions();
  },

  /**
   * Default values are never written to the profile, so the names of sites
   * opened in private windows stay in memory.
   */
  _updateExemptions() {
    let hosts = Services.perms
      .getAllByTypes([PERMISSION])
      .filter(p => p.capability & PROTECTIONS.fingerprinting.bit)
      .map(p => p.principal.host);
    Services.prefs
      .getDefaultBranch("")
      .setStringPref(PREF_EXEMPT, [...new Set(hosts)].sort().join(","));
  },

  addToWindow(win) {
    let doc = win.document;
    if (!win.toolbar.visible || doc.getElementById(BUTTON_ID)) {
      return;
    }
    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");

    let button = doc.createXULElement("hbox");
    button.id = BUTTON_ID;
    button.className = "urlbar-page-action";
    button.setAttribute("role", "button");
    button.setAttribute("aria-haspopup", "dialog");
    button.hidden = true;
    doc.l10n.setAttributes(button, "pacbweb-site-repair-button");
    let icon = doc.createXULElement("image");
    icon.className = "urlbar-icon";
    button.append(icon);
    let open = event => {
      if (
        event.type == "click"
          ? event.button == 0
          : event.key == "Enter" || event.key == " "
      ) {
        event.stopPropagation();
        event.preventDefault();
        this._openPanel(win, button);
      }
    };
    button.addEventListener("click", open);
    button.addEventListener("keypress", open);
    doc.getElementById("star-button-box").before(button);

    win.gBrowser.addProgressListener({
      onLocationChange: () => this._updateButton(win, button),
    });
    this._updateButton(win, button);
  },

  _updateButton(win, button) {
    let browser = win.gBrowser.selectedBrowser;
    button.hidden = !this.canHandle(browser);
    button.toggleAttribute(
      "relaxed",
      !button.hidden && !!this.changed(browser).length
    );
  },

  _openPanel(win, button) {
    let doc = win.document;
    let browser = win.gBrowser.selectedBrowser;
    if (!this.canHandle(browser)) {
      return;
    }
    doc.getElementById(PANEL_ID)?.remove();

    let element = (tag, l10nId, args) => {
      let node = doc.createElementNS(HTML, tag);
      if (l10nId) {
        doc.l10n.setAttributes(node, l10nId, args);
      }
      return node;
    };

    let changed = this.changed(browser);
    let relaxed = !!changed.length;
    let names = relaxed ? changed : this.active(browser);
    let state = "clean";
    if (relaxed) {
      state = "relaxed";
    } else if (names.length) {
      state = "offer";
    }

    let title = element("h1", "pacbweb-site-repair-title");
    title.id = "pacbweb-site-repair-title";
    let list = element("ul");
    list.append(
      ...names.map(name => element("li", `pacbweb-site-repair-${name}`))
    );
    let content = element("div");
    content.className = "pacbweb-site-repair";
    content.append(
      title,
      element("p", `pacbweb-site-repair-${state}`, {
        host: browser.currentURI.displayHost,
      }),
      list,
      element("p", "pacbweb-site-repair-ublock")
    );

    let panel = doc.createXULElement("panel");
    if (names.length) {
      let action = element(
        "moz-button",
        relaxed ? "pacbweb-site-repair-undo" : "pacbweb-site-repair-relax"
      );
      action.type = relaxed ? "default" : "primary";
      action.addEventListener("click", () => {
        this[relaxed ? "restore" : "relax"](browser);
        panel.hidePopup();
        browser.reload();
      });
      content.append(action);
    }

    panel.id = PANEL_ID;
    panel.setAttribute("type", "arrow");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", title.id);
    panel.append(content);
    panel.addEventListener("popupshown", () =>
      content.querySelector("moz-button")?.focus()
    );
    panel.addEventListener("popuphidden", event => {
      if (event.target == panel) {
        button.removeAttribute("open");
        panel.remove();
      }
    });
    doc.getElementById("mainPopupSet").append(panel);
    button.setAttribute("open", "true");
    panel.openPopup(button, "bottomright topright");
  },
};
