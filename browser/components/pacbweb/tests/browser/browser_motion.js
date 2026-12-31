/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

const { Motion } = ChromeUtils.importESModule(
  "moz-src:///browser/components/pacbweb/Motion.sys.mjs"
);

const ALLOWED = ["opacity", "transform"];

function findAnimated() {
  return gBrowser.tabContainer
    .getAnimations({ subtree: true })
    .filter(({ effect, effect: { target } }) => {
      let isOurs = target.closest(
        ".tabbrowser-tab, #tabbrowser-arrowscrollbox-periphery"
      );
      return isOurs && effect.getTiming().duration == 200;
    });
}

function checkProperties(animations) {
  for (let animation of animations) {
    for (let { property } of animation.effect.getProperties()) {
      ok(ALLOWED.includes(property), `${property} needs no layout`);
    }
  }
}

async function checkStrip() {
  let first = BrowserTestUtils.addTab(gBrowser, "about:blank");
  let second = BrowserTestUtils.addTab(gBrowser, "about:blank");
  await TestUtils.waitForCondition(() => !findAnimated().length, "At rest");

  let third = BrowserTestUtils.addTab(gBrowser, "about:blank");
  await TestUtils.waitForCondition(
    () => third.getAnimations().length,
    "A new tab fades in",
    10
  );
  checkProperties(findAnimated());
  await TestUtils.waitForCondition(() => !findAnimated().length, "At rest");

  gBrowser.moveTabTo(third, { tabIndex: 1 });
  await TestUtils.waitForCondition(
    () => third.getAnimations().length && first.getAnimations().length,
    "A moved tab and its neighbours slide",
    10
  );
  checkProperties(findAnimated());
  await TestUtils.waitForCondition(() => !findAnimated().length, "At rest");

  gBrowser.removeTab(third, { animate: true });
  ok(!third.isConnected, "Closing does not wait for the animation");
  await TestUtils.waitForCondition(
    () => first.getAnimations().length && second.getAnimations().length,
    "The tabs after a closed one slide",
    10
  );
  checkProperties(findAnimated());
  await TestUtils.waitForCondition(() => !findAnimated().length, "At rest");

  let { isReduced } = Motion;
  Motion.isReduced = () => true;
  gBrowser.removeTab(first);
  await new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  );
  is(second.getAnimations().length, 0, "Nothing moves with reduced motion");
  Motion.isReduced = isReduced;
  gBrowser.removeTab(second);
}

add_setup(function () {
  let { isReduced } = Motion;
  Motion.isReduced = () => false;
  registerCleanupFunction(() => {
    Motion.isReduced = isReduced;
  });
});

add_task(async function test_horizontal() {
  await checkStrip();
});

add_task(async function test_vertical() {
  await SpecialPowers.pushPrefEnv({
    set: [
      ["sidebar.revamp", true],
      ["sidebar.verticalTabs", true],
    ],
  });
  await TestUtils.waitForCondition(
    () => gBrowser.tabContainer.verticalMode,
    "Vertical tabs"
  );
  await checkStrip();
  await SpecialPowers.popPrefEnv();
  await TestUtils.waitForCondition(
    () => !gBrowser.tabContainer.verticalMode,
    "Horizontal tabs"
  );
});
