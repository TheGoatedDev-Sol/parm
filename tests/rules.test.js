import assert from "node:assert/strict";
import { test } from "node:test";
import * as rules from "../site/js/rules.js";

const CRACKED = 14;
const GOOD = 37;
const OTHER = 65;
const start = () =>
  rules.newGame([
    { id: GOOD, crackedSpot: null },
    { id: CRACKED, crackedSpot: 2 },
    { id: OTHER, crackedSpot: null },
  ]);
const atVerdict = (id, saysGood = true) =>
  rules.judgeWheel(rules.tapWheel(rules.pickWheel(start(), id), 0), saysGood);
const atShare = () => rules.splitWheel(atVerdict(GOOD));
const atAge = (kg = 5) => rules.takeShare(rules.chooseKg(atShare(), kg));

test("prices match the published ones at months 12 and 24", () => {
  assert.equal(rules.formatEuros(rules.centsPerKg(12)), "€15.60");
  assert.equal(rules.formatEuros(rules.centsPerKg(24)), "€18.93");
});

test("months in between follow a straight line", () => {
  assert.equal(rules.centsPerKg(15), 1643);
  assert.equal(rules.centsPerKg(18), 1727);
  assert.equal(rules.centsPerKg(21), 1810);
});

test("the example price rises every month and is always whole cents", () => {
  for (let month = 13; month <= 24; month++) {
    assert.ok(Number.isInteger(rules.centsPerKg(month)));
    assert.ok(rules.centsPerKg(month) > rules.centsPerKg(month - 1));
  }
});

test("prices outside months 12 to 24 are refused", () => {
  for (const month of [11, 25, 12.5, NaN, Infinity, "12", null, undefined]) {
    assert.throws(() => rules.centsPerKg(month), RangeError);
  }
});

test("money is written with two decimals and commas for thousands", () => {
  assert.equal(rules.formatEuros(0), "€0.00");
  assert.equal(rules.formatEuros(5), "€0.05");
  assert.equal(rules.formatEuros(62400), "€624.00");
  assert.equal(rules.formatEuros(75720), "€757.20");
  assert.equal(rules.formatEuros(99999), "€999.99");
  assert.equal(rules.formatEuros(100000), "€1,000.00");
  assert.equal(rules.formatEuros(6240000), "€62,400.00");
  assert.equal(rules.formatEuros(123456789), "€1,234,567.89");
  for (const cents of [-1, 1.5, NaN, "100"]) assert.throws(() => rules.formatEuros(cents), RangeError);
});

test("a game needs three different wheels with exactly one cracked", () => {
  const good = (id) => ({ id, crackedSpot: null });
  const bad = (id, crackedSpot = 0) => ({ id, crackedSpot });
  for (const wheels of [
    [],
    [good(1), bad(2)],
    [good(1), good(2), good(3)],
    [bad(1), bad(2), good(3)],
    [good(1), good(1), bad(2)],
    [good(1), good(2), bad(3, 3)],
    [good(1), good(2), bad(3, -1)],
    [good(1), good(2), { id: 3 }],
    [good(1), good("2"), bad(3)],
    [good(1), good(undefined), bad(3)],
    [good(1), good(0), bad(3)],
  ]) {
    assert.throws(() => rules.newGame(wheels));
  }
});

test("a full game can end in cheese", () => {
  const game = rules.claimCheese(rules.setMonth(atAge(5), 24));
  assert.equal(game.step, "finish");
  assert.equal(game.outcome, "cheese");
  assert.deepEqual(rules.shareValue(game), { paidCents: 7800, worthCents: 9465, gainCents: 1665 });
});

test("a full game can end in cash at any month", () => {
  for (let month = 12; month <= 24; month++) {
    const game = rules.sellShare(rules.setMonth(atAge(), month));
    assert.equal(game.outcome, "cash");
    assert.equal(game.month, month);
  }
});

test("selling straight away breaks even", () => {
  assert.equal(rules.shareValue(rules.sellShare(atAge(40))).gainCents, 0);
});

test("cheese can't be claimed before month 24", () => {
  for (let month = 12; month < 24; month++) {
    const game = rules.setMonth(atAge(), month);
    assert.equal(rules.claimCheese(game), game);
  }
});

test("a share is 1 to 40 whole kilos", () => {
  const game = atShare();
  assert.equal(rules.chooseKg(game, 1).kg, 1);
  assert.equal(rules.chooseKg(game, 40).kg, 40);
  for (const kg of [0, 41, -1, 2.5, NaN, "5", null]) assert.equal(rules.chooseKg(game, kg), game);
});

test("only the cracked spot sounds dull", () => {
  const cracked = rules.pickWheel(start(), CRACKED);
  assert.deepEqual([0, 1, 2].map((spot) => rules.ringsClean(cracked, spot)), [true, true, false]);
  const good = rules.pickWheel(start(), GOOD);
  assert.deepEqual([0, 1, 2].map((spot) => rules.ringsClean(good, spot)), [true, true, true]);
  assert.equal(rules.ringsClean(start(), 0), false);
  assert.equal(rules.ringsClean(good, 3), false);
});

test("a spot only counts once, and only real spots count", () => {
  const once = rules.tapWheel(rules.pickWheel(start(), GOOD), 1);
  assert.deepEqual(once.tapped, [1]);
  assert.equal(rules.tapWheel(once, 1), once);
  for (const spot of [-1, 3, 0.5, "0", null]) assert.equal(rules.tapWheel(once, spot), once);
});

test("judging needs a tap and a yes or no", () => {
  const untapped = rules.pickWheel(start(), GOOD);
  assert.equal(rules.judgeWheel(untapped, true), untapped);
  const tapped = rules.tapWheel(untapped, 0);
  assert.equal(rules.judgeWheel(tapped, undefined), tapped);
});

test("all four verdicts are right", () => {
  assert.deepEqual(atVerdict(GOOD, true).verdict, { passed: true, correct: true });
  assert.deepEqual(atVerdict(GOOD, false).verdict, { passed: true, correct: false });
  assert.deepEqual(atVerdict(CRACKED, false).verdict, { passed: false, correct: true });
  assert.deepEqual(atVerdict(CRACKED, true).verdict, { passed: false, correct: false });
});

test("a cracked wheel is out for good, and the next pick starts clean", () => {
  const verdict = atVerdict(CRACKED);
  assert.equal(rules.splitWheel(verdict), verdict);
  const again = rules.pickAgain(verdict);
  assert.equal(again.step, "pick");
  assert.equal(rules.pickWheel(again, CRACKED), again);
  const next = rules.pickWheel(again, OTHER);
  assert.equal(next.wheel.id, OTHER);
  assert.deepEqual(next.tapped, []);
  assert.equal(next.verdict, null);
});

test("a game can go on to the end after a cracked wheel", () => {
  let game = rules.pickWheel(rules.pickAgain(atVerdict(CRACKED)), OTHER);
  game = rules.splitWheel(rules.judgeWheel(rules.tapWheel(game, 1), true));
  game = rules.claimCheese(rules.setMonth(rules.takeShare(game), 24));
  assert.equal(game.outcome, "cheese");
  assert.equal(game.wheel.id, OTHER);
  assert.equal(game.rejectedId, CRACKED);
});

test("a wheel that passed can't be swapped for another", () => {
  const verdict = atVerdict(GOOD);
  assert.equal(rules.pickAgain(verdict), verdict);
});

test("picking a wheel that isn't there does nothing", () => {
  const game = start();
  assert.equal(rules.pickWheel(game, 999), game);
  assert.equal(rules.pickWheel(game, undefined), game);
});

test("no step can be skipped or repeated", () => {
  const actions = {
    pickWheel: [(game) => rules.pickWheel(game, GOOD), ["pick"]],
    tapWheel: [(game) => rules.tapWheel(game, 2), ["tap"]],
    judgeWheel: [(game) => rules.judgeWheel(game, true), ["tap"]],
    pickAgain: [rules.pickAgain, ["cracked"]],
    splitWheel: [rules.splitWheel, ["passed"]],
    chooseKg: [(game) => rules.chooseKg(game, 9), ["share"]],
    takeShare: [rules.takeShare, ["share"]],
    setMonth: [(game) => rules.setMonth(game, 24), ["age"]],
    sellShare: [rules.sellShare, ["age"]],
    claimCheese: [rules.claimCheese, ["age"]],
  };
  const states = {
    pick: start(),
    tap: rules.tapWheel(rules.pickWheel(start(), GOOD), 0),
    passed: atVerdict(GOOD),
    cracked: atVerdict(CRACKED),
    share: atShare(),
    age: rules.setMonth(atAge(), 24),
    finish: rules.sellShare(rules.setMonth(atAge(), 20)),
  };
  for (const [name, [act, allowed]] of Object.entries(actions)) {
    for (const [state, game] of Object.entries(states)) {
      const changed = act(game) !== game;
      assert.equal(changed, allowed.includes(state), `${name} during ${state}`);
    }
  }
});

test("a new game starts with nothing decided", () => {
  const { wheels, ...rest } = start();
  assert.equal(wheels.length, 3);
  assert.deepEqual(rest, {
    step: "pick", rejectedId: null, wheel: null, tapped: [], verdict: null, kg: null, month: null, outcome: null,
  });
});

test("going back for another wheel only remembers the cracked one", () => {
  assert.deepEqual(rules.pickAgain(atVerdict(CRACKED)), { ...start(), rejectedId: CRACKED });
});

test("a share starts at 5 kg in month 12", () => {
  assert.equal(atShare().kg, 5);
  assert.equal(atShare().month, 12);
});

test("every part of every game is locked", () => {
  const assertLocked = (value) => {
    if (value === null || typeof value !== "object") return;
    assert.ok(Object.isFrozen(value));
    Object.values(value).forEach(assertLocked);
  };
  assertLocked(rules.SPOTS);
  assertLocked(rules.shareValue(atAge()));
  for (const game of [start(), rules.pickWheel(start(), GOOD), atVerdict(GOOD), rules.pickAgain(atVerdict(CRACKED)), atShare(), atAge(), rules.sellShare(atAge())]) {
    assertLocked(game);
  }
});

test("games can't be changed from outside, and old ones stay as they were", () => {
  const game = start();
  const next = rules.pickWheel(game, GOOD);
  assert.equal(game.step, "pick");
  assert.throws(() => { game.step = "finish"; }, TypeError);
  assert.throws(() => { game.wheels[0].crackedSpot = 1; }, TypeError);
  assert.throws(() => { next.tapped.push(1); }, TypeError);
});

test("changing the original wheel list doesn't change the game", () => {
  const wheels = [{ id: 1, crackedSpot: null }, { id: 2, crackedSpot: 0 }, { id: 3, crackedSpot: null }];
  const game = rules.newGame(wheels);
  wheels[0].crackedSpot = 1;
  wheels.pop();
  assert.equal(game.wheels.length, 3);
  assert.equal(game.wheels[0].crackedSpot, null);
});

test("there is no share value before the wheel is split", () => {
  assert.equal(rules.shareValue(start()), null);
  assert.equal(rules.shareValue(atShare()).gainCents, 0);
});
