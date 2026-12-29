import assert from "node:assert/strict";
import { test } from "node:test";
import { LETTER_HEIGHT, canWrite, drawText, eachInk, textWidth, wrapText } from "../site/js/letters.js";
import { createPicture } from "../site/js/pixels.js";

const EVERY_LETTER = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:!?'-+=€<>";
const inkOf = (text) => {
  const ink = [];
  eachInk(text, (x, y) => ink.push(`${x},${y}`));
  return ink;
};
const rows = ({ width, height, pixels }) =>
  Array.from({ length: height }, (_, y) => [...pixels.slice(y * width, (y + 1) * width)].map((color) => (color ? color : " ")).join(""));

test("every letter exists, looks different and stays inside its own width", () => {
  assert.ok(canWrite(`${EVERY_LETTER} `));
  const shapes = new Set();
  for (const letter of EVERY_LETTER) {
    const ink = inkOf(letter);
    shapes.add(ink.join(" "));
    const xs = ink.map((place) => Number(place.split(",")[0]));
    assert.equal(Math.min(...xs), 0, letter);
    assert.equal(Math.max(...xs), textWidth(letter) - 1, letter);
  }
  assert.equal(shapes.size, EVERY_LETTER.length);
});

test("capitals and numbers are all the same height, and only tails go lower", () => {
  for (const letter of EVERY_LETTER) {
    const lowest = Math.max(...inkOf(letter).map((place) => Number(place.split(",")[1])));
    if (/[A-Z0-9€]/.test(letter)) assert.equal(lowest, LETTER_HEIGHT - 1, letter);
    else assert.ok(lowest <= LETTER_HEIGHT + 1, letter);
    if (/[gjpqy,]/.test(letter)) assert.ok(lowest >= LETTER_HEIGHT, letter);
  }
});

test("a letter looks the way it was drawn", () => {
  const picture = createPicture(5, 7);
  drawText(picture, 0, 0, "R", 1, { align: "left" });
  assert.deepEqual(rows(picture), ["1111 ", "1   1", "1   1", "1111 ", "1 1  ", "1  1 ", "1   1"]);
});

test("text has one pixel between letters and none at the end", () => {
  assert.equal(textWidth("H"), 5);
  assert.equal(textWidth("HH"), 11);
  assert.equal(textWidth("Hi"), 9);
  assert.equal(textWidth("H H"), 15);
  assert.equal(textWidth("HH", 3), 33);
});

test("text can start at a point, end at it or sit around it", () => {
  const columns = (align) => {
    const picture = createPicture(40, 7);
    drawText(picture, 20, 0, "HH", 1, { align });
    const xs = [...picture.pixels].flatMap((color, i) => (color ? [i % 40] : []));
    return [Math.min(...xs), Math.max(...xs)];
  };
  assert.deepEqual(columns("left"), [20, 30]);
  assert.deepEqual(columns("right"), [9, 19]);
  assert.deepEqual(columns("middle"), [15, 25]);
});

test("an outline goes all the way around, under the letters", () => {
  const picture = createPicture(7, 9);
  drawText(picture, 1, 1, "I", 1, { align: "left", outline: 2 });
  assert.deepEqual(rows(picture).slice(0, 4), ["22222  ", "21112  ", "22122  ", " 212   "]);
});

test("larger text has larger pixels, in the same places", () => {
  const small = createPicture(13, 9);
  const large = createPicture(39, 27);
  drawText(small, 1, 1, "R!", (along) => (along < 0.6 ? 1 : 2), { align: "left" });
  drawText(large, 3, 3, "R!", (along) => (along < 0.6 ? 1 : 2), { align: "left", size: 3 });
  const enlarged = rows(small).flatMap((row) => Array(3).fill([...row].map((color) => color.repeat(3)).join("")));
  assert.deepEqual(rows(large), enlarged);
  const outlined = createPicture(20, 20);
  drawText(outlined, 1, 1, "I", 1, { align: "left", size: 2, outline: 3 });
  assert.deepEqual(rows(outlined).slice(0, 4).map((row) => row.trimEnd()), ["33333333", "31111113", "31111113", "33311333"]);
});

test("a color can change along the text", () => {
  const picture = createPicture(11, 7);
  drawText(picture, 0, 0, "HH", (along) => (along < 0.5 ? 1 : 2), { align: "left" });
  assert.equal(rows(picture)[0], "1   1 2   2");
});

test("text that runs off the picture is cut, never wrapped around", () => {
  const cut = createPicture(3, 7);
  drawText(cut, 0, 0, "H", 1, { align: "left" });
  assert.equal(rows(cut)[3], "111");
  assert.equal(rows(cut)[4], "1  ");
});

test("a letter that is missing shows as a question mark", () => {
  assert.equal(canWrite("PARM ☃"), false);
  assert.deepEqual(inkOf("☃"), inkOf("?"));
});

test("long text breaks between words, and every word survives", () => {
  const text = "The cheese stays in storage until it is 24 months old.";
  for (const width of [60, 100, 180]) {
    const lines = wrapText(text, width);
    assert.equal(lines.join(" "), text);
    assert.ok(lines.every((line) => textWidth(line) <= width), `a line is wider than ${width}`);
    assert.ok(lines.length <= Math.ceil(textWidth(text) / width) + 1, "more lines than it needs");
  }
  assert.deepEqual(wrapText("Hippopotamus is long", 20), ["Hippopotamus", "is", "long"]);
  assert.deepEqual(wrapText("Short", 180), ["Short"]);
});

test("the last line is never one lonely word when the lines could be even", () => {
  const text = "You paid €312.00. Now it sells for €378.60.";
  assert.deepEqual(wrapText(text, textWidth("You paid €312.00. Now it sells for")), ["You paid €312.00. Now", "it sells for €378.60."]);
});
