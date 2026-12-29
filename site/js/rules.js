/**
 * The rules of the PARM demo: steps, prices and what is allowed when.
 *
 * Nothing here draws or touches the page. A game is a frozen object, and every
 * action returns a new one. An action that isn't allowed right now returns the
 * same object unchanged, so fast clicking can't skip or repeat a step.
 *
 * Steps: pick -> tap -> verdict -> share -> age -> finish
 *                        |
 *                        +-> pick, when the wheel was cracked
 *
 * Money is kept in whole euro cents, so totals never drift by a cent.
 */

export const FIRST_MONTH = 12;
export const LAST_MONTH = 24;
export const WHEEL_KG = 40;
export const SPOTS = Object.freeze(["left", "middle", "right"]);

// Milan wholesale, week of 30 November 2026, without VAT. See docs/SOURCES.md.
// Both are from the same week, so the gap is not a forecast of what a wheel will gain.
const CENTS_PER_KG_FIRST = 1560;
const CENTS_PER_KG_LAST = 1893;
const STARTING_KG = 5;

const isWholeBetween = (value, low, high) =>
  Number.isInteger(value) && value >= low && value <= high;

/** Example price of 1 kg. Only months 12 and 24 are published prices, the rest are estimates. */
export function centsPerKg(month) {
  if (!isWholeBetween(month, FIRST_MONTH, LAST_MONTH)) {
    throw new RangeError(`Month must be a whole number from ${FIRST_MONTH} to ${LAST_MONTH}`);
  }
  const progress = (month - FIRST_MONTH) / (LAST_MONTH - FIRST_MONTH);
  return Math.round(CENTS_PER_KG_FIRST + (CENTS_PER_KG_LAST - CENTS_PER_KG_FIRST) * progress);
}

export function formatEuros(cents) {
  if (!Number.isInteger(cents) || cents < 0) {
    throw new RangeError("Cents must be a whole number, zero or more");
  }
  const euros = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+$)/g, ",");
  return `€${euros}.${String(cents % 100).padStart(2, "0")}`;
}

const isSpot = (spot) => isWholeBetween(spot, 0, SPOTS.length - 1);

const update = (game, changes) => Object.freeze({ ...game, ...changes });

/**
 * Starts a game with three wheels, exactly one of them cracked.
 * A wheel is { id, crackedSpot }, where crackedSpot is an index into SPOTS, or null.
 */
export function newGame(wheels) {
  const ids = new Set(wheels.map((wheel) => wheel.id));
  const idsAreValid = [...ids].every((id) => Number.isInteger(id) && id > 0);
  const cracked = wheels.filter((wheel) => wheel.crackedSpot !== null);
  const spotsAreValid = cracked.every((wheel) => isSpot(wheel.crackedSpot));
  if (wheels.length !== 3 || ids.size !== 3 || !idsAreValid || cracked.length !== 1 || !spotsAreValid) {
    throw new Error("A game needs three different wheels, exactly one of them cracked");
  }
  return Object.freeze({
    step: "pick",
    wheels: Object.freeze(wheels.map(({ id, crackedSpot }) => Object.freeze({ id, crackedSpot }))),
    rejectedId: null,
    wheel: null,
    tapped: Object.freeze([]),
    verdict: null,
    kg: null,
    month: null,
    outcome: null,
  });
}

export function pickWheel(game, id) {
  const wheel = game.wheels.find((candidate) => candidate.id === id);
  if (game.step !== "pick" || !wheel || id === game.rejectedId) return game;
  return update(game, { step: "tap", wheel, tapped: Object.freeze([]), verdict: null });
}

/** Whether a spot on the chosen wheel rings clean. A cracked spot sounds dull. */
export function ringsClean(game, spot) {
  return game.wheel !== null && isSpot(spot) && game.wheel.crackedSpot !== spot;
}

/** Tapping the same spot again is fine, but it only counts once. */
export function tapWheel(game, spot) {
  if (game.step !== "tap" || !isSpot(spot)) return game;
  if (game.tapped.includes(spot)) return game;
  return update(game, { tapped: Object.freeze([...game.tapped, spot]) });
}

/** The player's call. It needs at least one tap first. */
export function judgeWheel(game, saysGood) {
  if (game.step !== "tap" || game.tapped.length === 0 || typeof saysGood !== "boolean") return game;
  const passed = game.wheel.crackedSpot === null;
  return update(game, {
    step: "verdict",
    verdict: Object.freeze({ passed, correct: saysGood === passed }),
    rejectedId: passed ? game.rejectedId : game.wheel.id,
  });
}

/** After a cracked wheel, go back for another one. */
export function pickAgain(game) {
  if (game.step !== "verdict" || game.verdict.passed) return game;
  return update(game, { step: "pick", wheel: null, tapped: Object.freeze([]), verdict: null });
}

/** A wheel that passed becomes 40 tokens. This happens at month 12, before it ages further. */
export function splitWheel(game) {
  if (game.step !== "verdict" || !game.verdict.passed) return game;
  return update(game, { step: "share", kg: STARTING_KG, month: FIRST_MONTH });
}

export function chooseKg(game, kg) {
  if (game.step !== "share" || !isWholeBetween(kg, 1, WHEEL_KG)) return game;
  return update(game, { kg });
}

export function takeShare(game) {
  if (game.step !== "share") return game;
  return update(game, { step: "age" });
}

/** The slider can go back as well as forward, so people can compare months. */
export function setMonth(game, month) {
  if (game.step !== "age" || !isWholeBetween(month, FIRST_MONTH, LAST_MONTH)) return game;
  return update(game, { month });
}

export function sellShare(game) {
  if (game.step !== "age") return game;
  return update(game, { step: "finish", outcome: "cash" });
}

/** Cheese can only be claimed once it is fully aged. */
export function claimCheese(game) {
  if (game.step !== "age" || game.month !== LAST_MONTH) return game;
  return update(game, { step: "finish", outcome: "cheese" });
}

/**
 * What the player's share cost, and what cheese of its current age sells for at the
 * same example prices. Costs are not included, so show it as an example, never a promise.
 */
export function shareValue(game) {
  if (game.kg === null) return null;
  const paidCents = game.kg * centsPerKg(FIRST_MONTH);
  const worthCents = game.kg * centsPerKg(game.month);
  return Object.freeze({ paidCents, worthCents, gainCents: worthCents - paidCents });
}
