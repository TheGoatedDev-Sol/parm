import assert from "node:assert/strict";
import { test } from "node:test";
import { createStage, fitPixels } from "../site/js/stage.js";

const SCREENS = [
  [1440, 900, 1], [1280, 720, 1], [1366, 650, 1], [1920, 1080, 1], [2560, 1440, 1], [1536, 730, 1.25], [1280, 640, 1.5],
  [1440, 789, 2], [390, 844, 3], [360, 740, 3], [320, 568, 2], [412, 915, 2.625], [844, 390, 3], [768, 1024, 2], [800, 800, 1],
];

test("every art pixel covers a whole number of screen pixels", () => {
  for (const [width, height, ratio] of SCREENS) {
    const scale = fitPixels(width, height, ratio).pixelSize * ratio;
    assert.ok(Math.abs(scale - Math.round(scale)) < 1e-9, `${width}x${height}@${ratio}`);
    assert.ok(scale >= 1);
  }
});

test("the picture fills the screen, with less than one art pixel to spare", () => {
  for (const [width, height, ratio] of SCREENS) {
    const fit = fitPixels(width, height, ratio);
    for (const [size, box] of [[fit.width, width], [fit.height, height]]) {
      const spare = size * fit.pixelSize - box;
      assert.ok(spare > -1e-6 && spare < fit.pixelSize, `${width}x${height}@${ratio} leaves ${spare}`);
    }
  }
});

test("there is always room for the scene", () => {
  for (const [width, height, ratio] of SCREENS) {
    const fit = fitPixels(width, height, ratio);
    assert.ok(fit.width >= (width > height ? 320 : 180), `${width}x${height}@${ratio} is ${fit.width} wide`);
    assert.ok(fit.height >= 180);
  }
});

test("known screens get the expected picture", () => {
  assert.deepEqual(fitPixels(1280, 720, 1), { width: 320, height: 180, pixelSize: 4 });
  assert.deepEqual(fitPixels(390, 844, 3), { width: 195, height: 422, pixelSize: 2 });
});

test("a tiny or empty box doesn't break it", () => {
  assert.deepEqual(fitPixels(0, 0, 1), { width: 1, height: 1, pixelSize: 1 });
  assert.deepEqual(fitPixels(100, 50, 1), { width: 100, height: 50, pixelSize: 1 });
});

// Just enough of a browser to run the stage.
function fakeStage(context) {
  const box = { clientWidth: 1280, clientHeight: 720, style: { setProperty: (name, value) => (box.style[name] = value) } };
  const canvas = { style: {}, getContext: () => context };
  globalThis.window = { devicePixelRatio: 1 };
  return { box, canvas, stage: createStage(box, canvas) };
}

test("the canvas follows its box, and only starts over when the size changes", () => {
  const shown = [];
  const { box, canvas, stage } = fakeStage({
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: (...args) => shown.push(args),
  });
  assert.equal(stage.fit(), true);
  assert.equal(stage.fit(), false);
  assert.deepEqual([canvas.width, canvas.height, canvas.style.width, canvas.style.height], [320, 180, "1280px", "720px"]);
  assert.equal(box.style["--pixel"], "4px");
  assert.equal(stage.pixelSize, 4);

  stage.picture.pixels[321] = 0xff0000ff;
  stage.show();
  const [image, x, y] = shown[0];
  assert.deepEqual([image.width, image.height, x, y], [320, 180, 0, 0]);
  assert.deepEqual([...image.data.slice(321 * 4, 322 * 4)], [255, 0, 0, 255]);

  box.clientWidth = 640;
  assert.equal(stage.fit(), true);
  assert.equal(canvas.width, stage.picture.width);
  window.devicePixelRatio = 2;
  assert.equal(stage.fit(), true, "moving to a sharper screen should start over too");
});

test("without a canvas the page is left as it is", () => {
  assert.equal(fakeStage(null).stage, null);
});
