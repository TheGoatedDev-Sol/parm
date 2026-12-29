import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { drawInspector, drawKnock, drawRaisedArm, drawTappingArm } from "../site/js/inspector.js";
import { createPicture, rgb } from "../site/js/pixels.js";

const SKY = rgb("#32205f");
const WHITE = rgb("#f6f2ff");
const INK = rgb("#0d0b16");
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

function draw(art) {
  const picture = createPicture(160, 110);
  picture.pixels.fill(SKY);
  art(picture);
  return picture;
}
const touched = (picture) =>
  [...picture.pixels].flatMap((color, i) => (color === SKY ? [] : [{ x: i % 160, y: Math.floor(i / 160), color }]));
const range = (values) => [Math.min(...values), Math.max(...values)];

test("the inspector stands on the given spot and is outlined all around", () => {
  const places = touched(draw((p) => drawInspector(p, 40, 100)));
  assert.deepEqual(range(places.map(({ y }) => y)), [34, 105]);
  const [left, right] = range(places.map(({ x }) => x));
  assert.ok(left >= 23 && right <= 60, `${left} to ${right}`);
  for (let y = 34; y <= 105; y++) {
    const row = places.filter((place) => place.y === y);
    assert.equal(row[0].color, INK, `row ${y} has no edge on the left`);
    assert.equal(row.at(-1).color, INK, `row ${y} has no edge on the right`);
  }
});

test("the raised hammer is above the inspector's hand, out of the way of the face", () => {
  const places = touched(draw((p) => drawRaisedArm(p, 40, 100)));
  assert.ok(Math.min(...places.map(({ y }) => y)) < 40);
  assert.ok(places.every(({ x, y }) => x > 51 || y < 43));
});

test("the hammer's face touches exactly the place it hits, near or far", () => {
  for (const [hitX, hitY] of [[72, 70], [100, 66], [130, 74]]) {
    const places = touched(draw((p) => drawTappingArm(p, 40, 100, hitX, hitY)));
    assert.equal(Math.max(...places.map(({ x }) => x)), hitX);
    const rows = places.filter(({ x }) => x > hitX - 4).map(({ y }) => y);
    assert.ok(Math.abs((Math.min(...rows) + Math.max(...rows)) / 2 - hitY) <= 1);
  }
});

test("the arm always reaches from the shoulder to the hammer without a gap", () => {
  for (const hitX of [60, 72, 100, 140]) {
    const columns = new Set(touched(draw((p) => drawTappingArm(p, 40, 100, hitX, 70))).map(({ x }) => x));
    for (let x = 53; x <= hitX; x++) assert.ok(columns.has(x), `nothing at ${x} when hitting ${hitX}`);
  }
});

test("a clean ring looks different from a thud, not only in color", () => {
  const ring = touched(draw((p) => drawKnock(p, 80, 60, true)));
  const thud = touched(draw((p) => drawKnock(p, 80, 60, false)));
  assert.ok(ring.length > thud.length * 2);
  assert.ok(ring.some(({ color }) => color === WHITE));
  assert.ok(thud.every(({ color }) => color !== WHITE));
  assert.ok([...ring, ...thud].every(({ y }) => y < 60), "the lines are below the knock");
});

test("the inspector looks the same as when the art was approved", () => {
  const picture = draw((p) => {
    drawInspector(p, 25, 104);
    drawRaisedArm(p, 25, 104);
    drawTappingArm(p, 75, 104, 130, 70);
    drawKnock(p, 130, 70, true);
    drawKnock(p, 90, 40, false);
  });
  assert.equal(fingerprint(picture), "9e477349e674eec9");
});
