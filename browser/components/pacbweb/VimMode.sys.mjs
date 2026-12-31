/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const PREF = "pacbweb.vim.enabled";
const PERMISSION = "pacbweb-vim";
const ACTOR = "PacBWebVim";

/** Keys for moving around pages without a mouse. Off by default. */
export const VimMode = {
  _isRegistered: false,

  init() {
    Services.prefs.addObserver(PREF, () => this._update());
    Services.obs.addObserver(() => {
      for (let permission of Services.perms.getAllByTypes([PERMISSION])) {
        if (permission.principal.privateBrowsingId) {
          Services.perms.removePermission(permission);
        }
      }
    }, "last-pb-context-exited");
    this._update();
  },

  get enabled() {
    return Services.prefs.getBoolPref(PREF, false);
  },

  _update() {
    if (this.enabled == this._isRegistered) {
      return;
    }
    this._isRegistered = this.enabled;
    if (!this.enabled) {
      ChromeUtils.unregisterWindowActor(ACTOR);
      return;
    }
    ChromeUtils.registerWindowActor(ACTOR, {
      parent: {
        esModuleURI:
          "moz-src:///browser/components/pacbweb/actors/PacBWebVimParent.sys.mjs",
      },
      child: {
        esModuleURI:
          "moz-src:///browser/components/pacbweb/actors/PacBWebVimChild.sys.mjs",
        events: {
          // Creates the actor, so that it knows about the site before a key.
          DOMDocElementInserted: {},
          keydown: { capture: true },
          keyup: { capture: true, createActor: false },
        },
      },
      allFrames: true,
      messageManagerGroups: ["browsers"],
      safeForUntrustedWebProcess: true,
    });
  },

  /**
   * @param {nsIPrincipal} principal The site in the address bar.
   * @returns {boolean}
   */
  isOnFor(principal) {
    return (
      this.enabled &&
      Services.perms.testPermissionFromPrincipal(principal, PERMISSION) !=
        Services.perms.DENY_ACTION
    );
  },

  toggleFor(principal) {
    if (this.isOnFor(principal)) {
      Services.perms.addFromPrincipal(
        principal,
        PERMISSION,
        Services.perms.DENY_ACTION
      );
    } else {
      Services.perms.removeFromPrincipal(principal, PERMISSION);
    }
  },

  addToWindow(win) {
    let doc = win.document;
    if (!win.toolbar.visible) {
      return;
    }
    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");
    let item = doc.createXULElement("menuitem");
    item.id = "pacbweb-menu-vim-site";
    item.setAttribute("type", "checkbox");
    item.hidden = !this.enabled;
    doc.l10n.setAttributes(item, "pacbweb-vim-site");
    item.addEventListener("command", () =>
      this.toggleFor(win.gBrowser.contentPrincipal)
    );
    let popup = doc.getElementById("menu_ToolsPopup");
    popup.prepend(item);
    popup.addEventListener("popupshowing", event => {
      if (event.target != popup) {
        return;
      }
      let principal = win.gBrowser.contentPrincipal;
      item.hidden = !this.enabled || !principal.isContentPrincipal;
      item.toggleAttribute("checked", this.isOnFor(principal));
    });
  },
};
