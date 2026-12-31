/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { AppConstants } from "resource://gre/modules/AppConstants.sys.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  Subprocess: "resource://gre/modules/Subprocess.sys.mjs",
});

const LISTEN = "0A";
// The addresses that reach this computer, and whether a listener on any
// address, 0.0.0.0 or ::, answers there as well.
const HOSTS = {
  "0100007F": { host: "127.0.0.1", isPublic: false },
  "00000000": { host: "127.0.0.1", isPublic: true },
  "00000000000000000000000001000000": { host: "::1", isPublic: false },
  "00000000000000000000000000000000": { host: "::1", isPublic: true },
};

/**
 * @typedef {object} Server
 * @property {string} host "127.0.0.1" or "::1".
 * @property {number} port Where it listens.
 * @property {boolean} isPublic Whether other computers can connect as well.
 * @property {string} process The name of the program, "" when unknown.
 */

// Files in /proc have a size of 0, so the number of bytes is given.
async function readProc(path, maxBytes) {
  let bytes = await IOUtils.read(path, { maxBytes }).catch(() => []);
  return new TextDecoder().decode(new Uint8Array(bytes));
}

/** Lists the servers on this computer. It never connects to any of them. */
export const LocalServers = {
  /**
   * @param {string} text /proc/net/tcp or /proc/net/tcp6
   * @returns {Array<{host: string, port: number, isPublic: boolean, inode: string}>}
   */
  parseProcNet(text) {
    let servers = [];
    for (let line of text.split("\n").slice(1)) {
      let [, local, , state, , , , , , inode] = line.trim().split(/\s+/);
      let [address, port] = local?.split(":") ?? [];
      if (state == LISTEN && HOSTS[address]) {
        servers.push({ ...HOSTS[address], port: parseInt(port, 16), inode });
      }
    }
    return servers;
  },

  /**
   * @param {string} text The output of "netstat -ano" on Windows. Its words are
   *   translated, so only the addresses are used.
   * @returns {Array<{host: string, port: number, isPublic: boolean, pid: string}>}
   */
  parseNetstat(text) {
    let hosts = {
      "127.0.0.1": { host: "127.0.0.1", isPublic: false },
      "0.0.0.0": { host: "127.0.0.1", isPublic: true },
      "[::1]": { host: "::1", isPublic: false },
      "[::]": { host: "::1", isPublic: true },
    };
    let servers = [];
    for (let line of text.split(/\r?\n/)) {
      let words = line.trim().split(/\s+/);
      let [protocol, local, foreign] = words;
      let [, address, port] = /^(.+):(\d+)$/.exec(local) ?? [];
      if (
        protocol == "TCP" &&
        hosts[address] &&
        /^(0\.0\.0\.0|\[::\]):0$/.test(foreign)
      ) {
        servers.push({
          ...hosts[address],
          port: parseInt(port, 10),
          pid: words.at(-1),
        });
      }
    }
    return servers;
  },

  /**
   * @param {string} text The output of "tasklist /fo csv /nh".
   * @returns {Map<string, string>} The names of the programs by process ID.
   */
  parseTasklist(text) {
    let names = new Map();
    for (let [, name, pid] of text.matchAll(/^"([^"]*)","(\d+)"/gm)) {
      names.set(pid, name.replace(/\.exe$/i, ""));
    }
    return names;
  },

  /** @returns {Promise<Server[]>} */
  async list() {
    let servers =
      AppConstants.platform == "win"
        ? await this._listWindows()
        : await this._listLinux();
    let unique = new Map();
    for (let { host, port, isPublic, process } of servers) {
      let key = `${host} ${port}`;
      let other = unique.get(key);
      unique.set(key, {
        host,
        port,
        isPublic: isPublic || !!other?.isPublic,
        process: process || other?.process || "",
      });
    }
    return [...unique.values()].sort(
      (a, b) => a.port - b.port || a.host.localeCompare(b.host)
    );
  },

  async _listLinux() {
    let texts = await Promise.all(
      ["/proc/net/tcp", "/proc/net/tcp6"].map(path =>
        // Without IPv6 the second one is missing.
        readProc(path, 1024 * 1024)
      )
    );
    let servers = texts.flatMap(text => this.parseProcNet(text));
    await this._findProcesses(servers.map(({ inode }) => inode));
    return servers.map(server => ({
      ...server,
      process: this._processes.get(server.inode) ?? "",
    }));
  },

  // Program names by the inode of their socket, "" for those of other users.
  _processes: new Map(),

  async _findProcesses(inodes) {
    let wanted = new Set(inodes);
    for (let inode of this._processes.keys()) {
      if (!wanted.has(inode)) {
        this._processes.delete(inode);
      }
    }
    let missing = new Set(inodes.filter(inode => !this._processes.has(inode)));
    if (!missing.size) {
      return;
    }
    let folders = await IOUtils.getChildren("/proc");
    for (let folder of folders.filter(path => /\/\d+$/.test(path))) {
      let links;
      try {
        links = await IOUtils.getChildren(PathUtils.join(folder, "fd"));
      } catch {
        continue;
      }
      for (let link of links) {
        let inode;
        try {
          let file = Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
          file.initWithPath(link);
          inode = /socket:\[(\d+)\]$/.exec(file.target)?.[1];
        } catch {}
        if (missing.delete(inode)) {
          let name = await readProc(PathUtils.join(folder, "comm"), 64);
          this._processes.set(inode, name.trim());
        }
      }
      if (!missing.size) {
        break;
      }
    }
    for (let inode of missing) {
      this._processes.set(inode, "");
    }
  },

  async _run(name, args) {
    let process = await lazy.Subprocess.call({
      command: PathUtils.join(
        Services.dirsvc.get("SysD", Ci.nsIFile).path,
        name
      ),
      arguments: args,
    });
    let output = "";
    let text;
    while ((text = await process.stdout.readString())) {
      output += text;
    }
    await process.wait();
    return output;
  },

  async _listWindows() {
    let servers = this.parseNetstat(await this._run("netstat.exe", ["-ano"]));
    let names = this.parseTasklist(
      await this._run("tasklist.exe", ["/fo", "csv", "/nh"])
    );
    return servers.map(server => ({
      ...server,
      process: names.get(server.pid) ?? "",
    }));
  },
};
