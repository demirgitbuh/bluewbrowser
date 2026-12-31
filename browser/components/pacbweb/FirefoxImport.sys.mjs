/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";
import { MigrationUtils } from "moz-src:///browser/components/migration/MigrationUtils.sys.mjs";
import { MigratorBase } from "moz-src:///browser/components/migration/MigratorBase.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  PlacesUtils: "resource://gre/modules/PlacesUtils.sys.mjs",
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
});

const VISITS_PER_PAGE = 10;
const LOGIN_FILES = [
  "key4.db",
  "logins.json",
  "logins.db",
  "logins.db-wal",
  "prefs.js",
];
const LOGIN_MARK = "pacbweb-logins:";

/**
 * Copies files out of a profile. Nothing is ever opened in the profile
 * itself, as that could change it.
 *
 * @param {string} profile
 * @param {string[]} names
 * @param {(folder: string) => Promise} callback Gets the folder with the
 *   copies, which is deleted when it is done.
 */
async function withCopies(profile, names, callback) {
  let folder = await IOUtils.createUniqueDirectory(
    PathUtils.tempDir,
    "pacbweb-import",
    0o700
  );
  try {
    for (let name of names) {
      let source = PathUtils.join(profile, name);
      if (await IOUtils.exists(source)) {
        await IOUtils.copy(source, PathUtils.join(folder, name));
      }
    }
    return await callback(folder);
  } finally {
    await IOUtils.remove(folder, { recursive: true });
  }
}

function toDate(microseconds) {
  return microseconds ? lazy.PlacesUtils.toDate(microseconds) : new Date();
}

async function importHistory(folder) {
  let rows = await MigrationUtils.getRowsFromDBWithoutLocks(
    PathUtils.join(folder, "places.sqlite"),
    "History",
    `SELECT url, title, visit_date, visit_type FROM (
       SELECT p.url, p.title, v.visit_date, v.visit_type,
         row_number() OVER (PARTITION BY p.id ORDER BY v.visit_date DESC) AS n
       FROM moz_historyvisits v JOIN moz_places p ON p.id = v.place_id
       WHERE p.hidden = 0 AND v.visit_type IN (1, 2, 3, 7)
     ) WHERE n <= ${VISITS_PER_PAGE}`
  );
  let pages = new Map();
  for (let row of rows) {
    let url = row.getResultByName("url");
    if (!URL.canParse(url)) {
      continue;
    }
    if (!pages.has(url)) {
      pages.set(url, {
        url: new URL(url),
        title: row.getResultByName("title") ?? undefined,
        visits: [],
      });
    }
    pages.get(url).visits.push({
      date: toDate(row.getResultByName("visit_date")),
      transition: row.getResultByName("visit_type"),
    });
  }
  if (pages.size) {
    await MigrationUtils.insertVisitsWrapper([...pages.values()]);
  }
}

async function importBookmarks(folder) {
  let { bookmarks } = lazy.PlacesUtils;
  let rows = await MigrationUtils.getRowsFromDBWithoutLocks(
    PathUtils.join(folder, "places.sqlite"),
    "Bookmarks",
    `SELECT b.id, b.type, b.parent, b.title, b.dateAdded, b.guid, b.fk, p.url
     FROM moz_bookmarks b LEFT JOIN moz_places p ON p.id = b.fk
     ORDER BY b.parent, b.position`
  );
  let children = new Map();
  let roots = new Map();
  for (let row of rows) {
    let item = {};
    for (let name of [
      "id",
      "type",
      "parent",
      "title",
      "dateAdded",
      "guid",
      "fk",
      "url",
    ]) {
      item[name] = row.getResultByName(name);
    }
    if (item.guid.endsWith("_____")) {
      roots.set(item.guid, item.id);
    }
    if (!children.has(item.parent)) {
      children.set(item.parent, []);
    }
    children.get(item.parent).push(item);
  }

  let tags = new Map();
  for (let tag of children.get(roots.get(bookmarks.tagsGuid)) ?? []) {
    for (let { fk } of children.get(tag.id) ?? []) {
      tags.set(fk, [...(tags.get(fk) ?? []), tag.title]);
    }
  }

  let convert = parent =>
    (children.get(parent) ?? []).flatMap(item => {
      let dateAdded = toDate(item.dateAdded);
      let title = item.title ?? "";
      switch (item.type) {
        case bookmarks.TYPE_FOLDER:
          return [
            {
              type: bookmarks.TYPE_FOLDER,
              title,
              dateAdded,
              children: convert(item.id),
            },
          ];
        case bookmarks.TYPE_SEPARATOR:
          return [{ type: bookmarks.TYPE_SEPARATOR, dateAdded }];
        case bookmarks.TYPE_BOOKMARK:
          if (!URL.canParse(item.url) || item.url.startsWith("place:")) {
            return [];
          }
          return [{ url: item.url, title, dateAdded, tags: tags.get(item.fk) }];
      }
      return [];
    });
  for (let guid of [
    bookmarks.toolbarGuid,
    bookmarks.menuGuid,
    bookmarks.unfiledGuid,
    bookmarks.mobileGuid,
  ]) {
    let items = convert(roots.get(guid));
    if (items.length) {
      await MigrationUtils.insertManyBookmarksWrapper(items, guid);
    }
  }
}

/**
 * Reads the logins with a second, invisible process, because the keys of
 * only one profile can be open at a time. They come back through a pipe and
 * are never written to the disk unencrypted.
 *
 * @param {string} folder With copies of LOGIN_FILES.
 * @returns {Promise<object[]>}
 * @throws When a primary password protects them.
 */
async function readLogins(folder) {
  let process = await lazy.Subprocess.call({
    command: Services.dirsvc.get("XREExeF", Ci.nsIFile).path,
    arguments: ["--backgroundtask", "pacbweb_read_logins", folder],
    environmentAppend: true,
    environment: { MOZ_CRASHREPORTER_DISABLE: "1" },
    stderr: "ignore",
  });
  let output = "";
  for (let text; (text = await process.stdout.readString()); ) {
    output += text;
  }
  let { exitCode } = await process.wait();
  let line = output.split("\n").find(part => part.startsWith(LOGIN_MARK));
  if (exitCode || !line) {
    throw new Error(`The logins could not be read (${exitCode})`);
  }
  return JSON.parse(line.slice(LOGIN_MARK.length));
}

async function importLogins(folder) {
  let logins = await readLogins(folder);
  if (logins.length) {
    await MigrationUtils.insertLoginsWrapper(logins);
  }
}

/** Imports from a profile of Firefox or of a browser that is built on it. */
class FirefoxFamilyMigrator extends MigratorBase {
  static get brandImage() {
    return "chrome://global/skin/icons/defaultFavicon.svg";
  }

  /** The folders that can have a profiles.ini, as lists of names. */
  static get folders() {
    throw new Error("Not implemented");
  }

  async getSourceProfiles() {
    let own = PathUtils.normalize(PathUtils.profileDir);
    let profiles = new Map();
    for (let [base, ...parts] of this.constructor.folders) {
      let folder;
      try {
        folder = PathUtils.join(
          Services.dirsvc.get(base, Ci.nsIFile).path,
          ...parts
        );
      } catch {
        continue;
      }
      for (let profile of await this.#readProfiles(folder)) {
        if (profile.id != own) {
          profiles.set(profile.id, profile);
        }
      }
    }
    return [...profiles.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  async #readProfiles(folder) {
    let ini = PathUtils.join(folder, "profiles.ini");
    if (!(await IOUtils.exists(ini))) {
      return [];
    }
    let text = await IOUtils.readUTF8(ini);
    let profiles = [];
    for (let section of text.split(/^(?=\[)/m)) {
      if (!/^\[Profile\d+\]/.test(section)) {
        continue;
      }
      let read = name =>
        section.match(new RegExp(`^${name}=(.*?)\\r?$`, "m"))?.[1];
      let path = read("Path");
      if (!path) {
        continue;
      }
      try {
        let id = PathUtils.normalize(
          read("IsRelative") == "0"
            ? path
            : PathUtils.join(folder, ...path.split("/"))
        );
        if (await IOUtils.exists(PathUtils.join(id, "places.sqlite"))) {
          profiles.push({ id, name: read("Name") || PathUtils.filename(id) });
        }
      } catch (ex) {
        console.error(ex);
      }
    }
    return profiles;
  }

  async getLastUsedDate() {
    let times = await Promise.all(
      (await this.getSourceProfiles()).map(({ id }) =>
        IOUtils.stat(PathUtils.join(id, "places.sqlite")).then(
          ({ lastModified }) => lastModified,
          () => 0
        )
      )
    );
    return new Date(Math.max(0, ...times));
  }

  async getResources(profile) {
    // The identifier passes through the page of the wizard.
    let known = (await this.getSourceProfiles()).some(
      ({ id }) => id == profile?.id
    );
    if (!known) {
      return null;
    }
    let { HISTORY, BOOKMARKS, PASSWORDS } = MigrationUtils.resourceTypes;
    let resource = (type, names, run) => ({
      type,
      migrate: callback =>
        withCopies(profile.id, names, run).then(
          () => callback(true),
          ex => {
            console.error(ex);
            callback(false);
          }
        ),
    });
    let places = ["places.sqlite", "places.sqlite-wal"];
    let resources = [
      resource(HISTORY, places, importHistory),
      resource(BOOKMARKS, places, importBookmarks),
    ];
    let has = name => IOUtils.exists(PathUtils.join(profile.id, name));
    if (
      (await has("key4.db")) &&
      ((await has("logins.json")) || (await has("logins.db")))
    ) {
      resources.push(resource(PASSWORDS, LOGIN_FILES, importLogins));
    }
    return resources;
  }
}

function foldersFor({ windows, home, config, flatpaks }) {
  if (AppConstants.platform == "win") {
    return [["AppData", ...windows]];
  }
  return [
    ["Home", ...home],
    ["Home", ".config", ...config],
    ...flatpaks.flatMap(id => [
      ["Home", ".var", "app", id, ...home],
      ["Home", ".var", "app", id, "config", ...config],
    ]),
  ];
}

/**
 *
 */
export class FirefoxMigrator extends FirefoxFamilyMigrator {
  static get key() {
    return "firefox";
  }

  static get displayNameL10nID() {
    return "pacbweb-import-firefox";
  }

  static get folders() {
    return [
      ...foldersFor({
        windows: ["Mozilla", "Firefox"],
        home: [".mozilla", "firefox"],
        config: ["mozilla", "firefox"],
        flatpaks: ["org.mozilla.firefox"],
      }),
      ["Home", "snap", "firefox", "common", ".mozilla", "firefox"],
    ];
  }
}

/**
 *
 */
export class LibreWolfMigrator extends FirefoxFamilyMigrator {
  static get key() {
    return "librewolf";
  }

  static get displayNameL10nID() {
    return "pacbweb-import-librewolf";
  }

  static get folders() {
    return foldersFor({
      windows: ["librewolf"],
      home: [".librewolf"],
      config: ["librewolf", "librewolf"],
      flatpaks: ["io.gitlab.librewolf-community"],
    });
  }
}

/**
 *
 */
export class ZenMigrator extends FirefoxFamilyMigrator {
  static get key() {
    return "zen";
  }

  static get displayNameL10nID() {
    return "pacbweb-import-zen";
  }

  static get folders() {
    return foldersFor({
      windows: ["zen"],
      home: [".zen"],
      config: ["zen"],
      flatpaks: ["app.zen_browser.zen"],
    });
  }
}
