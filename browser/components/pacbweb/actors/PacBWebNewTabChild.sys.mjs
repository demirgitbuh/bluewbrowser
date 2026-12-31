/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const QUERIES = ["GetState", "GetWallpaper"];
const MESSAGES = ["PickWallpaper", "SetWallpaper", "SetPiece", "SetShortcuts"];

/**
 *
 */
export class PacBWebNewTabChild extends JSWindowActorChild {
  async handleEvent({ detail }) {
    let { name: message, data } = detail ?? {};
    if (QUERIES.includes(message)) {
      try {
        this.#send(message.slice(3), await this.sendQuery(message));
      } catch (ex) {
        // The page can be closed before the answer arrives.
        if (ex.name != "AbortError") {
          throw ex;
        }
      }
    } else if (MESSAGES.includes(message)) {
      this.sendAsyncMessage(message, data);
    }
  }

  receiveMessage(message) {
    this.#send(message.name, message.data);
  }

  #send(messageName, data) {
    let win = this.contentWindow;
    if (win) {
      win.dispatchEvent(
        new win.CustomEvent("PacBWebNewTab:Receive", {
          detail: Cu.cloneInto({ name: messageName, data }, win),
        })
      );
    }
  }
}
