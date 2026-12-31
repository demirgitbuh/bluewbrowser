/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { ReaderNotes } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/ReaderNotes.sys.mjs"
);
const { MockFilePicker } = SpecialPowers;

const ARTICLE =
  getRootDirectory(gTestPath).replace(
    "chrome://mochitests/content",
    "https://example.com"
  ) + "article.html";
const READER = `about:reader?url=${encodeURIComponent(ARTICLE)}`;
const QUOTE = "sentence with a bold *word* inside";

function waitForNotes(browser) {
  return SpecialPowers.spawn(browser, [], async () => {
    await ContentTaskUtils.waitForCondition(
      () => content.document.getElementById("pacbweb-notes-panel"),
      "The notes are ready"
    );
  });
}

function select(browser) {
  return SpecialPowers.spawn(browser, [], async () => {
    let doc = content.document;
    let paragraph = doc.querySelector(".moz-reader-content p");
    let range = doc.createRange();
    range.setStart(paragraph.firstChild, "First ".length);
    range.setEnd(paragraph.childNodes[2], " inside".length);
    content.getSelection().removeAllRanges();
    content.getSelection().addRange(range);
    await ContentTaskUtils.waitForCondition(
      () => !doc.getElementById("pacbweb-notes-bar").hidden,
      "The buttons are shown next to the selection"
    );
  });
}

function countHighlights(browser) {
  return SpecialPowers.spawn(
    browser,
    [],
    () => content.CSS.highlights.get("pacbweb-note")?.size ?? 0
  );
}

add_task(async function test_notes() {
  await BrowserTestUtils.withNewTab(READER, async browser => {
    await waitForNotes(browser);
    is(await countHighlights(browser), 0, "No highlight yet");
    await select(browser);
    await SpecialPowers.spawn(browser, [], () =>
      content.document
        .querySelector("#pacbweb-notes-bar button:last-child")
        .click()
    );
    is(await countHighlights(browser), 1, "Highlighted");
    await SpecialPowers.spawn(browser, [QUOTE], quote => {
      let doc = content.document;
      ok(!doc.getElementById("pacbweb-notes-panel").hidden, "Panel is open");
      is(
        doc.querySelector("#pacbweb-notes-panel .quote").textContent,
        quote,
        "The quote is plain text"
      );
      is(doc.activeElement.localName, "textarea", "Ready to type");
    });
    await BrowserTestUtils.sendChar("A", browser);
    await TestUtils.waitForCondition(
      async () => (await ReaderNotes.load(ARTICLE, false))[0]?.note == "A",
      "The note is stored"
    );
  });

  await BrowserTestUtils.withNewTab(READER, async browser => {
    await waitForNotes(browser);
    await TestUtils.waitForCondition(
      async () => (await countHighlights(browser)) == 1,
      "The highlight is there again"
    );
    let text = await SpecialPowers.spawn(browser, [], () => {
      let highlight = content.CSS.highlights.get("pacbweb-note");
      return highlight.values().next().value.toString();
    });
    is(text, QUOTE, "At the same place");

    MockFilePicker.init(window.browsingContext);
    let file = await IOUtils.createUniqueFile(PathUtils.tempDir, "notes.md");
    MockFilePicker.setFiles([await IOUtils.getFile(file)]);
    MockFilePicker.returnValue = MockFilePicker.returnReplace;
    await SpecialPowers.spawn(browser, [], () =>
      content.document
        .querySelector("#pacbweb-notes-panel > button:last-child")
        .click()
    );
    let markdown = await TestUtils.waitForCondition(
      () => IOUtils.readUTF8(file),
      "Exported"
    );
    is(
      markdown,
      `# An article about \\[notes\\]\n\n<${ARTICLE}>\n\n> sentence with a bold \\*word\\* inside\n\nA\n`,
      "The exported Markdown"
    );
    MockFilePicker.cleanup();
    await IOUtils.remove(file);

    await SpecialPowers.spawn(browser, [], () =>
      content.document
        .querySelector("#pacbweb-notes-panel li > button:last-child")
        .click()
    );
    is(await countHighlights(browser), 0, "Removed");
    await TestUtils.waitForCondition(
      async () => !(await ReaderNotes.count()),
      "Nothing is left in the store"
    );
  });
});

add_task(async function test_private() {
  let win = await BrowserTestUtils.openNewBrowserWindow({ private: true });
  let tab = await BrowserTestUtils.openNewForegroundTab(win.gBrowser, READER);
  let browser = tab.linkedBrowser;
  await waitForNotes(browser);
  await select(browser);
  await SpecialPowers.spawn(browser, [], () =>
    content.document.querySelector("#pacbweb-notes-bar button").click()
  );
  await TestUtils.waitForCondition(
    async () => (await ReaderNotes.load(ARTICLE, true)).length,
    "Kept while the window is open"
  );
  is(await ReaderNotes.count(), 0, "Not stored");
  let exited = TestUtils.topicObserved("last-pb-context-exited");
  await BrowserTestUtils.closeWindow(win);
  await exited;
  is((await ReaderNotes.load(ARTICLE, true)).length, 0, "Forgotten");
});
