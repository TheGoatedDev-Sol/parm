import assert from "node:assert/strict";
import { test } from "node:test";
import * as px from "../site/js/pixels.js";

const RED = px.rgb("#ff0000");
const BLUE = px.rgb("#0000ff");

// Turns a picture into text, one letter per pixel, so tests can show the expected shape.
const sketch = (picture) =>
  Array.from({ length: picture.height }, (_, y) =>
    Array.from({ length: picture.width }, (_, x) => ({ 0: ".", [RED]: "r", [BLUE]: "b" })[picture.pixels[y * picture.width + x]] ?? "?").join(""),
  );
const draw = (width, height, paint) => {
  const picture = px.createPicture(width, height);
  paint(picture);
  return sketch(picture);
};

test("colors are stored the way the canvas reads them", () => {
  const bytes = new Uint8Array(Uint32Array.of(px.rgb("#12abf3")).buffer);
  assert.deepEqual([...bytes], [0x12, 0xab, 0xf3, 255]);
});

test("mixing goes from one color to the other and no further", () => {
  assert.equal(px.mix(RED, BLUE, 0), RED);
  assert.equal(px.mix(RED, BLUE, 1), BLUE);
  assert.equal(px.mix(RED, BLUE, -3), RED);
  assert.equal(px.mix(RED, BLUE, 3), BLUE);
  assert.equal(px.mix(px.rgb("#102030"), px.rgb("#304050"), 0.5), px.rgb("#203040"));
});

test("easing starts at 0, ends at 1 and stays in between", () => {
  assert.deepEqual([-1, 0, 0.5, 1, 2].map(px.ease), [0, 0, 0.5, 1, 1]);
  assert.ok(px.ease(0.1) < 0.1 && px.ease(0.9) > 0.9);
});

test("the dither pattern uses 16 different steps and repeats, even left of the screen", () => {
  const steps = new Set();
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      steps.add(px.threshold(x, y));
      assert.equal(px.threshold(x - 4, y + 8), px.threshold(x, y));
    }
  }
  assert.deepEqual([...steps].sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i / 16));
});

test("seeded random numbers repeat, spread out and depend on the seed", () => {
  const take = (seed) => Array.from({ length: 500 }, px.seeded(seed));
  const numbers = take(7);
  assert.deepEqual(numbers, take(7));
  assert.notDeepEqual(numbers, take(8));
  assert.ok(numbers.every((n) => n >= 0 && n < 1));
  assert.ok(Math.min(...numbers) < 0.05 && Math.max(...numbers) > 0.95);
});

test("rectangles are cut off at every edge without wrapping round", () => {
  assert.deepEqual(draw(4, 3, (p) => px.rect(p, 1, 1, 2, 1, RED)), ["....", ".rr.", "...."]);
  assert.deepEqual(draw(4, 3, (p) => px.rect(p, -2, -1, 3, 2, RED)), ["r...", "....", "...."]);
  assert.deepEqual(draw(4, 3, (p) => px.rect(p, 3, 2, 9, 9, RED)), ["....", "....", "...r"]);
  for (const [x, y] of [[-5, 0], [9, 0], [0, -5], [0, 9]]) {
    assert.deepEqual(draw(4, 3, (p) => px.rect(p, x, y, 2, 2, RED)), ["....", "....", "...."]);
  }
});

test("a moving shape keeps its size between pixels", () => {
  for (const x of [1, 1.2, 1.5, 1.8, 2]) {
    assert.equal(draw(9, 1, (p) => px.rect(p, x, 0, 3, 1, RED))[0].replaceAll(".", ""), "rrr");
  }
});

test("ellipses are even on both sides and exactly as wide as asked", () => {
  assert.deepEqual(draw(7, 5, (p) => px.ellipse(p, 3, 2, 3, 2, RED)), [".rrrrr.", "rrrrrrr", "rrrrrrr", "rrrrrrr", ".rrrrr."]);
  const rows = draw(41, 21, (p) => px.ellipse(p, 20, 10, 20, 10, RED));
  assert.equal(rows[10], "r".repeat(41));
  rows.forEach((row, i) => {
    assert.equal(row, [...row].reverse().join(""));
    assert.equal(row, rows[20 - i]);
  });
});

test("lines have no gaps, and thickness is centered", () => {
  assert.deepEqual(draw(4, 4, (p) => px.line(p, 0, 0, 3, 3, RED)), ["r...", ".r..", "..r.", "...r"]);
  assert.deepEqual(draw(5, 3, (p) => px.line(p, 4, 1, 0, 1, RED)), [".....", "rrrrr", "....."]);
  assert.deepEqual(draw(5, 3, (p) => px.line(p, 2, 1, 2, 1, RED, 3)), [".rrr.", ".rrr.", ".rrr."]);
});

test("polygons fill the inside, including shapes with a notch", () => {
  assert.deepEqual(draw(5, 3, (p) => px.polygon(p, [[2, 0], [4, 2], [4, 3], [0, 3], [0, 2]], RED)), ["..r..", ".rrr.", "rrrrr"]);
  assert.deepEqual(draw(7, 4, (p) => px.polygon(p, [[0, 0], [2, 0], [2, 2], [4, 2], [4, 0], [6, 0], [6, 4], [0, 4]], RED)), ["rrr.rrr", "rrr.rrr", "rrrrrrr", "rrrrrrr"]);
});

test("shading covers every pixel, from the first color to the last", () => {
  const rows = draw(8, 40, (p) => px.shadeDown(p, [RED, BLUE], 32));
  assert.equal(rows[0], "rrrrrrrr");
  assert.ok(rows[16].includes("r") && rows[16].includes("b"));
  assert.ok(rows.slice(32).join("").split("b").length > 60);
  assert.ok(rows.every((row) => /^[rb]+$/.test(row)));
  const blue = (from, to) => rows.slice(from, to).join("").split("b").length;
  assert.ok(blue(0, 12) < blue(12, 24) && blue(12, 24) < blue(24, 36));
});

test("light is brightest in the middle and stops at its edge", () => {
  const picture = px.createPicture(41, 41);
  px.rect(picture, 0, 0, 41, 41, BLUE);
  px.glow(picture, 20, 20, 15, 10, RED, 1);
  const at = (x, y) => picture.pixels[y * 41 + x];
  assert.equal(at(20, 20), RED);
  assert.equal(at(4, 20), BLUE);
  assert.equal(at(20, 9), BLUE);
  assert.ok(new Set(picture.pixels).size <= 6, "light should only have a few steps");
});

test("light near a corner stays inside the picture", () => {
  const picture = px.createPicture(10, 10);
  px.rect(picture, 0, 0, 10, 10, BLUE);
  px.glow(picture, -2, 12, 30, 30, RED, 1);
  assert.equal(picture.pixels.length, 100);
  assert.notEqual(picture.pixels[90], BLUE);
});

test("stamping skips see-through pixels and is cut off at every edge", () => {
  const source = px.createPicture(3, 3);
  px.rect(source, 0, 0, 3, 3, RED);
  px.rect(source, 1, 1, 1, 1, 0);
  const at = (x, y) => draw(4, 4, (p) => { px.rect(p, 0, 0, 4, 4, BLUE); px.stamp(p, source, x, y); });
  assert.deepEqual(at(0, 0), ["rrrb", "rbrb", "rrrb", "bbbb"]);
  assert.deepEqual(at(-1, -1), ["brbb", "rrbb", "bbbb", "bbbb"]);
  assert.deepEqual(at(2, 2), ["bbbb", "bbbb", "bbrr", "bbrb"]);
  assert.deepEqual(at(9, 0), ["bbbb", "bbbb", "bbbb", "bbbb"]);
  assert.deepEqual(at(-9, -9), ["bbbb", "bbbb", "bbbb", "bbbb"]);
});

test("the scenery's random numbers never change, because the art depends on them", () => {
  const next = px.seeded(1);
  assert.deepEqual([next(), next(), next()].map((n) => n.toFixed(6)), ["0.627074", "0.002736", "0.527447"]);
});

test("light fades out in an exact dithered shape", () => {
  const picture = px.createPicture(17, 13);
  px.rect(picture, 0, 0, 17, 13, BLUE);
  px.glow(picture, 8, 6, 7, 5, RED, 0.8);
  const steps = [0, 1, 2, 3, 4, 5].map((step) => px.mix(BLUE, RED, step / 5));
  const rows = Array.from({ length: 13 }, (_, y) => [...picture.pixels.slice(y * 17, y * 17 + 17)].map((color) => steps.indexOf(color)).join(""));
  assert.deepEqual(rows, [
    "00000000000000000",
    "00000000000000000",
    "00000101010000000",
    "00001121212110000",
    "00011222222211000",
    "00112233333221100",
    "00011223442211000",
    "00112233433221100",
    "00011222222211000",
    "00001121212110000",
    "00000101010000000",
    "00000000000000000",
    "00000000000000000",
  ]);
});

test("a dot is one pixel", () => {
  assert.deepEqual(draw(4, 3, (p) => px.dot(p, 1, 1, RED)), ["....", ".r..", "...."]);
});

test("shapes are drawn where they were asked for", () => {
  assert.deepEqual(draw(6, 5, (p) => px.line(p, 4, 3, 1, 1, RED)), ["......", ".r....", "..rr..", "....r.", "......"]);
  assert.deepEqual(draw(6, 4, (p) => px.polygon(p, [[1, 1], [3, 1], [3, 3], [1, 3]], RED)), ["......", ".rrr..", ".rrr..", "......"]);
  assert.deepEqual(draw(6, 5, (p) => px.ellipse(p, 3, 2, 1, 1, RED)), ["......", "..rrr.", "..rrr.", "..rrr.", "......"]);
});

test("shading passes through every color in order", () => {
  const colors = ["#000000", "#00ff00", "#ff0000", "#0000ff"].map(px.rgb);
  const picture = px.createPicture(4, 61);
  px.shadeDown(picture, colors, 60);
  assert.deepEqual([0, 21, 41].map((y) => picture.pixels[y * 4]), [colors[0], colors[1], colors[2]]);
  assert.equal(new Set(picture.pixels).size, 4);
});

test("light at the right edge doesn't leak onto the left side", () => {
  const picture = px.createPicture(20, 20);
  px.rect(picture, 0, 0, 20, 20, BLUE);
  px.glow(picture, 19, 10, 8, 8, RED, 1);
  for (let y = 0; y < 20; y++) assert.equal(picture.pixels[y * 20], BLUE);
});
