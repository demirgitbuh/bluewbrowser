/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { EXIT_CODE } from "resource://gre/modules/BackgroundTasksManager.sys.mjs";
import { LoginHelper } from "resource://gre/modules/LoginHelper.sys.mjs";

const RUST_PREFS = [
  "signon.storage.rust.active",
  "signon.storage.rust.enabled",
];

/**
 * Prints the logins of another profile as JSON for FirefoxImport.sys.mjs. This
 * process has a temporary profile, which is deleted when it ends.
 *
 * @param {nsICommandLine} commandLine With the folder that has the copies.
 */
export async function runBackgroundTask(commandLine) {
  // Background tasks have no key database, unless this is set before NSS starts.
  Services.prefs.setBoolPref("security.nocertdb", false);

  let folder = commandLine.getArgument(0);
  for (let name of ["key4.db", "logins.json", "logins.db", "logins.db-wal"]) {
    let source = PathUtils.join(folder, name);
    if (await IOUtils.exists(source)) {
      await IOUtils.copy(source, PathUtils.join(PathUtils.profileDir, name));
    }
  }
  let prefs = PathUtils.join(folder, "prefs.js");
  let usesDatabase =
    (await IOUtils.exists(prefs)) &&
    (await IOUtils.readUTF8(prefs)).includes(`"${RUST_PREFS[0]}", true`);
  for (let pref of RUST_PREFS) {
    Services.prefs.setBoolPref(pref, usesDatabase);
  }

  if (LoginHelper.isPrimaryPasswordSet()) {
    return EXIT_CODE.EXCEPTION;
  }
  let logins = (await Services.logins.getAllLogins()).map(login => {
    login.QueryInterface(Ci.nsILoginMetaInfo);
    let {
      origin,
      formActionOrigin,
      httpRealm,
      username,
      password,
      usernameField,
      passwordField,
      timeCreated,
      timeLastUsed,
      timePasswordChanged,
      timesUsed,
    } = login;
    return {
      origin,
      formActionOrigin,
      httpRealm,
      username,
      password,
      usernameElement: usernameField,
      passwordElement: passwordField,
      timeCreated,
      timeLastUsed,
      timePasswordChanged,
      timesUsed,
    };
  });
  dump(`\npacbweb-logins:${JSON.stringify(logins)}\n`);
  return EXIT_CODE.SUCCESS;
}
