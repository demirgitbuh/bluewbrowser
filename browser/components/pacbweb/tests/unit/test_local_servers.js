/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { LocalServers } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/devtools/LocalServers.sys.mjs"
);
const { AppConstants } = ChromeUtils.importESModule(
  "resource://gre/modules/AppConstants.sys.mjs"
);

const { TestUtils } = ChromeUtils.importESModule(
  "resource://testing-common/TestUtils.sys.mjs"
);

const HEAD =
  "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode\n";

add_task(function test_linux() {
  deepEqual(
    LocalServers.parseProcNet(
      `${HEAD}   0: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 111 1 0000000000000000 100 0 0 10 0
   1: 00000000:0016 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 222 1 0000000000000000 100 0 0 10 0
   2: 0A01A8C0:0050 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 333 1 0000000000000000 100 0 0 10 0
   3: 0100007F:1F90 0100007F:D431 01 00000000:00000000 00:00000000 00000000  1000        0 444 1 0000000000000000 20 4 30 10 -1
`
    ),
    [
      { host: "127.0.0.1", port: 8080, isPublic: false, inode: "111" },
      { host: "127.0.0.1", port: 22, isPublic: true, inode: "222" },
    ],
    "Only listeners that this computer reaches at its local address"
  );
  deepEqual(
    LocalServers.parseProcNet(
      `${HEAD}   0: 00000000000000000000000001000000:0BB8 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 555 1 0000000000000000 100 0 0 10 0\n`
    ),
    [{ host: "::1", port: 3000, isPublic: false, inode: "555" }]
  );
  deepEqual(LocalServers.parseProcNet(""), []);
});

add_task(function test_windows() {
  deepEqual(
    LocalServers.parseNetstat(
      [
        "",
        "Etkin Bağlantılar",
        "",
        "  İl.Kr.  Yerel Adres            Yabancı Adres          Durum           PID",
        "  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1048",
        "  TCP    127.0.0.1:5173         0.0.0.0:0              DİNLENİYOR      77",
        "  TCP    127.0.0.1:5173         127.0.0.1:50000        ESTABLISHED     77",
        "  TCP    192.168.1.2:139        0.0.0.0:0              LISTENING       4",
        "  TCP    [::1]:5173             [::]:0                 LISTENING       77",
        "  UDP    0.0.0.0:500            *:*                                    9",
      ].join("\r\n")
    ),
    [
      { host: "127.0.0.1", port: 135, isPublic: true, pid: "1048" },
      { host: "127.0.0.1", port: 5173, isPublic: false, pid: "77" },
      { host: "::1", port: 5173, isPublic: false, pid: "77" },
    ]
  );
  deepEqual(
    [
      ...LocalServers.parseTasklist(
        '"node.exe","77","Console","1","50,000 K"\r\n"System","4","Services","0","100 K"\r\n'
      ),
    ],
    [
      ["77", "node"],
      ["4", "System"],
    ]
  );
});

add_task(
  { skip_if: () => AppConstants.platform != "linux" },
  async function test_real_server() {
    let socket = Cc["@mozilla.org/network/server-socket;1"].createInstance(
      Ci.nsIServerSocket
    );
    socket.init(-1, true, -1);
    let find = async () =>
      (await LocalServers.list()).find(({ port }) => port == socket.port);
    let found = await find();
    equal(found.host, "127.0.0.1");
    equal(found.isPublic, false);
    ok(found.process, `The program has a name: ${found.process}`);
    let { port } = socket;
    socket.close();
    await TestUtils.waitForCondition(
      async () => !(await LocalServers.list()).some(item => item.port == port),
      "A closed server is gone"
    );
  }
);
