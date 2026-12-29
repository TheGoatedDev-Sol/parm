// Draws a parmesan wheel that darkens from month 12 to month 24, with PARM pressed into its side in
// dots, the way real wheels carry their name.
//
// A size is { radiusX, radiusY, height }: the top face's radiuses and how tall the side is.
// Wheels are placed by the middle of their top face.

import { eachInk, textWidth } from "./letters.js";
import { ramp, shade, speckle } from "./paint.js";
import { FIRST_MONTH, LAST_MONTH } from "./rules.js";
import { clamp, createPicture, line, mix, rgb, stamp } from "./pixels.js";

const YOUNG = { top: rgb("#fbe6a4"), side: rgb("#edc566"), dark: rgb("#b98334"), mark: rgb("#c99643") };
const AGED = { top: rgb("#f3ae3d"), side: rgb("#d98520"), dark: rgb("#8a4810"), mark: rgb("#9c5614") };
const YOUNG_SHADES = ramp("#5b3416", "#8f5a20", "#bd812c", "#dda63f", "#f0c35c", "#fadc85", "#fff0b4");
const AGED_SHADES = ramp("#3b1a12", "#67300f", "#944c10", "#bf6d16", "#de9127", "#f2b548", "#fdd988");
const CRACK = rgb("#2a1106");
const CRACK_EDGE = rgb("#fff0b4");

// How far each hammer spot is from the middle, from -1 at the left edge to 1 at the right.
export const SPOT_PLACE = Object.freeze({ left: -0.62, middle: 0, right: 0.62 });

const ageAt = (month) => clamp((month - FIRST_MONTH) / (LAST_MONTH - FIRST_MONTH));

/** The four plain colors of cheese, for small or flat drawings. */
export function cheeseColors(month) {
  return Object.fromEntries(Object.keys(YOUNG).map((part) => [part, mix(YOUNG[part], AGED[part], ageAt(month))]));
}

/** The shades of cheese from dark to light. */
export const cheeseShades = (month) => YOUNG_SHADES.map((color, i) => mix(color, AGED_SHADES[i], ageAt(month)));

// The dots around the side: which rows of each column are pressed in.
const NAME = "PARM ";
const NAME_COLUMNS = textWidth("PARM") + 5;
const NAME_ROWS = 7;
const SMALLEST_NAMED = 40;
const pressed = new Set();
eachInk(NAME, (column, row) => pressed.add(row * NAME_COLUMNS + column));

function isPressed(around, down, { radiusX, height }) {
  if (radiusX < SMALLEST_NAMED) return false;
  const cell = height / 11.5;
  const column = (around * radiusX) / (cell * 0.82) + NAME_COLUMNS * 8 + textWidth("PARM") / 2;
  const row = down / cell - 1.8;
  if (row < 0 || row >= NAME_ROWS || column % 1 >= 0.72 || row % 1 >= 0.72) return false;
  return pressed.has(Math.floor(row) * NAME_COLUMNS + (Math.floor(column) % NAME_COLUMNS));
}

function topLight(across, down, x, y) {
  const reach = Math.hypot(across, down);
  let light = 0.74 - down * 0.1 - across * 0.06;
  light += 0.16 * Math.exp(-((across + 0.25) ** 2 + (down + 0.35) ** 2) * 3.2);
  if (reach > 0.955) light += down > -0.2 ? 0.24 : 0.12;
  else if (reach > 0.9) light -= 0.05;
  if (Math.abs(reach - 0.72) < 0.018) light -= 0.13;
  if (reach < 0.86 && speckle(x, y) > 0.985) light -= 0.25;
  return light;
}

function sideLight(across, down, size) {
  const around = Math.asin(across);
  const share = down / size.height;
  let light = 0.16 + 0.6 * Math.max(0, Math.cos(around + 0.55)) ** 1.3;
  light += 0.16 * Math.max(0, Math.cos((around + 0.62) * 2.6)) ** 8;
  light += 0.16 * clamp((across - 0.86) / 0.14) - share * share * 0.2;
  if (share < 0.05) light += 0.22;
  if (share > 0.93) light -= 0.16;
  return isPressed(around, down, size) ? light - 0.3 : light;
}

const finished = new Map();
const MOST_FINISHED = 60;

export function wheelPicture(size, month) {
  const { radiusX, radiusY, height } = size;
  const key = [radiusX, radiusY, height, month].join();
  if (!finished.has(key)) {
    if (finished.size >= MOST_FINISHED) finished.clear();
    const picture = createPicture(radiusX * 2 + 1, radiusY * 2 + height + 1);
    const shades = cheeseShades(month);
    for (let y = 0; y < picture.height; y++) {
      for (let x = 0; x < picture.width; x++) {
        const across = (x - radiusX) / (radiusX + 0.5);
        const down = (y - radiusY) / (radiusY + 0.5);
        const below = y - radiusY - (radiusY + 0.5) * Math.sqrt(1 - across * across);
        let light = null;
        if (across * across + down * down <= 1) light = topLight(across, down, x, y);
        else if (y > radiusY && below < height) light = sideLight(across, below, size);
        if (light !== null) picture.pixels[y * picture.width + x] = shade(shades, light, x, y);
      }
    }
    finished.set(key, picture);
  }
  return finished.get(key);
}

export function drawWheel(picture, x, y, size, month) {
  stamp(picture, wheelPicture(size, month), Math.round(x) - size.radiusX, Math.round(y) - size.radiusY);
}

/** Where the hammer lands for a spot: on the side of the wheel, a third of the way down. */
export function spotPlace(x, y, size, spot) {
  const across = SPOT_PLACE[spot];
  const rim = size.radiusY * Math.sqrt(1 - across * across);
  return { x: Math.round(x + size.radiusX * across), y: Math.round(y + rim + size.height / 3) };
}

/** A jagged split running over the top edge and down the side, at the spot the hammer found it. */
export function drawCrack(picture, x, y, size, spot) {
  const across = SPOT_PLACE[spot];
  const left = Math.round(x) + size.radiusX * across;
  const top = Math.round(y) + size.radiusY * Math.sqrt(1 - across * across);
  const at = (shift, down) => [left + (shift * size.radiusX) / 46, top + size.height * down];
  const thickness = size.radiusX > 30 ? 2 : 1;
  const zigzag = [at(-1, 0), at(-4, 0.2), at(3, 0.38), at(-3, 0.56), at(4, 0.76), at(0, 0.94)];
  const branches = [
    [at(3, 0.38), at(11, 0.5)],
    [at(-3, 0.56), at(-9, 0.7)],
    [at(-1, 0), [left - across * size.radiusX * 0.25, top - size.radiusY * 0.6]],
  ];
  const lines = [...zigzag.slice(1).map((point, i) => [zigzag[i], point]), ...branches];
  for (const [from, to] of lines) line(picture, from[0] + thickness, from[1], to[0] + thickness, to[1], CRACK_EDGE);
  for (const [from, to] of lines) line(picture, ...from, ...to, CRACK, thickness);
}
