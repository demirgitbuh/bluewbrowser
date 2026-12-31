/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { Workspaces } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/Workspaces.sys.mjs"
);

function clearWorkspaces() {
  Services.prefs.clearUserPref("pacbweb.workspaces.list");
}
