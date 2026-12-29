// Every wheel of the sample batch in one big cabinet. Pick one up to read its card.

import { TOTALS, WHEELS } from "./batch.js";
import { cheeseShades } from "./cheese.js";
import { GOLD, INK, LILAC, WHITE, WOOD, dim, drawBoards, drawCounter, fill, ramp, shade, speckle } from "./paint.js";
import { createPicture, glow, line, rect, rgb, stamp } from "./pixels.js";
import { say } from "./screen.js";

const BACK = ramp("#0a0612", "#160c22", "#241432", "#35203c");
const GOOD_NEWS = rgb("#8fe0a8");
const BAD_NEWS = rgb("#ff9aa5");
const RED = rgb("#d8435c");
const SHADES = cheeseShades(16);
const EDGE = { x: 6, y: 5 };
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const monthAndYear = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** How the shelves are divided. Each wheel has a cell of its own. */
export function cabinetLayout({ width, height, tall, bar }) {
  const columns = tall ? 9 : width >= 420 ? 21 : 15;
  const rows = Math.ceil(WHEELS.length / columns);
  const counter = height - (tall ? 84 : 60);
  const first = bar + (tall ? 33 : 7);
  const room = counter - first - 7;
  const cellWidth = tall ? 19 : 17;
  const cellHeight = Math.min(tall ? 18 : 17, Math.floor(room / rows));
  return {
    columns,
    rows,
    counter,
    cellWidth,
    cellHeight,
    x: (width - columns * cellWidth) >> 1,
    y: first + ((room - rows * cellHeight) >> 1),
  };
}

export function cabinetControls({ id }, view) {
  const { columns, cellWidth, cellHeight, x, y } = cabinetLayout(view);
  return WHEELS.map((wheel, i) => ({
    id: `shelf-${wheel.id}`,
    label: `Wheel ${wheel.id}${wheel.passed ? "" : ", cracked"}`,
    group: "wheels",
    columns,
    current: wheel.id === id,
    x: x + (i % columns) * cellWidth,
    y: y + Math.floor(i / columns) * cellHeight,
    width: cellWidth,
    height: cellHeight,
  }));
}

/** What the card of a wheel says. The first two lines are its name and how the test went. */
export function cabinetWords({ id }) {
  const { passed, grams, tokens, readyOn, storage } = WHEELS.find((wheel) => wheel.id === id);
  const card = [`Wheel ${id}`, passed ? "Passed the hammer test" : "Cracked. Not sold.", `${(grams / 1000).toFixed(1)} kg, ${tokens} tokens`];
  if (!passed) return [...card, "Taken out of storage"];
  const { aisle, shelf, place } = storage;
  return [...card, `Aisle ${aisle}, shelf ${shelf}, place ${place}`, `Ready in ${monthAndYear(readyOn)}`];
}

const NOTE = `A made-up batch: ${TOTALS.tapped} wheels, ${TOTALS.cracked} cracked.`;

/** The words on the counter as lines: { text, x, y, color, align, size }. */
export function cabinetLines(state, view) {
  const { tall, middle, height } = view;
  const { counter } = cabinetLayout(view);
  const [name, result, ...facts] = cabinetWords(state);
  const color = facts.length === 3 ? GOOD_NEWS : BAD_NEWS;
  if (tall) {
    const lines = [{ text: name, color: GOLD }, { text: result, color }, ...facts.map((text) => ({ text, color: WHITE }))];
    return [
      ...lines.map((entry, i) => ({ ...entry, x: middle, y: counter + 10 + i * 11 })),
      { text: "A made-up batch.", color: LILAC, x: middle, y: height - 12 },
    ];
  }
  return [
    { text: name, color: GOLD, x: middle - 134, y: counter + 10, align: "left", size: 2 },
    { text: result, color, x: middle - 134, y: counter + 28, align: "left" },
    ...facts.map((text, i) => ({ text, color: WHITE, x: middle + 8, y: counter + 10 + i * 11, align: "left" })),
    { text: NOTE, color: LILAC, x: middle, y: height - 12 },
  ];
}

// One wheel seen from the front, small enough for 103 of them to fit.
function drawSmallWheel(picture, { id, passed }, x, y, width, height, lit) {
  fill(picture, x, y, width, height, (column, row) => {
    if ((column < 1 || column > width - 2) && (row < 1 || row > height - 2)) return null;
    const across = column / (width - 1);
    let light = row < 2 ? 0.95 : 0.72 - Math.abs(across - 0.32) * 0.75 - (row / height) * 0.16;
    if (row >= 2 && row % 2 === 1 && speckle(column + id * 5, row) > 0.62) light -= 0.2;
    if (lit) light += 0.16;
    return shade(SHADES, passed ? light : light * 0.6, x + column, y + row);
  });
  if (passed) return;
  const middle = x + (width >> 1);
  line(picture, middle, y, middle - 2, y + (height >> 1), INK);
  line(picture, middle - 2, y + (height >> 1), middle + 1, y + height - 1, INK);
  rect(picture, x + width - 4, y + height - 4, 4, 4, INK);
  rect(picture, x + width - 3, y + height - 3, 2, 2, RED);
}

// Where a wheel sits inside its cell. A lifted one is a little higher.
function wheelBox({ x, y, width, height }, lift) {
  const tall = Math.min(11, height - 5);
  return [x + 2, y + height - 2 - tall - lift, width - 4, tall];
}

function paintCabinet(layout, cells) {
  const { columns, rows, cellWidth, cellHeight, x, y } = layout;
  const width = columns * cellWidth;
  const height = rows * cellHeight;
  const picture = createPicture(width + EDGE.x * 2, height + EDGE.y * 2);
  picture.pixels.fill(INK);
  drawBoards(picture, 1, 1, picture.width - 2, picture.height - 2, 0.6);
  fill(picture, EDGE.x, EDGE.y, width, height, (column, row) => {
    const down = row % cellHeight;
    if (down >= cellHeight - 2) {
      const front = down === cellHeight - 1 ? 0.28 : 0.8 - Math.abs(column / width - 0.5) * 0.4;
      return shade(WOOD, front, column, row);
    }
    const away = Math.hypot(column / width - 0.5, row / height - 0.4) * 0.5;
    return shade(BACK, 0.55 - away - (down / cellHeight) * 0.1 - (down < 2 ? 0.35 : 0), column, row);
  });
  cells.forEach((cell, i) => {
    const place = { ...cell, x: cell.x - x + EDGE.x, y: cell.y - y + EDGE.y };
    drawSmallWheel(picture, WHEELS[i], ...wheelBox(place, 0), false);
  });
  return picture;
}

let painted = null;
let paintedFor = "";

/** `state` is { id }, the wheel you picked up. `away` runs from 0, in place, to 1, out of sight. */
export function drawCabinet(picture, state, view, hovered = null, away = 0) {
  const layout = cabinetLayout(view);
  const cells = cabinetControls(state, view);
  const size = [view.width, view.height].join();
  if (size !== paintedFor) {
    painted = paintCabinet(layout, cells);
    paintedFor = size;
  }
  const up = Math.round(away * (layout.y + painted.height + 10));
  const drop = Math.round(away * 120);
  dim(picture, 0.4 * (1 - away));
  stamp(picture, painted, layout.x - EDGE.x, layout.y - EDGE.y - up);

  cells.forEach((cell, i) => {
    if (!cell.current && cell.id !== hovered) return;
    const [x, y, width, height] = wheelBox({ ...cell, y: cell.y - up }, cell.current ? 2 : 1);
    if (cell.current) {
      glow(picture, x + width / 2, y + height / 2, 17, 13, GOLD, 0.8);
      rect(picture, x - 1, y - 1, width + 2, height + 2, WHITE);
    }
    drawSmallWheel(picture, WHEELS[i], x, y, width, height, true);
  });

  drawCounter(picture, layout.counter + drop);
  for (const { text, x, y, color, align = "middle", size: large = 1 } of cabinetLines(state, view)) {
    say(picture, x, y + drop, text, color, { align, size: large });
  }
}
