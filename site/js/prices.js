// The price board: two real prices from the same week, drawn in chalk.
//
// Both bars are measured from zero, so the gap between them looks exactly as big as it is.

import { drawWheel } from "./cheese.js";
import { drawText, textWidth } from "./letters.js";
import { GOLD, INK, LAMPLIGHT, LILAC, WHITE, dim, drawCounter, drawFrame, fill, ramp, shade, speckle } from "./paint.js";
import { clamp, ease, glow, mix, rgb } from "./pixels.js";
import { FIRST_MONTH, LAST_MONTH, centsPerKg, formatEuros } from "./rules.js";
import { drawButton, say } from "./screen.js";

const SLATE = ramp("#0c1524", "#12202f", "#1a2e3c", "#24404a");
const CHALK = rgb("#e9f0e6");
const BARS = [
  { month: FIRST_MONTH, color: rgb("#f0c35c") },
  { month: LAST_MONTH, color: rgb("#e08a2c") },
];
const SECOND_BAR_WAITS = 0.35;
const LINE_HEIGHT = 11;

export const SOURCES = "https://github.com/TheGoatedDev-Sol/parm/blob/main/docs/SOURCES.md";

export const TITLE = { wide: "Milan, week of 30 Nov 2026, per kg, no VAT", tall: "Milan wholesale, per kg" };
const WORDS = {
  wide: ["Two ages, same week. Not a forecast, not advice.", "Storage, fees and drying not counted. Prices can fall."],
  tall: ["Two ages, same week.", "Not a forecast, not advice.", "Week of 30 Nov 2026, no VAT.", "Costs and drying not counted.", "Prices can fall."],
};
const DISCLAIMER = {
  wide: ["Not affiliated with Meteora, a bank or the Consortium."],
  tall: ["Not affiliated with Meteora,", "a bank or the Consortium."],
};
const shapeOf = ({ tall }) => (tall ? "tall" : "wide");

export function pricesLayout({ width, height, tall, bar }) {
  const counter = height - (tall ? 146 : 62);
  const top = bar + (tall ? 38 : 13);
  const room = counter - top - 12;
  const wide = tall ? width - 24 : Math.min(width - 64, 270);
  const high = Math.min(room, tall ? 170 : 110);
  return { counter, x: (width - wide) >> 1, y: top + ((room - high) >> 1), width: wide, height: high };
}

/** Where the two bars go on the board. A full bar is the higher of the two prices. */
export function barBoxes(box, { tall }) {
  const { x, y, width, height } = box;
  const thick = tall ? 26 : Math.min(36, Math.floor((height - 32) / 2.35));
  const gap = tall ? Math.min(68, Math.floor((height - 34) / 2)) : Math.round(thick * 1.3);
  const first = tall ? y + 38 : y + 18 + Math.round((height - 22 - thick - gap) / 2);
  const full = width - (tall ? 28 : 74);
  const most = Math.max(...BARS.map(({ month }) => centsPerKg(month)));
  return BARS.map(({ month }, i) => ({
    x: x + (tall ? 14 : 58),
    y: first + i * gap,
    width: Math.round((full * centsPerKg(month)) / most),
    height: thick,
  }));
}

export function pricesControls(_, view) {
  const { tall, middle, height } = view;
  const { counter } = pricesLayout(view);
  const width = tall ? 104 : 96;
  return [{
    id: "sources",
    label: "See the sources",
    href: SOURCES,
    x: middle - (width >> 1),
    y: tall ? counter + 72 : height - 18,
    width,
    height: tall ? 22 : 13,
  }];
}

/** The words on the counter as lines: { text, y, color }. */
export function pricesLines(view) {
  const { counter } = pricesLayout(view);
  const words = WORDS[shapeOf(view)];
  const small = DISCLAIMER[shapeOf(view)];
  const smallStarts = view.tall ? view.height - 2 - small.length * LINE_HEIGHT : counter + 9 + words.length * LINE_HEIGHT;
  return [
    ...words.map((text, i) => ({ text, y: counter + 9 + i * LINE_HEIGHT, color: i < (view.tall ? 2 : 1) ? GOLD : WHITE })),
    ...small.map((text, i) => ({ text, y: smallStarts + i * LINE_HEIGHT, color: LILAC })),
  ];
}

// A bar drawn by hand: a chalk outline, filled with sideways strokes.
function drawChalkBar(picture, { x, y, height }, length, color) {
  fill(picture, x, y, length, height, (column, row) => {
    const isEdge = row < 1 || row > height - 2 || column < 1 || column > length - 2;
    if (isEdge) return speckle(x + column, y + row) > 0.13 ? CHALK : null;
    const stroke = (column + row * 2) % 9 === 0 || speckle(column, row) > 0.93;
    return stroke ? mix(color, WHITE, 0.22) : mix(color, INK, (row / height) * 0.22);
  });
}

function drawBoard(picture, box, y, view, seconds) {
  const { x, width, height } = box;
  drawFrame(picture, x, y, width, height, view.bar);
  fill(picture, x, y, width, height, (column, row) => {
    const smear = Math.sin(column * 0.05 + row * 0.11) * 0.1 + (speckle(column >> 2, row) > 0.93 ? 0.16 : 0);
    const lamp = (0.5 - Math.hypot(column / width - 0.4, row / height - 0.3)) * 0.3;
    return shade(SLATE, 0.5 + smear + lamp, x + column, y + row);
  });
  drawText(picture, view.middle, y + 7, TITLE[shapeOf(view)], CHALK);
  barBoxes({ ...box, y }, view).forEach((bar, i) => {
    const { month, color } = BARS[i];
    const length = Math.round(bar.width * ease(clamp(seconds * 1.2 - i * SECOND_BAR_WAITS)));
    const age = `${month} months old`;
    if (view.tall) {
      drawWheel(picture, bar.x + 9, bar.y - 12, { radiusX: 9, radiusY: 3, height: 5 }, month);
      drawText(picture, bar.x + 24, bar.y - 12, age, CHALK, { align: "left" });
    } else {
      drawWheel(picture, x + 28, bar.y + (bar.height >> 1) - 6, { radiusX: 17, radiusY: 5, height: 10 }, month);
    }
    drawChalkBar(picture, bar, length, color);
    const price = formatEuros(centsPerKg(month));
    if (length < textWidth(price, 2) + 14) return;
    drawText(picture, bar.x + 5, bar.y + ((bar.height - 14) >> 1), price, INK, { size: 2, align: "left" });
    if (view.tall || length < textWidth(price, 2) + textWidth(age) + 15) return;
    drawText(picture, bar.x + length - 5, bar.y + ((bar.height - 7) >> 1), age, INK, { align: "right" });
  });
}

/** `state` is { seconds }, how long you have been here. `away` runs from 0, in place, to 1, out of sight. */
export function drawPrices(picture, state, view, hovered = null, away = 0) {
  const box = pricesLayout(view);
  const y = box.y - Math.round(away * (box.y + box.height + 40));
  const drop = Math.round(away * 160);
  dim(picture, 0.4 * (1 - away));
  glow(picture, view.middle, y + box.height / 2, box.width * 0.7, box.height * 0.9, LAMPLIGHT, 0.22);
  if (y + box.height > 0) drawBoard(picture, box, y, view, state.seconds);
  drawCounter(picture, box.counter + drop);
  for (const { text, y: at, color } of pricesLines(view)) say(picture, view.middle, at + drop, text, color);
  for (const control of pricesControls(state, view)) drawButton(picture, { ...control, y: control.y + drop }, hovered);
}
