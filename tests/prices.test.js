import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { canWrite, textWidth } from "../site/js/letters.js";
import { createPicture, rgb } from "../site/js/pixels.js";
import { SOURCES, barBoxes, drawPrices, pricesControls, pricesLayout, pricesLines } from "../site/js/prices.js";
import { divide, walkControls } from "../site/js/screen.js";
import { SIZES, checkControls } from "./screens.js";

const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

function draw(width, height, seconds, away = 0) {
  const picture = createPicture(width, height);
  picture.pixels.fill(rgb("#32205f"));
  drawPrices(picture, { seconds }, divide(width, height), null, away);
  return picture;
}

test("the bars are as long as their prices, measured from zero", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const [young, old] = barBoxes(pricesLayout(view), view);
    assert.equal(young.x, old.x);
    assert.ok(Math.abs(young.width / old.width - 15.6 / 18.93) < 0.006, `${width}x${height}`);
  }
});

test("the bars stay on the board and apart, with room for a price", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const box = pricesLayout(view);
    const bars = barBoxes(box, view);
    const label = view.tall ? 14 : 0;
    assert.ok(box.x > 6 && box.y > view.bar + 6 && box.y + box.height + 6 <= box.counter);
    assert.ok(bars[0].y - label > box.y + 14, `the first bar covers the title at ${width}x${height}`);
    assert.ok(bars[0].y + bars[0].height < bars[1].y - label);
    assert.ok(bars[1].y + bars[1].height < box.y + box.height - 1, `the second bar is off the board at ${width}x${height}`);
    assert.ok(bars.every((bar) => bar.height >= 14 && bar.x + bar.width < box.x + box.width));
  }
});

test("the words fit at every size, clear of the button and each other", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const lines = pricesLines(view);
    const [button] = pricesControls({}, view);
    checkControls([button, ...walkControls(view, 4)], view);
    lines.forEach(({ text, y }, i) => {
      assert.ok(canWrite(text));
      assert.ok(textWidth(text) + 2 <= width, `"${text}" is too wide at ${width}`);
      assert.ok(y + 9 <= height && (i === 0 || y >= lines[i - 1].y + 9));
      assert.ok(y + 9 <= button.y || y > button.y + button.height + 1, `"${text}" touches the button at ${width}x${height}`);
    });
  }
});

test("the board always warns that this is no forecast and no advice", () => {
  for (const [width, height] of SIZES) {
    const words = pricesLines(divide(width, height)).map(({ text }) => text).join(" ");
    for (const part of ["Not a forecast", "not advice", "Prices can fall", "drying not counted", "Not affiliated with Meteora"]) {
      assert.ok(words.includes(part), `"${part}" is missing at ${width}x${height}`);
    }
  }
});

test("the sources button leads to the file in this repository", () => {
  const [, path] = SOURCES.match(/^https:\/\/github\.com\/TheGoatedDev-Sol\/parm\/blob\/main\/(.+)$/);
  assert.ok(existsSync(new URL(`../${path}`, import.meta.url)));
  assert.equal(pricesControls({}, divide(320, 180))[0].href, SOURCES);
});

test("the bars grow when you arrive, and then stay put", () => {
  const prints = [0, 0.4, 3, 9].map((seconds) => fingerprint(draw(320, 180, seconds)));
  assert.equal(new Set(prints).size, 3);
  assert.equal(prints[2], prints[3]);
});

test("the board looks the way it did when it was approved", () => {
  assert.equal(fingerprint(draw(320, 180, 9)), "d11c316ad6c109ee");
  assert.equal(fingerprint(draw(195, 422, 0.6)), "8aab7e7e4f53278c");
  assert.equal(fingerprint(draw(195, 422, 9, 0.3)), "dfc918ae91edabfc");
});
