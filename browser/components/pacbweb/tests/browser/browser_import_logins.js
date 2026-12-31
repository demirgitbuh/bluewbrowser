/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { LibreWolfMigrator } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/FirefoxImport.sys.mjs"
);

const { PasswordHint } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PasswordHint.sys.mjs"
);
const { LoginTestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/LoginTestUtils.sys.mjs"
);

const PREF_SUGGESTED = "pacbweb.passwords.primaryPasswordSuggested";
const USERNAME = "ada ü";
const PASSWORD = 'pa"ss\nwörd';

let gHome, gProfile;

async function importLogins() {
  let migrator = new LibreWolfMigrator();
  let [profile] = await migrator.getSourceProfiles();
  is(profile?.id, gProfile, "The profile was found");
  let resources = await migrator.getResources(profile);
  let passwords = resources.find(
    ({ type }) => type == MigrationUtils.resourceTypes.PASSWORDS
  );
  return new Promise(resolve => passwords.migrate(resolve));
}

async function digests() {
  let result = {};
  for (let path of await IOUtils.getChildren(gProfile)) {
    result[PathUtils.filename(path)] = await IOUtils.computeHexDigest(
      path,
      "sha256"
    );
  }
  return result;
}

async function temporaryFolders() {
  let names = await IOUtils.getChildren(PathUtils.tempDir);
  return names.filter(name =>
    PathUtils.filename(name).startsWith("pacbweb-import")
  );
}

async function checkImport() {
  await Services.logins.removeAllLoginsAsync();
  let before = await digests();
  ok(await importLogins(), "Imported");
  let logins = await Services.logins.getAllLogins();
  is(logins.length, 1, "One login");
  is(logins[0].origin, "https://login.example", "Its site");
  is(logins[0].username, USERNAME, "Its user name");
  is(logins[0].password, PASSWORD, "Its password");
  Assert.deepEqual(await digests(), before, "The source was not changed");
  Assert.deepEqual(await temporaryFolders(), [], "No copies are left");
}

async function copyFromTestProfile(name) {
  let source = PathUtils.join(PathUtils.profileDir, name);
  if (await IOUtils.exists(source)) {
    await IOUtils.copy(source, PathUtils.join(gProfile, name));
  }
}

add_setup(async function () {
  gHome = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "home");
  let root = PathUtils.join(gHome, ".librewolf");
  gProfile = PathUtils.join(root, "abc.default");
  await IOUtils.makeDirectory(gProfile);
  await IOUtils.writeUTF8(
    PathUtils.join(root, "profiles.ini"),
    "[Profile0]\nName=Mine\nIsRelative=1\nPath=abc.default\n"
  );
  await IOUtils.writeUTF8(PathUtils.join(gProfile, "places.sqlite"), "");

  let home = Services.dirsvc.get("Home", Ci.nsIFile);
  Services.dirsvc.undefine("Home");
  Services.dirsvc.set("Home", await IOUtils.getFile(gHome));
  registerCleanupFunction(async () => {
    Services.dirsvc.undefine("Home");
    Services.dirsvc.set("Home", home);
    await Services.logins.removeAllLoginsAsync();
    await IOUtils.remove(gHome, { recursive: true });
    // An imported password suggests a primary password as well.
    gNotificationBox.removeAllNotifications(true);
    if (Services.prefs.getBoolPref(PREF_SUGGESTED, false)) {
      Services.prefs.clearUserPref(PREF_SUGGESTED);
      PasswordHint.init();
    }
  });
});

add_task(async function test_json() {
  let crypto = Cc["@mozilla.org/login-manager/crypto/SDR;1"].getService(
    Ci.nsILoginManagerCrypto
  );
  await IOUtils.writeJSON(PathUtils.join(gProfile, "logins.json"), {
    nextId: 2,
    logins: [
      {
        id: 1,
        hostname: "https://login.example",
        httpRealm: null,
        formSubmitURL: "https://login.example",
        usernameField: "",
        passwordField: "",
        encryptedUsername: crypto.encrypt(USERNAME),
        encryptedPassword: crypto.encrypt(PASSWORD),
        guid: "{11111111-2222-4333-8444-555555555555}",
        encType: 1,
        timeCreated: 1000,
        timeLastUsed: 1000,
        timePasswordChanged: 1000,
        timesUsed: 1,
      },
    ],
    version: 3,
  });
  await copyFromTestProfile("key4.db");
  await checkImport();
});

add_task(
  {
    skip_if: () => !Services.prefs.getBoolPref("signon.storage.rust.active"),
  },
  async function test_database() {
    await IOUtils.remove(PathUtils.join(gProfile, "logins.json"));
    await Services.logins.removeAllLoginsAsync();
    await Services.logins.addLoginAsync(
      LoginTestUtils.testData.formLogin({
        origin: "https://login.example",
        formActionOrigin: "https://login.example",
        username: USERNAME,
        password: PASSWORD,
      })
    );
    for (let name of ["logins.db", "logins.db-wal", "key4.db"]) {
      await copyFromTestProfile(name);
    }
    await IOUtils.writeUTF8(
      PathUtils.join(gProfile, "prefs.js"),
      'user_pref("signon.storage.rust.active", true);\n'
    );
    await checkImport();
  }
);

add_task(async function test_broken_key() {
  await Services.logins.removeAllLoginsAsync();
  await IOUtils.writeUTF8(PathUtils.join(gProfile, "key4.db"), "broken");
  await importLogins();
  is((await Services.logins.getAllLogins()).length, 0, "Nothing was added");
  Assert.deepEqual(await temporaryFolders(), [], "No copies are left");
});
