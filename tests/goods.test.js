import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { TOKEN_RADIUS, drawCoin, drawCoinPile, drawSmallToken, drawToken, drawWedges } from "../site/js/goods.js";
import { createPicture, rgb } from "../site/js/pixels.js";

const INK = rgb("#0d0b16");
const SKY = rgb("#32205f");
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);
const brightness = (color) => (color & 255) + ((color >> 8) & 255) + ((color >> 16) & 255);

function draw(art, width = 200, height = 140) {
  const picture = createPicture(width, height);
  picture.pixels.fill(SKY);
  art(picture);
  return picture;
}
const places = (picture, wanted) =>
  [...picture.pixels].flatMap((color, i) => (wanted(color) ? [{ x: i % picture.width, y: Math.floor(i / picture.width) }] : []));
const touched = (picture) => places(picture, (color) => color !== SKY);
const isPink = (color) => (color & 255) > 150 && ((color >> 8) & 255) < 180 && ((color >> 16) & 255) > 100;

test("a token is a pink ring with an outline, in the right place", () => {
  const picture = draw((p) => drawToken(p, 50, 40, false));
  const all = touched(picture);
  const reach = Math.max(...all.map(({ x, y }) => Math.max(Math.abs(x - 50), Math.abs(y - 40))));
  assert.ok(reach >= TOKEN_RADIUS + 1 && reach <= TOKEN_RADIUS + 2);
  const pink = places(picture, isPink);
  assert.ok(pink.length > 30);
  assert.ok(pink.every(({ x, y }) => Math.hypot(x - 50, y - 40) > TOKEN_RADIUS - 2.1));
});

test("the tokens you chose shine, and the others don't", () => {
  const light = (bright) => {
    const picture = draw((p) => drawToken(p, 50, 40, bright));
    return touched(picture).reduce((sum, { x, y }) => sum + brightness(picture.pixels[y * 200 + x]), 0);
  };
  assert.ok(light(true) > light(false) * 1.4);
  const white = (sparkle) => places(draw((p) => drawToken(p, 50, 40, true, sparkle)), (color) => color === rgb("#f6f2ff")).length;
  assert.equal(white(false), 0);
  assert.equal(white(true), 9);
});

test("a pile of coins grows with the tokens sold, and always stands on the same spot", () => {
  let last = 0;
  for (const tokens of [1, 10, 20, 30, 40]) {
    const picture = draw((p) => drawCoinPile(p, 100, 120, tokens));
    const coins = places(picture, (color) => (color & 255) > 180 && ((color >> 16) & 255) < 160);
    assert.ok(coins.length > last, `${tokens} tokens`);
    last = coins.length;
    const lowest = Math.max(...coins.map(({ y }) => y));
    assert.ok(lowest >= 118 && lowest <= 123, `the lowest coin is at ${lowest}`);
    const middle = coins.reduce((sum, { x }) => sum + x, 0) / coins.length;
    assert.ok(Math.abs(middle - 100) < 4, `the middle is at ${middle}`);
  }
});

test("wedges have an unbroken outline, and grow with their size", () => {
  const wedges = (size) => draw((p) => drawWedges(p, 100, 110, size));
  const outline = (size) => places(wedges(size), (color) => color === INK).length;
  assert.ok(outline(1) > 150 && outline(1.5) > outline(1));
  const picture = wedges(1);
  const isCheese = (color) => (color & 255) > ((color >> 16) & 255) + 40;
  for (const { x, y } of places(picture, isCheese)) {
    for (const [across, down] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = picture.pixels[(y + down) * 200 + x + across];
      assert.notEqual(next, SKY, `cheese touches the background at ${x},${y}`);
    }
  }
});

test("everything is cut off cleanly at the edges", () => {
  for (const art of [
    (p) => drawToken(p, 0, 0, true, true),
    (p) => drawSmallToken(p, 199, 139),
    (p) => drawCoin(p, 199, 0),
    (p) => drawCoinPile(p, 0, 10, 40),
    (p) => drawWedges(p, 195, 139, 2),
  ]) {
    const picture = draw(art);
    assert.equal(picture.pixels.length, 200 * 140);
    assert.ok(touched(picture).length > 0);
  }
});

test("the goods look the way they did when they were approved", () => {
  const picture = draw((p) => {
    [true, false].forEach((bright, i) => drawToken(p, 20 + i * 20, 20, bright, bright));
    drawSmallToken(p, 60, 20);
    drawCoin(p, 75, 20);
    drawCoinPile(p, 50, 130, 12);
    drawWedges(p, 140, 120);
  });
  assert.equal(fingerprint(picture), "ffeb0018ac0cc2d2");
});
