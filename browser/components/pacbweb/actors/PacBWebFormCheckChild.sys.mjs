/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const CHOICES = ["checkbox", "radio"];

/** Tells whether the user has filled in something on a page. */
export class PacBWebFormCheckChild extends JSWindowActorChild {
  receiveMessage() {
    let { document } = this;
    return [document, ...document.getConnectedShadowRoots()].some(
      root =>
        [...root.querySelectorAll("input, textarea, select")].some(isChanged) ||
        // What was typed into an editor cannot be told from its content.
        (document.hasBeenUserGestureActivated &&
          [...root.querySelectorAll("[contenteditable]")].some(
            element => element.isContentEditable && element.textContent.trim()
          ))
    );
  }
}

function isChanged(element) {
  if (element.disabled || element.type == "hidden") {
    return false;
  }
  if (element.localName == "select") {
    return element.matches(":user-valid, :user-invalid");
  }
  if (element.localName == "textarea") {
    return !!element.value.trim() && element.value != element.defaultValue;
  }
  if (CHOICES.includes(element.type)) {
    return element.matches(":user-valid, :user-invalid");
  }
  if (element.type == "file") {
    return !!element.files.length;
  }
  return !!element.lastInteractiveValue && !element.readOnly;
}
