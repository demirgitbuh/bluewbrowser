/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { BackupResource } from "moz-src:///browser/components/backup/resources/BackupResource.sys.mjs";
import { ApiStore } from "moz-src:///browser/components/pacbweb/devtools/ApiStore.sys.mjs";
import { NewTab } from "moz-src:///browser/components/pacbweb/NewTab.sys.mjs";
import { ReaderNotes } from "moz-src:///browser/components/pacbweb/ReaderNotes.sys.mjs";
import { WebPanels } from "moz-src:///browser/components/pacbweb/WebPanels.sys.mjs";

/**
 *
 */
class FilesBackupResource extends BackupResource {
  static get FILES() {
    return [];
  }

  async flush() {}

  async backup(stagingPath, profilePath = PathUtils.profileDir) {
    if (profilePath == PathUtils.profileDir) {
      await this.flush();
    }
    await BackupResource.copyFiles(
      profilePath,
      stagingPath,
      this.constructor.FILES
    );
    return null;
  }

  async recover(_manifestEntry, recoveryPath, destProfilePath) {
    await BackupResource.copyFiles(
      recoveryPath,
      destProfilePath,
      this.constructor.FILES
    );
    return null;
  }

  async measure() {}
}

/**
 * The files of PacBWeb in a profile: reader notes, the sites in the sidebar and
 * the user's own wallpaper. Workspaces, themes and other settings are preferences.
 */
export class PacBWebBackupResource extends FilesBackupResource {
  static get key() {
    return "pacbweb";
  }

  static get requiresEncryption() {
    return false;
  }

  static get FILES() {
    return [NewTab.WALLPAPER_FILE, ReaderNotes.FILE, WebPanels.FILE];
  }

  async flush() {
    await Promise.all([ReaderNotes.flush(), WebPanels.flush()]);
  }
}

/**
 * The saved requests of the API panel. They are encrypted with the key of the
 * saved passwords, which is only part of encrypted backups.
 */
export class PacBWebApiBackupResource extends FilesBackupResource {
  static get key() {
    return "pacbweb_api";
  }

  static get requiresEncryption() {
    return true;
  }

  static get FILES() {
    return ApiStore.FILES;
  }
}
