// The bench where you play: pick a wheel, tap it, split it, let it age, then sell or claim.
//
// The rules live in rules.js. This only decides what each step looks like and what it says.

import { drawCrack, drawWheel, spotPlace } from "./cheese.js";
import { drawCoinPile, drawToken, drawWedges } from "./goods.js";
import { drawInspector, drawKnock, drawRaisedArm, drawTappingArm } from "./inspector.js";
import { drawText, textWidth, wrapText } from "./letters.js";
import {
  BRASS, GOLD, INK, LAMPLIGHT, LILAC, PAPER, WHITE, WOOD, castShadow, drawBoards, drawTag, fill, shade,
} from "./paint.js";
import { clamp, ellipse, glow, line, mix, rect, rgb, threshold } from "./pixels.js";
import {
  FIRST_MONTH, LAST_MONTH, SPOTS, WHEEL_KG, centsPerKg, formatEuros, ringsClean, shareValue,
} from "./rules.js";
import { drawButton, say } from "./screen.js";

const GREEN = rgb("#2e8b63");
const RED = rgb("#d8435c");
const GOOD_NEWS = rgb("#8fe0a8");
const BAD_NEWS = rgb("#ff9aa5");

const LINE_HEIGHT = 11;
const HIT = { from: 0.08, to: 0.6 };
const TOKENS_POP_UP = 0.8;
const PRICE_NOTE = "Example price, Milan, Nov 2026. Prices can fall.";
const ESTIMATE_NOTE = "Estimate between two Milan prices. Prices can fall.";
const SLIDER_ENDS = 8;

// Only the first and the last month have a published price.
const isEstimate = (month) => month > FIRST_MONTH && month < LAST_MONTH;

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Where everything on the bench goes. `panel` is the top of the front, where the words and buttons are.
 * `rise` is how far below its place the whole bench still is, in art pixels.
 */
export function benchLayout({ height, tall, short, middle }, rise = 0) {
  const top = (tall ? (short ? height - 150 : Math.round(height * 0.56)) : height - 76) + rise;
  const size = tall ? { radiusX: 58, radiusY: 17, height: 40 } : { radiusX: 52, radiusY: 14, height: 34 };
  const small = tall ? { radiusX: 26, radiusY: 8, height: 21 } : { radiusX: 34, radiusY: 10, height: 24 };
  const wheelX = middle + (tall ? 18 : 14);
  return {
    rise,
    top,
    bottom: height + rise,
    panel: top + (tall ? 20 : 15),
    size,
    small,
    wheelX,
    wheelY: top - size.height + (tall ? 0 : -3),
    smallY: top - small.height + 2,
    smallX: [-1, 0, 1].map((side) => middle + (tall ? 0 : 14) + side * (tall ? 58 : 78)),
    inspectorX: tall ? 27 : wheelX - size.radiusX - 57,
  };
}

function verdictWords({ verdict }) {
  const { passed, correct } = verdict;
  if (passed) return [correct ? "You're right, it's good." : "This one was fine.", "This wheel passes!"];
  return [correct ? "You found the crack!" : "Look, it's cracked.", "It can't become tokens."];
}

/** What the current step says. The first line is the headline. Screen readers get the same words. */
export function benchWords({ game, spot }) {
  const { step, kg, month } = game;
  if (step === "pick") {
    return game.rejectedId === null
      ? ["Pick a wheel to test.", "One of these three is cracked."]
      : ["Pick another wheel.", "These two are left."];
  }
  if (step === "tap") {
    if (spot === null) return ["Tap it with the hammer.", "Good cheese rings. A crack thuds."];
    return ringsClean(game, spot)
      ? ["Tok! A clean ring.", `The ${SPOTS[spot]} is solid.`]
      : ["Thud. That sounds dull.", `Something is wrong on the ${SPOTS[spot]}.`];
  }
  if (step === "verdict") return verdictWords(game);
  if (step === "share") return [`${WHEEL_KG} kg is now ${WHEEL_KG} tokens.`, "1 token = 1 kg of this wheel."];
  const { paidCents, worthCents } = shareValue(game);
  if (step === "age") return [`${month} months old`, `Your ${kg} kg: ${formatEuros(worthCents)}`, isEstimate(month) ? ESTIMATE_NOTE : PRICE_NOTE];
  if (game.outcome === "cash") {
    return [
      `${plural(kg, "token")} sold at ${month} months.`,
      `You paid ${formatEuros(paidCents)} and got ${formatEuros(worthCents)}.`,
      isEstimate(month) ? "Estimate, not a forecast. Prices can fall." : "Example, not a forecast. Prices can fall.",
    ];
  }
  return [
    `${kg} kg of parmesan is yours.`,
    `You paid ${formatEuros(paidCents)}. Now it sells for ${formatEuros(worthCents)}.`,
    "Demo only, not a forecast. Prices can fall.",
  ];
}

function pickControls({ game }, layout, { tall }) {
  const { small, smallX, smallY, panel } = layout;
  const width = tall ? 54 : 70;
  const plateY = panel + (tall ? 42 : 32);
  const plateHeight = tall ? 22 : 16;
  return game.wheels.map(({ id }, i) => {
    const cracked = id === game.rejectedId;
    const x = smallX[i] - width / 2;
    const y = smallY - small.radiusY - 4;
    return {
      id: `wheel-${id}`,
      label: cracked ? `Wheel ${id}, cracked` : `Test wheel ${id}`,
      short: cracked ? "Cracked" : `Wheel ${id}`,
      disabled: cracked,
      x,
      y,
      width,
      height: plateY + plateHeight + 2 - y,
      plate: { x: x + 2, y: plateY, width: width - 4, height: plateHeight },
    };
  });
}

function tapControls({ game }, layout, { tall, middle, width: screenWidth }) {
  const { size, wheelX, wheelY, panel } = layout;
  const width = tall ? 34 : 30;
  const spots = SPOTS.map((name, i) => {
    const { x, y } = spotPlace(wheelX, wheelY, size, name);
    const heard = ringsClean(game, i) ? "it rang clean" : "it sounded dull";
    return {
      id: `spot-${i}`,
      label: game.tapped.includes(i) ? `Tap the ${name} again, ${heard}` : `Tap the ${name}`,
      x: x - width / 2,
      y: y - 16,
      width,
      height: 36,
      place: { x, y },
    };
  });
  const disabled = game.tapped.length === 0;
  const button = tall
    ? { y: panel + 44, width: (screenWidth - 28) >> 1, height: 24 }
    : { y: panel + 33, width: 84, height: 16 };
  return [
    ...spots,
    { id: "good", label: "It's good", disabled, x: middle - 4 - button.width, ...button },
    { id: "cracked", label: "It's cracked", disabled, x: middle + 4, ...button },
  ];
}

function sliderControls({ game }, { panel }, view) {
  const { tall, short, middle, width: screenWidth } = view;
  const { step, kg, month } = game;
  const width = tall ? screenWidth - 20 : 204;
  const x = middle - (width >> 1);
  const y = panel + (tall ? (short ? 30 : 36) : step === "share" ? 28 : 15);
  const slider = { id: step, slider: true, x, y, width, height: tall ? 18 : 13 };
  const buttonY = y + (tall ? (short ? 24 : 28) : 17);
  if (step === "share") {
    const button = tall ? { width: screenWidth - 36, height: 24 } : { width: 110, height: 13 };
    return [
      { ...slider, label: "How many tokens to take", min: 1, max: WHEEL_KG, value: kg, text: `${plural(kg, "token")}, ${kg} kg` },
      { id: "take", label: `Take ${plural(kg, "token")}`, x: middle - (button.width >> 1), y: buttonY, ...button },
    ];
  }
  const early = month < LAST_MONTH;
  const price = formatEuros(centsPerKg(month));
  const wide = (screenWidth - 28) >> 1;
  const sell = { id: "sell", label: `Sell now for ${formatEuros(shareValue(game).worthCents)}`, short: "Sell now" };
  const claim = { id: "claim", label: early ? "Cheese at 24 months" : "Claim cheese", short: early ? "Cheese at 24" : "Claim cheese", disabled: early };
  const row = tall ? { y: buttonY + (short ? 0 : 2), width: wide, height: 24 } : { y: buttonY, width: 98, height: 13 };
  return [
    { ...slider, label: "Age of the cheese", min: FIRST_MONTH, max: LAST_MONTH, value: month, text: `${month} months, ${isEstimate(month) ? "estimated" : "example"} price ${price} per kg` },
    { ...sell, x: middle - 4 - row.width, ...row },
    { ...claim, x: middle + 4, ...row },
  ];
}

/** Everything that can be pressed right now. `state` is { game, spot, since }. */
export function benchControls(state, view, layout = benchLayout(view)) {
  const { step, verdict } = state.game;
  if (step === "pick") return pickControls(state, layout, view);
  if (step === "tap") return tapControls(state, layout, view);
  if (step === "share" || step === "age") return sliderControls(state, layout, view);
  const [id, label] =
    step === "finish" ? ["again", "Play again"] : verdict.passed ? ["split", "Split it into tokens"] : ["another", "Pick another wheel"];
  const width = view.tall ? view.width - 36 : 128;
  const height = view.tall ? 24 : 15;
  const y = layout.panel + (view.tall ? (step === "finish" ? 78 : 44) : step === "finish" ? 43 : 33);
  return [{ id, label, x: view.middle - (width >> 1), y, width, height }];
}

/** The slider's groove, filled up to its value. `value` and `mark` place things along it. */
function drawSlider(picture, control, drawKnob) {
  const { x, y, width, height, min, max, value } = control;
  const left = x + SLIDER_ENDS;
  const length = width - SLIDER_ENDS * 2;
  const top = y + Math.round(height / 2) - 3;
  const at = (amount) => left + Math.round((length * (amount - min)) / (max - min));
  rect(picture, left - 2, top - 1, length + 4, 7, INK);
  fill(picture, left, top, length, 5, (column, row) =>
    left + column < at(value) ? shade(BRASS, 0.5 + (column / length) * 0.4 - row * 0.05, left + column, top + row) : WOOD[0],
  );
  drawKnob(at(value), top + 2);
  return { top, at };
}

/** The same words as lines on the bench: { text, y, color }. Long ones are broken to fit. */
export function benchLines(state, view, { panel, bottom } = benchLayout(view)) {
  const { step, verdict } = state.game;
  const words = benchWords(state);
  const headline = step !== "verdict" ? GOLD : verdict.passed ? GOOD_NEWS : BAD_NEWS;
  const colors = [headline, WHITE, LILAC];
  const lines = [];
  const add = (from, to, start) => {
    let y = start;
    words.slice(from, to).forEach((text, i) => {
      for (const part of wrapText(text, view.width - 12)) {
        lines.push({ text: part, y, color: colors[from + i] });
        y += LINE_HEIGHT;
      }
    });
  };
  const start = panel + (view.tall ? (view.short ? 7 : 11) : 6);
  if (step !== "age") add(0, 3, start);
  else if (view.tall) {
    add(0, 2, start);
    add(2, 3, bottom - 23);
  } else {
    lines.push({ text: `${words[0]}. ${words[1]}`, y: start, color: GOLD });
    add(2, 3, bottom - 11);
  }
  return lines;
}

function drawBenchTop(picture, { width, height, tall }, { top, panel }) {
  drawBoards(picture, 0, top, width, panel - top, 0.74);
  rect(picture, 0, top, width, 1, WOOD[6]);
  drawBoards(picture, 0, panel, width, height - panel, 0.4, tall ? 26 : 17);
  rect(picture, 0, panel, width, 1, WOOD[6]);
  rect(picture, 0, panel + 1, width, 2, WOOD[1]);
}

// Everything away from the bench falls into shadow, so your eye goes to the work.
function darkenEdges(picture, { width, height, middle }, { top, rise }) {
  fill(picture, 0, 0, width, height, (x, y) => {
    const distance = Math.hypot((x - middle) / (width * 0.62), (y - top + 40) / (height * 0.6));
    if (distance <= 0.72 + threshold(x, y) * 0.7 + rise / 60) return null;
    return mix(picture.pixels[y * width + x], INK, 0.42);
  });
}

function drawPick(picture, { game }, view, layout, controls, hovered) {
  const { small, smallX, smallY, top } = layout;
  game.wheels.forEach(({ id, crackedSpot }, i) => {
    const lift = hovered === controls[i].id && !controls[i].disabled ? 3 : 0;
    castShadow(picture, smallX[i] + 3, top + 4, small.radiusX + 6, small.radiusY);
    if (lift) glow(picture, smallX[i], smallY + 8, small.radiusX * 1.5, 34, GOLD, 0.5);
    drawWheel(picture, smallX[i], smallY - lift, small, FIRST_MONTH);
    if (id === game.rejectedId) drawCrack(picture, smallX[i], smallY, small, SPOTS[crackedSpot]);
    drawButton(picture, { ...controls[i], ...controls[i].plate }, hovered);
  });
}

// A small sign for each spot: a white ring to tap, then a green tick or a red cross for what you heard.
function drawSpot(picture, { x, y }, heard, hovered) {
  const color = heard === null ? (hovered ? GOLD : WHITE) : heard ? GREEN : RED;
  ellipse(picture, x, y, 6, 6, INK);
  ellipse(picture, x, y, 5, 5, color);
  if (heard === null) {
    ellipse(picture, x, y, 3, 3, INK);
    ellipse(picture, x, y, 1, 1, color);
  } else if (heard) {
    line(picture, x - 3, y, x - 1, y + 2, WHITE);
    line(picture, x - 1, y + 2, x + 3, y - 2, WHITE);
  } else {
    line(picture, x - 2, y - 2, x + 2, y + 2, WHITE);
    line(picture, x + 2, y - 2, x - 2, y + 2, WHITE);
  }
}

function drawBigWheel(picture, layout, month) {
  const { size, wheelX, wheelY, top } = layout;
  castShadow(picture, wheelX + 6, top + 5, size.radiusX + 12, size.radiusY - 2);
  drawWheel(picture, wheelX, wheelY, size, month);
}

const isHitting = (game, spot, since) => game.step === "tap" && spot !== null && since >= HIT.from && since < HIT.to;

// The inspector leans over to reach the spots farther away.
const leanFor = (spot, { tall }) => (tall ? [0, 4, 14] : [0, 8, 26])[spot];

function drawTap(picture, { game, spot, since }, view, layout, controls, hovered) {
  const { inspectorX, top, wheelX, wheelY, size } = layout;
  const hitting = isHitting(game, spot, since);
  drawBigWheel(picture, layout, FIRST_MONTH);
  SPOTS.forEach((_, i) => {
    const { id, place } = controls[i];
    const known = game.tapped.includes(i) && (i !== spot || since >= HIT.to);
    if (!(hitting && i === spot)) drawSpot(picture, place, known ? ringsClean(game, i) : null, hovered === id);
  });
  if (!hitting) return;
  const { x, y } = controls[spot].place;
  const clean = ringsClean(game, spot);
  drawKnock(picture, x, y, clean);
  drawTappingArm(picture, inspectorX + leanFor(spot, view), top + 2, x, y);
  const word = clean ? "TOK!" : "thud";
  drawText(picture, wheelX + 6, wheelY - size.radiusY - 18, word, clean ? GOLD : LILAC, { size: 2, outline: INK });
}

function drawSign(picture, view, layout, title, note, color) {
  const { wheelX, wheelY, size } = layout;
  const width = 68;
  // On a wide screen the button for walking on is at the same height, so the tag stays clear of it.
  const x = view.tall ? view.width - width - 6 : Math.min(wheelX + size.radiusX + 18, view.width - width - 21);
  const y = view.tall ? Math.max(view.bar + 34, wheelY - 64) : wheelY - 28;
  drawTag(picture, x, y, width, 31, wheelX + Math.round(size.radiusX * 0.62), wheelY - 2);
  const large = textWidth(title, 2) <= width - 4;
  drawText(picture, x + width / 2, y + (large ? 4 : 7), title, color, { size: large ? 2 : 1 });
  drawText(picture, x + width / 2, y + 20, note, WOOD[3]);
}

function drawVerdict(picture, { game }, view, layout) {
  const { passed } = game.verdict;
  drawBigWheel(picture, layout, FIRST_MONTH);
  if (!passed) drawCrack(picture, layout.wheelX, layout.wheelY, layout.size, SPOTS[game.wheel.crackedSpot]);
  drawSign(picture, view, layout, passed ? "PASS" : "CRACK", `Wheel ${game.wheel.id}`, passed ? GREEN : RED);
}

function drawShare(picture, { game, since }, view, { top, rise }, controls) {
  const { tall, middle, bar } = view;
  const across = tall ? 8 : 10;
  const rows = WHEEL_KG / across;
  const gap = tall ? 21 : 18;
  const left = middle + (tall ? 0 : 34) - ((across - 1) * gap) / 2;
  const last = tall ? Math.min(top - 24, Math.round((bar + 30 + top + rise) / 2) + ((rows - 1) * gap) / 2) : top - 16;
  const shown = Math.round(WHEEL_KG * clamp(since / TOKENS_POP_UP));
  for (let i = 0; i < shown; i++) {
    const column = i % across;
    const row = Math.floor(i / across);
    const bob = Number.isFinite(since) ? Math.sin(since * 2 + column * 0.7 + row) * 1.2 : 0;
    drawToken(picture, left + column * gap, last - (rows - 1 - row) * gap + bob, i < game.kg, i < game.kg && i % 4 === 1);
  }
  drawSlider(picture, controls[0], (x, y) => drawToken(picture, x, y, true));
}

function drawAge(picture, { game }, view, layout, controls) {
  const { month } = game;
  drawBigWheel(picture, layout, month);
  drawSign(picture, view, layout, formatEuros(centsPerKg(month)), "per kg", GREEN);
  const { top, at } = drawSlider(picture, controls[0], (x, y) => {
    drawWheel(picture, x, y - 3, { radiusX: 9, radiusY: 3, height: 6 }, month);
  });
  for (let mark = FIRST_MONTH; mark <= LAST_MONTH; mark++) rect(picture, at(mark), top + 7, 1, mark % 6 ? 2 : 4, WOOD[6]);
  if (view.tall) return;
  say(picture, controls[0].x - 4, top - 1, `${FIRST_MONTH}`, PAPER, { align: "right" });
  say(picture, controls[0].x + controls[0].width + 4, top - 1, `${LAST_MONTH}`, PAPER, { align: "left" });
}

function drawFinish(picture, { game, since }, { middle, tall }, { top }) {
  const x = middle + (tall ? 12 : 0);
  glow(picture, x, top - 30, 90, 70, LAMPLIGHT, 0.4);
  if (game.outcome === "cash") drawCoinPile(picture, x, top + 9, game.kg);
  else drawWedges(picture, x, top + 9, 1.3);
  if (!Number.isFinite(since)) return;
  // A little burst of crumbs and sparks, falling as they fade.
  for (let i = 0; i < 26 && since < 1.4; i++) {
    const angle = (i / 26) * Math.PI * 2;
    const reach = (30 + ((i * 37) % 40)) * Math.min(1, since * 2.2);
    const fall = since * since * 46;
    rect(picture, x + Math.cos(angle) * reach, top - 28 + Math.sin(angle) * reach * 0.7 + fall, 2, 2, i % 3 ? GOLD : LILAC);
  }
}

// Where the inspector is. On a tall screen there is no room next to three wheels, so they stand behind.
function inspectorPlace({ game, spot, since }, view, { inspectorX, smallX }) {
  if (view.tall && game.step === "share") return null;
  if (game.step === "pick") return view.tall ? view.middle - 8 : smallX[0] - 52;
  return isHitting(game, spot, since) ? inspectorX + leanFor(spot, view) : inspectorX;
}

const DRAW_STEP = {
  pick: drawPick,
  tap: drawTap,
  verdict: drawVerdict,
  share: drawShare,
  age: drawAge,
  finish: drawFinish,
};

/** Draws the bench over the aisle. `hovered` is the id of the control under the mouse, or null. */
export function drawBench(picture, state, view, hovered = null, rise = 0) {
  const { step } = state.game;
  const layout = benchLayout(view, rise);
  const controls = benchControls(state, view, layout);
  darkenEdges(picture, view, layout);
  if (step !== "share") glow(picture, layout.wheelX, layout.wheelY + 10, layout.size.radiusX * 2, 74, LAMPLIGHT, 0.34);
  const inspector = inspectorPlace(state, view, layout);
  if (inspector !== null) {
    drawInspector(picture, inspector, layout.top + 2);
    if (!isHitting(state.game, state.spot, state.since)) drawRaisedArm(picture, inspector, layout.top + 2);
  }
  drawBenchTop(picture, view, layout);
  DRAW_STEP[step](picture, state, view, layout, controls, hovered);
  for (const { text, y, color } of benchLines(state, view, layout)) say(picture, view.middle, y, text, color);
  for (const control of controls) {
    if (!control.slider && !control.place && !control.plate) drawButton(picture, control, hovered);
  }
}
