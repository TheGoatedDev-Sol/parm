import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { cheeseColors, cheeseShades, drawCrack, drawWheel, spotPlace, wheelPicture } from "../site/js/cheese.js";
import { createPicture, rgb } from "../site/js/pixels.js";
import { SPOTS } from "../site/js/rules.js";

const LARGE = { radiusX: 62, radiusY: 17, height: 38 };
const SMALL = { radiusX: 19, radiusY: 5, height: 11 };
const brightness = (picture) => {
  const bytes = new Uint8Array(picture.pixels.buffer);
  let total = 0;
  for (let i = 0; i < bytes.length; i += 4) total += bytes[i] + bytes[i + 1] + bytes[i + 2];
  return total;
};
const columnHeights = ({ width, height, pixels }) =>
  Array.from({ length: width }, (_, x) => Array.from({ length: height }, (_, y) => pixels[y * width + x]).filter(Boolean).length);

test("cheese goes from pale to deep gold, and stays there outside its months", () => {
  assert.equal(cheeseColors(12).top, rgb("#fbe6a4"));
  assert.equal(cheeseColors(24).top, rgb("#f3ae3d"));
  assert.deepEqual(cheeseColors(0), cheeseColors(12));
  assert.deepEqual(cheeseColors(99), cheeseColors(24));
});

test("shades of cheese go from dark to light, at every age", () => {
  for (const month of [12, 18, 24]) {
    const light = cheeseShades(month).map((color) => (color & 255) + ((color >> 8) & 255) + ((color >> 16) & 255));
    assert.deepEqual(light, [...light].sort((a, b) => a - b));
  }
  assert.deepEqual(cheeseShades(0), cheeseShades(12));
  assert.notDeepEqual(cheeseShades(12), cheeseShades(24));
});

test("only big wheels carry the name, and it goes all the way around", () => {
  const size = { radiusX: 52, radiusY: 14, height: 34 };
  const picture = wheelPicture(size, 12);
  // Rows near the bottom of the side have lettering above them, so compare how much each row jumps about.
  const jumps = (y) => {
    let sum = 0;
    for (let x = 20; x < 85; x++) sum += Math.abs((picture.pixels[y * 105 + x] & 255) - (picture.pixels[y * 105 + x - 1] & 255));
    return sum;
  };
  const lettered = [38, 40, 42, 44].map(jumps);
  assert.ok(Math.max(...lettered) > jumps(30) * 1.3, `${lettered} against ${jumps(30)}`);
});

test("the hammer lands on the side of the wheel, at three different spots", () => {
  const size = { radiusX: 52, radiusY: 14, height: 34 };
  const picture = createPicture(140, 90);
  drawWheel(picture, 70, 25, size, 12);
  const places = SPOTS.map((spot) => spotPlace(70, 25, size, spot));
  for (const { x, y } of places) {
    assert.notEqual(picture.pixels[y * 140 + x], 0);
    assert.ok(y > 25 + size.radiusY * 0.7, "that is on the top");
  }
  assert.ok(places[0].x < places[1].x - 20 && places[2].x > places[1].x + 20);
  assert.equal(places[1].x, 70);
});

test("a wheel looks darker every single month", () => {
  for (let month = 13; month <= 24; month++) {
    assert.ok(brightness(wheelPicture(LARGE, month)) < brightness(wheelPicture(LARGE, month - 1)), `month ${month}`);
  }
});

test("a wheel fills its picture, is even on both sides and has no loose pixels", () => {
  for (const size of [LARGE, SMALL]) {
    const picture = wheelPicture(size, 12);
    assert.deepEqual([picture.width, picture.height], [size.radiusX * 2 + 1, size.radiusY * 2 + size.height + 1]);
    const heights = columnHeights(picture);
    assert.deepEqual(heights, [...heights].reverse());
    assert.equal(Math.max(...heights), picture.height);
    const bottom = [...picture.pixels.slice(-picture.width)].filter(Boolean).length;
    assert.ok(bottom > 5, `the lowest row is only ${bottom} wide`);
  }
});

test("a wheel is placed by the middle of its top face", () => {
  const picture = createPicture(60, 40);
  drawWheel(picture, 30, 10, SMALL, 12);
  const filled = [...picture.pixels].flatMap((color, i) => (color ? [[i % 60, Math.floor(i / 60)]] : []));
  const [xs, ys] = [filled.map(([x]) => x), filled.map(([, y]) => y)];
  assert.deepEqual([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], [11, 49, 5, 26]);
});

test("a crack shows at its own spot, and never outside the wheel", () => {
  for (const size of [LARGE, SMALL]) {
    const middles = SPOTS.map((spot) => {
      const picture = createPicture(140, 90);
      drawWheel(picture, 70, 25, size, 12);
      const before = Uint32Array.from(picture.pixels);
      drawCrack(picture, 70, 25, size, spot);
      const changed = [...before.keys()].filter((i) => picture.pixels[i] !== before[i]);
      assert.ok(changed.length > 10);
      for (const i of changed) assert.notEqual(before[i], 0, `${spot} crack is off the wheel`);
      return changed.reduce((sum, i) => sum + (i % 140), 0) / changed.length;
    });
    assert.ok(middles[0] < 70 - size.radiusX * 0.4);
    assert.ok(Math.abs(middles[1] - 70) < size.radiusX * 0.1);
    assert.ok(middles[2] > 70 + size.radiusX * 0.4);
  }
});

test("cracking one wheel doesn't crack the next one drawn", () => {
  const clean = Uint32Array.from(wheelPicture(LARGE, 12).pixels);
  const picture = createPicture(140, 90);
  drawWheel(picture, 70, 25, LARGE, 12);
  drawCrack(picture, 70, 25, LARGE, "left");
  assert.deepEqual(wheelPicture(LARGE, 12).pixels, clean);
});

// Fails if a single pixel changes. If you meant to change the art, look at it first, then update this.
test("the cheese art hasn't changed by accident", () => {
  const picture = createPicture(400, 240);
  [12, 18, 24].forEach((month, i) => drawWheel(picture, 66 + i * 132, 20, LARGE, month));
  SPOTS.forEach((spot, i) => {
    drawWheel(picture, 66 + i * 132, 90, LARGE, 12);
    drawCrack(picture, 66 + i * 132, 90, LARGE, spot);
    drawWheel(picture, 30 + i * 50, 170, SMALL, 12);
    drawCrack(picture, 30 + i * 50, 170, SMALL, spot);
  });
  assert.equal(createHash("sha256").update(picture.pixels).digest("hex").slice(0, 16), "0c5d760595b6cf5e");
});
