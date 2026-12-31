/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { VimMode } from "moz-src:///browser/components/pacbweb/VimMode.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  SessionWindowUI:
    "moz-src:///browser/components/sessionstore/SessionWindowUI.sys.mjs",
});

/**
 *
 */
export class PacBWebVimParent extends JSWindowActorParent {
  receiveMessage({ name }) {
    let browser = this.browsingContext.top.embedderElement;
    let win = browser?.documentGlobal;
    if (!win?.gBrowser) {
      return name == "IsOn" ? false : undefined;
    }
    if (name == "IsOn") {
      return VimMode.isOnFor(
        this.browsingContext.top.currentWindowGlobal.documentPrincipal
      );
    }
    // A page in the background must not control the tabs.
    if (win.gBrowser.selectedBrowser != browser) {
      return undefined;
    }
    switch (name) {
      case "CloseTab":
        win.gBrowser.removeCurrentTab({ animate: true });
        break;
      case "ReopenTab":
        lazy.SessionWindowUI.undoCloseTab(win);
        break;
      case "NextTab":
        win.gBrowser.tabContainer.advanceSelectedTab(1, true);
        break;
      case "PreviousTab":
        win.gBrowser.tabContainer.advanceSelectedTab(-1, true);
        break;
      case "Find":
        win.document.getElementById("cmd_find").doCommand();
        break;
    }
    return undefined;
  }
}
