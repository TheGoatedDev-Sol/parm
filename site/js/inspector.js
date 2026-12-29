// The inspector who tests the wheels: green cap, white apron and a steel hammer.

import { INK, WHITE, WOOD, fill, ramp, shade } from "./paint.js";
import { line, rect, rgb } from "./pixels.js";

const SKIN = ramp("#8a4f3a", "#c47f5c", "#eab088", "#fbd0a6");
const APRON = ramp("#3d3466", "#8d86b8", "#d5cfee", "#f6f2ff");
const CAP = ramp("#0f3b35", "#1c6148", "#2f8f63", "#5cc48a");
const SHIRT = ramp("#24184a", "#4a3a86", "#6e5bb0", "#9584d0");
const STEEL = ramp("#3b4468", "#7884ae", "#b9c6e8", "#f3f8ff");
const HANDLE = WOOD.slice(2);
const MOUSTACHE = rgb("#4b2a26");

const SHOULDER = { x: 13, y: -26 };
const RAISED = { x: 25, y: -41 };
const HAMMER_LENGTH = 34;
const DULL = rgb("#9584d0");

// A block with an outline and cut corners, lit from the right. `round` is how much each corner loses.
function drawBlock(picture, x, y, width, height, colors, round = 0) {
  fill(picture, x - 1, y - 1, width + 2, height + 2, (column, row) => {
    const [across, down] = [column - 1, row - 1];
    const fromSide = Math.min(across, width - 1 - across);
    const fromEnd = Math.min(down, height - 1 - down);
    const cut = Math.max(0, round - fromSide) + Math.max(0, round - fromEnd);
    if (round > 0 && cut > round) return null;
    if (fromSide < 0 || fromEnd < 0 || (round > 0 && cut === round)) return INK;
    const light = 0.25 + 0.6 * (across / width) + 0.2 * (1 - down / height);
    return shade(colors, light, x + across, y + down);
  });
}

function drawBody(picture, x, y) {
  drawBlock(picture, x - 16, y - 34, 32, 40, SHIRT, 4);
  drawBlock(picture, x - 10, y - 30, 20, 36, APRON, 1);
  rect(picture, x - 9, y - 34, 2, 5, APRON[2]);
  rect(picture, x + 7, y - 34, 2, 5, APRON[3]);
  rect(picture, x - 5, y - 13, 10, 1, APRON[1]);
  rect(picture, x - 5, y - 12, 1, 7, APRON[1]);
  rect(picture, x + 4, y - 12, 1, 7, APRON[1]);
}

function drawHead(picture, x, y) {
  rect(picture, x - 7, y - 36, 14, 3, INK);
  rect(picture, x - 6, y - 36, 12, 3, SKIN[1]);
  drawBlock(picture, x - 11, y - 57, 22, 22, SKIN, 3);
  drawBlock(picture, x - 13, y - 49, 3, 6, SKIN);
  for (const eye of [x - 3, x + 5]) {
    rect(picture, eye, y - 49, 2, 4, INK);
    rect(picture, eye + 1, y - 49, 1, 1, WHITE);
  }
  rect(picture, x - 4, y - 52, 4, 1, SKIN[0]);
  rect(picture, x + 5, y - 52, 4, 1, SKIN[0]);
  rect(picture, x + 2, y - 46, 3, 3, SKIN[3]);
  rect(picture, x + 2, y - 44, 1, 1, SKIN[1]);
  rect(picture, x - 3, y - 42, 11, 2, MOUSTACHE);
  rect(picture, x - 4, y - 41, 3, 2, MOUSTACHE);
  rect(picture, x + 7, y - 41, 3, 2, MOUSTACHE);
  rect(picture, x, y - 39, 5, 1, SKIN[0]);
  drawBlock(picture, x - 13, y - 66, 26, 11, CAP, 4);
  drawBlock(picture, x + 5, y - 57, 14, 2, CAP);
  rect(picture, x - 5, y - 63, 8, 1, CAP[3]);
}

function drawArm(picture, x, y, handX, handY) {
  for (let across = -3; across <= 3; across++) {
    const color = Math.abs(across) === 3 ? INK : SHIRT[across < 0 ? 3 : 2];
    line(picture, x + SHOULDER.x, y + SHOULDER.y + across, handX, handY + across, color);
  }
  drawBlock(picture, handX - 3, handY - 4, 7, 7, SKIN, 1);
}

/** Draws the inspector from the waist up, standing at (x, y). The arm is separate, so it can reach over things. */
export function drawInspector(picture, x, y) {
  drawBody(picture, x, y);
  drawHead(picture, x, y);
}

/** The inspector's arm, holding the hammer up. */
export function drawRaisedArm(picture, x, y) {
  const [handX, handY] = [x + RAISED.x, y + RAISED.y];
  drawBlock(picture, handX - 1, handY - 23, 3, 20, HANDLE);
  drawBlock(picture, handX - 9, handY - 30, 19, 8, STEEL, 1);
  drawArm(picture, x, y, handX, handY);
}

/** The inspector's arm, with the hammer hitting (hitX, hitY). That should be somewhere to the right. */
export function drawTappingArm(picture, x, y, hitX, hitY) {
  const handX = Math.round(Math.max(x + SHOULDER.x + 4, hitX - HAMMER_LENGTH));
  drawBlock(picture, handX + 3, hitY - 1, Math.max(1, hitX - handX - 9), 3, HANDLE);
  drawBlock(picture, hitX - 6, hitY - 9, 7, 18, STEEL, 1);
  drawArm(picture, x, y, handX, hitY + 1);
}

/** The curved lines around a knock. A clean ring has bright, whole ones, and a dull thud has faint, broken ones. */
export function drawKnock(picture, x, y, clean) {
  const arcs = (size, shift, color) => {
    for (const radius of clean ? [13, 19, 25] : [12, 17]) {
      for (let angle = -2.6; angle < -0.5; angle += 0.03) {
        if (!clean && Math.floor(angle * 5) % 2 === 0) continue;
        rect(picture, x + Math.cos(angle) * radius + shift, y + Math.sin(angle) * radius + shift, size, size, color);
      }
    }
  };
  arcs(clean ? 4 : 3, -1, INK);
  arcs(clean ? 2 : 1, 0, clean ? WHITE : DULL);
}
