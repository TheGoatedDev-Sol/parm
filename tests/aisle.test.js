import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { STRIDE, drawAisle, drawDust, drawLamps, lookFrom } from "../site/js/aisle.js";
import { createPicture, rgb } from "../site/js/pixels.js";

const SIZES = [[320, 180], [195, 422], [534, 185], [120, 120]];
const brightness = (color) => (color & 255) + ((color >> 8) & 255) + ((color >> 16) & 255);
const total = (picture) => picture.pixels.reduce((sum, color) => sum + brightness(color), 0);
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

function aisle(width, height, travel, power) {
  const picture = createPicture(width, height);
  drawAisle(picture, lookFrom(width, height, 0.32), travel, power);
  return picture;
}
const changed = (before, after) => after.pixels.reduce((count, color, i) => count + (color !== before.pixels[i] ? 1 : 0), 0);

test("the aisle covers the whole picture, wherever you stand", () => {
  for (const [width, height] of SIZES) {
    for (const travel of [0, 1.3, 7.77]) {
      assert.ok(aisle(width, height, travel).pixels.every((color) => color !== 0), `${width}x${height} at ${travel} m`);
    }
  }
});

test("you look down the middle of the aisle", () => {
  assert.deepEqual([lookFrom(320, 180, 0.3).x, lookFrom(320, 180, 0.3).y], [160, 54]);
  assert.deepEqual([lookFrom(195, 422, 0.5).x, lookFrom(195, 422, 0.5).y], [98, 211]);
});

test("the lit doorway is at the end, in the middle, and the floor is darker than the cheese", () => {
  const picture = aisle(320, 180, 0);
  const at = (x, y) => picture.pixels[y * 320 + x];
  const [red, blue] = [at(160, 60) & 255, (at(160, 60) >> 16) & 255];
  assert.ok(red > 150 && blue < 100, "the doorway is not golden");
  const average = (x0, x1, y0, y1) => {
    let sum = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sum += brightness(at(x, y));
    return sum / ((x1 - x0) * (y1 - y0));
  };
  assert.ok(average(0, 40, 40, 80) > average(120, 200, 140, 180));
});

test("walking changes the view, and standing still doesn't", () => {
  const start = aisle(160, 90, 2);
  assert.equal(changed(start, aisle(160, 90, 2)), 0);
  assert.ok(changed(start, aisle(160, 90, 2.2)) > 2000);
});

test("brighter lamps light up the whole aisle", () => {
  assert.ok(total(aisle(160, 90, 1, 0.3)) < total(aisle(160, 90, 1, 0.8)));
  assert.ok(total(aisle(160, 90, 1, 0.8)) < total(aisle(160, 90, 1, 1)));
  assert.ok(total(aisle(160, 90, 1, 0)) < total(aisle(160, 90, 1, 1)) / 3);
});

test("lamps hang in the middle, in the same places after every stride", () => {
  const eye = lookFrom(320, 180, 0.32);
  const lamps = (travel, flicker) => {
    const picture = createPicture(320, 180);
    picture.pixels.fill(rgb("#150b2e"));
    drawLamps(picture, eye, travel, flicker);
    return picture;
  };
  assert.deepEqual(lamps(5.5).pixels, lamps(5.5 + STRIDE).pixels);
  assert.ok(changed(lamps(5.5), lamps(6)) > 100);
  assert.ok(total(lamps(5.5, 0.4)) < total(lamps(5.5, 0.7)));
  const columns = [...lamps(5.5).pixels].flatMap((color, i) => (color === rgb("#fff6cf") ? [i % 320] : []));
  assert.ok(columns.length > 0 && columns.every((x) => Math.abs(x - 160) < 8));
});

test("dust drifts about, stays below the top bar and only ever brightens", () => {
  const dusty = (seconds, top) => {
    const picture = createPicture(320, 180);
    picture.pixels.fill(rgb("#150b2e"));
    const before = { pixels: picture.pixels.slice() };
    drawDust(picture, seconds, top);
    picture.pixels.forEach((color, i) => {
      if (color === before.pixels[i]) return;
      assert.ok(brightness(color) > brightness(before.pixels[i]));
      assert.ok(i >= top * 320, "dust on the top bar");
    });
    return picture;
  };
  for (const seconds of [0, 3, 500, 90000]) assert.ok(changed(dusty(seconds, 17), dusty(seconds + 2, 17)) > 4);
});

test("the aisle looks the way it did when it was approved", () => {
  const picture = aisle(320, 180, 5.5, 0.85);
  drawLamps(picture, lookFrom(320, 180, 0.32), 5.5);
  drawDust(picture, 3, 17);
  assert.equal(fingerprint(picture), "caafd01896a7b003");
  assert.equal(fingerprint(aisle(195, 422, 1.2)), "dfcd830cf3df339f");
});
