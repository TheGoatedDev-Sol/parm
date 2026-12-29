import assert from "node:assert/strict";
import { test } from "node:test";
import { createOpening } from "../site/js/opening.js";
import { createPicture } from "../site/js/pixels.js";
import { createNight } from "../site/js/scenery.js";

let copies = 0;

// Just enough of a browser to run the whole page script. Each call starts a fresh page.
async function openPage({ calm = false, canvasWorks = true, playWorks = true } = {}) {
  let next;
  let shown = 0;
  let picture;
  let clicked;
  const watched = [];
  const context = {
    createImageData: (width, height) => (picture = { width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: () => shown++,
  };
  const card = { offsetWidth: 720, snow: null, querySelector: () => card.snow, prepend: (canvas) => (card.snow = canvas) };
  const heading = { offsetTop: 260, offsetHeight: 160 };
  const notice = { offsetHeight: 120 };
  const parts = {
    h1: heading,
    ".notice": notice,
    canvas: { style: {}, getContext: () => (canvasWorks ? context : null) },
    ".button": { addEventListener: (_, listener) => (clicked = listener) },
  };
  const header = {
    clientWidth: 1280,
    clientHeight: 720,
    bottom: 720,
    classes: [],
    classList: { add: (name) => header.classes.push(name) },
    getBoundingClientRect: () => ({ bottom: header.bottom }),
    querySelector: (selector) => parts[selector],
  };
  const motion = { matches: calm };
  const styles = {};
  let plays = 0;
  const video = { play: () => (plays++, playWorks ? Promise.resolve() : Promise.reject(new Error("not allowed"))) };
  const spareContext = { createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }), putImageData() {} };
  Object.assign(globalThis, {
    window: { devicePixelRatio: 1, matchMedia: () => motion },
    document: {
      documentElement: { style: { setProperty: (name, value) => (styles[name] = value) } },
      querySelector: (selector) => ({ ".opening": header, video })[selector],
      querySelectorAll: () => [card],
      createElement: () => ({ style: {}, setAttribute() {}, getContext: () => spareContext }),
    },
    requestAnimationFrame: (callback) => (next = callback),
    ResizeObserver: class {
      constructor(callback) {
        this.callback = callback;
      }
      observe(element) {
        watched.push([element, this.callback]);
      }
    },
  });
  await import(`../site/js/main.js?copy=${copies++}`);
  let now = 5000;
  return {
    header, heading, notice, motion, card, styles, watched,
    click: () => clicked(),
    plays: () => plays,
    running: () => next !== undefined,
    snapshot: () => Buffer.from(picture.data).toString("base64"),
    // Runs the page for a while on a 60 Hz screen and returns how many times it drew.
    run(seconds) {
      const before = shown;
      for (let i = 0; i < Math.round(seconds * 60); i++) next((now += 1000 / 60));
      return shown - before;
    },
  };
}

test("the scene is drawn about 30 times a second, whatever the screen can do", async () => {
  const page = await openPage();
  assert.deepEqual(page.header.classes, ["drawn"]);
  const drawn = page.run(2);
  assert.ok(drawn >= 58 && drawn <= 62, `${drawn} times in 2 seconds`);
  assert.equal(page.styles["--pixel"], "4px");
});

test("nothing is drawn while the scene is off screen, and it carries on afterwards", async () => {
  const page = await openPage();
  page.run(1);
  page.header.bottom = -10;
  assert.equal(page.run(1), 0);
  page.header.bottom = 40;
  assert.ok(page.run(1) > 25);
});

test("with less motion the finished scene is drawn once and stays still", async () => {
  const page = await openPage({ calm: true });
  assert.equal(page.run(3), 1);
  const finished = page.snapshot();
  const moving = await openPage();
  moving.run(0.5);
  assert.notEqual(moving.snapshot(), finished);
});

// Draws the 1280x720 page by hand: 4 screen pixels to an art pixel, the name in the middle of its heading.
function byHand(sceneTime, openingTime) {
  const picture = createPicture(320, 180);
  const night = createNight(320, 180, 30);
  const opening = createOpening();
  night.drawSky(picture, sceneTime);
  opening.drawMoon(picture, openingTime, 160, 85);
  night.drawLand(picture, sceneTime);
  night.drawSnow(picture, sceneTime);
  opening.drawName(picture, openingTime, 160, 85);
  return Buffer.from(picture.pixels.buffer).toString("base64");
}

test("the page shows the right moment, in the right place", async () => {
  const page = await openPage();
  page.run(1 / 60);
  assert.equal(page.snapshot(), byHand(0, 0));
  page.run(1.2);
  assert.equal(page.snapshot(), byHand(1.2, 1.2));
  const calm = await openPage({ calm: true });
  calm.run(0.1);
  assert.equal(calm.snapshot(), byHand(0, Infinity));
});

test("asking for less motion halfway through the opening still finishes it", async () => {
  const calm = await openPage({ calm: true });
  calm.run(0.1);
  const finished = calm.snapshot();
  const page = await openPage();
  page.run(0.5);
  page.motion.matches = true;
  assert.equal(page.run(1), 1);
  assert.equal(page.snapshot(), finished);
});

test("the art follows the words when they move, even with less motion", async () => {
  const page = await openPage({ calm: true });
  page.run(0.1);
  const before = page.snapshot();
  page.heading.offsetTop += 40;
  assert.equal(page.run(0.5), 1);
  const moved = page.snapshot();
  assert.notEqual(moved, before);
  page.notice.offsetHeight += 80;
  assert.equal(page.run(0.5), 1);
  assert.notEqual(page.snapshot(), moved);
});

test("snow is as wide as its card, even when only the card changes size", async () => {
  const page = await openPage();
  page.run(0.1);
  assert.equal(page.card.snow.width, 182);
  const [[element, resized]] = page.watched;
  assert.equal(element, page.card);
  page.card.offsetWidth = 400;
  resized();
  assert.equal(page.card.snow.width, 102);
});

test("without a canvas, the plain page is left as it is", async () => {
  const page = await openPage({ canvasWorks: false });
  assert.deepEqual(page.header.classes, []);
  assert.equal(page.running(), false);
  assert.equal(page.card.snow, null);
  page.click();
  assert.equal(page.plays(), 1);
});

test("the button plays the pitch, and a browser that says no doesn't cause an error", async () => {
  for (const playWorks of [true, false]) {
    const page = await openPage({ playWorks });
    page.click();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(page.plays(), 1);
  }
});
