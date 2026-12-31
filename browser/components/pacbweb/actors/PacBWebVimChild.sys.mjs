/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const LINE = 60;
const PREFIX_TIMEOUT = 1000;
const MAX_HINTS = 700;
const LETTERS = "sadfjklewcmpgh";
const TARGETS = [
  "a[href]",
  "area[href]",
  "button",
  "input:not([type=hidden])",
  "select",
  "textarea",
  "summary",
  "video[controls]",
  "audio[controls]",
  "[contenteditable]:not([contenteditable=false])",
  "[onclick]",
  "[role=button]",
  "[role=link]",
  "[role=tab]",
  "[role=option]",
  "[role=checkbox]",
  "[role=radio]",
  "[role=switch]",
  "[role^=menuitem]",
  "[tabindex]:not([tabindex='-1'])",
].join();
const NON_TEXT_INPUTS = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "reset",
  "submit",
]);

/**
 * Labels of the same length for a number of links.
 *
 * @param {number} count
 * @returns {string[]}
 */
export function createLabels(count) {
  let labels = [""];
  while (labels.length < count) {
    labels = labels.flatMap(label =>
      [...LETTERS].map(letter => letter + label)
    );
  }
  return labels.slice(0, count);
}

/**
 *
 */
export class PacBWebVimChild extends JSWindowActorChild {
  #isOn = false;
  #hasPrefix = false;
  #prefixTimer = 0;
  #hints = null;
  #handledKeys = new Set();

  actorCreated() {
    this.#checkSite();
  }

  didDestroy() {
    this.#hints = null;
  }

  async #checkSite() {
    try {
      this.#isOn = await this.sendQuery("IsOn");
    } catch {
      // The page was closed.
    }
  }

  handleEvent(event) {
    if (event.type == "DOMDocElementInserted") {
      return;
    }
    if (event.type == "keyup") {
      if (this.#handledKeys.delete(event.code)) {
        event.stopPropagation();
      }
      return;
    }
    if (
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.isComposing ||
      !this.#isOn
    ) {
      return;
    }
    if (this.#hints) {
      if (!["Shift", "CapsLock"].includes(event.key)) {
        this.#swallow(event);
        this.#onHintKey(event.key);
      }
      return;
    }
    if (this.#isTyping() || !this.#run(event)) {
      return;
    }
    this.#swallow(event);
    // The site may have been turned off since the page was loaded.
    this.#checkSite();
  }

  #swallow(event) {
    event.preventDefault();
    event.stopPropagation();
    this.#handledKeys.add(event.code);
  }

  /** Whether a text field, or something that may contain one, has the focus. */
  #isTyping() {
    let { document } = this;
    if (!document || document.designMode == "on") {
      return true;
    }
    let element = document.activeElement;
    while (element?.openOrClosedShadowRoot?.activeElement) {
      element = element.openOrClosedShadowRoot.activeElement;
    }
    if (!element) {
      return false;
    }
    switch (element.localName) {
      case "input":
        return !NON_TEXT_INPUTS.has(element.type);
      case "textarea":
      case "select":
      case "embed":
      case "object":
      case "iframe":
        return true;
    }
    return (
      element.isContentEditable ||
      /^(textbox|searchbox|combobox|spinbutton|application)$/.test(
        element.getAttribute("role") ?? ""
      )
    );
  }

  #run({ key }) {
    if (this.#hasPrefix) {
      this.#setPrefix(false);
      switch (key) {
        case "g":
          this.#scrollToEdge(true);
          return true;
        case "t":
          this.sendAsyncMessage("NextTab");
          return true;
        case "T":
          this.sendAsyncMessage("PreviousTab");
          return true;
        case "Shift":
          this.#setPrefix(true);
          return false;
      }
    }
    let half = this.contentWindow.innerHeight / 2;
    switch (key) {
      case "h":
        this.#scroll(-LINE, 0);
        return true;
      case "j":
        this.#scroll(0, LINE);
        return true;
      case "k":
        this.#scroll(0, -LINE);
        return true;
      case "l":
        this.#scroll(LINE, 0);
        return true;
      case "d":
        this.#scroll(0, half);
        return true;
      case "u":
        this.#scroll(0, -half);
        return true;
      case "g":
        this.#setPrefix(true);
        return true;
      case "G":
        this.#scrollToEdge(false);
        return true;
      case "f":
        this.#showHints();
        return true;
      case "/":
        this.sendAsyncMessage("Find");
        return true;
      case "x":
        this.sendAsyncMessage("CloseTab");
        return true;
      case "X":
        this.sendAsyncMessage("ReopenTab");
        return true;
    }
    return false;
  }

  #setPrefix(isSet) {
    let win = this.contentWindow;
    win.clearTimeout(this.#prefixTimer);
    this.#hasPrefix = isSet;
    if (isSet) {
      this.#prefixTimer = win.setTimeout(() => {
        this.#hasPrefix = false;
      }, PREFIX_TIMEOUT);
    }
  }

  get #behavior() {
    let isReduced = this.contentWindow.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    return isReduced ? "instant" : "smooth";
  }

  /**
   * The element that moves: around the focus, the page, or the middle.
   *
   * @param {boolean} isVertical
   */
  #scroller(isVertical = true) {
    let { document } = this;
    let win = this.contentWindow;
    let canScroll = element => {
      let style = win.getComputedStyle(element);
      return isVertical
        ? element.scrollHeight > element.clientHeight + 1 &&
            /auto|scroll/.test(style.overflowY)
        : element.scrollWidth > element.clientWidth + 1 &&
            /auto|scroll/.test(style.overflowX);
    };
    let closest = element => {
      let root = document.scrollingElement;
      while (element && element != root && element != document.body) {
        if (canScroll(element)) {
          return element;
        }
        element = element.flattenedTreeParentNode;
        if (element && !win.Element.isInstance(element)) {
          break;
        }
      }
      return null;
    };
    let page = document.scrollingElement ?? document.documentElement;
    let pageScrolls = isVertical
      ? page.scrollHeight > page.clientHeight + 1
      : page.scrollWidth > page.clientWidth + 1;
    return (
      closest(document.activeElement) ??
      (pageScrolls
        ? page
        : closest(
            document.elementFromPoint(win.innerWidth / 2, win.innerHeight / 2)
          )) ??
      page
    );
  }

  #scroll(left, top) {
    this.#scroller(!!top).scrollBy({ left, top, behavior: this.#behavior });
  }

  #scrollToEdge(isTop) {
    let scroller = this.#scroller();
    scroller.scrollTo({
      top: isTop ? 0 : scroller.scrollHeight,
      behavior: this.#behavior,
    });
  }

  #findTargets() {
    let { document } = this;
    let win = this.contentWindow;
    let { innerWidth: width, innerHeight: height } = win;
    let found = [];
    let visit = root => {
      for (let element of root.querySelectorAll("*")) {
        if (found.length >= MAX_HINTS) {
          return;
        }
        if (element.openOrClosedShadowRoot) {
          visit(element.openOrClosedShadowRoot);
        }
        if (
          !element.matches(TARGETS) ||
          element.disabled ||
          !element.checkVisibility({
            opacityProperty: true,
            visibilityProperty: true,
          })
        ) {
          continue;
        }
        let rect = [...element.getClientRects()].find(
          ({ left, top, right, bottom }) =>
            right - left > 2 &&
            bottom - top > 2 &&
            right > 0 &&
            bottom > 0 &&
            left < width &&
            top < height
        );
        if (!rect) {
          continue;
        }
        let x = (Math.max(rect.left, 0) + Math.min(rect.right, width)) / 2;
        let y = (Math.max(rect.top, 0) + Math.min(rect.bottom, height)) / 2;
        let hit = root.elementFromPoint(x, y);
        if (hit && !element.contains(hit) && !hit.contains(element)) {
          continue;
        }
        found.push({
          element,
          left: Math.max(rect.left, 0),
          top: Math.max(rect.top, 0),
        });
      }
    };
    visit(document);
    return found;
  }

  #showHints() {
    let { document } = this;
    let targets = this.#findTargets();
    if (!targets.length) {
      return;
    }
    // Anonymous content is out of reach for the page.
    let content = document.insertAnonymousContent();
    let layer = document.createElement("div");
    Object.assign(layer.style, {
      position: "fixed",
      inset: "0",
      pointerEvents: "none",
      zIndex: "2147483647",
    });
    let labels = createLabels(targets.length);
    let hints = targets.map(({ element, left, top }, index) => {
      let node = document.createElement("span");
      node.textContent = labels[index].toUpperCase();
      Object.assign(node.style, {
        position: "absolute",
        left: `${left}px`,
        top: `${top}px`,
        padding: "1px 5px",
        font: "bold 12px/16px 'JetBrains Mono', monospace",
        color: "#0b0f14",
        backgroundColor: "#39b8f5",
        border: "1px solid #0b0f14",
        borderRadius: "6px",
      });
      layer.append(node);
      return { element, node, label: labels[index] };
    });
    content.root.append(layer);

    let win = this.contentWindow;
    let close = () => this.#hideHints();
    for (let type of ["scroll", "resize", "blur", "mousedown", "pagehide"]) {
      win.addEventListener(type, close, { capture: true, once: true });
    }
    this.#hints = { content, hints, typed: "", close };
  }

  #hideHints() {
    if (!this.#hints) {
      return;
    }
    let { content, close } = this.#hints;
    this.#hints = null;
    let win = this.contentWindow;
    for (let type of ["scroll", "resize", "blur", "mousedown", "pagehide"]) {
      win?.removeEventListener(type, close, { capture: true });
    }
    try {
      this.document.removeAnonymousContent(content);
    } catch {
      // The page is going away.
    }
  }

  #onHintKey(key) {
    let state = this.#hints;
    if (key == "Backspace") {
      state.typed = state.typed.slice(0, -1);
    } else if (key.length == 1 && LETTERS.includes(key.toLowerCase())) {
      state.typed += key.toLowerCase();
    } else {
      this.#hideHints();
      return;
    }
    let matches = state.hints.filter(({ label, node }) => {
      let isMatch = label.startsWith(state.typed);
      node.style.display = isMatch ? "" : "none";
      return isMatch;
    });
    if (!matches.length) {
      this.#hideHints();
    } else if (matches.length == 1 && matches[0].label == state.typed) {
      this.#hideHints();
      this.#activate(matches[0].element);
    }
  }

  #activate(element) {
    if (!element.isConnected) {
      return;
    }
    element.focus();
    let isText =
      element.isContentEditable ||
      ["textarea", "select"].includes(element.localName) ||
      (element.localName == "input" && !NON_TEXT_INPUTS.has(element.type));
    if (!isText) {
      this.document.notifyUserGestureActivation();
      element.click();
    }
  }
}
