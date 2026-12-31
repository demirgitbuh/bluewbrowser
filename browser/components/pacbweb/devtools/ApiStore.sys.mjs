/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { XPCOMUtils } from "resource://gre/modules/XPCOMUtils.sys.mjs";
import {
  ApiError,
  cleanRequest,
} from "moz-src:///browser/components/pacbweb/devtools/ApiRequest.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  LoginHelper: "resource://gre/modules/LoginHelper.sys.mjs",
});
XPCOMUtils.defineLazyServiceGetter(
  lazy,
  "crypto",
  "@mozilla.org/login-manager/crypto/SDR;1",
  Ci.nsILoginManagerCrypto
);

const COLLECTIONS_FILE = "pacbweb-api-collections";
const HISTORY_FILE = "pacbweb-api-history";
const EXPORT_FORMAT = "pacbweb-api-collection";
const MAX_HISTORY = 100;
const MAX_REQUESTS = 1000;
const HAS_VARIABLE = /^\s*\{\{\s*[\w.-]+\s*\}\}\s*$/;

/**
 * @typedef {object} Collection
 * @property {string} id A UUID.
 * @property {string} name Shown to the user.
 * @property {Array<{id: string, name: string, request: object}>} requests In
 *   the order they were added.
 */

/**
 * @typedef {object} Environment
 * @property {string} id A UUID.
 * @property {string} name Shown to the user.
 * @property {Array<{name: string, value: string, secret: boolean}>} variables
 *   Secret ones are masked and never exported.
 */

function newId() {
  return Services.uuid.generateUUID().number.slice(1, -1);
}

function toName(value) {
  return typeof value == "string" ? value.trim().slice(0, 200) : "";
}

function list(value, max) {
  return Array.isArray(value) ? value.slice(0, max) : [];
}

function cleanCollection(data) {
  return {
    id: newId(),
    name: toName(data?.name),
    requests: list(data?.requests, MAX_REQUESTS).map(item => ({
      id: newId(),
      name: toName(item?.name),
      request: cleanRequest(item?.request),
    })),
  };
}

function cleanEnvironment(data) {
  return {
    id: newId(),
    name: toName(data?.name),
    variables: list(data?.variables, 500)
      .filter(({ name } = {}) => /^[\w.-]{1,200}$/.test(name))
      .map(({ name, value, secret }) => ({
        name,
        value: typeof value == "string" ? value : "",
        secret: secret === true,
      })),
  };
}

/**
 * A copy without the password or token, unless it is only a variable.
 *
 * @param {object} request
 * @returns {object}
 */
export function withoutSecrets(request) {
  let copy = cleanRequest(request);
  if (!HAS_VARIABLE.test(copy.auth.value)) {
    copy.auth.value = "";
  }
  for (let header of copy.headers) {
    if (
      /^(proxy-)?authorization$|^cookie$/i.test(header.name.trim()) &&
      !/\{\{/.test(header.value)
    ) {
      header.value = "";
    }
  }
  return copy;
}

/** An encrypted file in the profile, with the key of the saved passwords. */
class SecretFile {
  #saving = Promise.resolve();

  constructor(name) {
    this.path = PathUtils.join(PathUtils.profileDir, name);
  }

  async load() {
    let text;
    try {
      text = await IOUtils.readUTF8(this.path);
    } catch (error) {
      if (DOMException.isInstance(error) && error.name == "NotFoundError") {
        return null;
      }
      throw error;
    }
    try {
      let [plain] = await lazy.crypto.decryptMany([text]);
      return JSON.parse(plain);
    } catch {
      if (lazy.LoginHelper.isPrimaryPasswordSet() && !lazy.crypto.isLoggedIn) {
        throw new ApiError("pacbweb-api-error-locked");
      }
      // The key is another one, such as after key4.db was deleted.
      await IOUtils.move(this.path, `${this.path}.corrupt`);
      return null;
    }
  }

  save(data) {
    this.#saving = this.#saving
      .catch(() => {})
      .then(async () => {
        let [text] = await lazy.crypto.encryptMany([JSON.stringify(data)]);
        await IOUtils.writeUTF8(this.path, text, {
          tmpPath: `${this.path}.tmp`,
        });
      });
    return this.#saving;
  }

  remove() {
    this.#saving = this.#saving
      .catch(() => {})
      .then(() => IOUtils.remove(this.path, { ignoreAbsent: true }));
    return this.#saving;
  }
}

/** The saved requests, variables and history of the API panel. */
export const ApiStore = {
  TOPIC: "pacbweb-api-changed",
  FILES: [COLLECTIONS_FILE],

  /** @type {Collection[]} */
  collections: [],
  /** @type {Environment[]} */
  environments: [],
  environmentId: "",
  /** @type {Array<object>} */
  history: [],

  _loading: null,

  /** Reads the files. Fails when the user does not enter the primary password. */
  load() {
    this._loading ??= this._load().catch(error => {
      this._loading = null;
      throw error;
    });
    return this._loading;
  },

  async _load() {
    this._file = new SecretFile(COLLECTIONS_FILE);
    this._historyFile = new SecretFile(HISTORY_FILE);
    let data = await this._file.load();
    let history = await this._historyFile.load();
    this.collections = list(data?.collections, 500);
    this.environments = list(data?.environments, 500);
    this.environmentId = data?.environmentId ?? "";
    this.history = list(history, MAX_HISTORY);
  },

  async _save() {
    // Nothing is written before the saved data was read.
    await this.load();
    Services.obs.notifyObservers(null, this.TOPIC);
    await this._file.save({
      version: 1,
      collections: this.collections,
      environments: this.environments,
      environmentId: this.environmentId,
    });
  },

  async addCollection(name) {
    await this.load();
    let collection = cleanCollection({ name });
    this.collections = [...this.collections, collection];
    await this._save();
    return collection;
  },

  async removeCollection(id) {
    this.collections = this.collections.filter(item => item.id != id);
    await this._save();
  },

  /**
   * Adds a request to a collection, or replaces the one with the same name.
   *
   * @param {string} collectionId
   * @param {string} name
   * @param {object} request
   */
  async saveRequest(collectionId, name, request) {
    await this.load();
    let item = {
      id: newId(),
      name: toName(name),
      request: cleanRequest(request),
    };
    this.collections = this.collections.map(collection => {
      if (collection.id != collectionId) {
        return collection;
      }
      let index = collection.requests.findIndex(
        other => other.name == item.name
      );
      return {
        ...collection,
        requests:
          index < 0
            ? [...collection.requests, item]
            : collection.requests.with(index, item),
      };
    });
    await this._save();
  },

  async removeRequest(collectionId, id) {
    this.collections = this.collections.map(collection =>
      collection.id == collectionId
        ? {
            ...collection,
            requests: collection.requests.filter(item => item.id != id),
          }
        : collection
    );
    await this._save();
  },

  get environment() {
    return this.environments.find(({ id }) => id == this.environmentId) ?? null;
  },

  async selectEnvironment(id) {
    this.environmentId = id;
    await this._save();
  },

  async addEnvironment(name) {
    await this.load();
    let environment = cleanEnvironment({ name });
    this.environments = [...this.environments, environment];
    this.environmentId = environment.id;
    await this._save();
    return environment;
  },

  async updateEnvironment(id, changes) {
    this.environments = this.environments.map(environment =>
      environment.id == id
        ? { ...cleanEnvironment({ ...environment, ...changes }), id }
        : environment
    );
    await this._save();
  },

  async removeEnvironment(id) {
    this.environments = this.environments.filter(item => item.id != id);
    await this._save();
  },

  /** The values of the selected environment. */
  get variables() {
    return new Map(
      (this.environment?.variables ?? []).map(({ name, value }) => [
        name,
        value,
      ])
    );
  },

  /** False when the user has the history cleared on every close. */
  get keepsHistory() {
    return !(
      Services.prefs.getBoolPref(
        "privacy.sanitize.sanitizeOnShutdown",
        false
      ) &&
      Services.prefs.getBoolPref(
        "privacy.clearOnShutdown_v2.browsingHistoryAndDownloads",
        false
      )
    );
  },

  /**
   * @param {object} request As it was typed, with its variables.
   * @param {object} result
   * @param {number} result.status
   * @param {number} result.duration
   */
  async addToHistory(request, { status, duration }) {
    await this.load();
    let item = {
      id: newId(),
      time: Date.now(),
      status,
      duration,
      request: withoutSecrets(request),
    };
    this.history = [item, ...this.history].slice(0, MAX_HISTORY);
    Services.obs.notifyObservers(null, this.TOPIC);
    if (this.keepsHistory) {
      await this._historyFile.save(this.history);
    }
  },

  async clearHistory() {
    this.history = [];
    this._historyFile ??= new SecretFile(HISTORY_FILE);
    Services.obs.notifyObservers(null, this.TOPIC);
    await this._historyFile.remove();
  },

  /**
   * The text of a file with a collection. Secret variables have no value in it.
   *
   * @param {string} id
   * @returns {string}
   */
  exportCollection(id) {
    let { name, requests } = this.collections.find(item => item.id == id);
    return JSON.stringify(
      {
        format: EXPORT_FORMAT,
        version: 1,
        name,
        requests: requests.map(item => ({
          name: item.name,
          request: withoutSecrets(item.request),
        })),
        environments: this.environments.map(environment => ({
          name: environment.name,
          variables: environment.variables.map(variable => ({
            ...variable,
            value: variable.secret ? "" : variable.value,
          })),
        })),
      },
      null,
      2
    );
  },

  /**
   * Adds the collection of a file. Existing variables are not changed.
   *
   * @param {string} text
   */
  async importCollection(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {}
    if (data?.format != EXPORT_FORMAT || !Array.isArray(data.requests)) {
      throw new ApiError("pacbweb-api-error-import");
    }
    await this.load();
    this.collections = [...this.collections, cleanCollection(data)];
    let names = new Set(this.environments.map(({ name }) => name));
    let added = list(data.environments, 100)
      .map(cleanEnvironment)
      .filter(({ name }) => !names.has(name));
    this.environments = [...this.environments, ...added];
    await this._save();
  },
};
