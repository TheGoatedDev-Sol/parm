/**
 * A made-up batch of parmesan, to show what a buyer should be able to check.
 *
 * None of this is real: there is no such dairy and there are no such wheels.
 * The batch is the same on every visit, so a wheel's record never changes.
 */

import { WHEEL_KG, newGame } from "./rules.js";

export const DAIRY = "Example Dairy";
export const TESTED_ON = "2026-12-15";

const WHEELS_TAPPED = 103;
const WHEELS_MADE_PER_DAY = 15;
const PLACES_PER_SHELF = 6;
const SHELVES_PER_AISLE = 6;

// Wheel number -> where the crack is, as an index into SPOTS in rules.js.
const CRACKED = new Map([[14, 0], [58, 2], [91, 1]]);

const decemberDate = (year, day) => `${year}-12-${String(day).padStart(2, "0")}`;

/**
 * Weight on the day of the hammer test, from 40.4 to 42.0 kg in steps of 0.1.
 * It is never under 40 kg, so each token is backed by 1 kg of cheese on that day.
 * Cheese loses weight as it ages, so this says nothing about month 24.
 */
const weightInGrams = (id) => 40_400 + ((id * 7) % 17) * 100;

/** Wheels fill the shelves in order, so no two share a place. */
function storagePlace(id) {
  const index = id - 1;
  const shelfIndex = Math.floor(index / PLACES_PER_SHELF);
  return Object.freeze({
    aisle: Math.floor(shelfIndex / SHELVES_PER_AISLE) + 1,
    shelf: (shelfIndex % SHELVES_PER_AISLE) + 1,
    place: (index % PLACES_PER_SHELF) + 1,
  });
}

function makeWheel(id) {
  const day = Math.floor((id - 1) / WHEELS_MADE_PER_DAY) + 1;
  const crackedSpot = CRACKED.get(id) ?? null;
  const passed = crackedSpot === null;
  return Object.freeze({
    id,
    crackedSpot,
    passed,
    grams: weightInGrams(id),
    tokens: passed ? WHEEL_KG : 0,
    madeOn: decemberDate(2025, day),
    readyOn: passed ? decemberDate(2027, day) : null,
    storage: passed ? storagePlace(id) : null,
  });
}

export const WHEELS = Object.freeze(
  Array.from({ length: WHEELS_TAPPED }, (_, index) => makeWheel(index + 1)),
);

const passedWheels = WHEELS.filter((wheel) => wheel.passed);
const crackedWheels = WHEELS.filter((wheel) => !wheel.passed);

export const TOTALS = Object.freeze({
  tapped: WHEELS.length,
  passed: passedWheels.length,
  cracked: crackedWheels.length,
  tokens: passedWheels.reduce((sum, wheel) => sum + wheel.tokens, 0),
});

export function findWheel(id) {
  return WHEELS.find((wheel) => wheel.id === id) ?? null;
}

/** Shuffles a copy of the list. Every order is equally likely. */
function shuffled(list, random) {
  const copy = [...list];
  for (let last = copy.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [copy[last], copy[other]] = [copy[other], copy[last]];
  }
  return copy;
}

/** Starts a game with one cracked wheel and two good ones from this batch, in random order. */
export function newGameFromBatch(random = Math.random) {
  const [cracked] = shuffled(crackedWheels, random);
  const [first, second] = shuffled(passedWheels, random);
  return newGame(shuffled([cracked, first, second], random));
}
