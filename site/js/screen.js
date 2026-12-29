// What every place in the vault shares: how the screen is divided, the bar along the top, and buttons.
//
// A control is something you can press. It is { id, label, x, y, width, height } in art pixels, plus
// anything else its own screen needs. The page puts a real button over each one, so the drawn button
// and the one a keyboard or a screen reader uses can never disagree.

import { drawText, textWidth } from "./letters.js";
import { NAME_COLORS } from "./opening.js";
import { BRASS, GOLD, INK, WHITE, WOOD, drawBoards, drawPlate, fill, ramp, shade } from "./paint.js";
import { line, mix, polygon, rect, rgb, threshold } from "./pixels.js";

export const STOPS = Object.freeze(["Play", "Watch", "How", "Wheels", "Prices"]);

const TALL_BELOW = 300;
const SHORT_BELOW = 370;
const ROOMY_FROM = 430;
const NOTICE = ramp("#ffb3c1")[0];
const MUTED = rgb("#ff6b7a");

/** How a screen of this size is divided. `bar` is the height of the top bar. */
export function divide(width, height) {
  const tall = width < TALL_BELOW;
  return { width, height, tall, short: tall && height < SHORT_BELOW, bar: tall ? 29 : 17, middle: width >> 1 };
}

/** Words with a dark edge, readable on wood and on the aisle. */
export function say(picture, x, y, text, color = WHITE, options = {}) {
  drawText(picture, x, y, text, color, { outline: WOOD[0], ...options });
}

/** Draws a control as a brass button with its label. `hovered` is the id of the control under the mouse. */
export function drawButton(picture, control, hovered = null) {
  const { id, label, x, y, width, height, disabled = false } = control;
  drawPlate(picture, x, y, width, height, { brass: !disabled, lift: !disabled && hovered === id ? 0.14 : 0 });
  drawText(picture, x + width / 2, y + Math.floor((height - 7) / 2), control.short ?? label, disabled ? WOOD[6] : INK);
}

// The name runs from pink to gold, like the big one on the front page.
function nameColor(along) {
  const place = Math.min(along, 0.999) * (NAME_COLORS.length - 1);
  const first = Math.floor(place);
  return mix(NAME_COLORS[first], NAME_COLORS[first + 1], place - first);
}

const tabName = (name, { width }) => (name === "How" && width >= ROOMY_FROM ? "How it works" : name);

export function barControls(view, stop, soundOn) {
  const { width, tall, bar } = view;
  const roomy = width >= ROOMY_FROM;
  const gap = tall ? 7 : roomy ? 14 : 9;
  const names = STOPS.map((name) => tabName(name, view));
  const total = names.reduce((sum, name) => sum + textWidth(name) + gap, -gap);
  let left = tall || roomy ? Math.round((width - total) / 2) : 43;
  const tabs = names.map((label, i) => {
    const wide = textWidth(label);
    const tab = { id: `stop-${i}`, label, x: left - (gap >> 1), y: tall ? 15 : 0, width: wide + gap, height: 17 };
    left += wide + gap;
    return { ...tab, current: i === stop };
  });
  const top = tall ? 15 : bar;
  return [
    { id: "leave", label: "PARM, leave the vault", x: 0, y: 0, width: 36, height: top },
    ...tabs,
    { id: "sound", label: "Sound", pressed: soundOn, x: width - 20, y: 0, width: 20, height: top },
  ];
}

function drawSpeaker(picture, x, y, on, color) {
  polygon(picture, [[x, y + 2], [x + 2, y + 2], [x + 5, y - 1], [x + 5, y + 7], [x + 2, y + 5], [x, y + 5]], color);
  if (on) {
    rect(picture, x + 7, y + 2, 1, 3, color);
    rect(picture, x + 9, y, 1, 7, color);
  } else {
    line(picture, x + 7, y + 1, x + 11, y + 5, MUTED);
    line(picture, x + 11, y + 1, x + 7, y + 5, MUTED);
  }
}

export function drawBar(picture, view, controls, hovered = null) {
  const { width, tall, bar } = view;
  drawBoards(picture, 0, 0, width, bar, 0.62, tall ? 15 : 0);
  rect(picture, 0, bar - 2, width, 1, WOOD[5]);
  rect(picture, 0, bar - 1, width, 1, WOOD[1]);
  fill(picture, 0, bar, width, 4, (x, y) => ((4 - y) / 5 > threshold(x, y) ? INK : null));

  const over = (id, color) => (hovered === id ? GOLD : color);
  say(picture, 7, 4, "PARM", nameColor, { align: "left", outline: hovered === "leave" ? WOOD[4] : INK });
  for (const { id, label, x, y, width: wide, height, current } of controls) {
    if (!id.startsWith("stop-")) continue;
    const middle = x + wide / 2;
    const top = y + (tall ? 3 : 4);
    if (current) {
      const half = Math.ceil(textWidth(label) / 2) + 3;
      const left = Math.round(middle) - half;
      rect(picture, left - 1, top - 3, half * 2 + 2, 13, INK);
      fill(picture, left, top - 2, half * 2, 11, (column, row) =>
        shade(BRASS, 0.86 - row * 0.028, left + column, top + row),
      );
      drawText(picture, middle, top, label, INK);
    } else {
      say(picture, middle, top, label, over(id, WHITE));
    }
  }
  const sound = controls.find(({ id }) => id === "sound");
  drawSpeaker(picture, width - 15, 4, sound.pressed, over("sound", WHITE));
  say(picture, width - 22, 4, "Concept only", NOTICE, { align: "right" });
}

/** The buttons that walk to the place before and after this one. */
export function walkControls({ width, height, tall, bar }, stop) {
  const size = { y: tall ? bar + 6 : Math.round(height * 0.4), width: tall ? 18 : 13, height: tall ? 20 : 19 };
  const buttons = [];
  if (stop > 0) buttons.push({ id: "back", label: `Back to ${STOPS[stop - 1]}`, short: "<", x: 4, ...size });
  if (stop < STOPS.length - 1) {
    buttons.push({ id: "next", label: `Go to ${STOPS[stop + 1]}`, short: ">", x: width - size.width - 4, ...size });
  }
  return buttons;
}
