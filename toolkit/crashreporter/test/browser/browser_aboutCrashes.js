add_task(async function test() {
  let appD = make_fake_appdir();
  let crD = appD.clone();
  crD.append("Crash Reports");
  let recent = addPendingCrashreport(crD, Date.now() - 1000);
  let old = addPendingCrashreport(crD, Date.now() - 2000000);

  const { CrashSubmit } = ChromeUtils.importESModule(
    "moz-src:///toolkit/crashreporter/CrashSubmit.sys.mjs"
  );
  await Assert.rejects(
    CrashSubmit.submit(recent.id),
    /not sent/,
    "A report cannot be submitted"
  );

  await BrowserTestUtils.withNewTab("about:crashes", async browser => {
    await SpecialPowers.spawn(
      browser,
      [[recent.id, old.id]],
      async function (ids) {
        Assert.deepEqual(
          Array.from(
            content.document.querySelectorAll("#reports > tr"),
            row => row.id
          ),
          ids,
          "The reports are listed, newest first"
        );
        ok(
          !content.document.getElementById("reportList").hidden,
          "The folder and issue actions are shown"
        );
      }
    );

    await CrashSubmit.prune(new Date(Date.now() - 1000000));
    let pending = crD.clone();
    pending.append("pending");
    let names = (await IOUtils.getChildren(pending.path)).map(path =>
      PathUtils.filename(path)
    );
    ok(
      names.some(name => name.startsWith(recent.id)),
      "A recent report is kept"
    );
    ok(
      !names.some(name => name.startsWith(old.id)),
      "An old report is deleted"
    );

    let dialog = BrowserTestUtils.promiseAlertDialogOpen("accept");
    await SpecialPowers.spawn(browser, [], async function () {
      let cleared = ContentTaskUtils.waitForEvent(
        content.document,
        "CrashReportsCleared"
      );
      content.document.getElementById("clearReports").click();
      await cleared;
      ok(
        !content.document.getElementById("noReports").hidden,
        "The page says that there are no reports"
      );
    });
    await dialog;
    is(
      (await IOUtils.getChildren(pending.path)).length,
      0,
      "Every file is deleted"
    );
  });

  cleanup_fake_appdir();
});
