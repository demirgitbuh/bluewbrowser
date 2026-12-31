/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { Workspaces } from "moz-src:///browser/components/pacbweb/Workspaces.sys.mjs";
import { Motion } from "moz-src:///browser/components/pacbweb/Motion.sys.mjs";

const PREF_VERTICAL = "sidebar.verticalTabs";
const STRIP_ID = "pacbweb-workspaces";
const MENU_ID = "pacbweb-workspace-menu";
const PANEL_ID = "pacbweb-workspace-panel";
const TAB_MENU_ID = "pacbweb-move-to-workspace";
const HTML = "http://www.w3.org/1999/xhtml";
const TAB_DROP_TYPE = "application/x-moz-tabbrowser-tab";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  ContextualIdentityService:
    "moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs",
});

/** The workspace buttons next to the tabs, their menu and their editor. */
export const WorkspacesUI = {
  addToWindow(win) {
    let doc = win.document;
    if (!Workspaces.isEnabled(win) || doc.getElementById(STRIP_ID)) {
      return;
    }
    win.MozXULElement.insertFTLIfNeeded("browser/pacbweb.ftl");

    let strip = doc.createXULElement("box");
    strip.id = STRIP_ID;
    strip.setAttribute("role", "toolbar");
    doc.l10n.setAttributes(strip, "pacbweb-workspaces");
    for (let type of [
      "command",
      "contextmenu",
      "dragover",
      "dragleave",
      "drop",
    ]) {
      strip.addEventListener(type, event => this[type](win, event));
    }

    let place = () => this._place(doc, strip);
    let changed = () => this._render(win, strip);
    Services.prefs.addObserver(PREF_VERTICAL, place);
    win.addEventListener("PacBWebWorkspacesChanged", changed);
    win.addEventListener(
      "unload",
      () => Services.prefs.removeObserver(PREF_VERTICAL, place),
      { once: true }
    );
    doc
      .getElementById("moveTabOptionsMenu")
      .addEventListener("popupshowing", event => {
        if (event.target.id == "moveTabOptionsMenu") {
          this._addTabMenu(win, event.target);
        }
      });
    for (let [id, action] of Object.entries({
      "PacBWeb:NextWorkspace": () => Workspaces.switchBy(win, 1),
      "PacBWeb:PreviousWorkspace": () => Workspaces.switchBy(win, -1),
    })) {
      doc.getElementById(id).addEventListener("command", action);
    }
    place();
    this._render(win, strip);
  },

  /**
   * @param {Window} win
   * @param {Workspace} workspace
   * @returns {Promise<string>} The name to show for a workspace.
   */
  async nameOf(win, workspace) {
    return (
      workspace.name ||
      win.document.l10n.formatValue("pacbweb-workspace-first-name")
    );
  },

  _place(doc, strip) {
    if (Services.prefs.getBoolPref(PREF_VERTICAL, false)) {
      strip.setAttribute("slot", "tabstrip");
      doc.getElementById("vertical-tabs").before(strip);
    } else {
      strip.removeAttribute("slot");
      doc.getElementById("TabsToolbar-customization-target").before(strip);
    }
  },

  _setLabel(doc, button, { name }, id) {
    if (name) {
      doc.l10n.setAttributes(button, id, { name });
    } else {
      doc.l10n.setAttributes(button, `${id}-first`);
    }
  },

  _icon(doc, { icon, color }) {
    let image = doc.createXULElement("image");
    image.className = `toolbarbutton-icon pacbweb-workspace-icon identity-icon-${icon} identity-color-${color}`;
    return image;
  },

  _render(win, strip) {
    let doc = win.document;
    let active = Workspaces.active(win);
    let previous = strip.getAttribute("active");
    let focused = strip.contains(doc.activeElement)
      ? doc.activeElement.getAttribute("workspace")
      : null;

    let button = () => {
      let node = doc.createXULElement("toolbarbutton");
      node.className = "toolbarbutton-1";
      return node;
    };
    let buttons = Workspaces.list.map(workspace => {
      let node = button();
      node.setAttribute("workspace", workspace.id);
      node.toggleAttribute("checked", workspace.id == active);
      node.setAttribute("aria-pressed", workspace.id == active);
      node.append(this._icon(doc, workspace));
      this._setLabel(doc, node, workspace, "pacbweb-workspace-button");
      return node;
    });
    let add = button();
    add.id = "pacbweb-workspace-add";
    doc.l10n.setAttributes(add, "pacbweb-workspace-add");
    strip.replaceChildren(...buttons, add);
    strip.setAttribute("active", active);

    if (focused) {
      buttons.find(b => b.getAttribute("workspace") == focused)?.focus();
    }
    if (previous && previous != active) {
      Motion.enter(win.gBrowser.tabContainer.arrowScrollbox);
    }
  },

  _workspaceAt(event) {
    return (
      event.target.closest("[workspace]")?.getAttribute("workspace") ?? null
    );
  },

  command(win, event) {
    let id = this._workspaceAt(event);
    if (id) {
      Workspaces.switchTo(win, id);
    } else if (event.target.id == "pacbweb-workspace-add") {
      this.openEditor(win);
    }
  },

  contextmenu(win, event) {
    let id = this._workspaceAt(event);
    if (!id) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    let doc = win.document;
    doc.getElementById(MENU_ID)?.remove();
    let menu = doc.createXULElement("menupopup");
    menu.id = MENU_ID;
    let list = Workspaces.list;
    let index = list.findIndex(w => w.id == id);
    let add = (l10nId, disabled, action) => {
      let item = doc.createXULElement("menuitem");
      doc.l10n.setAttributes(item, l10nId);
      item.disabled = disabled;
      item.addEventListener("command", action);
      menu.append(item);
    };
    add("pacbweb-workspace-edit", false, () => this.openEditor(win, id));
    add("pacbweb-workspace-move-back", index == 0, () =>
      Workspaces.move(id, index - 1)
    );
    add("pacbweb-workspace-move-forward", index == list.length - 1, () =>
      Workspaces.move(id, index + 1)
    );
    menu.append(doc.createXULElement("menuseparator"));
    add("pacbweb-workspace-delete", list.length == 1, () =>
      Workspaces.remove(id)
    );
    menu.addEventListener("popuphidden", () => menu.remove());
    doc.getElementById("mainPopupSet").append(menu);
    menu.openPopupAtScreen(event.screenX, event.screenY, true, event);
  },

  _draggedTabs(win, event) {
    let tab = event.dataTransfer.mozGetDataAt(TAB_DROP_TYPE, 0);
    if (tab?.localName != "tab" || tab.documentGlobal != win) {
      return [];
    }
    return tab.multiselected ? win.gBrowser.selectedTabs : [tab];
  },

  dragover(win, event) {
    this.dragleave(win, event);
    if (this._workspaceAt(event) && this._draggedTabs(win, event).length) {
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "move";
      event.target.closest("[workspace]").setAttribute("droptarget", "true");
    }
  },

  dragleave(win, event) {
    for (let node of event.currentTarget.querySelectorAll("[droptarget]")) {
      node.removeAttribute("droptarget");
    }
  },

  drop(win, event) {
    this.dragleave(win, event);
    let id = this._workspaceAt(event);
    let tabs = this._draggedTabs(win, event);
    if (id && tabs.length) {
      event.preventDefault();
      event.stopPropagation();
      // The tab strip still animates the dragged tabs at this point.
      win.setTimeout(() => Workspaces.moveTabs(tabs, id));
    }
  },

  _addTabMenu(win, popup) {
    let doc = win.document;
    doc.getElementById(TAB_MENU_ID)?.remove();
    let tab = win.TabContextMenu.contextTab;
    let list = Workspaces.list;
    if (!tab || list.length == 1) {
      return;
    }
    let menu = doc.createXULElement("menu");
    menu.id = TAB_MENU_ID;
    doc.l10n.setAttributes(menu, "pacbweb-workspace-move-tab");
    let items = doc.createXULElement("menupopup");
    for (let workspace of list) {
      let item = doc.createXULElement("menuitem");
      item.setAttribute("workspace", workspace.id);
      item.disabled = !tab.pinned && Workspaces.of(tab) == workspace.id;
      this._setLabel(doc, item, workspace, "pacbweb-workspace-item");
      items.append(item);
    }
    items.addEventListener("command", event => {
      let tabs = tab.multiselected ? win.gBrowser.selectedTabs : [tab];
      Workspaces.moveTabs(tabs, event.target.getAttribute("workspace"));
    });
    menu.append(items);
    popup.append(menu);
  },

  /**
   * Opens the form for a new workspace, or for the one with the given id.
   *
   * @param {Window} win
   * @param {string} id
   */
  async openEditor(win, id = null) {
    let { WorkspaceEditor } = ChromeUtils.importESModule(
      "chrome://browser/content/pacbweb/workspace-editor.mjs",
      { global: "current" }
    );
    let doc = win.document;
    doc.getElementById(PANEL_ID)?.remove();
    let workspace = id ? Workspaces.get(id) : null;
    if (workspace) {
      workspace.name = await this.nameOf(win, workspace);
    }

    let panel = doc.createXULElement("panel");
    panel.id = PANEL_ID;
    panel.setAttribute("type", "arrow");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-labelledby", "pacbweb-workspace-title");
    let content = doc.createElementNS(HTML, "div");
    content.className = "pacbweb-panel";
    let title = doc.createElementNS(HTML, "h1");
    title.id = "pacbweb-workspace-title";
    doc.l10n.setAttributes(
      title,
      id ? "pacbweb-workspace-edit-title" : "pacbweb-workspace-new-title"
    );
    content.append(title);
    panel.append(content);

    let editor = new WorkspaceEditor(
      content,
      workspace,
      lazy.ContextualIdentityService.getPublicIdentities().map(
        ({ userContextId }) => ({
          userContextId,
          name: lazy.ContextualIdentityService.getUserContextLabel(
            userContextId
          ),
        })
      )
    );
    editor.render();

    let group = doc.createElementNS(HTML, "moz-button-group");
    let button = (l10nId, type) => {
      let node = doc.createElementNS(HTML, "moz-button");
      node.type = type;
      doc.l10n.setAttributes(node, l10nId);
      group.append(node);
      return node;
    };
    let save = button("pacbweb-workspace-save", "primary");
    let cancel = button("pacbweb-workspace-cancel", "default");
    content.append(group);

    let validate = () => {
      save.disabled = !editor.isValid;
    };
    let commit = () => {
      if (!editor.isValid) {
        return;
      }
      if (id) {
        Workspaces.update(id, editor.values);
      } else {
        Workspaces.switchTo(win, Workspaces.create(editor.values).id);
      }
      panel.hidePopup();
    };
    editor.form.addEventListener("input", validate);
    editor.form.addEventListener("submit", event => {
      event.preventDefault();
      commit();
    });
    save.addEventListener("click", commit);
    cancel.addEventListener("click", () => panel.hidePopup());
    validate();

    panel.addEventListener("popupshown", event => {
      if (event.target == panel) {
        editor.focus();
      }
    });
    panel.addEventListener("popuphidden", event => {
      if (event.target == panel) {
        panel.remove();
      }
    });
    doc.getElementById("mainPopupSet").append(panel);
    let anchor =
      (id &&
        doc.querySelector(`#${STRIP_ID} [workspace="${CSS.escape(id)}"]`)) ||
      doc.getElementById("pacbweb-workspace-add");
    panel.openPopup(anchor, "bottomleft topleft");
  },
};
