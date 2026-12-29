import assert from "node:assert/strict";
import { test } from "node:test";
import { DAIRY, TESTED_ON, TOTALS, WHEELS, findWheel, newGameFromBatch } from "../site/js/batch.js";
import { SPOTS, WHEEL_KG } from "../site/js/rules.js";

const passed = WHEELS.filter((wheel) => wheel.passed);
const cracked = WHEELS.filter((wheel) => !wheel.passed);

/** A repeatable stand-in for Math.random, so a failing test fails every time. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function addYears(date, years) {
  return `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;
}

test("103 wheels were tapped, 100 passed and they make 4,000 tokens", () => {
  assert.deepEqual(TOTALS, { tapped: 103, passed: 100, cracked: 3, tokens: 4000 });
  assert.equal(passed.length, 100);
  assert.equal(cracked.length, 3);
});

test("wheels are numbered 1 to 103 in order", () => {
  assert.deepEqual(WHEELS.map((wheel) => wheel.id), Array.from({ length: 103 }, (_, index) => index + 1));
});

test("the three cracked wheels are cracked in different spots", () => {
  assert.deepEqual(cracked.map((wheel) => [wheel.id, SPOTS[wheel.crackedSpot]]), [[14, "left"], [58, "right"], [91, "middle"]]);
});

test("every token is backed by at least 1 kg on test day", () => {
  for (const wheel of passed) {
    assert.equal(wheel.tokens, WHEEL_KG);
    assert.ok(wheel.grams >= wheel.tokens * 1000, `wheel ${wheel.id}`);
  }
});

test("weights are 40.4 to 42.0 kg in steps of 0.1", () => {
  const grams = WHEELS.map((wheel) => wheel.grams);
  assert.equal(Math.min(...grams), 40_400);
  assert.equal(Math.max(...grams), 42_000);
  assert.ok(grams.every((value) => value % 100 === 0));
});

test("a wheel's weight never changes between visits", () => {
  assert.deepEqual([1, 2, 3, 103].map((id) => findWheel(id).grams), [41_100, 41_800, 40_800, 41_100]);
});

test("cracked wheels have no tokens, no shelf and no ready date", () => {
  for (const wheel of cracked) {
    assert.equal(wheel.tokens, 0);
    assert.equal(wheel.storage, null);
    assert.equal(wheel.readyOn, null);
  }
});

test("dates are real, and wheels were at least 12 months old when tested", () => {
  assert.equal(TESTED_ON, "2026-12-15");
  for (const wheel of WHEELS) {
    assert.equal(new Date(`${wheel.madeOn}T00:00:00Z`).toISOString().slice(0, 10), wheel.madeOn);
    assert.ok(addYears(wheel.madeOn, 1) <= TESTED_ON, `wheel ${wheel.id}`);
  }
});

test("wheels are ready exactly 24 months after they were made", () => {
  for (const wheel of passed) assert.equal(wheel.readyOn, addYears(wheel.madeOn, 2));
});

test("15 wheels were made a day, from 1 to 7 December 2025", () => {
  const perDay = Object.groupBy(WHEELS, (wheel) => wheel.madeOn);
  assert.deepEqual(Object.entries(perDay).map(([day, wheels]) => [day, wheels.length]), [
    ["2025-12-01", 15], ["2025-12-02", 15], ["2025-12-03", 15], ["2025-12-04", 15],
    ["2025-12-05", 15], ["2025-12-06", 15], ["2025-12-07", 13],
  ]);
});

test("no two wheels share a place on the shelves", () => {
  const places = passed.map(({ storage }) => `${storage.aisle}-${storage.shelf}-${storage.place}`);
  assert.equal(new Set(places).size, passed.length);
  assert.deepEqual(findWheel(1).storage, { aisle: 1, shelf: 1, place: 1 });
  assert.deepEqual(findWheel(36).storage, { aisle: 1, shelf: 6, place: 6 });
  assert.deepEqual(findWheel(37).storage, { aisle: 2, shelf: 1, place: 1 });
  assert.deepEqual(findWheel(103).storage, { aisle: 3, shelf: 6, place: 1 });
});

test("wheels can be looked up by number", () => {
  assert.equal(findWheel(58).id, 58);
  for (const id of [0, 104, 1.5, "58", null, undefined]) assert.equal(findWheel(id), null);
});

test("every game has one cracked wheel and two good ones, all from this batch", () => {
  const random = seededRandom(1);
  for (let round = 0; round < 5000; round++) {
    const { wheels } = newGameFromBatch(random);
    assert.equal(new Set(wheels.map((wheel) => wheel.id)).size, 3);
    assert.equal(wheels.filter((wheel) => wheel.crackedSpot !== null).length, 1);
    for (const wheel of wheels) assert.equal(wheel.crackedSpot, findWheel(wheel.id).crackedSpot);
  }
});

test("games are fair: any cracked wheel, in any position, and every good wheel turns up", () => {
  const random = seededRandom(2);
  const rounds = 9000;
  const positions = [0, 0, 0];
  const crackedCounts = new Map();
  const goodSeen = new Set();
  for (let round = 0; round < rounds; round++) {
    const { wheels } = newGameFromBatch(random);
    const position = wheels.findIndex((wheel) => wheel.crackedSpot !== null);
    positions[position]++;
    crackedCounts.set(wheels[position].id, (crackedCounts.get(wheels[position].id) ?? 0) + 1);
    wheels.filter((wheel) => wheel.crackedSpot === null).forEach((wheel) => goodSeen.add(wheel.id));
  }
  for (const count of [...positions, ...crackedCounts.values()]) {
    assert.ok(Math.abs(count - rounds / 3) < 200, `${count} is too far from ${rounds / 3}`);
  }
  assert.equal(crackedCounts.size, 3);
  assert.equal(goodSeen.size, 100);
});

test("the lowest and highest random numbers still make a valid game", () => {
  assert.equal(newGameFromBatch(() => 0).step, "pick");
  assert.equal(newGameFromBatch(() => 1 - Number.EPSILON / 2).step, "pick");
  assert.equal(newGameFromBatch().step, "pick");
});

test("the batch is locked and clearly named as an example", () => {
  const assertLocked = (value) => {
    if (value === null || typeof value !== "object") return;
    assert.ok(Object.isFrozen(value));
    Object.values(value).forEach(assertLocked);
  };
  assertLocked(WHEELS);
  assertLocked(TOTALS);
  assert.equal(DAIRY, "Example Dairy");
});
