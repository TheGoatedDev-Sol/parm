// The snowy night outside the vault. It comes in layers, so other things can be drawn in between.
// Everything is placed outwards from the middle, so a wider screen shows more, never a stretched view.

import { createPicture, dot, line, polygon, rect, rgb, seeded, shadeDown, stamp } from "./pixels.js";

const SKY = ["#0a0714", "#150b2e", "#25124e", "#3a1b70", "#54288a", "#7a3a98"].map(rgb);
const WHITE = rgb("#f6f2ff");
const SNOW = rgb("#ddd4f7");
const SNOW_SHADE = rgb("#c3b5ec");
const STARS = [WHITE, SNOW_SHADE, rgb("#8d78c9")];
const FAR = { light: rgb("#4b2f86"), mid: rgb("#40267a"), cap: rgb("#6d54ab"), capShade: rgb("#5b4398") };
const NEAR = { light: rgb("#7f6cc0"), mid: rgb("#5f4b9c"), cap: WHITE, capShade: SNOW, woods: rgb("#34235f") };
const TREE = { trunk: rgb("#5a3524"), light: rgb("#1f5a50"), dark: rgb("#184840"), star: rgb("#ffe27a") };
const LIGHTS = ["#ff5fa2", "#ffd34d", "#6fe0ff", "#ff9a3c"].map(rgb);
const PAGE = rgb("#150b2e");

const NARROW = 250;
// Narrow screens get deeper snow, because the words on it need more lines.
const groundDepth = (width) => (width < NARROW ? 40 : 30);

// Like %, but it keeps counting the same way below zero.
const wrap = (value, size) => ((value % size) + size) % size;

function drawMountain(picture, middle, base, height, colors) {
  const spread = Math.floor(height * 1.35);
  const top = base - height;
  const center = Math.floor(picture.width / 2);
  polygon(picture, [[middle - spread, base], [middle, top], [middle + spread, base]], colors.mid);
  polygon(picture, [[middle, top], [middle + spread, base], [middle + spread / 4, base]], colors.light);
  for (let x = -spread; x < spread; x++) {
    const column = middle + x;
    const along = column - center;
    const surface = Math.round(top + (Math.abs(x) * height) / spread);
    const capEnd = Math.round(top + height * 0.42) + wrap(along * 7, 5) + wrap(along, 3) - 3;
    rect(picture, column, surface, 1, Math.max(0, capEnd - surface), x > 0 ? colors.cap : colors.capShade);
    if (colors.woods) {
      const woods = Math.max(surface, Math.round(base - height * 0.28) - wrap(along * 5, 7));
      rect(picture, column, woods, 1, base - woods, colors.woods);
    }
  }
}

function drawMountains(picture, base, seed, gap, lowest, highest, colors) {
  const center = Math.floor(picture.width / 2);
  const reach = Math.ceil(picture.width / 2 / gap) + 1;
  for (let i = -reach; i < reach; i++) {
    const next = seeded(seed + i);
    const middle = center + Math.round((i + 0.5) * gap + (next() - 0.5) * gap * 0.5);
    drawMountain(picture, middle, base, Math.round(lowest + next() * (highest - lowest)), colors);
  }
}

function drawGround(picture, ground) {
  const center = Math.floor(picture.width / 2);
  for (let x = 0; x < picture.width; x++) {
    const along = x - center;
    const top = ground + Math.round(3 * Math.sin(along / 38 + 1.8) + 2 * Math.sin(along / 17 + 1));
    rect(picture, x, top, 1, picture.height - top, SNOW);
    dot(picture, x, top, WHITE);
    for (let y = top + 7; y < picture.height; y++) {
      if (wrap(along + y * 2, 8) === 0 && y % 2 === 0) dot(picture, x, y, SNOW_SHADE);
    }
    // The snow ends in a ragged edge, and the page carries on below it.
    const crust = 2 + Math.round(1.2 * Math.sin(along / 7) + 1.3 * Math.sin(along / 3.1));
    rect(picture, x, picture.height - crust, 1, crust, PAGE);
    dot(picture, x, picture.height - crust - 1, SNOW_SHADE);
  }
}

// Draws a tree standing on (x, y) and returns where its lights go.
function drawTree(picture, x, y, size) {
  const third = Math.floor(size / 3);
  const half = Math.floor(size / 2);
  rect(picture, x - 1, y - 3, 3, 4, TREE.trunk);
  for (let i = 0; i < 3; i++) {
    const width = Math.floor(size * (0.5 - i * 0.12));
    const bottom = y - 3 - i * third;
    polygon(picture, [[x - width, bottom], [x, bottom - half], [x + width, bottom]], i === 1 ? TREE.light : TREE.dark);
    line(picture, x - Math.floor(width / 2), bottom - Math.floor(size / 5), x, bottom - half, SNOW);
  }
  rect(picture, x - 1, y - 4 - 2 * third - half, 2, 2, TREE.star);
  const next = seeded(size);
  return Array.from({ length: third }, (_, i) => {
    const up = 4 + Math.floor(next() * (size - 6));
    const room = Math.max(1, Math.floor((size - up * 0.75) * 0.32));
    return { x: x + Math.round((next() * 2 - 1) * room), y: y - up, color: LIGHTS[i % LIGHTS.length] };
  });
}

const treePlaces = (width) =>
  width < NARROW
    ? [[13, 7, 30], [width - 15, 8, 34]]
    : [[16, 8, 34], [40, 9, 24], [width - 44, 9, 26], [width - 18, 8, 36]];

export function createNight(width, height) {
  const ground = height - groundDepth(width);
  const next = seeded(4);

  const sky = createPicture(width, height);
  shadeDown(sky, SKY, ground);
  const starArea = ground - 30;
  const stars = Array.from({ length: Math.round((width * starArea) / 400) }, (_, i) => ({
    x: Math.floor(next() * width),
    y: Math.floor(next() * starArea),
    size: i % 16 === 0 ? 2 : 1,
    color: i % 16 === 0 ? WHITE : STARS[Math.floor(next() * STARS.length)],
  }));

  const land = createPicture(width, height);
  drawMountains(land, ground + 6, 30, 74, 40, 40 + height * 0.12, FAR);
  drawMountains(land, ground + 6, 11, 53, 26, 44, NEAR);
  drawGround(land, ground);
  const lights = treePlaces(width).flatMap(([x, down, size]) => drawTree(land, x, ground + down, size));

  const flakes = Array.from({ length: Math.round((width * height) / 820) }, () => ({
    x: next() * width,
    y: next() * height,
    speed: 10 + next() * 18,
    size: next() < 0.2 ? 2 : 1,
  }));

  return {
    ground,

    drawSky(picture, time) {
      picture.pixels.set(sky.pixels);
      stars.forEach(({ x, y, size, color }, i) => {
        if ((Math.floor(time * 2) + i) % 6 !== 0) rect(picture, x, y, size, size, color);
      });
    },

    drawLand(picture, time) {
      stamp(picture, land, 0, 0);
      lights.forEach(({ x, y, color }, i) => {
        if ((Math.floor(time * 3) + i) % 3 !== 0) dot(picture, x, y, color);
      });
    },

    drawSnow(picture, time) {
      flakes.forEach(({ x, y, speed, size }, i) => {
        const across = wrap(x + 5 * Math.sin(time * 1.2 + i) - speed * 0.3 * time, width);
        rect(picture, Math.floor(across), Math.floor(wrap(y + speed * time, height)), size, size, WHITE);
      });
    },
  };
}
