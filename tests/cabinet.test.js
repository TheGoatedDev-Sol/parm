import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { WHEELS } from "../site/js/batch.js";
import { cabinetControls, cabinetLayout, cabinetLines, cabinetWords, drawCabinet } from "../site/js/cabinet.js";
import { canWrite, textWidth } from "../site/js/letters.js";
import { createPicture, rgb } from "../site/js/pixels.js";
import { divide, walkControls } from "../site/js/screen.js";
import { SIZES, checkControls } from "./screens.js";

const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

function draw(width, height, id, hovered = null, away = 0) {
  const picture = createPicture(width, height);
  picture.pixels.fill(rgb("#32205f"));
  drawCabinet(picture, { id }, divide(width, height), hovered, away);
  return picture;
}

test("all 103 wheels have a place of their own at every size, clear of everything else", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const cells = cabinetControls({ id: 5 }, view);
    assert.equal(cells.length, WHEELS.length);
    checkControls([...cells, ...walkControls(view, 3)], view);
    const { counter } = cabinetLayout(view);
    assert.ok(cells.every(({ y, height: tall }) => y + tall + 5 <= counter), `${width}x${height}`);
    assert.ok(cells[0].x >= 6 && cells[0].y > view.bar + 5);
  }
});

test("the card shows what is on record for each wheel, and cracked ones have no tokens", () => {
  assert.deepEqual(cabinetWords({ id: 37 }), [
    "Wheel 37", "Passed the hammer test", "40.8 kg, 40 tokens", "Aisle 2, shelf 1, place 1", "Ready in December 2027",
  ]);
  assert.deepEqual(cabinetWords({ id: 14 }), ["Wheel 14", "Cracked. Not sold.", "41.7 kg, 0 tokens", "Taken out of storage"]);
});

test("every card fits at every size, and always says the batch is made up", () => {
  const cards = [1, 14, 37, 58, 91, 103];
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const { counter } = cabinetLayout(view);
    for (const id of cards) {
      const lines = cabinetLines({ id }, view);
      assert.ok(lines.some(({ text }) => text.includes("made-up")));
      const boxes = lines.map(({ text, x, y, align, size = 1 }) => {
        assert.ok(canWrite(text));
        const wide = textWidth(text, size);
        const left = align === "left" ? x : x - wide / 2;
        assert.ok(left >= 1 && left + wide < width, `"${text}" is cut off at ${width}x${height}`);
        assert.ok(y > counter + 5 && y + 9 <= height);
        return { x: left, y, width: wide, height: 8 * size };
      });
      boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1)) {
          const apart = a.x + a.width < b.x || b.x + b.width < a.x || a.y + a.height < b.y || b.y + b.height < a.y;
          assert.ok(apart, `"${lines[i].text}" touches another line at ${width}x${height}`);
        }
      });
    }
  }
});

test("exactly one wheel is picked up, and labels tell which ones are cracked", () => {
  const cells = cabinetControls({ id: 58 }, divide(320, 180));
  assert.deepEqual(cells.filter(({ current }) => current).map(({ id }) => id), ["shelf-58"]);
  const cracked = cells.filter(({ label }) => label.endsWith("cracked")).map(({ label }) => label);
  assert.deepEqual(cracked, ["Wheel 14, cracked", "Wheel 58, cracked", "Wheel 91, cracked"]);
});

test("picking up another wheel changes the picture, and pointing at one lifts it", () => {
  const prints = [draw(320, 180, 5), draw(320, 180, 6), draw(320, 180, 5, "shelf-80")].map(fingerprint);
  assert.equal(new Set(prints).size, 3);
  assert.equal(fingerprint(draw(320, 180, 5, "shelf-5")), prints[0]);
});

test("the cabinet is painted again when the screen changes size", () => {
  const wide = fingerprint(draw(320, 180, 5));
  draw(195, 422, 5);
  draw(320, 200, 5);
  assert.equal(fingerprint(draw(320, 180, 5)), wide);
});

test("the cabinet is gone completely once it is away", () => {
  for (const [width, height] of SIZES) {
    const plain = draw(width, height, 5, null, 1).pixels.every((color) => color === rgb("#32205f"));
    assert.ok(plain, `${width}x${height}`);
  }
});

test("the cabinet looks the way it did when it was approved", () => {
  assert.equal(fingerprint(draw(320, 180, 37, "shelf-60")), "efbb255ccf665d98");
  assert.equal(fingerprint(draw(195, 422, 58)), "80be9e6ceab98f78");
});
