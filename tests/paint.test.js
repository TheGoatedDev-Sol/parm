import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import * as paint from "../site/js/paint.js";
import { createPicture, rgb } from "../site/js/pixels.js";

const { BRASS, INK, WOOD } = paint;
const SKY = rgb("#32205f");

function draw(width, height, art) {
  const picture = createPicture(width, height);
  picture.pixels.fill(SKY);
  art(picture);
  return picture;
}
const at = (picture, x, y) => picture.pixels[y * picture.width + x];
const touched = (picture) => [...picture.pixels].flatMap((color, i) => (color === SKY ? [] : [[i % picture.width, Math.floor(i / picture.width)]]));
const box = (places) => {
  const [xs, ys] = [places.map(([x]) => x), places.map(([, y]) => y)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

test("a shade goes through every color in order and never past the ends", () => {
  const colors = [1, 2, 3, 4];
  const seen = Array.from({ length: 101 }, (_, i) => paint.shade(colors, i / 100, 0, 0));
  assert.deepEqual([...new Set(seen)], [1, 2, 3]);
  assert.deepEqual(seen, [...seen].sort());
  assert.equal(paint.shade(colors, 1, 3, 2), 4);
  assert.equal(paint.shade(colors, 9, 1, 3), 4);
  assert.equal(paint.shade(colors, -9, 1, 3), 1);
});

test("speckles are spread evenly and never change", () => {
  const values = Array.from({ length: 4000 }, (_, i) => paint.speckle(i % 63, Math.floor(i / 63) - 20));
  assert.ok(values.every((value) => value >= 0 && value < 1));
  for (let tenth = 0; tenth < 10; tenth++) {
    const share = values.filter((value) => Math.floor(value * 10) === tenth).length / values.length;
    assert.ok(share > 0.08 && share < 0.12, `${share} of the values are in tenth ${tenth}`);
  }
  assert.equal(paint.speckle(3, 8), paint.speckle(3, 8));
});

test("filling asks only for pixels inside the picture, counted from the corner of the box", () => {
  const asked = [];
  const picture = draw(4, 3, (p) =>
    paint.fill(p, 2, -1, 5, 3, (x, y) => {
      asked.push(`${x},${y}`);
      return x === 0 ? null : INK;
    }),
  );
  assert.deepEqual(asked, ["0,1", "1,1", "0,2", "1,2"]);
  assert.deepEqual(touched(picture), [[3, 0], [3, 1]]);
});

test("dimming darkens everything, and nothing at zero", () => {
  assert.deepEqual(touched(draw(4, 4, (p) => paint.dim(p, 0))), []);
  assert.ok(draw(4, 4, (p) => paint.dim(p, 1)).pixels.every((color) => color === INK));
});

test("a shadow is an oval that is darkest in the middle", () => {
  const picture = draw(60, 40, (p) => paint.castShadow(p, 30, 20, 20, 8));
  const [left, top, right, bottom] = box(touched(picture));
  assert.ok(left >= 10 && right <= 50 && top >= 12 && bottom <= 28);
  assert.ok(right - left > 34 && bottom - top > 12);
  assert.notEqual(at(picture, 30, 20), SKY);
  assert.equal(at(picture, 11, 13), SKY);
});

test("boards fill exactly their box, and are only painted once", () => {
  const board = (p) => paint.drawBoards(p, 5, 4, 30, 20, 0.5, 8);
  const picture = draw(50, 40, board);
  assert.deepEqual(box(touched(picture)), [5, 4, 34, 23]);
  assert.equal(touched(picture).length, 600);
  assert.deepEqual(draw(50, 40, board).pixels, picture.pixels);
  assert.deepEqual(touched(draw(50, 40, (p) => paint.drawBoards(p, 5, 4, 30, 0, 0.5))), []);
});

test("many different boards don't pile up or mix", () => {
  const first = draw(50, 40, (p) => paint.drawBoards(p, 0, 0, 20, 20, 0.5));
  for (let height = 1; height < 100; height++) draw(50, 40, (p) => paint.drawBoards(p, 0, 0, 20, height, 0.7));
  assert.deepEqual(draw(50, 40, (p) => paint.drawBoards(p, 0, 0, 20, 20, 0.5)).pixels, first.pixels);
});

test("the counter covers the bottom of the screen, whatever its height", () => {
  for (const top of [20, 36, 39]) {
    const picture = draw(50, 40, (p) => paint.drawCounter(p, top));
    assert.equal(touched(picture).filter(([, y]) => y >= top).length, 50 * (40 - top));
    assert.ok(touched(picture).every(([, y]) => y >= top - 4));
  }
  assert.deepEqual(touched(draw(50, 40, (p) => paint.drawCounter(p, 44))), []);
});

test("a plate is brass when it can be used and wood when it can't", () => {
  const plate = (options) => draw(60, 30, (p) => paint.drawPlate(p, 10, 8, 40, 12, options));
  assert.deepEqual(box(touched(plate())), [9, 7, 50, 22]);
  const inside = (picture) => touched(picture).map(([x, y]) => at(picture, x, y)).filter((color) => color !== INK);
  assert.ok(inside(plate()).every((color) => BRASS.includes(color)));
  assert.ok(inside(plate({ brass: false })).every((color) => WOOD.includes(color)));
  const bright = (picture) => inside(picture).reduce((sum, color) => sum + BRASS.indexOf(color), 0);
  assert.ok(bright(plate({ lift: 0.15 })) > bright(plate()));
});

test("a frame is black inside, ready for a picture, and hangs from the ceiling", () => {
  const picture = draw(120, 90, (p) => paint.drawFrame(p, 30, 30, 60, 40, 5));
  const places = touched(picture);
  const inside = places.filter(([x, y]) => x >= 30 && x < 90 && y >= 30 && y < 70);
  assert.equal(inside.length, 60 * 40);
  assert.ok(inside.every(([x, y]) => at(picture, x, y) === INK));
  const wood = places.filter(([x, y]) => y >= 24 && WOOD.includes(at(picture, x, y)));
  assert.deepEqual(box(wood), [24, 24, 95, 75]);
  assert.equal(Math.min(...places.map(([, y]) => y)), 5);
  assert.notEqual(at(picture, 40, 12), SKY);
  assert.notEqual(at(picture, 79, 12), SKY);
});

test("the materials look the way they did when they were approved", () => {
  const picture = draw(320, 180, (p) => {
    paint.drawCounter(p, 120);
    paint.drawFrame(p, 40, 26, 150, 70, 0);
    paint.drawPlate(p, 40, 140, 80, 15);
    paint.drawPlate(p, 130, 140, 80, 15, { brass: false });
    paint.castShadow(p, 260, 110, 40, 9);
    paint.drawTag(p, 240, 40, 66, 31, 215, 90);
  });
  assert.equal(fingerprint(picture), "26ecdbb23bb764e5");
});
