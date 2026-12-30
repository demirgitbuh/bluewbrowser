/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { PasswordHint } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PasswordHint.sys.mjs"
);
const PREF = "pacbweb.passwords.primaryPasswordSuggested";
const NAME = "pacbweb-primary-password";

function addLogin(username) {
  let login = Cc["@mozilla.org/login-manager/loginInfo;1"].createInstance(
    Ci.nsILoginInfo
  );
  login.init("https://example.com", "https://example.com", null, username, "x");
  return Services.logins.addLoginAsync(login);
}

add_task(async function test_suggested_once() {
  ok(!Services.prefs.getBoolPref(PREF, false), "Nothing was suggested yet");
  registerCleanupFunction(async () => {
    await Services.logins.removeAllLoginsAsync();
    Services.prefs.clearUserPref(PREF);
    PasswordHint.init();
  });

  await addLogin("first");
  let notification = await TestUtils.waitForCondition(
    () => gNotificationBox.getNotificationWithValue(NAME),
    "The first password brings up the suggestion"
  );
  ok(Services.prefs.getBoolPref(PREF), "The suggestion is remembered");

  let dialogOpened = BrowserTestUtils.promiseAlertDialogOpen(
    "cancel",
    "chrome://mozapps/content/preferences/changemp.xhtml"
  );
  notification.buttonContainer.querySelector("button, moz-button").click();
  await dialogOpened;
  await TestUtils.waitForCondition(
    () => !gNotificationBox.getNotificationWithValue(NAME),
    "Using the button closes the suggestion"
  );

  await addLogin("second");
  await TestUtils.waitForTick();
  ok(
    !gNotificationBox.getNotificationWithValue(NAME),
    "The second password does not suggest it again"
  );
});
