// Things you can end up with: tokens, coins and wedges of cheese.

import { cheeseShades } from "./cheese.js";
import { BRASS, GOLD, INK, WHITE, castShadow, fill, ramp, shade, speckle } from "./paint.js";
import { ellipse, glow, mix, rect, rgb } from "./pixels.js";

const PINK = ramp("#6b1250", "#b81f78", "#ff4fa0", "#ffa3cf");
const TOKEN_FACE = { bright: rgb("#3a1b70"), dull: rgb("#24124a") };
const TOKEN_CHEESE = {
  bright: [rgb("#fff0b4"), GOLD, rgb("#d98520")],
  dull: [rgb("#d9b25c"), rgb("#b98334"), rgb("#8a5a24")],
};
export const TOKEN_RADIUS = 7;

/** A round token with a pink ring and a wedge of cheese on it. The ones you chose are bright. */
export function drawToken(picture, x, y, bright, sparkle = false) {
  const middleX = Math.round(x);
  const middleY = Math.round(y);
  const r = TOKEN_RADIUS;
  const look = bright ? "bright" : "dull";
  const [top, face, crust] = TOKEN_CHEESE[look];
  if (bright) glow(picture, middleX, middleY, 15, 15, GOLD, 0.55);
  ellipse(picture, middleX, middleY + 1, r + 1, r + 1, INK);
  ellipse(picture, middleX, middleY, r + 1, r + 1, INK);
  fill(picture, middleX - r, middleY - r, r * 2 + 1, r * 2 + 1, (column, row) => {
    const [across, down] = [column - r, row - r];
    const reach = Math.hypot(across, down);
    if (reach > r + 0.2) return null;
    if (reach <= r - 2) return TOKEN_FACE[look];
    return shade(PINK, (bright ? 0.62 : 0.36) - ((across + down) / r) * 0.2, middleX + column, middleY + row);
  });
  rect(picture, middleX, middleY - 1, 4, 1, top);
  rect(picture, middleX - 2, middleY, 6, 1, face);
  rect(picture, middleX - 3, middleY + 1, 7, 1, face);
  rect(picture, middleX - 3, middleY + 2, 7, 1, crust);
  rect(picture, middleX + 1, middleY, 1, 1, crust);
  if (sparkle) {
    rect(picture, middleX + 5, middleY - 7, 1, 5, WHITE);
    rect(picture, middleX + 3, middleY - 5, 5, 1, WHITE);
  }
}

/** A small token, for scenes seen from far away. */
export function drawSmallToken(picture, x, y, radius = 5) {
  ellipse(picture, x, y, radius + 1, radius + 1, INK);
  ellipse(picture, x, y, radius, radius, PINK[2]);
  ellipse(picture, x, y, radius - 2, radius - 2, TOKEN_FACE.bright);
  rect(picture, Math.round(x) - 2, Math.round(y), 5, 2, GOLD);
}

export function drawCoin(picture, x, y, radius = 3) {
  ellipse(picture, x, y, radius + 1, radius + 1, INK);
  ellipse(picture, x, y, radius, radius, BRASS[3]);
  rect(picture, Math.round(x) - 1, Math.round(y) - 1, 1, 1, BRASS[4]);
}

const COIN_WIDTH = 9;
const COIN_STEP = 6;

/** A pile of gold coins standing on (x, y). It gets bigger with every token sold. */
export function drawCoinPile(picture, x, y, tokens) {
  const rows = 3 + Math.ceil(tokens / 6);
  castShadow(picture, x, y + 1, rows * 5 + 12, 9);
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i <= row; i++) {
      const left = Math.round(x + (i - row / 2) * COIN_WIDTH + speckle(i, row) * 3 - 1);
      const top = Math.round(y - 3 - (rows - 1 - row) * COIN_STEP + speckle(row, i) * 2);
      ellipse(picture, left, top + 1, 7, 4, INK);
      ellipse(picture, left, top + 1, 6, 3, BRASS[1]);
      ellipse(picture, left, top, 6, 3, BRASS[3]);
      ellipse(picture, left, top, 4, 2, speckle(row + 9, i) > 0.6 ? BRASS[4] : BRASS[2]);
    }
  }
}

// One wedge: a triangle seen from slightly above, with its long cut side facing you.
function drawWedge(picture, x, y, size, shades) {
  const [tipX, tipY] = [x - 24 * size, y - 4 * size];
  const [backX, backY] = [x + 22 * size, y - 13 * size];
  const [cornerX, cornerY] = [x + 26 * size, y + 3 * size];
  const tall = 21 * size;
  const left = Math.floor(tipX) - 2;
  const top = Math.floor(backY - tall) - 2;
  const width = Math.ceil(cornerX) + 3 - left;
  const height = Math.ceil(cornerY) + 3 - top;

  // How far along the wedge a place is, how far below its front edge, and if it is on the wedge at all.
  const look = (column, row) => {
    const px = left + column;
    const py = top + row;
    const along = (px - tipX) / (cornerX - tipX);
    const bottom = tipY + (cornerY - tipY) * along;
    const far =
      px <= backX
        ? tipY + ((backY - tipY) * (px - tipX)) / (backX - tipX)
        : backY + ((cornerY - backY) * (px - backX)) / (cornerX - backX);
    const on = px >= tipX && px <= cornerX && py <= bottom && py >= far - tall;
    return { along, below: py - (bottom - tall), on };
  };
  const isEdge = (column, row) =>
    look(column - 1, row).on || look(column + 1, row).on || look(column, row - 1).on || look(column, row + 1).on;
  fill(picture, left, top, width, height, (column, row) => {
    const { along, below, on } = look(column, row);
    if (!on) return isEdge(column, row) ? INK : null;
    if (Math.abs(below) < 1) return shades.at(-1);
    let light = 0.93 - along * 0.08;
    if (below > 0) {
      const crumbs = speckle(Math.floor(column / 2), Math.floor(row / 2)) - 0.5;
      light = 0.72 - (below / tall) * 0.2 + crumbs * 0.22 - (along > 0.93 ? 0.4 : 0);
    }
    return shade(shades, light, left + column, top + row);
  });
}

/** Two wedges of aged cheese standing on (x, y). */
export function drawWedges(picture, x, y, size = 1) {
  const shades = cheeseShades(18);
  castShadow(picture, x, y + 1, 62 * size, 9 * size);
  drawWedge(picture, x + 22 * size, y - 12 * size, 1.05 * size, shades);
  drawWedge(picture, x - 24 * size, y - 3 * size, 1.25 * size, shades);
}

/** The color of a token's ring, for words about tokens. */
export const TOKEN_PINK = mix(PINK[2], PINK[3], 0.4);
