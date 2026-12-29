// The opening: a cheese moon rises behind the mountains and the PARM name drops into place.

import { cheeseColors } from "./cheese.js";
import { clamp, createPicture, dot, ellipse, glow, line, mix, polygon, rgb, seeded, stamp, threshold } from "./pixels.js";

const INK = rgb("#0d0b16");
const WHITE = rgb("#f6f2ff");
const MOONLIGHT = rgb("#ffb347");
export const NAME_COLORS = ["#c55cff", "#ff5fa2", "#ff9a3c", "#ffd34d"].map(rgb);
const COLOR_STEPS = 4;

const MOON_RADIUS = 32;
const MOON_MONTH = 18.6;
const MOON_ABOVE_NAME = 31;
const RISE_SECONDS = 1.3;
const NAME_STARTS = 0.9;

// The name as rows of pixels, 4 to a letter or digit (hexadecimal).
const NAME = [
  "ffffff000000fff80003fffffe0003fff800fffe",
  "ffffffe00001fffc0003ffffffc003fff800fffe",
  "fffffff00001fffc0003fffffff003fffc01fffe",
  "fffffff80003fffc0003fffffff803fffc01fffe",
  "fffffffc0003fffe0003fffffff803fffc01fffe",
  "fffffffc0003fffe0003fffffffc03fffc01fffe",
  "fffffffe0007ffff0003fffffffc03fffe03fffe",
  "fffffffe0007ffff0003fffffffe03fffe03fffe",
  "ffffffff0007ffff0003fffffffe03fffe03fffe",
  "fff03fff000ffdff8003ffc03ffe03fffe03fffe",
  "fff01fff000ffdff8003ffc01ffe03ffff07fffe",
  "fff00fff000ffdff8003ffc01ffe03feff07fbfe",
  "fff00fff001ff8ffc003ffc01ffe03feff07fbfe",
  "fff00fff001ff8ffc003ffc07ffe03feff07fbfe",
  "fff00fff003ff8ffe003fffffffc03feff8ffbfe",
  "fff01fff003ff87fe003fffffffc03fe7f8ff3fe",
  "fff03fff003ff07fe003fffffff803fe7f8ff3fe",
  "fffffffe007ff07ff003fffffff803fe7f8ff3fe",
  "fffffffe007ff03ff003fffffff003fe7fdff3fe",
  "fffffffe007fe03ff003ffffffe003fe3fdfe3fe",
  "fffffffc00ffe03ff803ffffff8003fe3fdfe3fe",
  "fffffff800ffe01ff803fffffe0003fe3fdfe3fe",
  "fffffff801fffffffc03ffffff8003fe3fffe3fe",
  "fffffff001fffffffc03ffc7ffc003fe1fffc3fe",
  "ffffffc001fffffffc03ffc1ffe003fe1fffc3fe",
  "fffffe0003fffffffe03ffc1fff003fe1fffc3fe",
  "fff0000003fffffffe03ffc0fff003fe1fffc3fe",
  "fff0000003fffffffe03ffc0fff803fe0fff83fe",
  "fff0000007ffffffff03ffc07ff803fe0fff83fe",
  "fff0000007ffffffff03ffc03ffc03fe0fff83fe",
  "fff000000fffffffff83ffc03ffc03fe0fff83fe",
  "fff000000ffe0003ff83ffc01ffe03fe07ff03fe",
  "fff000000ffe0003ff83ffc01fff03fe07ff03fe",
  "fff000001ffe0003ffc3ffc00fff03fe07ff03fe",
  "fff000001ffe0003ffc3ffc00fff83fe07ff03fe",
  "fff000001ffc0001ffc3ffc007ff83fe03fe03fe",
  "fff000003ffc0001ffe3ffc007ffc3fe03fe03fe",
];
const NAME_WIDTH = 159;
const NAME_HEIGHT = NAME.length;

const nameHas = (x, y) => ((Number.parseInt(NAME[y][x >> 2], 16) >> (3 - (x & 3))) & 1) === 1;

function paintName() {
  const picture = createPicture(NAME_WIDTH + 2, NAME_HEIGHT + 3);
  const eachPixel = (paint) => {
    for (let y = 0; y < NAME_HEIGHT; y++) {
      for (let x = 0; x < NAME_WIDTH; x++) if (nameHas(x, y)) paint(x, y);
    }
  };
  eachPixel((x, y) => {
    for (let down = 0; down <= 3; down++) {
      for (let across = 0; across <= 2; across++) dot(picture, x + across, y + down, INK);
    }
  });
  eachPixel((x, y) => {
    const along = (x / NAME_WIDTH) * (NAME_COLORS.length - 1);
    const step = Math.floor(along * COLOR_STEPS + threshold(x, y)) / COLOR_STEPS;
    const first = Math.min(Math.floor(step), NAME_COLORS.length - 2);
    dot(picture, x + 1, y + 1, mix(NAME_COLORS[first], NAME_COLORS[first + 1], step - first));
  });
  return picture;
}

function paintMoon() {
  const r = MOON_RADIUS;
  const colors = cheeseColors(MOON_MONTH);
  const picture = createPicture(r * 2 + 1, r * 2 + 4);
  const disc = (radius, color, down = 0) => ellipse(picture, r, r + down, radius, radius, color);
  const place = (angle, reach) => [r + reach * Math.cos(angle), r + reach * Math.sin(angle)];
  disc(r, colors.dark, 3);
  disc(r, colors.side);
  disc(r - 3, colors.top);
  disc(r - 8, colors.side);
  disc(r - 9, colors.top);
  for (let i = 0; i < 34; i++) {
    if (i % 5 !== 0) dot(picture, ...place((i / 34) * Math.PI * 2, 27), colors.mark);
  }
  const next = seeded(4);
  for (let i = 0; i < 26; i++) dot(picture, ...place(next() * Math.PI * 2, next() * 21), colors.side);

  // Someone has already had a slice. The gap is see-through, so the sky shows.
  const [from, to] = [-0.75, -0.12];
  polygon(picture, [[r + 1, r], ...[0, 0.25, 0.5, 0.75, 1].map((t) => place(from + (to - from) * t, r + 6))], 0);
  line(picture, r + 1, r, ...place(from, r - 1), colors.dark, 2);
  line(picture, r + 1, r + 1, ...place(to, r - 1), mix(colors.top, WHITE, 0.5), 2);
  return picture;
}

// How far the name has dropped: 0 is above the screen, 1 is in place. It bounces twice as it lands.
export function nameDrop(seconds) {
  const bounce = (from, to, height) => 1 - height * Math.sin(((seconds - from) / (to - from)) * Math.PI);
  if (seconds <= 0) return 0;
  if (seconds < 0.36) return (seconds / 0.36) ** 2;
  if (seconds < 0.6) return bounce(0.36, 0.6, 0.16);
  if (seconds < 0.76) return bounce(0.6, 0.76, 0.05);
  return 1;
}

export function createOpening() {
  const name = paintName();
  const moon = paintMoon();

  // `nameX` and `nameY` are the middle of the name once it has landed.
  return {
    drawMoon(picture, time, nameX, nameY) {
      const end = nameY - NAME_HEIGHT / 2 - MOON_ABOVE_NAME;
      const start = picture.height + MOON_RADIUS;
      const y = start + (end - start) * (1 - (1 - clamp(time / RISE_SECONDS)) ** 3);
      glow(picture, nameX, y, 96, 78, MOONLIGHT, 0.6);
      stamp(picture, moon, nameX - MOON_RADIUS, y - MOON_RADIUS);
    },

    drawName(picture, time, nameX, nameY) {
      const start = -name.height;
      const y = start + (nameY - start) * nameDrop(time - NAME_STARTS);
      stamp(picture, name, nameX - name.width / 2, y - name.height / 2);
    },
  };
}
