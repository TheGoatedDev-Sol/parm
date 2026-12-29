import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createPicture, rgb } from "../site/js/pixels.js";
import { createNight } from "../site/js/scenery.js";

const DEPTH = 34;
const SIZES = [[320, 180], [360, 225], [455, 216], [640, 180], [195, 422], [180, 320], [240, 225]];

function paint(width, height, layers, time = 0, depth = DEPTH) {
  const picture = createPicture(width, height);
  const night = createNight(width, height, depth);
  for (const layer of layers) night[layer](picture, time);
  return { picture };
}
const differences = (a, b) => a.pixels.reduce((count, color, i) => count + (color !== b.pixels[i] ? 1 : 0), 0);

test("the night covers the whole picture at every size", () => {
  for (const [width, height] of SIZES) {
    const { picture } = paint(width, height, ["drawSky", "drawLand", "drawSnow"]);
    assert.ok(picture.pixels.every((color) => color !== 0), `${width}x${height} has holes`);
  }
});

test("the land reaches from edge to edge and leaves the sky open", () => {
  for (const [width, height] of SIZES) {
    const { picture } = paint(width, height, ["drawLand"]);
    const row = (y) => picture.pixels.slice(y * width, (y + 1) * width);
    assert.ok(row(height - DEPTH + 6).every((color) => color !== 0), `${width}x${height} has a gap in the snow`);
    assert.ok(row(20).every((color) => color === 0));
  }
});

test("words 7 pixels below the snow line always have snow behind them", () => {
  const snow = ["#ddd4f7", "#c3b5ec"].map(rgb);
  for (const depth of [30, 37, 60]) {
    const { pixels } = paint(480, 220, ["drawLand"], 0, depth).picture;
    for (let y = 220 - depth + 7; y < 220 - 5; y++) {
      const behindWords = pixels.slice(y * 480 + 90, y * 480 + 390);
      assert.ok(behindWords.every((color) => snow.includes(color)), `row ${y} with depth ${depth}`);
    }
  }
});

test("a wider screen shows more, with the same view in the middle", () => {
  const middle = (width) => {
    const { pixels } = paint(width, 180, ["drawLand"]).picture;
    return Array.from({ length: 180 }, (_, y) => pixels.slice(y * width + width / 2 - 80, y * width + width / 2 + 80).join());
  };
  assert.deepEqual(middle(480), middle(320));
});

test("the snow ends in the color of the page below it", () => {
  const night = rgb(readFileSync(new URL("../site/css/site.css", import.meta.url), "utf8").match(/--night: (#[0-9a-f]{6})/)[1]);
  for (const [width, height] of SIZES) {
    const { picture } = paint(width, height, ["drawLand"]);
    const lastRow = [...picture.pixels.slice(-width)];
    assert.ok(lastRow.filter((color) => color === night).length > width * 0.6, `${width}x${height}`);
  }
});

test("stars twinkle, tree lights blink and snow falls", () => {
  for (const layer of ["drawSky", "drawLand", "drawSnow"]) {
    const [before, after] = [0, 0.5].map((time) => paint(320, 180, [layer], time).picture);
    const changed = differences(before, after);
    assert.ok(changed > 0 && changed < 400, `${layer} changed ${changed} pixels`);
  }
});

test("the amount of snow stays the same, even after hours", () => {
  for (const time of [0, 1, 60, 36000]) {
    const flakes = paint(320, 180, ["drawSnow"], time).picture.pixels.filter(Boolean).length;
    assert.ok(flakes > 60 && flakes < 140, `${flakes} at ${time}s`);
  }
});

// Fails if a single pixel changes. If you meant to change the art, look at it first, then update this.
test("the night art hasn't changed by accident", () => {
  const prints = [[320, 180], [195, 422]].map(([width, height]) => {
    const { picture } = paint(width, height, ["drawSky", "drawLand", "drawSnow"], 20);
    return createHash("sha256").update(picture.pixels).digest("hex").slice(0, 16);
  });
  assert.deepEqual(prints, ["c75d2b4be22da872", "741cdc8a642fcc95"]);
});
