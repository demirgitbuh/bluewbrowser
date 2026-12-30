/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const { CrashReports } = ChromeUtils.importESModule(
  "moz-src:///toolkit/crashreporter/CrashReports.sys.mjs"
);

document.addEventListener("DOMContentLoaded", () => {
  showReports();
  document
    .getElementById("openFolder")
    .addEventListener("click", () => CrashReports.pendingDir.launch());
  document.getElementById("clearReports").addEventListener("click", () => {
    clearReports().catch(console.error);
  });
});

function showReports() {
  let reports = CrashReports.getReports().filter(report => report.pending);
  let formatter = new Services.intl.DateTimeFormat(undefined, {
    timeStyle: "short",
    dateStyle: "short",
  });
  document.getElementById("reports").replaceChildren(
    ...reports.map(({ id, date }) => {
      let row = document.createElement("tr");
      row.id = id;
      for (let text of [id, formatter.format(date)]) {
        row.insertCell().textContent = text;
      }
      return row;
    })
  );
  document.getElementById("reportList").hidden = !reports.length;
  document.getElementById("noReports").hidden = !!reports.length;
}

async function clearReports() {
  let [title, description] = await document.l10n.formatValues([
    { id: "delete-confirm-title" },
    { id: "pacbweb-crashes-delete-description" },
  ]);
  if (!Services.prompt.confirm(window, title, description)) {
    return;
  }
  for (let path of await IOUtils.getChildren(CrashReports.pendingDir.path)) {
    await IOUtils.remove(path, { ignoreAbsent: true });
  }
  showReports();
  document.dispatchEvent(new CustomEvent("CrashReportsCleared"));
}
