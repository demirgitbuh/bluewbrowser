/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const USER_AGENT_ID = "5ab1d1df-7a3d-4024-a469-b9e1bb399fad";

let connections = 0;

function initService(db) {
  PushService.init({
    serverURI: "wss://push.example.org/",
    db,
    makeWebSocket(uri) {
      connections++;
      return new MockWebSocket(uri, {
        onHello() {
          this.serverSendMsg(
            JSON.stringify({
              messageType: "hello",
              status: 200,
              uaid: USER_AGENT_ID,
              use_webpush: true,
            })
          );
        },
        onRegister(request) {
          this.serverSendMsg(
            JSON.stringify({
              messageType: "register",
              status: 200,
              channelID: request.channelID,
              uaid: USER_AGENT_ID,
              pushEndpoint: "https://example.org/update/1",
            })
          );
        },
      });
    },
  });
}

add_setup(function () {
  do_get_profile();
  setPrefs({ userAgentID: USER_AGENT_ID });
  Services.prefs.setBoolPref("pacbweb.push.onDemand", true);
  registerCleanupFunction(() =>
    Services.prefs.clearUserPref("pacbweb.push.onDemand")
  );
});

add_task(async function test_connects_with_first_subscription() {
  let db = PushServiceWebSocket.newPushDB();
  registerCleanupFunction(() => db.drop().then(() => db.close()));

  initService(db);
  // Reading the subscriptions waits until the service is active.
  await PushService.registration({
    scope: "https://example.com/",
    originAttributes: "",
  });
  // eslint-disable-next-line mozilla/no-arbitrary-setTimeout
  await new Promise(resolve => setTimeout(resolve, 500));
  equal(connections, 0, "No connection without a subscription");

  let subscription = await PushService.register({
    scope: "https://example.com/",
    originAttributes: ChromeUtils.originAttributesToSuffix({
      inIsolatedMozBrowser: false,
    }),
  });
  equal(subscription.endpoint, "https://example.org/update/1");
  equal(connections, 1, "Subscribing opened the connection");
});
