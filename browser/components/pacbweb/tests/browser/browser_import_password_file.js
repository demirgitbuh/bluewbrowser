/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { sinon } = ChromeUtils.importESModule(
  "resource://testing-common/Sinon.sys.mjs"
);

const { BraveProfileMigrator } = ChromeUtils.importESModule(
  "moz-src:///browser/components/migration/ChromeProfileMigrator.sys.mjs"
);
const { PasswordHint } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/PasswordHint.sys.mjs"
);
const { MockFilePicker } = SpecialPowers;

const PREF_SUGGESTED = "pacbweb.passwords.primaryPasswordSuggested";
const CSV =
  "name,url,username,password\nexample.com,https://example.com/login,ada,secret\n";

add_task(async function test_password_file() {
  let file = await IOUtils.createUniqueFile(PathUtils.tempDir, "pw.csv");
  await IOUtils.writeUTF8(file, CSV);

  let sandbox = sinon.createSandbox();
  sandbox.stub(MigrationUtils, "availableMigratorKeys").get(() => ["brave"]);
  sandbox
    .stub(MigrationUtils, "getMigrator")
    .resolves(new BraveProfileMigrator());
  sandbox
    .stub(BraveProfileMigrator.prototype, "getSourceProfiles")
    .resolves([{ id: "Default", name: "Default" }]);
  sandbox
    .stub(BraveProfileMigrator.prototype, "getMigrateData")
    .resolves(MigrationUtils.resourceTypes.BOOKMARKS);
  MockFilePicker.init(window.browsingContext);
  MockFilePicker.setFiles([new FileUtils.File(file)]);
  MockFilePicker.returnValue = MockFilePicker.returnOK;

  registerCleanupFunction(async () => {
    sandbox.restore();
    MockFilePicker.cleanup();
    await Services.logins.removeAllLoginsAsync();
    await IOUtils.remove(file);
    gNotificationBox.removeAllNotifications(true);
    if (Services.prefs.getBoolPref(PREF_SUGGESTED, false)) {
      Services.prefs.clearUserPref(PREF_SUGGESTED);
      PasswordHint.init();
    }
  });

  await BrowserTestUtils.withNewTab("about:preferences", async browser => {
    let win = browser.contentWindow;
    let ready = BrowserTestUtils.waitForEvent(win, "MigrationWizard:Ready");
    await MigrationUtils.showMigrationWizard(window, {});
    await ready;
    let wizard = win.document.querySelector("migration-wizard");
    let shadow = wizard.openOrClosedShadowRoot;
    let deck = shadow.querySelector("#wizard-deck");

    for (let label of shadow.querySelectorAll("label[data-resource-type]")) {
      label.control.checked = label.dataset.resourceType == "PASSWORDS";
    }
    shadow.querySelector("#import").click();
    await TestUtils.waitForCondition(
      () => deck.getAttribute("selected-view") == "page-password-file",
      "The page about the file is shown"
    );
    let page = shadow.querySelector("div[name='page-password-file']");
    await TestUtils.waitForCondition(
      () => page.querySelector("h1").textContent.includes("Brave"),
      "The browser is named"
    );
    for (let element of page.querySelectorAll("[data-l10n-id]")) {
      ok(element.textContent, `${element.dataset.l10nId} has text`);
    }

    let done = BrowserTestUtils.waitForEvent(
      wizard,
      "MigrationWizard:DoneMigration"
    );
    page.querySelector(".manual-password-import-select").click();
    await done;
    let [login] = await Services.logins.getAllLogins();
    is(login?.origin, "https://example.com", "Site");
    is(login?.username, "ada", "User name");
    is(login?.password, "secret", "Password");

    shadow.querySelector("div[name='page-progress'] .done-button").click();
  });
});
