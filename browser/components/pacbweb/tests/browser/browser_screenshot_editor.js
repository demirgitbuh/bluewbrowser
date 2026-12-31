/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const PAGE = `https://example.com/document-builder.sjs?html=${encodeURIComponent(
  '<!DOCTYPE html><body style="margin: 0; background: rgb(200, 30, 30); height: 3000px">'
)}`;

async function openEditor(browser, open) {
  ScreenshotsUtils.start(browser, "ToolbarButton");
  await TestUtils.waitForCondition(
    () =>
      SpecialPowers.spawn(
        browser,
        [],
        () =>
          !!content.windowGlobalChild.getActor("ScreenshotsComponent").overlay
            ?.initialized
      ),
    "The tool is open"
  );
  await open();
  let preview = await TestUtils.waitForCondition(() => {
    let dialog = gBrowser
      .getTabDialogBox(browser)
      .getTabDialogManager()._topDialog;
    let element = dialog?._frame.contentDocument?.querySelector(
      "screenshots-preview"
    );
    return element?.editor?.size && element;
  }, "The preview is open");
  let { editor } = preview;
  await editor.updateComplete;
  return { preview, editor };
}

async function closeEditor(preview) {
  let exited = TestUtils.topicObserved("screenshots-exit");
  preview.close();
  await exited;
}

function drag(editor, tool, from, to) {
  editor.shadowRoot.getElementById(`tool-${tool}`).click();
  let win = editor.documentGlobal;
  let bounds = editor.surface.getBoundingClientRect();
  let point = ([x, y]) => [
    bounds.left + (x / editor.size.width) * bounds.width,
    bounds.top + (y / editor.size.height) * bounds.height,
  ];
  EventUtils.synthesizeMouseAtPoint(...point(from), { type: "mousedown" }, win);
  EventUtils.synthesizeMouseAtPoint(...point(to), { type: "mousemove" }, win);
  EventUtils.synthesizeMouseAtPoint(...point(to), { type: "mouseup" }, win);
}

async function readPixels(url) {
  let blob = await fetch(url).then(response => response.blob());
  let bitmap = await createImageBitmap(blob);
  let canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  let context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0);
  return {
    width: bitmap.width,
    height: bitmap.height,
    at: (x, y) => Array.from(context.getImageData(x, y, 1, 1).data),
    area: (...rect) => context.getImageData(...rect).data,
  };
}

add_task(async function test_marks() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let { preview, editor } = await openEditor(browser, () =>
      ScreenshotsUtils.takeScreenshot(browser, "Visible")
    );
    let original = preview.previewImg.src;
    is(await editor.getResult(original), original, "Unchanged without marks");

    drag(editor, "redact", [10, 10], [110.4, 60.4]);
    drag(editor, "highlight", [200, 10], [300, 60]);
    drag(editor, "box", [350, 10], [450, 60]);
    drag(editor, "arrow", [500, 30], [600, 30]);
    is(editor.marks.length, 4, "Four marks");

    let result = await editor.getResult(original);
    isnot(result, original, "A new picture");
    let pixels = await readPixels(result);
    is(pixels.width, editor.size.width, "Same width");
    is(pixels.height, editor.size.height, "Same height");

    let area = pixels.area(12, 12, 96, 46);
    ok(
      area.every((value, index) => value == (index % 4 == 3 ? 255 : 0)),
      "Every redacted pixel is plain black"
    );
    Assert.deepEqual(pixels.at(150, 30), [200, 30, 30, 255], "Untouched");
    isnot(pixels.at(250, 30)[2], 30, "Highlighted");
    Assert.deepEqual(pixels.at(400, 35), [200, 30, 30, 255], "Inside the box");
    Assert.deepEqual(pixels.at(350, 35), [229, 72, 77, 255], "The box");
    Assert.deepEqual(pixels.at(540, 30), [229, 72, 77, 255], "The arrow");

    editor.undo();
    is(editor.marks.length, 3, "Undone");
    editor.redo();
    is(editor.marks.length, 4, "Redone");

    await closeEditor(preview);
  });
});

add_task(async function test_keyboard_and_text() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let { preview, editor } = await openEditor(browser, () =>
      ScreenshotsUtils.takeScreenshot(browser, "Visible")
    );
    let win = editor.documentGlobal;
    editor.shadowRoot.getElementById("tool-redact").click();
    editor.surface.focus();
    EventUtils.synthesizeKey("KEY_Enter", {}, win);
    let [{ x, width }] = editor.marks;
    EventUtils.synthesizeKey("KEY_ArrowRight", {}, win);
    is(editor.marks[0].x, x + 10, "Moved");
    EventUtils.synthesizeKey("KEY_ArrowRight", { shiftKey: true }, win);
    is(editor.marks[0].width, width + 10, "Resized");
    EventUtils.synthesizeKey("KEY_Delete", {}, win);
    is(editor.marks.length, 0, "Removed");

    editor.shadowRoot.getElementById("tool-text").click();
    editor.surface.focus();
    EventUtils.synthesizeKey("KEY_Enter", {}, win);
    await TestUtils.waitForCondition(
      () => editor.shadowRoot.activeElement == editor.textInput,
      "The text field has the focus"
    );
    EventUtils.sendString("<b>note</b>", win);
    is(editor.marks[0].text, "<b>note</b>", "Text stays text");
    await editor.updateComplete;
    is(editor.surface.querySelectorAll("b").length, 0, "No markup");
    isnot(
      await editor.getResult(preview.previewImg.src),
      preview.previewImg.src,
      "The text is in the picture"
    );
    await closeEditor(preview);
  });
});

add_task(async function test_edit_selection() {
  await BrowserTestUtils.withNewTab(PAGE, async browser => {
    let { preview, editor } = await openEditor(browser, () =>
      ScreenshotsUtils.editScreenshotFromRegion(
        {
          left: 0,
          top: 0,
          right: 120,
          bottom: 80,
          width: 120,
          height: 80,
          devicePixelRatio: 1,
        },
        browser
      )
    );
    is(editor.size.width, 120, "Only the selected area");
    is(editor.size.height, 80, "Only the selected area");
    await closeEditor(preview);
  });
});
