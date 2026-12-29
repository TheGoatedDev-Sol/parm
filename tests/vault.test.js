import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createPicture, rgb } from "../site/js/pixels.js";
import { newGame } from "../site/js/rules.js";
import { STOPS, divide } from "../site/js/screen.js";
import { createVault } from "../site/js/vault.js";
import { SIZES, checkControls } from "./screens.js";

const VIEW = divide(320, 180);
const SKY = rgb("#32205f");
const SOUNDS = ["ring", "thud", "click", "tick", "steps", "vaultDoor", "curtain", "coins", "tokens"];
const wheels = [{ id: 37, crackedSpot: null }, { id: 91, crackedSpot: 2 }, { id: 102, crackedSpot: null }];
const fingerprint = (picture) => createHash("sha256").update(new Uint8Array(picture.pixels.buffer)).digest("hex").slice(0, 16);

// A vault with a clock that only moves when told to, and a list of the sounds it made.
function setUp({ calm = false, inside = true } = {}) {
  const heard = [];
  const sound = { on: true, ...Object.fromEntries(SOUNDS.map((name) => [name, () => heard.push(name)])) };
  sound.hush = () => (heard.length = 0);
  const vault = createVault({ sound, calm, newGame: () => newGame(wheels) });
  const picture = createPicture(320, 180);
  const it = {
    vault,
    sound,
    heard,
    picture,
    now: 100,
    wait: (seconds) => (it.now += seconds),
    press: (...ids) => ids.forEach((id) => vault.press(id, VIEW, it.now)),
    ids: () => vault.controls(VIEW, it.now).map(({ id }) => id),
    words: () => vault.words(it.now),
    draw(options) {
      vault.draw(picture, it.now, (target) => target.pixels.fill(SKY), options);
      return fingerprint(picture);
    },
  };
  if (inside) vault.enter(it.now, true);
  return it;
}

test("nothing can be pressed, heard or read before the vault is opened", () => {
  const it = setUp({ inside: false });
  it.press("next", "sound", "wheel-37");
  assert.deepEqual([it.ids(), it.words(), it.heard, it.vault.inside], [[], "", [], false]);
  it.draw();
  assert.ok(it.picture.pixels.every((color) => color === SKY));
});

test("opening the door takes a few seconds, then you are at the bench", () => {
  const it = setUp({ inside: false });
  it.vault.enter(it.now);
  assert.deepEqual(it.heard, ["vaultDoor", "steps"]);
  assert.deepEqual(it.ids(), []);
  it.wait(1);
  assert.deepEqual(it.ids(), ["skip"]);
  assert.equal(it.words(), "");
  it.wait(4.7);
  assert.ok(it.ids().includes("wheel-37"));
  assert.match(it.words(), /Pick a wheel/);
});

test("the door can be skipped, but not by the second half of a double click", () => {
  const it = setUp({ inside: false });
  it.vault.enter(it.now);
  it.wait(0.3);
  it.press("skip");
  assert.ok(!it.ids().includes("wheel-37"));
  it.wait(0.6);
  it.press("skip");
  assert.ok(it.ids().includes("wheel-37"));
});

test("the whole game can be played, from the crack to the cheese", () => {
  const it = setUp();
  it.press("wheel-91", "spot-0", "spot-2");
  assert.match(it.words(), /dull/);
  it.press("cracked");
  assert.match(it.words(), /found the crack/);
  it.press("another", "wheel-37", "spot-1", "good", "split");
  it.vault.slide("share", 12, it.now);
  it.press("take", "claim");
  assert.match(it.words(), /12 months old/);
  it.vault.slide("age", 24, it.now);
  it.press("claim");
  assert.match(it.words(), /^12 kg of parmesan is yours/);
  it.press("again");
  assert.match(it.words(), /Pick a wheel/);
});

test("good cheese rings, a crack thuds, and tapping again is heard again", () => {
  const it = setUp();
  it.press("wheel-91");
  it.heard.length = 0;
  it.press("spot-0", "spot-2", "spot-2");
  assert.deepEqual(it.heard, ["ring", "thud", "thud"]);
});

test("each part of the game has its own sound", () => {
  const it = setUp();
  it.press("wheel-37", "spot-1", "good");
  it.heard.length = 0;
  it.press("split");
  it.vault.slide("share", 6, it.now);
  it.press("take", "sell");
  assert.deepEqual(it.heard, ["click", "tokens", "tick", "click", "click", "coins"]);
});

test("you can walk to every stop and back, and the words follow", () => {
  const it = setUp();
  const seen = [it.words()];
  for (let i = 1; i < STOPS.length; i++) {
    it.press("next");
    assert.equal(it.vault.stop, i);
    assert.equal(it.words(), "", "words before arriving");
    it.wait(1.8);
    seen.push(it.words());
  }
  assert.equal(new Set(seen).size, STOPS.length);
  assert.ok(seen.every((words) => words.length > 20));
  assert.ok(!it.ids().includes("next"));
  it.press("stop-0");
  it.wait(1.8);
  assert.equal(it.vault.stop, 0);
});

test("you can't turn around half way, and the bar stays put while you walk", () => {
  const it = setUp();
  it.press("stop-3");
  it.wait(0.5);
  it.press("stop-1", "back");
  assert.equal(it.vault.stop, 3);
  assert.deepEqual(it.ids(), ["leave", "stop-0", "stop-1", "stop-2", "stop-3", "stop-4", "sound", "back", "next"]);
  it.vault.walkTo(9, it.now + 5);
  it.vault.walkTo(-1, it.now + 5);
  assert.equal(it.vault.stop, 3);
});

test("the game waits for you while you look around", () => {
  const it = setUp();
  it.press("wheel-91", "spot-2", "next");
  it.wait(2);
  it.press("spot-1", "cracked");
  it.press("back");
  it.wait(2);
  assert.match(it.words(), /dull/);
  assert.ok(it.ids().includes("spot-1"));
});

test("the video shows only behind open curtains, and hides when you walk on or leave", () => {
  const it = setUp();
  const film = () => it.vault.film(VIEW, it.now);
  it.press("stop-1");
  it.wait(2);
  assert.equal(film(), null);
  it.press("curtain");
  assert.equal(film(), null);
  it.wait(1);
  assert.ok(Math.abs(film().width / film().height - 16 / 9) < 0.03);
  it.press("next");
  assert.equal(film(), null);
  it.wait(2);
  it.press("back");
  it.wait(2);
  assert.equal(film(), null, "the curtain should have closed");
  it.press("curtain");
  it.wait(1);
  it.vault.leave();
  assert.equal(film(), null);
});

test("the curtain closes when the video ends", () => {
  const it = setUp();
  it.press("stop-1");
  it.wait(2);
  it.press("curtain");
  it.wait(1);
  it.vault.endVideo(it.now);
  it.wait(1);
  assert.equal(it.vault.film(VIEW, it.now), null);
  it.vault.endVideo(it.now);
  assert.equal(it.heard.filter((name) => name === "curtain").length, 2);
});

test("steps of the story and wheels in the cabinet can be picked", () => {
  const it = setUp();
  it.press("stop-2");
  it.wait(2);
  it.press("step-3");
  assert.match(it.words(), /^4\. Age/);
  it.press("stop-3");
  it.wait(2);
  it.press("shelf-58");
  assert.match(it.words(), /Wheel 58\. Cracked\. Not sold\./);
  assert.doesNotMatch(it.words(), /\.\./);
});

test("skipping, muting and leaving stop the sounds that are still to come", () => {
  for (const act of [(it) => it.press("skip"), (it) => it.vault.leave()]) {
    const it = setUp({ inside: false });
    it.vault.enter(it.now);
    it.wait(1);
    assert.deepEqual(it.heard, ["vaultDoor", "steps"]);
    act(it);
    assert.deepEqual(it.heard, []);
  }
  const it = setUp();
  it.press("next", "sound");
  assert.ok(!it.heard.includes("steps"));
});

test("the sound button turns sound off and on", () => {
  const it = setUp();
  it.press("sound");
  assert.equal(it.sound.on, false);
  it.press("sound");
  assert.equal(it.sound.on, true);
});

test("leaving and coming back starts at the bench again, with the same game", () => {
  const it = setUp();
  it.press("wheel-91", "stop-4");
  it.wait(2);
  it.press("leave");
  assert.equal(it.vault.inside, false);
  it.vault.enter(it.now, true);
  assert.equal(it.vault.stop, 0);
  assert.ok(it.ids().includes("spot-0"));
});

test("unknown, missing and disabled controls do nothing", () => {
  const it = setUp();
  it.press("wheel-37");
  const before = it.words();
  it.press("good", "cracked", "nonsense", "claim", "step-2", "wheel-999");
  it.vault.slide("age", 20, it.now);
  it.vault.slide("nonsense", 3, it.now);
  assert.equal(it.words(), before);
});

test("the version changes with every press that matters, and not with time alone", () => {
  const it = setUp();
  const start = it.vault.version(it.now);
  it.wait(3);
  assert.equal(it.vault.version(it.now), start);
  it.press("wheel-37");
  const picked = it.vault.version(it.now);
  assert.notEqual(picked, start);
  it.press("next");
  const walking = it.vault.version(it.now);
  it.wait(2);
  assert.equal(new Set([picked, walking, it.vault.version(it.now)]).size, 3);
});

test("with less motion there is no door and no walking, only finished pictures", () => {
  const it = setUp({ calm: true, inside: false });
  it.vault.enter(it.now);
  assert.ok(it.ids().includes("wheel-37"));
  assert.deepEqual(it.heard, ["vaultDoor"]);
  it.press("stop-2");
  assert.match(it.words(), /^1\. Tap/);
  it.draw();
  it.wait(0.5);
  const still = it.draw();
  assert.equal(it.vault.isAnimating(), false);
  it.wait(3);
  assert.equal(it.draw({ mouse: 1 }), still);
});

test("every stop can be used at every size", () => {
  for (const [width, height] of SIZES) {
    const view = divide(width, height);
    const it = setUp();
    STOPS.forEach((_, stop) => {
      it.vault.walkTo(stop, it.now);
      it.wait(2);
      checkControls(it.vault.controls(view, it.now), view);
    });
  }
});

test("every moment fills the whole picture", () => {
  const it = setUp({ inside: false });
  it.vault.enter(it.now);
  const check = (moment) => {
    it.picture.pixels.fill(0);
    it.vault.draw(it.picture, it.now, () => {});
    assert.ok(it.picture.pixels.every((color) => color !== 0), moment);
  };
  it.draw();
  it.wait(0.45);
  for (const wait of [0.5, 1, 1, 0.8, 1, 0.5, 0.4, 1]) {
    check(`${it.now - 100} seconds after opening`);
    it.wait(wait);
  }
  for (let stop = 1; stop < STOPS.length; stop++) {
    it.press("next");
    for (const wait of [0.1, 0.3, 0.5, 0.4, 0.3, 0.5]) {
      it.wait(wait);
      check(`walking to ${STOPS[stop]}`);
    }
  }
});

test("a change fades in from what was on the screen", () => {
  const it = setUp();
  it.draw();
  it.wait(1);
  const before = it.draw();
  it.press("wheel-91");
  assert.equal(it.draw(), before, "the first frame should still be the old one");
  it.wait(0.2);
  const half = it.draw();
  it.wait(0.3);
  assert.equal(new Set([before, half, it.draw()]).size, 3);
});

test("a screen that changes size in the middle of a fade is no problem", () => {
  const it = setUp();
  it.draw();
  it.press("wheel-91");
  it.draw();
  const other = createPicture(195, 422);
  it.vault.draw(other, it.now + 0.1, () => {});
  assert.ok(other.pixels.every((color) => color !== 0));
});

test("sliders tick higher the farther they are", () => {
  const it = setUp();
  const ticks = [];
  it.sound.tick = (along) => ticks.push(along);
  it.press("wheel-37", "spot-1", "good", "split");
  it.vault.slide("share", 40, it.now);
  it.press("take");
  it.vault.slide("age", 18, it.now);
  it.vault.slide("age", 18, it.now);
  assert.deepEqual(ticks, [1, 0.5]);
});

test("with less motion, pictures are still drawn until the fade is over", () => {
  const it = setUp({ calm: true });
  assert.equal(it.vault.isAnimating(), true);
  it.draw();
  assert.equal(it.vault.isAnimating(), true);
  it.wait(1);
  it.draw();
  assert.equal(it.vault.isAnimating(), false);
  assert.equal(setUp().vault.isAnimating(), true);
});

test("the vault looks and moves the way it did when it was approved", () => {
  const it = setUp({ inside: false });
  const film = createHash("sha256");
  const shoot = (seconds, options) => {
    it.wait(seconds);
    film.update(it.draw(options));
  };
  it.draw();
  it.vault.enter(it.now);
  for (const wait of [0.5, 1, 1, 0.8, 0.9, 0.9, 0.5]) shoot(wait);
  it.press("wheel-91", "spot-2");
  shoot(0.3);
  shoot(0.7, { mouse: 1 });
  for (let stop = 1; stop < STOPS.length; stop++) {
    it.press("next");
    for (const wait of [0.2, 0.4, 0.4, 0.4, 0.2, 0.5, 0.3]) shoot(wait);
    it.press("curtain", "step-3", "shelf-58");
    for (let i = 0; i < 3; i++) shoot(0.4, { hovered: "back", mouse: -1 });
  }
  assert.equal(film.digest("hex").slice(0, 16), "0fe0d894582fc526");
});

test("a wheel you rightly call good is a right answer", () => {
  const it = setUp();
  it.press("wheel-37", "spot-1", "good");
  assert.match(it.words(), /You're right/);
});

test("the still pictures on a phone look the way they did when they were approved", () => {
  const view = divide(195, 422);
  const it = setUp({ calm: true, inside: false });
  const picture = createPicture(195, 422);
  const film = createHash("sha256");
  const show = () => {
    it.vault.draw(picture, it.now, (target) => target.pixels.fill(SKY));
    film.update(new Uint8Array(picture.pixels.buffer));
  };
  const act = (action) => {
    show();
    action();
    show();
    it.wait(0.2);
    show();
    it.wait(1);
  };
  act(() => it.vault.enter(it.now));
  act(() => it.vault.press("wheel-91", view, it.now));
  act(() => it.vault.press("spot-2", view, it.now));
  STOPS.slice(1).forEach(() => {
    act(() => it.vault.press("next", view, it.now));
    act(() => it.vault.press("curtain", view, it.now));
  });
  act(() => it.vault.leave());
  assert.equal(film.digest("hex").slice(0, 16), "5897d0543ee1f183");
});

test("the price board keeps its bars, and the story its moment, while they slide away", () => {
  for (const stop of [2, 4]) {
    const it = setUp();
    it.press(`stop-${stop}`);
    it.wait(6);
    it.vault.draw(it.picture, it.now, () => {});
    it.wait(1);
    it.vault.draw(it.picture, it.now, () => {});
    const before = it.picture.pixels.slice();
    it.press("stop-0");
    it.wait(0.001);
    it.vault.draw(it.picture, it.now, () => {});
    // The bar along the top is left out, because the chosen name in it does change.
    const from = 320 * 17;
    const changed = before.slice(from).filter((color, i) => color !== it.picture.pixels[from + i]).length;
    assert.ok(changed < 1500, `${changed} pixels jumped at stop ${stop}`);
  }
});

test("asking for less motion puts the aisle straight at once", () => {
  const draw = (it) => it.vault.draw(it.picture, it.now, () => {}, { mouse: 1 });
  const it = setUp();
  for (let i = 0; i < 40; i++) draw(it);
  it.vault.calm = true;
  draw(it);
  const straight = setUp({ calm: true });
  straight.wait(9);
  draw(straight);
  draw(straight);
  straight.wait(9);
  draw(straight);
  it.wait(9);
  draw(it);
  assert.equal(fingerprint(it.picture), fingerprint(straight.picture));
});
