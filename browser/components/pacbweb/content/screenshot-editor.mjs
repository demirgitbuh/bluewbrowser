/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { html, svg } from "chrome://global/content/vendor/lit.all.mjs";
import { MozLitElement } from "chrome://global/content/lit-utils.mjs";

export const TOOLS = ["arrow", "box", "text", "highlight", "redact"];
const HIGHLIGHT = "rgba(255, 225, 77, 0.45)";
const REDACTION = "#000000";
const FONT = '"JetBrains Mono", monospace';

/**
 * @typedef {object} Mark
 * @property {string} tool One of TOOLS.
 * @property {number} x Where the drag started, in pixels of the picture.
 * @property {number} y Where the drag started, in pixels of the picture.
 * @property {number} width Can be negative.
 * @property {number} height Can be negative.
 * @property {string} color A CSS colour.
 * @property {string} [text] What a text mark says.
 */

/**
 * The outline of an arrow from the start of a mark to its end.
 *
 * @param {Mark} mark
 * @param {number} line The thickness of lines.
 * @returns {string} A path that both SVG and canvas understand.
 */
export function arrowPath({ x, y, width, height }, line) {
  let size = Math.hypot(width, height) || 1;
  let head = Math.min(line * 5, size);
  let [ux, uy] = [width / size, height / size];
  let point = (along, across) =>
    `${x + ux * along - uy * across} ${y + uy * along + ux * across}`;
  let neck = size - head;
  return `M${point(0, line / 2)}L${point(neck, line / 2)}L${point(neck, head / 2)}L${point(size, 0)}L${point(neck, -head / 2)}L${point(neck, -line / 2)}L${point(0, -line / 2)}Z`;
}

/**
 * A mark as a rectangle with a positive size.
 *
 * @param {Mark} mark
 */
function toRect({ x, y, width, height }) {
  return {
    x: Math.min(x, x + width),
    y: Math.min(y, y + height),
    width: Math.abs(width),
    height: Math.abs(height),
  };
}

/**
 * The pixels a redaction covers. Rounded outwards, so that no pixel at the
 * edge is mixed with what is below it.
 *
 * @param {Mark} mark
 */
export function redactedPixels(mark) {
  let { x, y, width, height } = toRect(mark);
  let left = Math.floor(x);
  let first = Math.floor(y);
  return {
    x: left,
    y: first,
    width: Math.ceil(x + width) - left,
    height: Math.ceil(y + height) - first,
  };
}

/**
 * Draws the picture with its marks into a new one. A redaction replaces the
 * pixels: the result has no layers and no trace of what was there.
 *
 * @param {ImageBitmap|HTMLImageElement} picture
 * @param {number} width
 * @param {number} height
 * @param {Mark[]} marks
 * @param {number} line
 * @param {number} fontSize
 * @returns {OffscreenCanvas}
 */
export function flatten(picture, width, height, marks, line, fontSize) {
  let canvas = new OffscreenCanvas(width, height);
  let context = canvas.getContext("2d");
  context.drawImage(picture, 0, 0);
  // Redactions come first, so that they never hide a note made on top.
  for (let mark of marks.filter(({ tool }) => tool == "redact")) {
    let rect = redactedPixels(mark);
    context.fillStyle = REDACTION;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
  for (let mark of marks) {
    let rect = toRect(mark);
    context.save();
    switch (mark.tool) {
      case "arrow":
        context.fillStyle = mark.color;
        context.fill(new Path2D(arrowPath(mark, line)));
        break;
      case "box":
        context.strokeStyle = mark.color;
        context.lineWidth = line;
        context.lineJoin = "round";
        context.strokeRect(rect.x, rect.y, rect.width, rect.height);
        break;
      case "highlight":
        context.fillStyle = HIGHLIGHT;
        context.fillRect(rect.x, rect.y, rect.width, rect.height);
        break;
      case "text":
        context.fillStyle = mark.color;
        context.font = `bold ${fontSize}px ${FONT}`;
        context.fillText(mark.text, mark.x, mark.y);
        break;
    }
    context.restore();
  }
  return canvas;
}

/** Marks on top of the picture in the screenshot preview. */
export class PacBWebScreenshotEditor extends MozLitElement {
  static properties = {
    tool: { type: String },
    color: { type: String },
    marks: { state: true },
    active: { state: true },
    size: { state: true },
  };

  static queries = {
    surface: "svg",
    textInput: "#text",
  };

  /** The <img> with the original screenshot. */
  picture = null;

  #undone = [];
  #dragStart = null;
  #resultURL = null;

  constructor() {
    super();
    this.tool = "arrow";
    this.color = "#e5484d";
    this.marks = [];
    this.active = -1;
    this.size = null;
  }

  setPicture(img) {
    this.picture = img;
    img.addEventListener("load", () => {
      this.size = { width: img.naturalWidth, height: img.naturalHeight };
    });
  }

  get #line() {
    return Math.max(3, Math.round(4 * window.devicePixelRatio));
  }

  get #fontSize() {
    return Math.round(20 * window.devicePixelRatio);
  }

  /**
   * The address of the picture to save.
   *
   * @param {string} original
   */
  async getResult(original) {
    let marks = this.marks.filter(mark => mark.tool != "text" || mark.text);
    if (!marks.length) {
      return original;
    }
    await document.fonts.load(`bold ${this.#fontSize}px ${FONT}`);
    let { width, height } = this.size;
    let canvas = flatten(
      this.picture,
      width,
      height,
      marks,
      this.#line,
      this.#fontSize
    );
    if (this.#resultURL) {
      URL.revokeObjectURL(this.#resultURL);
    }
    this.#resultURL = URL.createObjectURL(await canvas.convertToBlob());
    return this.#resultURL;
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.#resultURL) {
      URL.revokeObjectURL(this.#resultURL);
    }
  }

  #toPicture(event) {
    let bounds = this.surface.getBoundingClientRect();
    let limit = (value, max) => Math.min(Math.max(value, 0), max);
    return {
      x: limit(
        ((event.clientX - bounds.left) / bounds.width) * this.size.width,
        this.size.width
      ),
      y: limit(
        ((event.clientY - bounds.top) / bounds.height) * this.size.height,
        this.size.height
      ),
    };
  }

  #add(mark) {
    this.marks = [
      ...this.marks,
      { tool: this.tool, color: this.color, text: "", ...mark },
    ];
    this.active = this.marks.length - 1;
    this.#undone = [];
    if (this.tool == "text") {
      this.updateComplete.then(() => this.textInput.focus());
    }
  }

  #change(changes) {
    this.marks = this.marks.map((mark, index) =>
      index == this.active ? { ...mark, ...changes } : mark
    );
  }

  undo() {
    if (this.marks.length) {
      this.#undone.push(this.marks.at(-1));
      this.marks = this.marks.slice(0, -1);
      this.active = this.marks.length - 1;
    }
  }

  redo() {
    if (this.#undone.length) {
      this.marks = [...this.marks, this.#undone.pop()];
      this.active = this.marks.length - 1;
    }
  }

  onPointerDown(event) {
    if (event.button || !this.size) {
      return;
    }
    event.preventDefault();
    this.surface.focus();
    let start = this.#toPicture(event);
    this.#add({ ...start, width: 0, height: 0 });
    if (this.tool != "text") {
      this.#dragStart = start;
      this.surface.setPointerCapture(event.pointerId);
    }
  }

  onPointerMove(event) {
    if (this.#dragStart) {
      let { x, y } = this.#toPicture(event);
      this.#change({
        width: x - this.#dragStart.x,
        height: y - this.#dragStart.y,
      });
    }
  }

  onPointerUp() {
    if (!this.#dragStart) {
      return;
    }
    this.#dragStart = null;
    let { width, height } = this.marks[this.active];
    if (Math.hypot(width, height) < 4) {
      this.marks = this.marks.slice(0, -1);
      this.active = this.marks.length - 1;
    }
  }

  onSurfaceKeyDown(event) {
    let mark = this.marks[this.active];
    let step = event.ctrlKey ? 1 : 10;
    let [dx, dy] = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[event.key] ?? [0, 0];
    if (event.key == "Enter") {
      this.#addInView();
    } else if (mark && (event.key == "Delete" || event.key == "Backspace")) {
      this.marks = this.marks.filter((_, index) => index != this.active);
      this.active = this.marks.length - 1;
    } else if (mark && (dx || dy)) {
      this.#change(
        event.shiftKey && mark.tool != "text"
          ? { width: mark.width + dx, height: mark.height + dy }
          : { x: mark.x + dx, y: mark.y + dy }
      );
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  /** Puts a mark in the middle of the visible part, for keyboard users. */
  #addInView() {
    let bounds = this.surface.getBoundingClientRect();
    let { x, y } = this.#toPicture({
      clientX:
        (Math.max(bounds.left, 0) + Math.min(bounds.right, innerWidth)) / 2,
      clientY:
        (Math.max(bounds.top, 0) + Math.min(bounds.bottom, innerHeight)) / 2,
    });
    let width = Math.min(200, this.size.width / 2);
    let height = Math.min(80, this.size.height / 2);
    this.#add(
      this.tool == "text"
        ? { x, y, width: 0, height: 0 }
        : { x: x - width / 2, y: y - height / 2, width, height }
    );
  }

  onKeyDown(event) {
    if (!event.ctrlKey && !event.metaKey) {
      return;
    }
    let key = event.key.toLowerCase();
    if (event.target == this.textInput) {
      return;
    }
    if (key == "z" && !event.shiftKey) {
      this.undo();
    } else if (key == "y" || key == "z") {
      this.redo();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  #markTemplate(mark, index) {
    let rect = toRect(mark);
    let isActive = index == this.active;
    let shape;
    switch (mark.tool) {
      case "arrow":
        shape = svg`<path d=${arrowPath(mark, this.#line)} fill=${mark.color}></path>`;
        break;
      case "box":
        shape = svg`<rect x=${rect.x} y=${rect.y} width=${rect.width} height=${rect.height} fill="none" stroke=${mark.color} stroke-width=${this.#line} stroke-linejoin="round"></rect>`;
        break;
      case "highlight":
        shape = svg`<rect x=${rect.x} y=${rect.y} width=${rect.width} height=${rect.height} fill=${HIGHLIGHT}></rect>`;
        break;
      case "redact": {
        let pixels = redactedPixels(mark);
        shape = svg`<rect x=${pixels.x} y=${pixels.y} width=${pixels.width} height=${pixels.height} fill=${REDACTION}></rect>`;
        break;
      }
      case "text":
        shape = svg`<text x=${mark.x} y=${mark.y} fill=${mark.color} font-size=${this.#fontSize}>${mark.text || "|"}</text>`;
        break;
    }
    return svg`<g class="mark" ?data-active=${isActive}>${shape}</g>`;
  }

  render() {
    let mark = this.marks[this.active];
    let { width, height } = this.size ?? { width: 1, height: 1 };
    let ordered = [...this.marks.entries()].sort(
      ([, a], [, b]) => (b.tool == "redact") - (a.tool == "redact")
    );
    return html`
      <link
        rel="stylesheet"
        href="chrome://browser/content/pacbweb/screenshot-editor.css"
      />
      <div
        class="tools"
        role="toolbar"
        data-l10n-id="pacbweb-screenshot-tools"
        @keydown=${this.onKeyDown}
      >
        ${TOOLS.map(
          tool =>
            html`<button
              type="button"
              id="tool-${tool}"
              aria-pressed=${tool == this.tool}
              data-l10n-id="pacbweb-screenshot-${tool}"
              @click=${() => (this.tool = tool)}
            ></button>`
        )}
        <input
          id="color"
          type="color"
          data-l10n-id="pacbweb-screenshot-color"
          .value=${this.color}
          @input=${event => {
            this.color = event.target.value;
            this.#change({ color: this.color });
          }}
        />
        <button
          type="button"
          id="undo"
          data-l10n-id="pacbweb-screenshot-undo"
          ?disabled=${!this.marks.length}
          @click=${() => this.undo()}
        ></button>
        <button
          type="button"
          id="redo"
          data-l10n-id="pacbweb-screenshot-redo"
          ?disabled=${!this.#undone.length}
          @click=${() => this.redo()}
        ></button>
        <input
          id="text"
          type="text"
          data-l10n-id="pacbweb-screenshot-text-input"
          ?hidden=${mark?.tool != "text"}
          .value=${mark?.text ?? ""}
          @input=${event => this.#change({ text: event.target.value })}
        />
      </div>
      <div class="picture">
        <slot></slot>
        <svg
          viewBox=${`0 0 ${width} ${height}`}
          tabindex="0"
          role="application"
          data-l10n-id="pacbweb-screenshot-surface"
          @keydown=${event => {
            this.onSurfaceKeyDown(event);
            this.onKeyDown(event);
          }}
          @pointerdown=${this.onPointerDown}
          @pointermove=${this.onPointerMove}
          @pointerup=${this.onPointerUp}
        >
          ${ordered.map(([index, item]) => this.#markTemplate(item, index))}
        </svg>
      </div>
    `;
  }
}
customElements.define("pacbweb-screenshot-editor", PacBWebScreenshotEditor);
