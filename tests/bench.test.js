import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { benchControls, benchLayout, benchLines, benchWords, drawBench } from "../site/js/bench.js";
import { canWrite, textWidth } from "../site/js/letters.js";
import { createPicture, rgb } from "../site/js/pixels.js";
import * as rules from "../site/js/rules.js";
import { divide } from "../site/js/screen.js";
import { SIZES, checkControls } from "./screens.js";

const START = rules.newGame([
  { id: 37, crackedSpot: null },
  { id: 91, crackedSpot: 2 },
  { id: 102, crackedSpot: null },
]);
const cracked = rules.tapWheel(rules.tapWheel(rules.pickWheel(START, 91), 0), 2);
const good = rules.tapWheel(rules.pickWheel(START, 37), 1);
const foundCrack = rules.judgeWheel(cracked, false);
const share = rules.splitWheel(rules.judgeWheel(good, true));
const all = rules.takeShare(rules.chooseKg(share, 40));
const aged = rules.setMonth(all, 24);

const still = (game, spot = null, since = Infinity) => ({ game, spot, since });
const STATES = {
  start: still(START),
  untapped: still(rules.pickWheel(START, 91)),
  clean: still(cracked, 0),
  dull: still(cracked, 2),
  foundCrack: still(foundCrack, 2),
  missedCrack: still(rules.judgeWheel(cracked, true), 2),
  rightlyGood: still(rules.judgeWheel(good, true), 1),
  wronglyBad: still(rules.judgeWheel(good, false), 1),
  again: still(rules.pickAgain(foundCrack)),
  share: still(rules.chooseKg(share, 40)),
  young: still(all),
  aged: still(aged),
  cash: still(rules.sellShare(aged)),
  cheese: still(rules.claimCheese(aged)),
};
const ids = (state, view = divide(320, 180)) => benchControls(state, view).map(({ id }) => id);
const eachState = (check) => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    for (const [name, state] of Object.entries(STATES)) check(state, view, `${name} at ${width}x${height}`);
  }
};
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

test("every button of every step fits at every size", () => {
  eachState((state, view) => checkControls(benchControls(state, view), view));
});

test("every word fits, can be written and is clear of the buttons and the other words", () => {
  eachState((state, view, where) => {
    const boxes = benchControls(state, view).map((control) => control.plate ?? control).filter(({ place }) => !place);
    const lines = benchLines(state, view);
    lines.forEach(({ text, y }, i) => {
      assert.ok(canWrite(text), text);
      const half = textWidth(text) / 2 + 1;
      assert.ok(half * 2 <= view.width, `"${text}" is too wide, ${where}`);
      assert.ok(y + 9 <= view.height, `"${text}" is off the screen, ${where}`);
      if (i > 0) assert.ok(y >= lines[i - 1].y + 9, `"${text}" is on top of another line, ${where}`);
      for (const box of boxes) {
        const apart = y + 9 <= box.y || y >= box.y + box.height + 1;
        const aside = view.middle + half <= box.x || view.middle - half >= box.x + box.width;
        assert.ok(apart || aside, `"${text}" touches ${box.id ?? "a plate"}, ${where}`);
      }
    });
  });
});

test("button labels fit on their buttons", () => {
  eachState((state, view, where) => {
    for (const control of benchControls(state, view)) {
      if (control.slider || control.place) continue;
      const { width } = control.plate ?? control;
      const label = control.short ?? control.label;
      assert.ok(textWidth(label) <= width - 2, `"${label}" is too wide, ${where}`);
    }
  });
});

test("each step offers exactly the moves the rules allow", () => {
  assert.deepEqual(ids(STATES.start), ["wheel-37", "wheel-91", "wheel-102"]);
  assert.deepEqual(ids(STATES.untapped), ["spot-0", "spot-1", "spot-2", "good", "cracked"]);
  assert.deepEqual(ids(STATES.foundCrack), ["another"]);
  assert.deepEqual(ids(STATES.rightlyGood), ["split"]);
  assert.deepEqual(ids(STATES.share), ["share", "take"]);
  assert.deepEqual(ids(STATES.young), ["age", "sell", "claim"]);
  assert.deepEqual(ids(STATES.cash), ["again"]);
  const disabled = (state) => benchControls(state, divide(320, 180)).filter((control) => control.disabled).map(({ id }) => id);
  assert.deepEqual(disabled(STATES.untapped), ["good", "cracked"]);
  assert.deepEqual(disabled(STATES.clean), []);
  assert.deepEqual(disabled(STATES.again), ["wheel-91"]);
  assert.deepEqual(disabled(STATES.young), ["claim"]);
  assert.deepEqual(disabled(STATES.aged), []);
});

test("nothing gives away which wheel is cracked before you find it", () => {
  const view = divide(320, 180);
  const draw = (crackedId) => {
    const wheels = [37, 91, 102].map((id) => ({ id, crackedSpot: id === crackedId ? 1 : null }));
    const pick = still(rules.newGame(wheels));
    const tap = still(rules.pickWheel(pick.game, 91));
    return [pick, tap].map((state) => {
      const picture = createPicture(320, 180);
      drawBench(picture, state, view);
      return [fingerprint(picture), benchWords(state), benchControls(state, view).map(({ label }) => label)];
    });
  };
  assert.deepEqual(draw(37), draw(91));
});

test("the words say what you heard, and spots remember it", () => {
  assert.match(benchWords(STATES.clean).join(" "), /clean ring.*left is solid/);
  assert.match(benchWords(STATES.dull).join(" "), /dull.*wrong on the right/);
  const labels = benchControls(STATES.dull, divide(320, 180)).slice(0, 3).map(({ label }) => label);
  assert.deepEqual(labels, ["Tap the left again, it rang clean", "Tap the middle", "Tap the right again, it sounded dull"]);
});

test("the verdict never tells you off for a wheel you judged right", () => {
  const heads = ["rightlyGood", "wronglyBad", "foundCrack", "missedCrack"].map((name) => benchWords(STATES[name])[0]);
  assert.equal(new Set(heads).size, 4);
  assert.match(heads[0], /right/);
  assert.match(heads[2], /found/);
});

test("only the first and last month are given as Milan prices, the rest as estimates", () => {
  for (let month = rules.FIRST_MONTH; month <= rules.LAST_MONTH; month++) {
    const game = rules.setMonth(rules.takeShare(share), month);
    const published = month === rules.FIRST_MONTH || month === rules.LAST_MONTH;
    for (const size of SIZES) {
      const view = divide(...size);
      const words = benchLines({ game, spot: null }, view).map(({ text }) => text).join(" ");
      assert.match(words, published ? /Example price, Milan/ : /Estimate between two Milan prices/);
      assert.ok(benchLines({ game, spot: null }, view).every(({ text }) => textWidth(text) <= view.width - 4), `${month} on ${size}`);
    }
    const sold = benchWords({ game: rules.sellShare(game), spot: null }).join(" ");
    assert.match(sold, published ? /Example, not a forecast/ : /Estimate, not a forecast/);
  }
});

test("every price comes with a warning that prices can fall", () => {
  for (const [name, state] of Object.entries(STATES)) {
    const words = benchWords(state).join(" ");
    if (words.includes("€")) assert.match(words, /Prices can fall\.$/, name);
  }
  assert.ok(benchWords(STATES.cash)[1].includes("€624.00 and got €757.20"));
  assert.ok(benchWords(STATES.young)[1].includes("€624.00"));
});

test("one token is one token, not one tokens", () => {
  const one = still(rules.chooseKg(share, 1));
  assert.equal(benchControls(one, divide(320, 180))[1].label, "Take 1 token");
  const sold = still(rules.sellShare(rules.takeShare(one.game)));
  assert.match(benchWords(sold)[0], /^1 token sold/);
});

test("sliders carry their range, value and words for screen readers", () => {
  const [kg] = benchControls(STATES.share, divide(320, 180));
  assert.deepEqual([kg.min, kg.max, kg.value, kg.text], [1, 40, 40, "40 tokens, 40 kg"]);
  const [age] = benchControls(STATES.aged, divide(320, 180));
  assert.deepEqual([age.min, age.max, age.value], [12, 24, 24]);
  assert.match(age.text, /24 months.*€18\.93/);
});

test("a bench that is still below the screen leaves the aisle alone, except its light", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const picture = createPicture(width, height);
    picture.pixels.fill(rgb("#32205f"));
    drawBench(picture, STATES.start, view, null, height);
    const top = picture.pixels.slice(0, width * 10);
    assert.ok(top.every((color) => color === rgb("#32205f")), `${width}x${height}`);
  }
  assert.equal(benchLayout(divide(320, 180), 50).top - benchLayout(divide(320, 180)).top, 50);
});

test("every step looks the way it did when it was approved", () => {
  const prints = [[320, 180], [195, 422]].map(([width, height]) => {
    const view = divide(width, height);
    const all = createHash("sha256");
    const moving = [still(cracked, 2, 0.3), still(cracked, 0, 0.3), still(share, null, 0.4), still(STATES.cash.game, null, 0.4)];
    for (const state of [...Object.values(STATES), ...moving]) {
      const picture = createPicture(width, height);
      drawBench(picture, state, view, "good");
      all.update(new Uint8Array(picture.pixels.buffer));
    }
    return all.digest("hex").slice(0, 16);
  });
  assert.equal(prints[0], "097d336ac1ed0046");
  assert.equal(prints[1], "125f3d0d446c8b26");
});
