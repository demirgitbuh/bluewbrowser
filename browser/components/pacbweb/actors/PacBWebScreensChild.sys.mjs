/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/** Reports and sets how far the page of a preview is scrolled. */
export class PacBWebScreensChild extends JSWindowActorChild {
  #expected = null;
  #isWaiting = false;

  handleEvent(event) {
    if (event.target != this.document || this.#isWaiting) {
      return;
    }
    this.#isWaiting = true;
    this.contentWindow.requestAnimationFrame(() => {
      this.#isWaiting = false;
      if (!this.contentWindow) {
        return;
      }
      let { scrollX, scrollY, scrollMaxX, scrollMaxY } = this.contentWindow;
      // The result of a message is not sent back.
      let isExpected =
        this.#expected &&
        Math.abs(this.#expected.x - scrollX) < 2 &&
        Math.abs(this.#expected.y - scrollY) < 2;
      this.#expected = null;
      if (!isExpected) {
        this.sendAsyncMessage("Scrolled", {
          x: scrollMaxX ? scrollX / scrollMaxX : 0,
          y: scrollMaxY ? scrollY / scrollMaxY : 0,
        });
      }
    });
  }

  receiveMessage({ name, data }) {
    if (name != "ScrollTo" || !this.contentWindow) {
      return;
    }
    let { scrollMaxX, scrollMaxY } = this.contentWindow;
    this.#expected = { x: data.x * scrollMaxX, y: data.y * scrollMaxY };
    this.contentWindow.scrollTo({
      left: this.#expected.x,
      top: this.#expected.y,
      behavior: "instant",
    });
  }
}
