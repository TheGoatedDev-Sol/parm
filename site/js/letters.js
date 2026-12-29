// A small pixel alphabet, for words that are part of the art.
//
// Each letter is a string with one character per row, from the top down. A row is a number from
// 0 to 31 written as 0-9 or A-V, and its five bits are the five pixels across. Capitals are 7 rows
// tall. Letters with a tail, such as g, have 2 more.

import { rect } from "./pixels.js";

const ROWS = {
  A: "EHHVHHH", B: "UHHUHHU", C: "EHGGGHE", D: "UHHHHHU", E: "VGGUGGV", F: "VGGUGGG", G: "EHGNHHF",
  H: "HHHVHHH", I: "E44444E", J: "72222IC", K: "HIKOKIH", L: "GGGGGGV", M: "HRLLHHH", N: "HPLJHHH",
  O: "EHHHHHE", P: "UHHUGGG", Q: "EHHHLID", R: "UHHUKIH", S: "FGGE11U", T: "V444444", U: "HHHHHHE",
  V: "HHHHHA4", W: "HHHLLLA", X: "HHA4AHH", Y: "HHA4444", Z: "V1248GV",
  a: "00E1FHF", b: "GGUHHHU", c: "00EHGHE", d: "11FHHHF", e: "00EHVGE", f: "68S8888", g: "00FHHHF1E",
  h: "GGUHHHH", i: "40C444E", j: "2062222IC", k: "GGIKOKI", l: "C44444E", m: "00QLLLL", n: "00UHHHH",
  o: "00EHHHE", p: "00UHHHUGG", q: "00FHHHF11", r: "00MPGGG", s: "00FGE1U", t: "88S8896", u: "00HHHJD",
  v: "00HHHA4", w: "00HHLLA", x: "00HA4AH", y: "00HHHHF1E", z: "00V248V",
  0: "EHJLPHE", 1: "4C4444E", 2: "EH1248V", 3: "V2421HE", 4: "26AIV22", 5: "VGU11HE", 6: "68GUHHE",
  7: "V124888", 8: "EHHEHHE", 9: "EHHF12C",
  ".": "00000CC", ",": "00000CC48", ":": "0CC0CC0", "!": "4444404", "?": "EH12404", "'": "448",
  "-": "000E", "+": "044V44", "=": "00V0V", "€": "69S8S96", "<": "248G842", ">": "8421248",
};
const SPACE_WIDTH = 3;
export const LETTER_HEIGHT = 7;

// Letters are as wide as their ink, so an i takes less room than an m.
function measure(rows) {
  const bits = [...rows].map((row) => Number.parseInt(row, 32));
  const ink = bits.reduce((all, row) => all | row, 0);
  const has = (column) => (ink & (16 >> column)) !== 0;
  const columns = [0, 1, 2, 3, 4].filter(has);
  return { bits, left: columns[0], width: columns.at(-1) - columns[0] + 1 };
}

const LETTERS = new Map(Object.entries(ROWS).map(([letter, rows]) => [letter, measure(rows)]));
LETTERS.set(" ", { bits: [], left: 0, width: SPACE_WIDTH });

const find = (letter) => LETTERS.get(letter) ?? LETTERS.get("?");

export const canWrite = (text) => [...text].every((letter) => LETTERS.has(letter));

export function textWidth(text, size = 1) {
  return [...text].reduce((width, letter) => width + find(letter).width + 1, -1) * size;
}

// Calls `paint` with the place of every inked pixel, counted from the top left of the text.
export function eachInk(text, paint) {
  let start = 0;
  for (const letter of text) {
    const { bits, left, width } = find(letter);
    bits.forEach((row, y) => {
      for (let x = 0; x < width; x++) if (row & (16 >> (x + left))) paint(start + x, y);
    });
    start += width + 1;
  }
}

const ALIGN = { left: 0, middle: 0.5, right: 1 };

/**
 * Writes one line of text. `x` is its left, middle or right edge, and `y` is the top of the capitals.
 * `color` can be a function of how far along the text a pixel is, from 0 to 1.
 */
export function drawText(picture, x, y, text, color, { size = 1, align = "middle", outline = null } = {}) {
  const width = textWidth(text, size);
  const left = Math.round(x - width * ALIGN[align]);
  if (outline !== null) {
    eachInk(text, (column, row) => {
      rect(picture, left + column * size - 1, y + row * size - 1, size + 2, size + 2, outline);
    });
  }
  eachInk(text, (column, row) => {
    const paint = typeof color === "function" ? color((column * size) / width) : color;
    rect(picture, left + column * size, y + row * size, size, size, paint);
  });
}

/** Breaks text into lines that fit the width. A word that is too long gets a line to itself. */
function fillLines(text, width) {
  const lines = [];
  for (const word of text.split(" ")) {
    const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
    if (lines.length > 0 && textWidth(longer) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Breaks text into as few lines as fit, and makes them about as long as each other, so no word is left alone. */
export function wrapText(text, width) {
  const { length } = fillLines(text, width);
  let narrow = width;
  while (narrow > 1 && fillLines(text, narrow - 1).length === length) narrow--;
  return fillLines(text, narrow);
}
