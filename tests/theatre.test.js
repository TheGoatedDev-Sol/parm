import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createPicture, rgb } from "../site/js/pixels.js";
import { divide, walkControls } from "../site/js/screen.js";
import { drawTheatre, screenBox, theatreControls } from "../site/js/theatre.js";
import { SIZES, checkControls } from "./screens.js";

const DARK = rgb("#0a0714");
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

function draw(width, height, state, away) {
  const picture = createPicture(width, height);
  picture.pixels.fill(rgb("#32205f"));
  drawTheatre(picture, { playing: false, open: 0, seconds: 0, ...state }, divide(width, height), null, away);
  return picture;
}
const darkShare = (picture, box) => {
  let dark = 0;
  for (let y = box.y; y < box.y + box.height; y++) {
    for (let x = box.x; x < box.x + box.width; x++) if (picture.pixels[y * picture.width + x] === DARK) dark++;
  }
  return dark / (box.width * box.height);
};

test("the screen is 16 by 9, on the page and clear of every button, at every size", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const box = screenBox(view);
    assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.03, `${width}x${height}`);
    assert.ok(box.x > 0 && box.x + box.width < width && box.y > view.bar);
    checkControls([...theatreControls({}, view), ...walkControls(view, 1), { id: "screen", label: "Video", ...box }], view);
  }
});

test("open curtains leave the whole screen free for the video, and closed ones hide it", () => {
  for (const [width, height] of SIZES) {
    const box = screenBox(divide(width, height));
    assert.ok(darkShare(draw(width, height, { open: 0 }), box) < 0.001, `closed at ${width}x${height}`);
    const open = darkShare(draw(width, height, { open: 1 }), box);
    assert.ok(open > 0.98, `${open} of the screen is free at ${width}x${height}`);
    const half = darkShare(draw(width, height, { open: 0.5 }), box);
    assert.ok(half > 0.3 && half < 0.75, `${half} of the screen is free half way`);
  }
});

test("the button does the opposite of what the curtain is doing", () => {
  const label = (playing) => theatreControls({ playing }, divide(320, 180))[0].label;
  assert.equal(label(false), "Raise the curtain");
  assert.equal(label(true), "Close the curtain");
});

test("the theatre is gone completely once it is away", () => {
  for (const [width, height] of SIZES) {
    const picture = draw(width, height, {}, 1);
    const above = picture.pixels.slice(width * 30, width * (height - 40));
    if (width >= 300) assert.ok(above.every((color) => color === rgb("#32205f")), `${width}x${height}`);
    assert.equal(darkShare(picture, screenBox(divide(width, height))), 0);
  }
});

test("the theatre looks the way it did when it was approved", () => {
  assert.equal(fingerprint(draw(320, 180, { open: 0, seconds: 1 })), "23e5722322f31ef8");
  assert.equal(fingerprint(draw(320, 180, { open: 1, seconds: 2, playing: true })), "5d22114346d0ff0a");
  assert.equal(fingerprint(draw(195, 422, { open: 0.5 }, 0.3)), "e54eaa1c2d911b3b");
});
