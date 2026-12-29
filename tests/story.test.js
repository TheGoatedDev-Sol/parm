import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { canWrite, textWidth } from "../site/js/letters.js";
import { createPicture, rgb } from "../site/js/pixels.js";
import { divide, walkControls } from "../site/js/screen.js";
import { STEPS, STILL_MOMENTS, drawStory, storyControls, storyLayout, storyLines } from "../site/js/story.js";
import { SIZES, checkControls } from "./screens.js";

const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

function draw(width, height, step, seconds, away) {
  const picture = createPicture(width, height);
  picture.pixels.fill(rgb("#32205f"));
  drawStory(picture, { step, seconds }, divide(width, height), null, away);
  return picture;
}

test("the step buttons fit at every size, and mark the current step", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const controls = storyControls({ step: 2 }, view);
    const box = storyLayout(view);
    checkControls([...controls, ...walkControls(view, 2)], view);
    assert.deepEqual(controls.map(({ current }) => current), [false, false, true, false, false]);
    assert.ok(box.width >= 150 && box.height >= 70, `the picture is only ${box.width}x${box.height}`);
    assert.ok(box.y + box.height < box.counter && box.x > 6 && box.y > view.bar + 6);
  }
});

test("the words of every step fit above the buttons, without touching", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const buttonsStart = storyControls({ step: 0 }, view)[0].y;
    STEPS.forEach((_, step) => {
      const lines = storyLines({ step }, view);
      lines.forEach(({ text, y, title }, i) => {
        const size = title && view.tall ? 2 : 1;
        assert.ok(canWrite(text));
        assert.ok(textWidth(text, size) + 2 <= width, `"${text}" is too wide at ${width}`);
        const next = lines[i + 1]?.y ?? buttonsStart;
        assert.ok(y + 9 * size <= next, `"${text}" touches what is under it at ${width}x${height}`);
      });
    });
  }
});

test("no words get lost when they are broken into lines", () => {
  STEPS.forEach(({ title, words }, step) => {
    for (const [width, height] of [[183, 360], [320, 180]]) {
      const lines = storyLines({ step }, divide(width, height)).map(({ text }) => text);
      assert.equal(lines.join(" "), `${title} ${words.join(" ")}`);
    }
  });
});

test("every picture moves, and each is different", () => {
  const seen = new Set(STEPS.map((_, step) => fingerprint(draw(320, 180, step, STILL_MOMENTS[step]))));
  assert.equal(seen.size, STEPS.length);
  STEPS.forEach((_, step) => {
    assert.notEqual(fingerprint(draw(320, 180, step, 0.1)), fingerprint(draw(320, 180, step, STILL_MOMENTS[step])), `step ${step}`);
  });
});

test("a picture doesn't depend on what was drawn before it", () => {
  const first = draw(320, 180, 2, 1).pixels;
  draw(195, 422, 3, 2);
  draw(320, 180, 0, 5);
  assert.deepEqual(draw(320, 180, 2, 1).pixels, first);
});

test("the story is gone completely once it is away", () => {
  for (const [width, height] of SIZES) {
    const picture = draw(width, height, 0, 1, 1);
    assert.ok(picture.pixels.slice(width * (height - 5)).every((color) => color !== rgb("#f7c548")));
  }
});

test("the story looks the way it did when it was approved", () => {
  const prints = [[320, 180], [195, 422]].map(([width, height]) => {
    const all = createHash("sha256");
    STEPS.forEach((_, step) => all.update(new Uint8Array(draw(width, height, step, STILL_MOMENTS[step]).pixels.buffer)));
    return all.digest("hex").slice(0, 16);
  });
  assert.equal(prints[0], "e70ec7003b2c9642");
  assert.equal(prints[1], "1a70b34468e468c1");
});
