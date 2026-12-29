// A small cinema for the pitch. The page lays the real video over the screen once the curtains are open.

import { BRASS, GOLD, INK, LILAC, dim, drawCounter, fill, ramp, shade } from "./paint.js";
import { ellipse, glow, rect, rgb } from "./pixels.js";
import { drawButton, say } from "./screen.js";

const VELVET = ramp("#1d0616", "#430a26", "#760f36", "#a91a45", "#d63a5a", "#f47a80");
const DARK_SCREEN = rgb("#0a0714");
const SCREEN_LIGHT = rgb("#9fb8ff");
const BULB = rgb("#fff3c4");
const BULB_GLOW = rgb("#ffc65a");

const OVERHANG = 18;
const GATHERED = 15;
const SWAGS = 7;
const WIDEST_SCREEN = 420;

/** Where the video goes. It is always 16 by 9. */
export function screenBox({ width, height, tall, bar }) {
  const room = height - bar - 56;
  const wide = tall ? width - 26 : Math.min(width - 70, Math.floor((room * 16) / 9), WIDEST_SCREEN);
  const high = Math.round((wide * 9) / 16);
  const top = tall ? Math.round((height - high) * 0.3) : bar + 17 + Math.max(0, (room - high) >> 1);
  return { x: (width - wide) >> 1, y: top, width: wide, height: high };
}

const stageTop = (view, box) => (view.tall ? box.y + box.height + 34 : view.height - 33);

export function theatreControls({ playing }, view) {
  const { tall, middle } = view;
  const width = tall ? 112 : 116;
  const top = stageTop(view, screenBox(view));
  return [{
    id: "curtain",
    label: playing ? "Close the curtain" : "Raise the curtain",
    x: middle - (width >> 1),
    y: top + (tall ? 36 : 12),
    width,
    height: tall ? 24 : 15,
  }];
}

function drawScreen(picture, { x, width, height }, y) {
  rect(picture, x - 5, y - 4, width + 10, height + 9, INK);
  fill(picture, x - 4, y - 3, width + 8, height + 7, (column, row) => {
    const rim = column < 1 || row < 1 ? 0.3 : 0;
    return shade(BRASS, 0.62 - (row / height) * 0.3 + rim, x + column, y + row);
  });
  rect(picture, x, y, width, height, DARK_SCREEN);
}

// Both curtains, hanging in folds. `open` is 0 when they meet in the middle, 1 when they are gathered aside.
function drawCurtains(picture, { x, width, height }, y, { bar, tall }, open, seconds) {
  const left = x - OVERHANG;
  const whole = width + OVERHANG * 2;
  const reach = whole / 2 + (GATHERED - whole / 2) * open;
  const top = Math.max(bar, y - 15);
  const bottom = y + height + 9;
  const folds = (tall ? 7 : 9) * Math.PI;
  fill(picture, left, top, whole, bottom - top, (column, row) => {
    const isRight = column * 2 >= whole;
    const inward = isRight ? whole - 1 - column : column;
    const down = (top + row - y) / height;
    // An open curtain is tied back, so its edge curves in at the middle.
    const tied = open > 0.2 ? Math.sin(down * Math.PI) * 4 * open : 0;
    if (inward >= Math.min(reach, reach - tied)) return null;
    const across = inward / reach;
    const hem = Math.sin(across * 9) * 1.5;
    if (top + row > bottom - 3 + hem) return null;
    const fold = Math.sin(across * folds + Math.sin((top + row) * 0.03 + seconds * 0.9 + isRight) * 0.35);
    if (top + row > bottom - 7 + hem) return shade(BRASS, 0.6 + fold * 0.3, left + column, top + row);
    const edge = across > 0.985 ? 0.25 : 0;
    return shade(VELVET, 0.42 + fold * 0.3 - down * 0.14 + edge, left + column, top + row);
  });
}

// The scalloped strip along the top that hides the rail.
function drawPelmet(picture, { x, width }, y, bar) {
  const left = x - OVERHANG - 5;
  const whole = width + OVERHANG * 2 + 10;
  const top = y - 21;
  fill(picture, left, top, whole, 23, (column, row) => {
    if (top + row < bar) return null;
    const place = ((column / whole) * SWAGS) % 1;
    const dip = Math.round(15 + 6 * Math.sin(place * Math.PI));
    if (row > dip) return null;
    if (row === 0 || row === dip) return INK;
    const fold = Math.sin(place * Math.PI * 4);
    if (row > dip - 3) return shade(BRASS, 0.75 + fold * 0.2, left + column, top + row);
    return shade(VELVET, 0.63 + fold * 0.22 - row * 0.012, left + column, top + row);
  });
}

function drawFootlights(picture, { width, tall }, y, seconds) {
  for (let x = tall ? 14 : 24; x < width - 8; x += tall ? 24 : 30) {
    const lit = Math.sin(seconds * 3 + x) > -0.6;
    glow(picture, x, y + 1, 10, 8, BULB_GLOW, lit ? 0.5 : 0.25);
    ellipse(picture, x, y + 2, 2, 2, INK);
    ellipse(picture, x, y + 2, 1, 1, lit ? BULB : BRASS[2]);
  }
}

/** `state` is { playing, open, seconds }. `away` runs from 0, in place, to 1, out of sight. */
export function drawTheatre(picture, state, view, hovered = null, away = 0) {
  const { open, seconds } = state;
  const box = screenBox(view);
  const y = box.y - Math.round(away * (box.y + box.height + 30));
  const drop = Math.round(away * 130);
  const top = stageTop(view, box) + drop;
  dim(picture, 0.5 * (1 - away));
  if (open > 0.05) glow(picture, view.middle, y + box.height, box.width * 0.8, box.height * 0.9, SCREEN_LIGHT, 0.35 * open);
  drawScreen(picture, box, y);
  drawCurtains(picture, box, y, view, open, seconds);
  drawPelmet(picture, box, y, view.bar);
  drawCounter(picture, top);
  drawFootlights(picture, view, top, seconds);
  if (view.tall) {
    say(picture, view.middle, top + 20, "The 30-second pitch", GOLD);
    say(picture, view.middle, top + 74, "Turn your sound on.", LILAC);
  }
  for (const control of theatreControls(state, view)) drawButton(picture, { ...control, y: control.y + drop }, hovered);
}
