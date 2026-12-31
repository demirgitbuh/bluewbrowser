/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

function toRatio(value) {
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0;
}

/** Passes the scroll position of a preview to its panel. */
export class PacBWebScreensParent extends JSWindowActorParent {
  receiveMessage({ name, data }) {
    if (
      name == "Scrolled" &&
      this.browsingContext == this.browsingContext.top
    ) {
      this.browsingContext.embedderElement?.pacbwebOnScroll?.({
        x: toRatio(data?.x),
        y: toRatio(data?.y),
      });
    }
  }

  scrollTo(position) {
    this.sendAsyncMessage("ScrollTo", position);
  }
}
