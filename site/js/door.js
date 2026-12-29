// The way into the vault: a round steel door in a stone wall, out in the snow.

import { drawAisle, drawLamps, lookFrom } from "./aisle.js";
import { BRASS, WHITE, fill, ramp, shade, speckle } from "./paint.js";
import { clamp, createPicture, mix, rect, rgb, threshold } from "./pixels.js";
import { createNight } from "./scenery.js";

const STEEL = ramp("#141a38", "#2b3866", "#4a5f96", "#7b94c8", "#b4c9ee", "#eef5ff");
const ROCK = ramp("#0f0a22", "#1f1540", "#34255e", "#4e3b7c", "#6d5a9a", "#9584bd");
const SPILLED_LIGHT = rgb("#ffcf7a");
const SNOW_SHADE = rgb("#c3b5ec");

// Deeper than the doorstep, so the wall always stands in snow.
const SNOW_DEPTH = 34;
const DOORSTEP = 24;
const FULLY_OPEN = 1.92;
const FIRST_STEPS = 1.2;
const INSIDE_HORIZON = 0.45;

// How close an angle is to the nearest of `count` evenly spaced spokes or bolts, as a share of the gap.
function offSpoke(angle, count) {
  const place = (angle / Math.PI) * (count / 2);
  return Math.abs(place - Math.round(place));
}

function rimLight(across, down, reach) {
  const edge = reach > 1.13 ? -0.22 : reach < 1.03 ? 0.2 : 0;
  const bolt = offSpoke(Math.atan2(down, across), 24) < 0.1 && Math.abs(reach - 1.085) < 0.026 ? 0.45 : 0;
  return 0.46 - (across + down) * 0.22 + edge + bolt;
}

function wallLight(across, down, reach, open) {
  const row = Math.floor((down + 9) / 0.2);
  const along = across / 0.42 + (row & 1) * 0.5 + 20;
  const column = Math.floor(along);
  const [x, y] = [along - column, (down + 9) / 0.2 - row];
  const joint = y < 0.1 || x < 0.05 ? -0.26 : y < 0.22 ? 0.1 : 0;
  const lit = clamp(1.5 - reach) * 0.5 * clamp(open * 1.5);
  const shadow = reach < 1.22 ? 0.3 : 0;
  return 0.42 + speckle(row, column) * 0.2 - Math.abs(across) * 0.124 + joint + lit - shadow;
}

// The front of the door, from its rim in to the brass wheel that opens it.
function doorFace(across, down) {
  const reach = Math.hypot(across, down);
  const slope = across + down;
  const steel = 0.5 - slope * 0.16;
  const angle = Math.atan2(down, across);
  if (reach > 1) return null;
  if (reach > 0.95) return [STEEL, steel + 0.22];
  if (reach > 0.9) return [STEEL, steel - 0.25];
  if (reach > 0.74) return [STEEL, steel + (offSpoke(angle, 16) < 0.13 && Math.abs(reach - 0.82) < 0.05 ? 0.42 : 0)];
  if (reach > 0.7) return [STEEL, steel - 0.28];
  if (reach > 0.46) return offSpoke(angle, 6) * reach < 0.075 ? [BRASS, steel + 0.12] : [STEEL, steel - 0.14];
  if (reach > 0.38) return [BRASS, 0.62 - slope * 0.5];
  if (reach > 0.16) return offSpoke(angle, 6) * reach < 0.05 ? [BRASS, steel] : [STEEL, steel - 0.2];
  return [BRASS, 0.75 - slope];
}

function drawDoor(picture, middleX, middleY, radius, open) {
  const turn = open * FULLY_OPEN;
  const size = radius * 1.04;
  const doorX = middleX - size + Math.cos(turn) * size;
  const halfWidth = Math.max(radius * 0.09, Math.abs(Math.cos(turn)) * size);
  const thickness = Math.sin(turn) * radius * 0.2;
  const left = Math.floor(doorX - halfWidth);
  const top = Math.floor(middleY - size);
  const width = Math.ceil(halfWidth * 2) + 1;
  const height = Math.ceil(size * 2) + 1;
  const place = (x, y) => [(left + x + 0.5 - doorX) / halfWidth, (top + y + 0.5 - middleY) / size];

  // The side of the door is the same oval, drawn again and again from the back to the front.
  for (let back = Math.ceil(thickness); back > 0; back--) {
    const edge = back > thickness - 2 ? 0.16 : 0;
    fill(picture, left + back, top, width, height, (x, y) => {
      const [across, down] = place(x, y);
      if (across * across + down * down > 1) return null;
      return shade(STEEL, 0.16 + 0.3 * (1 - Math.abs(down)) + edge, left + back + x, top + y);
    });
  }
  fill(picture, left, top, width, height, (x, y) => {
    const face = doorFace(...place(x, y));
    return face && shade(...face, left + x, top + y);
  });
}

export function createDoor(width, height) {
  const outside = createPicture(width, height);
  const night = createNight(width, height, SNOW_DEPTH);
  night.drawSky(outside, 0);
  night.drawLand(outside, 0);
  const inside = createPicture(width, height);
  const smallest = Math.min(width, height) * 0.4;
  const closedY = height - DOORSTEP - smallest * 1.02;
  const insideEye = lookFrom(width, height, INSIDE_HORIZON);

  return {
    /** Draws the door, `open` from 0 to 1, after walking `near` of the way through it, also 0 to 1. */
    draw(picture, open, near) {
      const radius = smallest * (1 + near * near * 2.6);
      const middleX = width / 2;
      const middleY = closedY + (insideEye.y - closedY) * near;
      const wallHalf = radius * 1.45;
      const wallTop = Math.round(middleY - radius * 1.32);
      const floor = middleY + radius * 1.02;
      const eye = { x: insideEye.x, y: Math.round(middleY), zoom: insideEye.zoom * (0.62 + 0.38 * near) };
      if (open > 0) {
        drawAisle(inside, eye, near * FIRST_STEPS, clamp(open * 1.6) * 0.95);
        drawLamps(inside, eye, near * FIRST_STEPS);
      }

      fill(picture, 0, 0, width, height, (x, y) => {
        const at = y * width + x;
        const across = (x + 0.5 - middleX) / radius;
        const down = (y + 0.5 - middleY) / radius;
        const reach = Math.hypot(across, down);
        if (y < floor && reach < 1) return open > 0 ? inside.pixels[at] : ROCK[0];
        if (y < floor && y > wallTop && Math.abs(across) < 1.45) {
          if (reach < 1.17) return shade(STEEL, rimLight(across, down, reach), x, y);
          return shade(ROCK, wallLight(across, down, reach, open), x, y);
        }
        if (y < floor) return outside.pixels[at];
        const along = (y - floor) / Math.max(8, height - floor);
        const light = (1 - Math.abs(across) / (0.72 + along * 0.6)) * open * (1.15 - along);
        return light > threshold(x, y) * 0.9 ? mix(outside.pixels[at], SPILLED_LIGHT, 0.55) : outside.pixels[at];
      });

      for (let x = Math.floor(middleX - wallHalf - 4); x < middleX + wallHalf + 4; x++) {
        const hang = Math.round(3 + 2 * Math.sin(x * 0.17) + 1.5 * Math.sin(x * 0.41));
        rect(picture, x, wallTop - 5, 1, 6 + hang, WHITE);
        rect(picture, x, wallTop + hang, 1, 2, SNOW_SHADE);
      }
      drawDoor(picture, middleX, middleY, radius, open);
    },
  };
}
