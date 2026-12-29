// How it works, told in five small moving pictures in a wooden frame.

import { cheeseShades, drawWheel, spotPlace } from "./cheese.js";
import { drawCoin, drawSmallToken, drawWedges } from "./goods.js";
import { drawInspector, drawRaisedArm, drawTappingArm } from "./inspector.js";
import { drawText, wrapText } from "./letters.js";
import {
  GOLD, INK, LAMPLIGHT, PAPER, PAPER_SHADE, WHITE, WOOD, castShadow, dim, drawBoards, drawCounter, drawFrame, fill, ramp, shade,
} from "./paint.js";
import { clamp, createPicture, glow, line, mix, polygon, rect, rgb, stamp } from "./pixels.js";
import { FIRST_MONTH, LAST_MONTH, WHEEL_KG } from "./rules.js";
import { createNight } from "./scenery.js";
import { drawButton, say } from "./screen.js";

const SNOW_DEPTH = 26;
const CELLAR = ramp("#0e0820", "#1b0f3c", "#2d1a5a", "#452a78", "#6a4694");
const BARN_RED = ramp("#3b1016", "#6b1c22", "#96302c", "#b8463a");
const SNOW_SHADE = rgb("#c3b5ec");
const WINDOW = rgb("#ffdf7a");
const RED = rgb("#d8435c");

export const STEPS = Object.freeze([
  { title: "1. Tap", words: ["At 12 months, an inspector taps each", "wheel and listens for cracks."] },
  { title: "2. Split", words: ["A wheel that passes weighs about 40 kg.", "It becomes 40 tokens, 1 kg each."] },
  { title: "3. Sell", words: ["People buy the tokens, and the dairy", "gets paid sooner."] },
  { title: "4. Age", words: ["The cheese stays in storage until month 24.", "Tokens can be sold on while it ages."] },
  { title: "5. Finish", words: ["At 24 months, claim your cheese", "or take a share of the sale."] },
]);

// When each picture shows its idea best, for people who don't want things to move.
export const STILL_MOMENTS = Object.freeze([1.3, 4, 1, 4.8, 1]);

const FARMER = { coat: rgb("#3f74b8"), hat: rgb("#e0b45c"), skin: rgb("#d79a72") };
const HOLDER = { coat: rgb("#2e8b63"), hat: rgb("#e2573f"), skin: rgb("#d79a72") };
const BUYERS = [
  { coat: rgb("#c2456b"), hat: rgb("#ffffff"), skin: rgb("#8a5638") },
  { coat: rgb("#3a8f6d"), hat: rgb("#e2573f"), skin: rgb("#eab088") },
  { coat: rgb("#7a5cc0"), hat: rgb("#f7c548"), skin: rgb("#c98a62") },
];

/** A small person standing on (x, y). */
function drawPerson(picture, x, y, { coat, hat, skin }) {
  const box = (left, up, width, height, color) => rect(picture, x + left, y - up, width, height, color);
  box(-7, 17, 14, 15, INK);
  box(-6, 16, 12, 13, coat);
  box(2, 16, 4, 13, mix(coat, INK, 0.25));
  box(-5, 3, 4, 4, INK);
  box(1, 3, 4, 4, INK);
  box(-6, 28, 12, 12, INK);
  box(-5, 27, 10, 10, skin);
  box(2, 27, 3, 10, mix(skin, INK, 0.18));
  box(-3, 23, 1, 2, INK);
  box(2, 23, 1, 2, INK);
  box(-2, 19, 4, 1, mix(skin, INK, 0.5));
  box(-7, 32, 14, 6, INK);
  box(-6, 31, 12, 4, hat);
  box(-6, 28, 12, 1, mix(hat, WHITE, 0.5));
}

function drawBarn(picture, x, y) {
  rect(picture, x - 25, y - 27, 50, 28, INK);
  fill(picture, x - 24, y - 26, 48, 26, (column, row) =>
    shade(BARN_RED, 0.6 - (column % 6 === 0 ? 0.35 : 0) - row * 0.008, x + column, y + row),
  );
  polygon(picture, [[x - 30, y - 26], [x - 18, y - 43], [x + 18, y - 43], [x + 30, y - 26]], INK);
  polygon(picture, [[x - 28, y - 27], [x - 17, y - 42], [x + 17, y - 42], [x + 28, y - 27]], WHITE);
  rect(picture, x - 27, y - 28, 55, 2, SNOW_SHADE);
  rect(picture, x - 8, y - 17, 16, 17, INK);
  rect(picture, x - 7, y - 16, 14, 16, WOOD[2]);
  line(picture, x - 7, y - 16, x + 6, y - 1, WOOD[5]);
  line(picture, x + 6, y - 16, x - 7, y - 1, WOOD[5]);
  for (const left of [x - 20, x + 13]) {
    rect(picture, left, y - 19, 8, 8, INK);
    rect(picture, left + 1, y - 18, 6, 6, WINDOW);
    rect(picture, left + 4, y - 18, 1, 6, INK);
  }
}

// A cellar with shelves of cheese at the back and a table in front.
function drawCellar(picture) {
  const { width, height } = picture;
  const shades = cheeseShades(18);
  fill(picture, 0, 0, width, height, (x, y) =>
    shade(CELLAR, 0.75 - Math.hypot(x / width - 0.55, y / height - 0.35) * 1.05, x, y),
  );
  [6, 24, 42].forEach((top, shelf) => {
    for (let left = -6 + (shelf % 2) * 9; left < width; left += 21) {
      fill(picture, left, top, 18, 12, (x, y) => {
        if ((x < 1 || x > 16) && (y < 1 || y > 10)) return null;
        const away = Math.abs((left + x) / width - 0.55) * 0.6;
        return mix(shade(shades, 0.62 - y * 0.03 - away + (y < 1 ? 0.25 : 0), left + x, top + y), INK, 0.3);
      });
    }
    rect(picture, 0, top + 12, width, 3, WOOD[2]);
    rect(picture, 0, top + 12, width, 1, WOOD[4]);
  });
  glow(picture, width / 2 + 10, height * 0.4, width * 0.5, height * 0.6, LAMPLIGHT, 0.35);
  drawTable(picture, width);
}

function drawTable(picture, width) {
  drawBoards(picture, 0, picture.height - 14, width, 14, 0.6);
  rect(picture, 0, picture.height - 14, width, 1, WOOD[6]);
}

function paintTap(picture, seconds) {
  const { width, height } = picture;
  const middle = width >> 1;
  const size = { radiusX: 34, radiusY: 9, height: 27 };
  const [wheelX, wheelY] = [middle + 26, height - 40];
  const hitting = seconds % 1.6 > 1.05;
  drawCellar(picture);
  drawInspector(picture, middle - 66, height - 3);
  drawTable(picture, middle);
  castShadow(picture, middle + 28, height - 8, 42, 7);
  drawWheel(picture, wheelX, wheelY, size, FIRST_MONTH);
  if (!hitting) return drawRaisedArm(picture, middle - 66, height - 3);
  const { x, y } = spotPlace(wheelX, wheelY, size, "left");
  drawTappingArm(picture, middle - 66, height - 3, x, y);
  drawText(picture, wheelX, height - 68, "TOK!", GOLD, { size: 2, outline: INK });
}

function paintSplit(picture, seconds) {
  const { width, height } = picture;
  const gap = Math.min(15, (width - 14) / 10);
  drawCellar(picture);
  const shown = Math.min(WHEEL_KG, Math.floor((seconds % 5) * 18));
  for (let i = 0; i < shown; i++) {
    const [column, row] = [i % 10, Math.floor(i / 10)];
    const y = height / 2 - 4 + (row - 1.5) * 15 + Math.sin(seconds * 2 + column);
    drawSmallToken(picture, (width >> 1) + (column - 4.5) * gap, y);
  }
}

function paintSell(picture, seconds) {
  const { width, height } = picture;
  const ground = height - 12;
  drawBarn(picture, 36, ground);
  drawPerson(picture, 72, ground + 3, FARMER);
  BUYERS.forEach((buyer, i) => {
    const hop = Math.sin(seconds * 4 + i * 2) > 0.5 ? 1 : 0;
    drawPerson(picture, width - 22 - i * 21, ground + 4 - hop, buyer);
  });
  for (let i = 0; i < 3; i++) {
    const along = (seconds / 2.4 + i / 3) % 1;
    const arc = Math.sin(along * Math.PI);
    drawCoin(picture, width - 40 - (width - 116) * along, ground - 34 - arc * 16);
    drawSmallToken(picture, 78 + (width - 116) * along, ground - 22 - arc * 10, 4);
  }
}

function drawCalendar(picture, x, y, month) {
  rect(picture, x - 22, y - 9, 44, 43, INK);
  rect(picture, x - 21, y - 8, 42, 41, PAPER);
  rect(picture, x - 21, y - 8, 42, 11, RED);
  rect(picture, x - 21, y + 31, 42, 2, PAPER_SHADE);
  drawText(picture, x, y - 6, "Month", WHITE);
  drawText(picture, x, y + 9, `${month}`, INK, { size: 2 });
  for (const ring of [x - 13, x + 11]) {
    rect(picture, ring, y - 12, 3, 6, INK);
    rect(picture, ring + 1, y - 11, 1, 4, WHITE);
  }
}

function paintAge(picture, seconds) {
  const { width, height } = picture;
  const middle = width >> 1;
  const month = FIRST_MONTH + Math.floor(clamp((seconds % 6) * 2.6, 0, LAST_MONTH - FIRST_MONTH));
  drawCellar(picture);
  castShadow(picture, middle - 22, height - 8, 48, 7);
  drawWheel(picture, middle - 24, height - 45, { radiusX: 40, radiusY: 10, height: 32 }, month);
  drawCalendar(picture, middle + 46, Math.round(height * 0.28), month);
}

function paintFinish(picture, seconds) {
  const { width, height } = picture;
  const middle = width >> 1;
  const ground = height - 9;
  drawPerson(picture, middle + 5, ground - (Math.sin(seconds * 5) > 0.3 ? 2 : 0), HOLDER);
  drawWedges(picture, middle - 44, ground - 1, 0.66);
  for (let i = 0; i < 12; i++) {
    const row = Math.floor(i / 5);
    drawCoin(picture, middle + 34 + (i % 5) * 7 + row * 3, ground - 2 - row * 5);
  }
  const label = (x, y, text, color) => drawText(picture, x, y, text, color, { outline: INK });
  label(middle - 44, ground - 46, "Cheese", WHITE);
  label(middle + 49, ground - 28, "or cash", WHITE);
  label(middle, 10, `Month ${LAST_MONTH}`, GOLD);
}

const PAINT = [paintTap, paintSplit, paintSell, paintAge, paintFinish];
const OUTDOORS = [2, 4];

let canvas = null;
let night = null;

function paintStep(width, height, step, seconds) {
  if (canvas?.width !== width || canvas.height !== height) {
    canvas = createPicture(width, height);
    night = createNight(width, height, SNOW_DEPTH);
  }
  if (OUTDOORS.includes(step)) {
    night.drawSky(canvas, seconds);
    night.drawLand(canvas, seconds);
    night.drawSnow(canvas, seconds);
  }
  PAINT[step](canvas, seconds);
  return canvas;
}

/** Where the framed picture and the counter under it go. */
export function storyLayout({ width, height, tall, bar }) {
  const counter = height - (tall ? 122 : 60);
  const room = counter - bar - 24;
  const wide = tall ? width - 24 : Math.min(width - 70, 230);
  const high = Math.min(room, tall ? 150 : 140);
  return { counter, x: (width - wide) >> 1, y: bar + 13 + Math.round((room - high) / 2), width: wide, height: high };
}

/** The words for one step as lines: { text, y, title }. */
export function storyLines({ step }, view) {
  const { counter } = storyLayout(view);
  const { title, words } = STEPS[step];
  const lines = view.tall ? wrapText(words.join(" "), view.width - 16) : words;
  const first = counter + (view.tall ? 36 : 20);
  return [
    { text: title, y: counter + (view.tall ? 14 : 9), title: true },
    ...lines.map((text, i) => ({ text, y: first + i * 11 })),
  ];
}

export function storyControls({ step }, view) {
  const { tall, middle, height } = view;
  const [width, gap] = tall ? [28, 34] : [22, 26];
  return STEPS.map(({ title }, i) => ({
    id: `step-${i}`,
    label: `Step ${title}`,
    short: `${i + 1}`,
    current: i === step,
    x: middle + (i - 2) * gap - (width >> 1),
    y: height - (tall ? 27 : 17),
    width,
    height: tall ? 22 : 13,
  }));
}

/** `state` is { step, seconds }. `away` runs from 0, in place, to 1, out of sight. */
export function drawStory(picture, state, view, hovered = null, away = 0) {
  const box = storyLayout(view);
  const y = box.y - Math.round(away * (box.y + box.height + 40));
  const drop = Math.round(away * 140);
  dim(picture, 0.42 * (1 - away));
  glow(picture, view.middle, y + box.height / 2, box.width * 0.75, box.height * 0.9, LAMPLIGHT, 0.25);
  if (y + box.height > 0) {
    drawFrame(picture, box.x, y, box.width, box.height, view.bar);
    stamp(picture, paintStep(box.width, box.height, state.step, state.seconds), box.x, y);
  }
  drawCounter(picture, box.counter + drop);
  for (const { text, y: at, title } of storyLines(state, view)) {
    say(picture, view.middle, at + drop, text, title ? GOLD : WHITE, { size: title && view.tall ? 2 : 1 });
  }
  for (const control of storyControls(state, view)) {
    drawButton(picture, { ...control, y: control.y + drop, disabled: !control.current && hovered !== control.id }, hovered);
  }
}
