/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { ReaderNotes } from "moz-src:///browser/components/pacbweb/ReaderNotes.sys.mjs";

/**
 *
 */
export class PacBWebReaderNotesParent extends JSWindowActorParent {
  async receiveMessage({ name, data }) {
    // The address comes from here and not from the content process.
    let url = ReaderNotes.articleURL(this.manager.documentURI.spec);
    let isPrivate =
      !!this.browsingContext.top.originAttributes.privateBrowsingId;
    if (!url) {
      return [];
    }
    switch (name) {
      case "Load":
        return ReaderNotes.load(url, isPrivate);
      case "Save":
        await ReaderNotes.save(url, isPrivate, data ?? {});
        break;
      case "Export": {
        let win = this.browsingContext.topChromeWindow;
        if (win) {
          await ReaderNotes.exportArticle(win, url, isPrivate);
        }
        break;
      }
    }
    return undefined;
  }
}
