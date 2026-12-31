/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

do_get_profile();

const { LibreWolfMigrator } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/FirefoxImport.sys.mjs"
);
const { MigrationUtils } = ChromeUtils.importESModule(
  "moz-src:///browser/components/migration/MigrationUtils.sys.mjs"
);
const { PlacesUtils } = ChromeUtils.importESModule(
  "resource://gre/modules/PlacesUtils.sys.mjs"
);
const { Sqlite } = ChromeUtils.importESModule(
  "resource://gre/modules/Sqlite.sys.mjs"
);
const { AppConstants } = ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs"
);

async function checksums(folder) {
  let result = {};
  for (let path of await IOUtils.getChildren(folder)) {
    result[PathUtils.filename(path)] = await IOUtils.computeHexDigest(
      path,
      "sha256"
    );
  }
  return result;
}

add_task(
  { skip_if: () => AppConstants.platform != "linux" },
  async function test_import() {
    let { bookmarks, history } = PlacesUtils;
    let visit = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);
    await history.insert({
      url: "https://history.example/",
      title: "Old page",
      visits: [{ date: visit }],
    });
    await bookmarks.insertTree({
      guid: bookmarks.toolbarGuid,
      children: [
        {
          type: bookmarks.TYPE_FOLDER,
          title: "Folder",
          children: [
            { url: "https://one.example/", title: "One", tags: ["a", "b"] },
            { type: bookmarks.TYPE_SEPARATOR },
            { url: "https://two.example/", title: "Two" },
          ],
        },
      ],
    });

    // Make a profile of this data, as if LibreWolf from Flathub had written it.
    let home = await IOUtils.createUniqueDirectory(PathUtils.tempDir, "home");
    let root = PathUtils.join(
      home,
      ".var",
      "app",
      "io.gitlab.librewolf-community",
      ".librewolf"
    );
    let profile = PathUtils.join(root, "abc.default");
    await IOUtils.makeDirectory(profile);
    await IOUtils.writeUTF8(
      PathUtils.join(root, "profiles.ini"),
      "[General]\nVersion=2\n\n[Profile0]\nName=Mine\nIsRelative=1\nPath=abc.default\n\n[Profile1]\nName=Gone\nIsRelative=1\nPath=gone\n"
    );
    let db = await PlacesUtils.promiseDBConnection();
    await Sqlite.cloneStorageConnection({
      connection: PlacesUtils.history.DBConnection,
      readOnly: true,
    }).then(async connection => {
      await connection.backup(PathUtils.join(profile, "places.sqlite"));
      await connection.close();
    });
    ok(db, "There is a database");
    await bookmarks.eraseEverything();
    await history.clear();

    let oldHome = Services.dirsvc.get("Home", Ci.nsIFile);
    Services.dirsvc.undefine("Home");
    Services.dirsvc.set("Home", await IOUtils.getFile(home));
    try {
      let migrator = new LibreWolfMigrator();
      let profiles = await migrator.getSourceProfiles();
      Assert.deepEqual(profiles, [{ id: profile, name: "Mine" }]);
      Assert.equal(
        await migrator.getResources({ id: home, name: "Other" }),
        null,
        "Only known profiles are read"
      );
      let before = await checksums(profile);
      let resources = await migrator.getResources(profiles[0]);
      let { HISTORY, BOOKMARKS } = MigrationUtils.resourceTypes;
      Assert.deepEqual(
        resources.map(({ type }) => type),
        [HISTORY, BOOKMARKS],
        "There are no passwords in it"
      );
      for (let resource of resources) {
        ok(await new Promise(resolve => resource.migrate(resolve)), "Imported");
      }
      Assert.deepEqual(
        await checksums(profile),
        before,
        "The profile was not changed"
      );
    } finally {
      Services.dirsvc.undefine("Home");
      Services.dirsvc.set("Home", oldHome);
    }

    let page = await history.fetch("https://history.example/", {
      includeVisits: true,
    });
    equal(page.title, "Old page");
    equal(page.visits.length, 1);
    equal(page.visits[0].date.getTime(), visit.getTime());

    let {
      children: [folder],
    } = await PlacesUtils.promiseBookmarksTree(bookmarks.toolbarGuid);
    equal(folder.title, "Folder");
    Assert.deepEqual(
      folder.children.map(({ title, uri }) => [title, uri]),
      [
        ["One", "https://one.example/"],
        ["", undefined],
        ["Two", "https://two.example/"],
      ]
    );
    equal(folder.children[0].tags, "a,b");
    await IOUtils.remove(home, { recursive: true });
  }
);
