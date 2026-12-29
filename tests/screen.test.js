import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { textWidth } from "../site/js/letters.js";
import { createPicture, rgb } from "../site/js/pixels.js";
import { STOPS, barControls, divide, drawBar, drawButton, say, walkControls } from "../site/js/screen.js";
import { SIZES, checkControls } from "./screens.js";

const GOLD = rgb("#f7c548");
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

test("a narrow screen is tall, and a wide one isn't", () => {
  assert.deepEqual(divide(195, 422), { width: 195, height: 422, tall: true, short: false, bar: 29, middle: 97 });
  assert.deepEqual(divide(195, 360).short, true);
  assert.deepEqual(divide(320, 180), { width: 320, height: 180, tall: false, short: false, bar: 17, middle: 160 });
});

test("the bar and the walking buttons fit at every size, without touching each other", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    STOPS.forEach((_, stop) => checkControls([...barControls(view, stop, true), ...walkControls(view, stop)], view));
  }
});

test("the words in the bar fit inside their own buttons, clear of the notice", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const tabs = barControls(view, 0, true).filter(({ id }) => id.startsWith("stop-"));
    for (const tab of tabs) assert.ok(textWidth(tab.label) < tab.width);
    const noticeStarts = width - 22 - textWidth("Concept only");
    if (!view.tall) assert.ok(tabs.at(-1).x + tabs.at(-1).width <= noticeStarts, `overlap at ${width}`);
    assert.ok(noticeStarts > 36);
  }
});

test("only the current place is marked, and sound shows if it is on", () => {
  const controls = barControls(divide(320, 180), 3, false);
  assert.deepEqual(controls.filter(({ current }) => current).map(({ id }) => id), ["stop-3"]);
  assert.equal(controls.at(-1).pressed, false);
  assert.equal(barControls(divide(320, 180), 3, true).at(-1).pressed, true);
  assert.equal(controls[0].id, "leave");
});

test("you can walk both ways, but not past the ends", () => {
  const view = divide(320, 180);
  assert.deepEqual(walkControls(view, 0).map(({ label }) => label), ["Go to Watch"]);
  assert.deepEqual(walkControls(view, 2).map(({ label }) => label), ["Back to Watch", "Go to Wheels"]);
  assert.deepEqual(walkControls(view, STOPS.length - 1).map(({ label }) => label), ["Back to Wheels"]);
});

test("the mouse brightens the control it is on, and only that one", () => {
  const view = divide(320, 180);
  const gold = (hovered, stop) => {
    const picture = createPicture(320, 24);
    drawBar(picture, view, barControls(view, 0, true), hovered);
    const { x, width } = barControls(view, 0, true).find(({ id }) => id === stop);
    return [...picture.pixels].filter((color, i) => color === GOLD && i % 320 >= x && i % 320 < x + width).length;
  };
  assert.ok(gold("stop-2", "stop-2") > 30);
  assert.equal(gold("stop-2", "stop-3"), 0);
  assert.equal(gold(null, "stop-2"), 0);
});

test("a button that can't be used looks different and ignores the mouse", () => {
  const button = (disabled, hovered) => {
    const picture = createPicture(80, 30);
    drawButton(picture, { id: "a", label: "Sell", x: 5, y: 5, width: 60, height: 15, disabled }, hovered);
    return fingerprint(picture);
  };
  assert.notEqual(button(false, null), button(true, null));
  assert.notEqual(button(false, null), button(false, "a"));
  assert.equal(button(true, null), button(true, "a"));
  assert.equal(button(false, null), button(false, "b"));
});

test("the bar looks the way it did when it was approved", () => {
  for (const [width, height, expected] of [[316, 178, "9fe5aa7b4a98da93"], [440, 200, "a4ffa93f62808eea"], [195, 400, "e2cab0ed80498a79"]]) {
    const view = divide(width, height);
    const picture = createPicture(width, 60);
    drawBar(picture, view, barControls(view, 2, width > 400), "stop-3");
    walkControls({ ...view, height: 60 }, 2).forEach((control) => drawButton(picture, control));
    say(picture, 60, 45, "Hello");
    assert.equal(fingerprint(picture), expected);
  }
});
