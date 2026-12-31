/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { NewTab } from "moz-src:///browser/components/pacbweb/NewTab.sys.mjs";

const BRANCH = "pacbweb.newtab.";

/**
 *
 */
export class PacBWebNewTabParent extends JSWindowActorParent {
  #isPending = false;

  #observer = () => {
    if (!this.#isPending) {
      this.#isPending = true;
      Services.tm.dispatchToMainThread(() => {
        this.#isPending = false;
        this.#sendState();
      });
    }
  };

  actorCreated() {
    Services.prefs.addObserver(BRANCH, this.#observer);
  }

  didDestroy() {
    Services.prefs.removeObserver(BRANCH, this.#observer);
  }

  async #sendState() {
    let state = await NewTab.getState();
    try {
      this.sendAsyncMessage("State", state);
    } catch {
      // The page was closed.
    }
  }

  receiveMessage({ name, data }) {
    switch (name) {
      case "GetState":
        return NewTab.getState();
      case "GetWallpaper":
        return NewTab.getWallpaperFile();
      case "PickWallpaper":
        return NewTab.pickWallpaper(this.browsingContext.top);
      case "SetWallpaper":
        if (data == "none" || NewTab.WALLPAPERS.includes(data)) {
          NewTab.wallpaper = data;
        }
        break;
      case "SetPiece":
        NewTab.show(data?.piece, data?.isShown);
        break;
      case "SetShortcuts":
        NewTab.shortcuts = data;
        break;
    }
    return undefined;
  }
}
