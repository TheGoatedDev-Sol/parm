import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { SNOW_ABOVE, SNOW_BESIDE, coverWithSnow, snowCap } from "../site/js/card.js";

const WIDTHS = [3, 40, 137, 184, 300];
const column = ({ width, height, pixels }, x) => Array.from({ length: height }, (_, y) => pixels[y * width + x] !== 0);

test("snow covers the card's whole top edge, with no gaps", () => {
  for (const width of WIDTHS) {
    const cap = snowCap(width);
    assert.equal(cap.width, width + SNOW_BESIDE * 2);
    for (let x = 0; x < cap.width; x++) {
      const filled = column(cap, x);
      assert.ok(filled[SNOW_ABOVE] && filled[SNOW_ABOVE + 1], `gap at ${x} of ${width}`);
      assert.doesNotMatch(filled.map(Number).join(""), /10+1/, `hole at ${x} of ${width}`);
    }
  }
});

test("snow is never cut off at the top, whichever way the bumps fall", () => {
  for (let shift = 0; shift < 300; shift++) {
    const tops = Array.from({ length: 60 }, (_, x) => column(snowCap(58, shift), x).indexOf(true));
    assert.ok(Math.min(...tops) >= 1, `shift ${shift}`);
  }
});

test("snow hangs down at both ends only", () => {
  const cap = snowCap(60);
  const lengths = Array.from({ length: cap.width }, (_, x) => column(cap, x).lastIndexOf(true));
  assert.deepEqual(lengths.slice(0, 4), [11, 11, 11, 6]);
  assert.deepEqual(lengths.slice(-4), [6, 11, 11, 11]);
  assert.equal(Math.max(...lengths), cap.height - 1);
});

test("every card gets its own snow", () => {
  assert.notDeepEqual(snowCap(100, 0).pixels, snowCap(100, 23).pixels);
});

// Just enough of a browser to put snow on a card.
globalThis.document = {
  createElement: () => {
    const canvas = { style: {}, attributes: {}, shown: [] };
    canvas.setAttribute = (name, value) => (canvas.attributes[name] = value);
    canvas.getContext = () => ({
      createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: (...args) => canvas.shown.push(args),
    });
    return canvas;
  },
};
function fakeCard(offsetWidth) {
  const card = { offsetWidth, children: [] };
  card.querySelector = (selector) => card.children.find((child) => `.${child.className}` === selector) ?? null;
  card.prepend = (child) => card.children.unshift(child);
  return card;
}

test("snow sits on the card at the size of the art, and is replaced instead of piling up", () => {
  const card = fakeCard(720);
  coverWithSnow([card], 4);
  const [canvas] = card.children;
  assert.deepEqual([canvas.width, canvas.height], [182, 12]);
  assert.deepEqual(canvas.style, { width: "728px", height: "48px", left: "-4px", top: "-20px" });
  assert.equal(canvas.attributes["aria-hidden"], "true");
  const [image, x, y] = canvas.shown[0];
  assert.deepEqual([x, y], [0, 0]);
  assert.deepEqual(new Uint32Array(image.data.buffer), snowCap(180).pixels);

  card.offsetWidth = 300;
  coverWithSnow([card], 2);
  assert.equal(card.children.length, 1);
  assert.deepEqual([canvas.width, canvas.style.width], [152, "304px"]);
});

test("cards on the same page don't share a snow shape", () => {
  const cards = [fakeCard(400), fakeCard(400)];
  coverWithSnow(cards, 4);
  const [first, second] = cards.map((card) => card.children[0]);
  assert.equal(first.width, second.width);
  assert.notDeepEqual(first.shown[0][0].data, second.shown[0][0].data);
});

// Fails if a single pixel changes. If you meant to change the art, look at it first, then update this.
test("the snow art hasn't changed by accident", () => {
  assert.equal(createHash("sha256").update(snowCap(180, 23).pixels).digest("hex").slice(0, 16), "38748f258eb38d67");
});
