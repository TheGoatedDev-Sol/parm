import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createOpening, nameDrop } from "../site/js/opening.js";
import { createPicture } from "../site/js/pixels.js";

const [WIDTH, HEIGHT, NAME_X, NAME_Y] = [320, 180, 160, 84];
const opening = createOpening();

function paint(layer, time) {
  const picture = createPicture(WIDTH, HEIGHT);
  opening[layer](picture, time, NAME_X, NAME_Y);
  return picture;
}
function edges({ pixels }) {
  const at = [...pixels.keys()].filter((i) => pixels[i] !== 0);
  const [xs, ys] = [at.map((i) => i % WIDTH), at.map((i) => Math.floor(i / WIDTH))];
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}
// The moon without its glow: only fully covered pixels are the same on any background.
function moonOnly(time) {
  const pictures = [0xff000000, 0xffffffff].map((background) => {
    const picture = createPicture(WIDTH, HEIGHT);
    picture.pixels.fill(background);
    opening.drawMoon(picture, time, NAME_X, NAME_Y);
    return picture;
  });
  pictures[0].pixels.forEach((color, i) => {
    if (color !== pictures[1].pixels[i]) pictures[0].pixels[i] = 0;
  });
  return pictures[0];
}

test("the name starts above the screen and drops to its place", () => {
  assert.equal(paint("drawName", 0).pixels.some(Boolean), false);
  assert.equal(paint("drawName", 0.9).pixels.some(Boolean), false, "the moon should get a head start");
  assert.equal(paint("drawName", 1.2).pixels.some(Boolean), true);
  const landed = edges(paint("drawName", 5));
  assert.deepEqual([landed.right - landed.left + 1, landed.bottom - landed.top + 1], [161, 40]);
  assert.ok(Math.abs((landed.left + landed.right) / 2 - NAME_X) <= 1);
  assert.ok(Math.abs((landed.top + landed.bottom) / 2 - NAME_Y) <= 1);
});

test("the name bounces up, never past its place, and then stays still", () => {
  assert.deepEqual([-1, 0, 0.76, 1, Infinity].map(nameDrop), [0, 0, 1, 1, 1]);
  let last = 0;
  for (let t = 0; t < 1; t += 1 / 60) {
    const now = nameDrop(t);
    assert.ok(now >= 0 && now <= 1);
    assert.ok(Math.abs(now - last) < 0.1, `jumps at ${t}s`);
    last = now;
  }
  assert.ok(nameDrop(0.48) < 0.85 && nameDrop(0.68) < 0.96);
});

test("the moon starts below the ground and ends resting just above the name", () => {
  assert.equal(moonOnly(0).pixels.some(Boolean), false);
  const moon = edges(moonOnly(Infinity));
  const name = edges(paint("drawName", Infinity));
  assert.ok(moon.top >= 0);
  assert.ok(moon.bottom >= name.top && moon.bottom <= name.top + 8);
});

test("the slice missing from the moon shows the sky behind it", () => {
  const picture = moonOnly(Infinity);
  const top = edges(picture).top;
  assert.equal(picture.pixels[(top + 22) * WIDTH + NAME_X + 22], 0);
  assert.notEqual(picture.pixels[(top + 22) * WIDTH + NAME_X - 22], 0);
});

test("with less motion the opening is simply finished", () => {
  for (const layer of ["drawMoon", "drawName"]) assert.deepEqual(paint(layer, Infinity).pixels, paint(layer, 30).pixels);
});

// Fails if a single pixel changes. If you meant to change the art, look at it first, then update this.
test("the opening art hasn't changed by accident", () => {
  const picture = createPicture(WIDTH, HEIGHT);
  opening.drawMoon(picture, 5, NAME_X, NAME_Y);
  opening.drawName(picture, 5, NAME_X, NAME_Y);
  opening.drawMoon(picture, 0.6, NAME_X - 100, NAME_Y);
  assert.equal(createHash("sha256").update(picture.pixels).digest("hex").slice(0, 16), "1f6ec6a7661fd68a");
});
