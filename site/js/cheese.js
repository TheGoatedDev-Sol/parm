// Draws a parmesan wheel that darkens from month 12 to month 24.
//
// A size is { radiusX, radiusY, height }: the top face's radiuses and how tall the side is.
// Wheels are placed by the middle of their top face.

import { FIRST_MONTH, LAST_MONTH } from "./rules.js";
import { clamp, createPicture, dot, ellipse, line, mix, rect, rgb, seeded, stamp, threshold } from "./pixels.js";

const YOUNG = { top: rgb("#fbe6a4"), side: rgb("#edc566"), dark: rgb("#b98334"), mark: rgb("#c99643") };
const AGED = { top: rgb("#f3ae3d"), side: rgb("#d98520"), dark: rgb("#8a4810"), mark: rgb("#9c5614") };
const SHINE = rgb("#f6f2ff");
const CRACK = rgb("#3b1a06");

// How far each hammer spot is from the middle, from -1 at the left edge to 1 at the right.
const SPOT_PLACE = { left: -0.66, middle: 0, right: 0.66 };

const finished = new Map();

export function cheeseColors(month) {
  const age = clamp((month - FIRST_MONTH) / (LAST_MONTH - FIRST_MONTH));
  return Object.fromEntries(Object.keys(YOUNG).map((part) => [part, mix(YOUNG[part], AGED[part], age)]));
}

// How far the front edge of the wheel drops below the middle of the top face, `across` from -1 to 1.
const rimDrop = (radiusY, across) => radiusY * Math.sqrt(1 - across * across);

function paintSide(picture, { radiusX, radiusY, height }, colors) {
  for (let x = -radiusX; x <= radiusX; x++) {
    const across = x / (radiusX + 0.5);
    const rim = radiusY + rimDrop(radiusY, across);
    const shiny = across > -0.42 && across < -0.2;
    for (let y = Math.floor(rim); y < rim + height; y++) {
      const shade = Math.abs(across + 0.3) * 1.05 + (0.12 * (y - rim)) / height;
      const step = Math.floor(shade * 4 + threshold(x, y) * 0.9) / 4;
      const color = mix(colors.side, colors.dark, step * 0.8);
      dot(picture, radiusX + x, y, shiny ? mix(color, SHINE, 0.22) : color);
    }
  }
}

// The rows of dots real wheels have pressed into their side, following the curve.
function paintMarks(picture, { radiusX, radiusY, height }, colors) {
  const width = radiusX > 40 ? 2 : 1;
  for (let row = 3; row < height - 2; row += 4) {
    for (let i = -13; i <= 13; i++) {
      if ([0, 3].includes((i * 5 + row * 3 + 70) % 7)) continue;
      const across = Math.sin((i / 13.5) * (Math.PI / 2));
      const left = Math.floor(radiusX + radiusX * across);
      rect(picture, left, Math.floor(radiusY + rimDrop(radiusY, across) + row), width, 1, colors.mark);
    }
  }
}

function paintTop(picture, { radiusX, radiusY }, colors) {
  const oval = (x, y, color) => ellipse(picture, radiusX, radiusY, x, y, color);
  const ringX = Math.floor(radiusX * 0.8);
  const ringY = Math.floor(radiusY * 0.78);
  oval(radiusX, radiusY, mix(colors.top, SHINE, 0.55));
  oval(radiusX - 1, radiusY - 1, colors.top);
  oval(ringX, ringY, mix(colors.top, colors.side, 0.7));
  oval(ringX - 1, ringY - 1, colors.top);
  const next = seeded(3);
  for (let i = 0; i < Math.floor(radiusX / 2); i++) {
    const angle = next() * Math.PI * 2;
    const reach = next() * 0.7;
    dot(picture, radiusX + radiusX * reach * Math.cos(angle), radiusY + radiusY * reach * Math.sin(angle), colors.side);
  }
}

export function wheelPicture(size, month) {
  const key = [size.radiusX, size.radiusY, size.height, month].join();
  if (!finished.has(key)) {
    const picture = createPicture(size.radiusX * 2 + 1, size.radiusY * 2 + size.height);
    const colors = cheeseColors(month);
    paintSide(picture, size, colors);
    paintMarks(picture, size, colors);
    paintTop(picture, size, colors);
    finished.set(key, picture);
  }
  return finished.get(key);
}

export function drawWheel(picture, x, y, size, month) {
  stamp(picture, wheelPicture(size, month), Math.round(x) - size.radiusX, Math.round(y) - size.radiusY);
}

// A jagged split running over the top edge and down the side, at the spot the hammer found it.
export function drawCrack(picture, x, y, size, spot) {
  const across = SPOT_PLACE[spot];
  const left = Math.round(x) + size.radiusX * across;
  const top = Math.round(y) + rimDrop(size.radiusY, across);
  const at = (shift, down) => [left + (shift * size.radiusX) / 46, top + size.height * down];
  const thickness = size.radiusX > 30 ? 2 : 1;
  const zigzag = [at(-1, 0), at(-3, 0.2), at(2, 0.38), at(-2, 0.56), at(3, 0.76), at(0, 0.92)];
  zigzag.slice(1).forEach((point, i) => line(picture, ...zigzag[i], ...point, CRACK, thickness));
  line(picture, ...at(2, 0.38), ...at(8, 0.46), CRACK);
  line(picture, ...at(-1, 0), left - across * size.radiusX * 0.25, top - size.radiusY * 0.5, CRACK);
}
