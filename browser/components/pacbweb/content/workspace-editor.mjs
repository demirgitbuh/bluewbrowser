/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { ContainerEditor } from "chrome://browser/content/usercontext/ContainerEditor.mjs";

const HTML = "http://www.w3.org/1999/xhtml";

/** The container form with one more field: the container of new tabs. */
export class WorkspaceEditor extends ContainerEditor {
  /**
   * @param {Element} host
   * @param {?Workspace} workspace
   * @param {{userContextId: number, name: string}[]} containers
   */
  constructor(host, workspace, containers) {
    super(host, { identity: workspace });
    this.containers = containers;
  }

  render() {
    super.render();
    let doc = this.document;
    this._container = doc.createElementNS(HTML, "moz-select");
    doc.l10n.setAttributes(this._container, "pacbweb-workspace-container");
    let option = (value, setLabel) => {
      let node = doc.createElementNS(HTML, "moz-option");
      node.setAttribute("value", value);
      setLabel(node);
      this._container.append(node);
    };
    option("0", node =>
      doc.l10n.setAttributes(node, "pacbweb-workspace-no-container")
    );
    for (let { userContextId, name: label } of this.containers) {
      option(String(userContextId), node => node.setAttribute("label", label));
    }
    this._container.value = String(this.identity.userContextId ?? 0);
    this.form.append(this._container);
  }

  get values() {
    return {
      name: this._name.value.trim(),
      color: this._colorPicker.value,
      icon: this._iconPicker.value,
      userContextId: Number(this._container.value),
    };
  }
}
