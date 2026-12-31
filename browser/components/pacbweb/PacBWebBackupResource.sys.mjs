/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { BackupResource } from "moz-src:///browser/components/backup/resources/BackupResource.sys.mjs";
import { NewTab } from "moz-src:///browser/components/pacbweb/NewTab.sys.mjs";
import { ReaderNotes } from "moz-src:///browser/components/pacbweb/ReaderNotes.sys.mjs";
import { WebPanels } from "moz-src:///browser/components/pacbweb/WebPanels.sys.mjs";

const FILES = [NewTab.WALLPAPER_FILE, ReaderNotes.FILE, WebPanels.FILE];

/**
 * The files of PacBWeb in a profile: reader notes, the sites in the sidebar and
 * the user's own wallpaper. Workspaces, themes and other settings are preferences.
 */
export class PacBWebBackupResource extends BackupResource {
  static get key() {
    return "pacbweb";
  }

  static get requiresEncryption() {
    return false;
  }

  async backup(stagingPath, profilePath = PathUtils.profileDir) {
    if (profilePath == PathUtils.profileDir) {
      await Promise.all([ReaderNotes.flush(), WebPanels.flush()]);
    }
    await BackupResource.copyFiles(profilePath, stagingPath, FILES);
    return null;
  }

  async recover(_manifestEntry, recoveryPath, destProfilePath) {
    await BackupResource.copyFiles(recoveryPath, destProfilePath, FILES);
    return null;
  }

  async measure() {}
}
