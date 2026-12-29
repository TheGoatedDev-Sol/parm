import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createDoor } from "../site/js/door.js";
import { createPicture, rgb } from "../site/js/pixels.js";

const SIZES = [[320, 180], [195, 422], [534, 185]];
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);
const isGold = (color) => (color & 255) > 180 && ((color >> 16) & 255) < 110;

function draw(width, height, open, near) {
  const picture = createPicture(width, height);
  createDoor(width, height).draw(picture, open, near);
  return picture;
}
const count = (picture, wanted, inBox = () => true) =>
  picture.pixels.reduce((sum, color, i) => sum + (wanted(color) && inBox(i % picture.width, Math.floor(i / picture.width)) ? 1 : 0), 0);

test("the door covers the whole picture at every size and moment", () => {
  for (const [width, height] of SIZES) {
    for (const [open, near] of [[0, 0], [0.4, 0], [1, 0], [1, 0.5], [1, 1]]) {
      assert.equal(count(draw(width, height, open, near), (color) => color === 0), 0, `${width}x${height} ${open} ${near}`);
    }
  }
});

test("a closed door hides the vault, and its brass wheel is in the middle", () => {
  const picture = draw(320, 180, 0, 0);
  const gold = [...picture.pixels].flatMap((color, i) => (isGold(color) && i % 320 > 60 && i % 320 < 260 ? [i % 320] : []));
  const middle = gold.reduce((sum, x) => sum + x, 0) / gold.length;
  assert.ok(gold.length > 800 && Math.abs(middle - 160) < 3, `middle of the wheel is at ${middle}`);
});

test("opening swings the door to the left and shows the cheese on the right", () => {
  const onTheRight = (x, y) => x > 190 && x < 232 && y > 60 && y < 130;
  const cheese = (open) => count(draw(320, 180, open, 0), isGold, onTheRight);
  assert.ok(cheese(1) > 300, `${cheese(1)} golden pixels`);
  assert.ok(cheese(0) < cheese(1) / 2);
});

test("light spills onto the snow as the door opens", () => {
  const warm = (color) => (color & 255) > 225 && ((color >> 16) & 255) < 200;
  const onSnow = (x, y) => y > 157 && x > 100 && x < 220;
  const spilled = [0, 0.5, 1].map((open) => count(draw(320, 180, open, 0), warm, onSnow));
  assert.equal(spilled[0], 0);
  assert.ok(spilled[1] > 50 && spilled[2] > spilled[1], `${spilled}`);
});

test("the wall stands in snow, with no gap under it", () => {
  const snow = ["#ddd4f7", "#c3b5ec"].map(rgb);
  for (const [width, height] of SIZES) {
    const picture = draw(width, height, 0, 0);
    const row = (height - 20) * width;
    const under = [...picture.pixels.slice(row + Math.round(width * 0.3), row + Math.round(width * 0.7))];
    assert.ok(under.every((color) => snow.includes(color)), `${width}x${height}`);
  }
});

test("walking through leaves the door and the wall behind", () => {
  const STEEL = ["#141a38", "#2b3866", "#4a5f96", "#7b94c8", "#b4c9ee", "#eef5ff"].map(rgb);
  const steel = (near) => count(draw(320, 180, 1, near), (color) => STEEL.includes(color));
  assert.ok(steel(0) > 5000);
  assert.ok(steel(1) < 60, `${steel(1)} pixels of steel are still in view`);
});

test("one door can be drawn many times, and each moment always looks the same", () => {
  const door = createDoor(160, 90);
  const first = createPicture(160, 90);
  door.draw(first, 0.6, 0);
  const again = createPicture(160, 90);
  door.draw(again, 1, 1);
  door.draw(again, 0.6, 0);
  assert.deepEqual(again.pixels, first.pixels);
});

test("the door looks the way it did when it was approved", () => {
  assert.equal(fingerprint(draw(320, 180, 0, 0)), "51a066a72c459e09");
  assert.equal(fingerprint(draw(320, 180, 0.5, 0)), "85d3159c145293d0");
  assert.equal(fingerprint(draw(195, 422, 1, 0.3)), "4e491e2179489275");
});
