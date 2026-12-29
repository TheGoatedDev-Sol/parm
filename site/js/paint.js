// The colors and materials the vault is made of: wood, brass, chains and shadows.

import { clamp, createPicture, line, mix, rect, rgb, stamp, threshold } from "./pixels.js";

export const INK = rgb("#0d0b16");
export const WHITE = rgb("#f6f2ff");
export const GOLD = rgb("#f7c548");
export const LILAC = rgb("#cbb8ea");
export const LAMPLIGHT = rgb("#ffb43c");
export const PAPER = rgb("#fbeecb");
export const PAPER_SHADE = rgb("#e2c894");

/** A list of colors from dark to light. */
export const ramp = (...hexes) => hexes.map(rgb);

export const WOOD = ramp("#1c0f1e", "#33191f", "#4d2a22", "#6b3f29", "#8c5733", "#b07843", "#d6a05c");
export const BRASS = ramp("#4a2a16", "#8a5a1e", "#c48a2b", "#f0be4b", "#ffe79a");

/** Picks a color for a brightness from 0 to 1. In-between shades are dithered from the two nearest. */
export function shade(colors, light, x, y) {
  const step = clamp(light, 0, 0.999) * (colors.length - 1);
  return colors[Math.floor(step + threshold(x, y))];
}

/** A number from 0 to 1 for a place. It looks random, but the same place always gets the same one. */
export function speckle(x, y) {
  let hash = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/**
 * Fills a box by asking for the color of each pixel, `x` and `y` counted from its top left corner.
 * A null leaves that pixel as it was. Parts outside the picture are never asked for.
 */
export function fill(picture, left, top, width, height, color) {
  const firstX = Math.max(0, -left);
  const lastX = Math.min(width, picture.width - left);
  const lastY = Math.min(height, picture.height - top);
  for (let y = Math.max(0, -top); y < lastY; y++) {
    const row = (top + y) * picture.width + left;
    for (let x = firstX; x < lastX; x++) {
      const paint = color(x, y);
      if (paint !== null) picture.pixels[row + x] = paint;
    }
  }
}

/** Darkens the whole picture, so whatever is drawn next stands out. */
export function dim(picture, amount) {
  if (amount <= 0) return;
  const { pixels } = picture;
  for (let i = 0; i < pixels.length; i++) pixels[i] = mix(pixels[i], INK, amount);
}

/** A soft oval shadow under something heavy. */
export function castShadow(picture, centerX, centerY, radiusX, radiusY) {
  const left = Math.floor(centerX - radiusX);
  const top = Math.floor(centerY - radiusY);
  fill(picture, left, top, Math.ceil(radiusX * 2) + 1, Math.ceil(radiusY * 2) + 1, (x, y) => {
    const across = (left + x - centerX) / radiusX;
    const down = (top + y - centerY) / radiusY;
    const depth = (1 - across * across - down * down) * 1.6;
    if (depth <= threshold(left + x, top + y)) return null;
    return mix(picture.pixels[(top + y) * picture.width + left + x], INK, 0.55);
  });
}

const boards = new Map();
const MOST_BOARDS = 40;

function paintBoards(width, height, light, plank) {
  const picture = createPicture(width, height);
  fill(picture, 0, 0, width, height, (x, y) => {
    const row = plank ? Math.floor(y / plank) : 0;
    const down = plank ? y % plank : y;
    if (plank && down === 0) return shade(WOOD, 0.03, x, y);
    const wave = Math.sin(x * 0.045 + row * 9 + Math.sin(x * 0.013) * 3) * 2.2;
    const lines = Math.sin((down + wave) * 1.35 + row * 5) * 0.09;
    const knots = speckle(Math.floor(x / 7) + row * 13, Math.floor(down + wave)) > 0.86 ? 0.11 : 0;
    const edges = Math.abs(x / width - 0.5) * 0.35 + (y / height) * 0.12;
    const lip = plank && down === 1 ? 0.13 : 0;
    return shade(WOOD, light + lines - knots - edges + lip, x, y);
  });
  return picture;
}

/** Wooden boards. `light` is how bright they are, and `plank` how tall each one is, or 0 for one board. */
export function drawBoards(picture, x, y, width, height, light, plank = 0) {
  if (width <= 0 || height <= 0) return;
  const key = [width, height, light, plank].join();
  if (!boards.has(key)) {
    if (boards.size >= MOST_BOARDS) boards.clear();
    boards.set(key, paintBoards(width, height, light, plank));
  }
  stamp(picture, boards.get(key), x, y);
}

/** The wooden counter along the bottom of the screen, where the words and buttons go. */
export function drawCounter(picture, top) {
  const { width, height } = picture;
  if (top >= height) return;
  fill(picture, 0, top - 4, width, 4, (x, y) => ((y + 1) / 6 > threshold(x, top + y) ? INK : null));
  drawBoards(picture, 0, top, width, 5, 0.78);
  rect(picture, 0, top, width, 1, WOOD[6]);
  drawBoards(picture, 0, top + 5, width, height - top - 5, 0.42, 17);
  rect(picture, 0, top + 5, width, 1, WOOD[1]);
}

/** A brass plate, or a plain wooden one when it can't be used. `lift` makes it a little brighter. */
export function drawPlate(picture, x, y, width, height, { brass = true, lift = 0 } = {}) {
  const colors = brass ? BRASS : WOOD;
  rect(picture, x - 1, y, width + 2, height + 2, INK);
  rect(picture, x, y - 1, width, height + 4, INK);
  fill(picture, x, y, width, height, (column, row) => {
    const down = row / height;
    const slant = column + row * 2;
    const gleam = brass && slant > width * 0.2 && slant < width * 0.32 ? 0.16 : 0;
    return shade(colors, (brass ? 0.8 - down * 0.26 : 0.5 - down * 0.15) + gleam + lift, x + column, y + row);
  });
  rect(picture, x, y, width, 1, brass ? BRASS[4] : WOOD[5]);
  rect(picture, x, y + height, width, 2, brass ? BRASS[1] : WOOD[1]);
}

/** A brass chain, hanging from `top` down to `bottom`. */
export function drawChain(picture, x, top, bottom) {
  for (let y = top; y < bottom; y++) {
    const link = (y - top) % 4;
    rect(picture, x - 1, y, 3, 1, link === 0 ? BRASS[2] : INK);
    rect(picture, x, y, 1, 1, link < 2 ? BRASS[3] : BRASS[1]);
  }
}

const FRAME = 6;

/** A heavy wooden frame with brass corners, hung on chains from `ceiling`. The box is the space inside, painted black. */
export function drawFrame(picture, x, y, width, height, ceiling) {
  const outerWidth = width + FRAME * 2;
  const outerHeight = height + FRAME * 2;
  const left = x - FRAME;
  const top = y - FRAME;
  drawChain(picture, x + 10, ceiling, top);
  drawChain(picture, x + width - 11, ceiling, top);
  fill(picture, left + 3, top + outerHeight, outerWidth, 5, (column, row) =>
    (5 - row) / 7 > threshold(left + column, top + row) ? INK : null,
  );
  rect(picture, left - 1, top - 1, outerWidth + 2, outerHeight + 2, INK);
  fill(picture, left, top, outerWidth, outerHeight, (column, row) => {
    const edge = Math.min(column, row, outerWidth - 1 - column, outerHeight - 1 - row);
    if (edge >= FRAME) return null;
    const flat = edge === row || edge === outerHeight - 1 - row;
    const lines = Math.sin(flat ? column * 0.5 + row * 2 : row * 0.5 + column * 2) * 0.05;
    const light = edge === row ? 0.16 : edge === column ? 0.08 : edge === outerWidth - 1 - column ? -0.06 : -0.14;
    const rim = edge === 0 ? 0.22 : edge === FRAME - 1 ? -0.42 : 0;
    return shade(WOOD, 0.62 + lines + light + rim, left + column, top + row);
  });
  for (const cornerX of [left, left + outerWidth - FRAME]) {
    for (const cornerY of [top, top + outerHeight - FRAME]) {
      fill(picture, cornerX, cornerY, FRAME, FRAME, (column, row) =>
        shade(BRASS, 0.8 - (column + row) * 0.05, cornerX + column, cornerY + row),
      );
      rect(picture, cornerX + 2, cornerY + 2, 1, 1, BRASS[4]);
      rect(picture, cornerX + 3, cornerY + 3, 1, 1, BRASS[0]);
    }
  }
}

/** A paper price tag tied to something by a string from its point. */
export function drawTag(picture, x, y, width, height, tiedToX, tiedToY) {
  const middle = Math.round(y + height / 2);
  line(picture, x - 3, middle, tiedToX, tiedToY, WHITE);
  for (let row = -1; row <= height; row++) {
    const point = Math.round(9 * (1 - Math.abs(y + row - middle) / (height / 2 + 1)));
    rect(picture, x - point, y + row, width + point + 1, 1, INK);
    if (row >= 0 && row < height) rect(picture, x - point + 1, y + row, width + point - 1, 1, PAPER);
  }
  rect(picture, x + 1, y + height - 2, width - 1, 2, PAPER_SHADE);
  rect(picture, x - 4, middle - 1, 3, 3, INK);
}
