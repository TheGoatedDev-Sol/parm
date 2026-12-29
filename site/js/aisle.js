// The aisle inside the vault: shelves of cheese on both sides, a stone arch above and lamps down the middle.
//
// For every pixel, this follows a line from your eye until it hits something, then works out how much
// lamplight falls there. So everything shares one perspective and the same light.
//
// Distances are in meters. x goes right, y goes down and z goes away from you, with your eye at 0.

import { clamp, glow, mix, rect, rgb, threshold } from "./pixels.js";
import { INK, LAMPLIGHT, WHITE, ramp, speckle } from "./paint.js";

const CHEESE = ramp("#160b22", "#33182a", "#5e2e1c", "#8a4810", "#bb6f1c", "#dd9630", "#f0b94e", "#fbdc8c");
const TIMBER = ramp("#0f0a1e", "#1f1226", "#38201f", "#5a3524", "#7f4e2f", "#a8703f", "#cf9558");
const STONE = ramp("#0a0714", "#150b2e", "#21134a", "#32205f", "#4a3479", "#6a5196", "#9478ae", "#c9a6b4");
const FLOOR = ramp("#0a0714", "#170d30", "#26174a", "#3a2560", "#583a72", "#80577f", "#b38485", "#e3b98c");

const HALF_WIDTH = 1.3;
const FLOOR_Y = 1;
const WALL_TOP = -0.62;
const ARCH_RISE = 0.95;
const END = 13;

const SHELVES = 4;
const SHELF_HEIGHT = (FLOOR_Y - WALL_TOP) / SHELVES;
const BOARD = 0.05;
const POST_GAP = 2.48;
const POST = 0.075;

const WHEEL_GAP = 0.62;
const WHEEL_RADIUS = 0.27;
const WHEEL_HEIGHT = 0.235;
const WHEEL_X = HALF_WIDTH + WHEEL_RADIUS + 0.03;

const LAMP_GAP = 2.6;
const FIRST_LAMP = 1.3;
const LAMP_Y = -0.72;

// The scene looks the same again after this many meters, apart from which wheels are where.
export const STRIDE = LAMP_GAP * 2;

const remainder = (value, size) => ((value % size) + size) % size;

/** Where you look from. `horizon` is how far down the screen the end of the aisle is, from 0 to 1. */
export function lookFrom(width, height, horizon) {
  return {
    x: Math.round(width / 2),
    y: Math.round(height * horizon),
    zoom: Math.max(height * 0.62, Math.min(width * 0.62, height * 0.95)),
  };
}

// Light on a surface at (x, y, z) facing (nx, ny, nz), from the three nearest lamps.
function lampsAt(x, y, z, nx, ny, nz) {
  const nearest = Math.round((z - FIRST_LAMP) / LAMP_GAP);
  let sum = 0;
  for (let i = nearest - 1; i <= nearest + 1; i++) {
    const down = LAMP_Y - y;
    const away = FIRST_LAMP + i * LAMP_GAP - z;
    const squared = x * x + down * down + away * away;
    const facing = (down * ny + away * nz - x * nx) / Math.sqrt(squared);
    if (facing > 0) sum += (facing * 0.95 + 0.05) / (0.42 + squared * 0.62);
  }
  return sum;
}

function floorLight(x, z, distance) {
  const row = Math.floor(z / 0.5);
  const along = x / 0.52 + (row & 1) * 0.5;
  const column = Math.floor(along);
  const gap = 0.018 * (1 + distance * 0.5);
  let light = lampsAt(x, FLOOR_Y, z, 0, -1, 0) * (0.78 + 0.3 * speckle(row, column));
  if (z / 0.5 - row < gap / 0.5 || along - column < gap / 0.52) light *= 0.45;
  else if (z / 0.5 - row < (2.4 * gap) / 0.5) light *= 1.2;
  const fromShelf = HALF_WIDTH - Math.abs(x);
  return fromShelf < 0.3 ? light * (0.35 + (0.65 * fromShelf) / 0.3) : light;
}

function archLight(x, y, z, distance) {
  const nx = -x / HALF_WIDTH ** 2;
  const ny = (WALL_TOP - y) / ARCH_RISE ** 2;
  const size = Math.sqrt(nx * nx + ny * ny);
  const angle = Math.atan2(WALL_TOP - y, x);
  const row = Math.floor(z / 0.34);
  const along = angle * 3.6 + (row & 1) * 0.5;
  const light = lampsAt(x, y, z, nx / size, ny / size, 0) * (0.8 + 0.28 * speckle(row, Math.floor(along)));

  // A thicker rib of stone crosses the arch at every lamp.
  const rib = remainder(z, LAMP_GAP);
  if (rib < 0.3) {
    const joint = rib < 0.035 || remainder(angle * 5.5, 1) < 0.08;
    return (light * 1.35 + 0.05) * (joint ? 0.5 : 1);
  }
  if (rib < 0.42) return light * 0.45;
  const gap = 0.05 * (1 + distance * 0.25);
  return remainder(z / 0.34, 1) < gap * 1.6 || remainder(along, 1) < gap ? light * 0.6 : light;
}

// The nearest wheel on a shelf that this line of sight hits, or null.
function findWheel(dx, dy, side, z, travel, topY, shelfY) {
  const middleX = side * WHEEL_X;
  const near = Math.floor((z - POST) / WHEEL_GAP);
  const a = dx * dx + 1;
  let found = null;
  for (let index = near - 1; index <= near + 2; index++) {
    const middleZ = index * WHEEL_GAP + WHEEL_GAP / 2 + 0.04 - travel;
    const b = -middleX * dx - middleZ;
    const inside = b * b - a * (middleX * middleX + middleZ * middleZ - WHEEL_RADIUS ** 2);
    if (inside < 0) continue;
    const enters = (-b - Math.sqrt(inside)) / a;
    const leaves = (-b + Math.sqrt(inside)) / a;
    const y = dy * enters;
    let hit = null;
    if (y >= topY && y <= shelfY) hit = { distance: enters, face: false };
    else if (dy > 0 && y < topY && topY / dy < leaves) hit = { distance: topY / dy, face: true };
    if (hit && (!found || hit.distance < found.distance)) found = { ...hit, index, middleZ };
  }
  return found;
}

function wheelLight(wheel, dx, dy, side, travel, level, topY) {
  const { distance, face, index, middleZ } = wheel;
  const [x, y, z] = [dx * distance, dy * distance, distance];
  const nx = (x - side * WHEEL_X) / WHEEL_RADIUS;
  const nz = (z - middleZ) / WHEEL_RADIUS;
  let light;
  if (face) {
    light = lampsAt(x, y, z + travel, 0, -1, 0) * 1.1 + 0.12;
    const reach = Math.sqrt(nx * nx + nz * nz);
    if (reach > 0.93) light *= 1.35;
    else if (reach > 0.76 && reach < 0.82) light *= 0.82;
  } else {
    light = lampsAt(x, y, z + travel, nx, 0, nz) * 1.7 + 0.1;
    const down = (y - topY) / WHEEL_HEIGHT;
    if (down < 0.07) light *= 1.4;
    else if (down > 0.9) light *= 0.6;
    else if (distance < 4.2 && down > 0.2 && down < 0.85) {
      const around = Math.atan2(nz, -nx * side) * 11;
      const row = Math.floor(down * 7);
      const pressed = row % 2 === 1 && speckle(Math.floor(around), row + index) > 0.42;
      if (pressed && remainder(around, 1) < 0.55) light *= 0.74;
    }
  }
  const age = speckle(index + side * 9, level + 3);
  const underShelf = topY + WHEEL_HEIGHT - SHELF_HEIGHT + BOARD;
  return light * (1.12 - age * 0.42) * clamp(0.55 + (y - underShelf) * 2.2, 0.5, 1);
}

// What you see looking at the shelves: boards, posts, wheels or the dark behind them.
function shelfColor(dx, dy, side, distance, travel) {
  const y = dy * distance;
  const z = distance + travel;
  const level = clamp(Math.floor((y - WALL_TOP) / SHELF_HEIGHT), 0, SHELVES - 1);
  const shelfY = WALL_TOP + (level + 1) * SHELF_HEIGHT - BOARD;
  const lamps = () => lampsAt(side * HALF_WIDTH, y, z, -side, 0, 0);
  if (y > shelfY) {
    const lip = y < shelfY + 0.014 ? 1.5 : 1;
    const worn = speckle(Math.floor(z * 14), level + side) > 0.8 ? 0.75 : 1;
    return [TIMBER, (lamps() * 1.35 + 0.06) * lip * worn];
  }
  const post = remainder(z, POST_GAP);
  if (post < POST) return [TIMBER, (lamps() * 1.1 + 0.04) * (post < 0.018 ? 1.4 : post > 0.06 ? 0.6 : 1)];
  const topY = shelfY - WHEEL_HEIGHT;
  const wheel = findWheel(dx, dy, side, z, travel, topY, shelfY);
  const taken = wheel !== null && speckle(wheel.index * 3 + side, level * 7) > 0.94;
  if (wheel && !taken) return [CHEESE, wheelLight(wheel, dx, dy, side, travel, level, topY)];
  return [STONE, dy > 0 && shelfY / dy < distance + 0.5 ? 0.16 : 0.03];
}

// The wall at the far end, with a lit doorway in it.
function endColor(x, y) {
  const door = Math.max(Math.abs(x) / 0.5, y < -0.15 ? Math.sqrt(x * x + (y + 0.15) ** 2) / 0.5 : 0);
  if (door < 1) return [CHEESE, door > 0.8 ? 0.2 : 1.1 + y * 0.5];
  return [STONE, 0.32 + 0.12 * speckle(Math.floor(y * 5), Math.floor(x * 3))];
}

function look(dx, dy, travel) {
  const side = dx < 0 ? -1 : 1;
  const toShelf = HALF_WIDTH / Math.max(Math.abs(dx), 1e-6);
  const toFloor = dy > 0 ? FLOOR_Y / dy : Infinity;
  let distance = Math.min(toShelf, toFloor);
  let part = toFloor < toShelf ? "floor" : "shelf";
  if (dy * distance < WALL_TOP) {
    const a = (dx / HALF_WIDTH) ** 2 + (dy / ARCH_RISE) ** 2;
    const b = (-2 * dy * WALL_TOP) / ARCH_RISE ** 2;
    const c = (WALL_TOP / ARCH_RISE) ** 2 - 1;
    distance = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
    part = "arch";
  }
  if (distance > END) return [...endColor(dx * END, dy * END), END];
  if (part === "floor") return [FLOOR, floorLight(dx * distance, distance + travel, distance), distance];
  if (part === "arch") return [STONE, archLight(dx * distance, dy * distance, distance + travel, distance), distance];
  return [...shelfColor(dx, dy, side, distance, travel), distance];
}

/** Draws the aisle from `eye`, after walking `travel` meters down it. `power` is how bright the lamps are. */
export function drawAisle(picture, eye, travel, power = 1) {
  const { width, height, pixels } = picture;
  for (let y = 0; y < height; y++) {
    const dy = (y + 0.5 - eye.y) / eye.zoom;
    for (let x = 0; x < width; x++) {
      const [colors, light, distance] = look((x + 0.5 - eye.x) / eye.zoom, dy, travel);
      const haze = clamp((distance - 3) / 13);
      const seen = 1.02 - Math.exp(-light * power * 1.15);
      const step = clamp(seen * (1 - haze * 0.35) + haze * 0.13 * power, 0, 0.999) * (colors.length - 1);
      pixels[y * width + x] = colors[Math.min(colors.length - 1, Math.floor(step + threshold(x, y) * 0.7 + 0.1))];
    }
  }
}

const LAMP_FRAME = rgb("#4a3479");
const LAMP_CAP = rgb("#32205f");
const FLAME = rgb("#ffcf5a");
const FLAME_HEART = rgb("#fff6cf");

/** Hangs the lamps in the aisle, farthest first. `flicker` is how strongly they glow. */
export function drawLamps(picture, eye, travel, flicker = 0.55) {
  const passed = Math.ceil((1.6 + travel - FIRST_LAMP) / LAMP_GAP);
  for (let i = passed + 4; i >= passed; i--) {
    const distance = FIRST_LAMP + i * LAMP_GAP - travel;
    if (distance > END) continue;
    const scale = eye.zoom / distance;
    const y = eye.y + LAMP_Y * scale;
    const radius = Math.max(1, 0.085 * scale);
    const width = Math.round(radius * 1.5);
    const height = Math.round(radius * 2.1);
    const left = Math.round(eye.x - width / 2);
    const top = Math.round(y - height / 2);
    glow(picture, eye.x, Math.round(y), radius * 5, radius * 5, LAMPLIGHT, flicker);
    rect(picture, eye.x, y - 0.75 * scale, 1, 0.75 * scale - radius, INK);
    rect(picture, left - 1, top - 1, width + 2, height + 2, INK);
    rect(picture, left, top, width, height, FLAME);
    const heart = Math.max(1, Math.ceil(width * 0.4));
    rect(picture, left + Math.floor(width * 0.3), top + Math.floor(height * 0.25), heart, Math.max(1, height * 0.6), FLAME_HEART);
    if (width > 5) {
      rect(picture, left - 2, top - 2, width + 4, 2, LAMP_FRAME);
      rect(picture, left + 1, top - 4, width - 2, 2, LAMP_CAP);
      rect(picture, left - 2, top + height, width + 4, 2, LAMP_FRAME);
    }
  }
}

const MOTES = 34;

/** Specks of dust drifting through the lamplight, `seconds` into the visit. */
export function drawDust(picture, seconds, top = 0) {
  const { width, height, pixels } = picture;
  for (let i = 0; i < MOTES; i++) {
    const near = speckle(i, 1);
    const drift = Math.sin(seconds * 0.3 + i) * 9 + seconds * (2 + near * 3);
    const x = Math.floor(remainder(speckle(i, 2) * width + drift, width));
    const y = top + Math.floor(remainder(speckle(i, 3) * height - seconds * (1.5 + near * 3), height - top));
    const reach = Math.hypot((x / width - 0.5) / 0.5, (y / height - 0.25) / 0.6);
    const light = (1 - Math.min(1, reach)) * (0.6 + 0.4 * Math.sin(seconds * 1.3 + i * 2));
    if (light > 0.18) pixels[y * width + x] = mix(pixels[y * width + x], WHITE, 0.35 + light * 0.4);
  }
}
