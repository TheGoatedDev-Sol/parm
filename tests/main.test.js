import assert from "node:assert/strict";
import { test } from "node:test";
import { createOpening } from "../site/js/opening.js";
import { createPicture } from "../site/js/pixels.js";
import { createNight } from "../site/js/scenery.js";
import { FakeElement, createPage } from "./page.js";

let copies = 0;

// Just enough of a browser to run the whole page script. Each call starts a fresh page.
async function openPage({ calm = false, canvasWorks = true, playWorks = true, hash = "", width = 1280, height = 720 } = {}) {
  const page = createPage();
  const it = { shown: 0, picture: null, now: 5000, plays: 0, backs: 0 };
  const make = (tag, parent, more) => {
    const element = Object.assign(page.createElement(tag), { tagName: tag.toUpperCase(), ...more });
    parent.append(element);
    return element;
  };
  const header = make("header", page.body, { clientWidth: width, clientHeight: height });
  const parts = {
    canvas: make("canvas", header, {
      getContext: () =>
        canvasWorks && {
          createImageData: (w, h) => (it.picture = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: () => it.shown++,
        },
    }),
    h1: make("h1", header, { offsetTop: 260, offsetHeight: 160 }),
    ".notice": make("p", header, { offsetHeight: 120 }),
    ".button": make("a", header),
    ".room": make("div", header, { hidden: true }),
  };
  parts[".spoken"] = make("p", parts[".room"]);
  const controls = make("div", parts[".room"]);
  header.querySelector = (selector) => parts[selector];
  parts[".room"].querySelector = () => controls;
  const video = make("video", page.body, {
    preload: "none",
    paused: true,
    muted: false,
    play: () => {
      it.plays++;
      video.paused = false;
      return playWorks ? Promise.resolve() : Promise.reject(new Error("not allowed"));
    },
    pause: () => (video.paused = true),
  });

  // The window stands around the page, so events that nobody stops end up there.
  const root = new FakeElement("window", page);
  root.append(page.body);
  const motion = { matches: calm };
  const history = [{ state: null, hash }];
  const location = { pathname: "/parm/", search: "", get hash() { return history.at(-1).hash; } };
  const hashOf = (url) => (url.includes("#") ? url.slice(url.indexOf("#")) : "");
  Object.assign(root, {
    devicePixelRatio: 1,
    AudioContext: undefined,
    matchMedia: () => motion,
    location,
    history: {
      get state() {
        return history.at(-1).state;
      },
      pushState: (state, _, url) => history.push({ state, hash: hashOf(url) }),
      replaceState: (state, _, url) => (history[history.length - 1] = { state, hash: hashOf(url) }),
      back: () => {
        it.backs++;
        history.pop();
        root.send("popstate");
      },
    },
  });
  page.documentElement = page.createElement("html");
  page.querySelector = (selector) => ({ ".opening": header, video })[selector];
  let next;
  Object.assign(globalThis, { window: root, document: page, requestAnimationFrame: (callback) => (next = callback) });
  Object.defineProperty(globalThis, "performance", { value: { now: () => it.now }, configurable: true, writable: true });
  await import(`../site/js/main.js?copy=${++copies}`);

  const find = (id) => controls.children.find((element) => element.dataset.id === id);
  return Object.assign(it, {
    page, header, parts, controls, video, motion, location, root, find,
    started: next !== undefined,
    frame(wait = 34) {
      it.now += wait;
      next?.(it.now);
    },
    run(seconds) {
      for (let i = 0; i < seconds * 10; i++) it.frame(100);
    },
    press(id) {
      assert.ok(find(id), `there is no ${id} button`);
      find(id).send("click");
      it.frame();
    },
    open() {
      parts[".button"].send("click");
      it.run(6);
    },
    key: (key, more) => (page.activeElement ?? page.body).send("keydown", { key, ...more }),
    words: () => parts[".spoken"].textContent,
    pixels: () => new Uint32Array(it.picture.data.buffer),
  });
}

test("the finished opening is drawn exactly around the words", async () => {
  const it = await openPage({ calm: true });
  it.frame();
  const { width, height } = it.picture;
  assert.deepEqual([width, height, it.page.documentElement.style["--pixel"]], [320, 180, "4px"]);
  const expected = createPicture(width, height);
  const night = createNight(width, height, 30);
  const opening = createOpening();
  night.drawSky(expected, 0);
  opening.drawMoon(expected, Infinity, 160, 85);
  night.drawLand(expected, 0);
  night.drawSnow(expected, 0);
  opening.drawName(expected, Infinity, 160, 85);
  assert.deepEqual(it.pixels(), expected.pixels);
});

test("the page starts with only the opening, and the video put away", async () => {
  const it = await openPage();
  it.frame();
  assert.ok(it.header.classes.has("drawn") && !it.header.classes.has("inside"));
  assert.ok(it.parts[".room"].hidden && it.video.hidden);
  assert.equal(it.video.parent, it.parts[".room"]);
  assert.equal(it.controls.children.length, 0);
  assert.ok(it.page.activeElement === it.page.body);
});

test("without a canvas the text version of the page is left alone", async () => {
  const it = await openPage({ canvasWorks: false });
  assert.equal(it.started, false);
  assert.equal(it.header.classes.size, 0);
  assert.equal(it.video.hidden, false);
  assert.equal(it.parts[".button"].send("click").prevented, false);
});

test("the opening is drawn at most 30 times a second", async () => {
  const it = await openPage();
  for (let i = 0; i < 60; i++) it.frame(1000 / 60);
  assert.ok(it.shown >= 29 && it.shown <= 32, `drawn ${it.shown} times`);
});

test("with less motion the opening is drawn once, and again only when something changes", async () => {
  const it = await openPage({ calm: true });
  it.run(2);
  const before = it.shown;
  it.run(2);
  assert.equal(it.shown, before);
  it.parts.h1.offsetTop += 40;
  it.frame();
  assert.equal(it.shown, before + 1);
  it.header.clientWidth = 900;
  it.frame();
  assert.equal(it.shown, before + 2);
});

test("the door opens the vault, and the first wheel gets the focus", async () => {
  const it = await openPage();
  it.frame();
  assert.equal(it.parts[".button"].send("click").prevented, true);
  it.frame();
  assert.equal(it.location.hash, "#vault");
  assert.ok(it.header.classes.has("inside") && !it.parts[".room"].hidden);
  assert.ok(it.page.activeElement === it.controls);
  it.run(1);
  assert.ok(it.page.activeElement === it.find("skip"));
  it.run(5);
  assert.match(it.page.activeElement.dataset.id, /^wheel-/);
  assert.match(it.words(), /Pick a wheel/);
});

test("a link straight to the vault skips the door, and leaving stays on the page", async () => {
  const it = await openPage({ hash: "#vault" });
  it.frame();
  assert.match(it.words(), /Pick a wheel/);
  it.press("leave");
  assert.deepEqual([it.location.hash, it.backs, it.parts[".room"].hidden], ["", 0, true]);
});

test("PARM, Escape and the Back button all lead back to the opening", async () => {
  for (const way of [(it) => it.press("leave"), (it) => it.key("Escape"), () => window.history.back()]) {
    const it = await openPage();
    it.open();
    way(it);
    it.frame();
    assert.deepEqual([it.location.hash, it.backs, it.parts[".room"].hidden], ["", 1, true]);
    assert.ok(!it.header.classes.has("inside"));
    assert.ok(it.page.activeElement === it.parts[".button"]);
    it.open();
    assert.ok(it.find("next"), "the vault should open again");
  }
});

test("walking by keyboard never leaves the focus on the way out", async () => {
  const it = await openPage({ hash: "#vault" });
  it.frame();
  for (let stop = 1; stop < 5; stop++) {
    // In the cabinet the arrow keys choose a wheel, so there you leave with the button.
    if (stop < 4) it.key("ArrowRight");
    else {
      it.find("next").focus();
      it.press("next");
    }
    it.run(1);
    assert.ok(it.page.activeElement === it.controls);
    it.run(1);
    const { id } = it.page.activeElement.dataset;
    assert.equal(id, ["", "curtain", "step-0", "shelf-37", "sources"][stop]);
  }
});

test("pressing Escape twice quickly goes back only once", async () => {
  const it = await openPage();
  it.open();
  it.root.history.back = () => it.backs++;
  it.key("Escape");
  it.key("Escape");
  assert.equal(it.backs, 1);
});

test("when the video ends while it has the focus, the curtain button gets it", async () => {
  const it = await openPage({ hash: "#vault" });
  it.frame();
  it.press("stop-1");
  it.run(2);
  it.press("curtain");
  it.run(1.2);
  it.video.focus();
  it.video.send("ended");
  it.run(1.2);
  assert.ok(it.page.activeElement === it.find("curtain"));
});

test("arrow keys walk through the vault, but not out of a slider or with other keys held", async () => {
  const it = await openPage({ hash: "#vault" });
  it.frame();
  const stop = () => it.controls.children.find((element) => element.getAttribute("aria-current")).dataset.id;
  it.key("ArrowRight");
  it.run(2);
  assert.equal(stop(), "stop-1");
  it.key("ArrowRight", { altKey: true });
  it.root.send("keydown", { key: "ArrowRight", target: { tagName: "INPUT" } });
  it.root.send("keydown", { key: "ArrowRight", target: { tagName: "VIDEO" } });
  it.run(2);
  assert.equal(stop(), "stop-1");
  it.key("ArrowLeft");
  it.run(2);
  assert.equal(stop(), "stop-0");
});

test("keys do nothing before the vault is open", async () => {
  const it = await openPage();
  it.frame();
  it.key("ArrowRight");
  it.key("Escape");
  it.frame();
  assert.equal(it.backs, 0);
  assert.equal(it.controls.children.length, 0);
});

test("the video plays over the theatre's screen, and stops when you leave it", async () => {
  const it = await openPage({ hash: "#vault" });
  it.frame();
  assert.equal(it.video.preload, "none");
  it.press("stop-1");
  it.run(2);
  assert.equal(it.video.preload, "none", "walking past shouldn't load a large video");
  it.press("curtain");
  assert.equal(it.video.preload, "auto");
  assert.equal(it.plays, 0);
  it.run(1.2);
  assert.deepEqual([it.plays, it.video.hidden, it.video.muted, it.video.currentTime], [1, false, false, 0]);
  assert.match(it.video.style.width, /^\d+px$/);
  it.press("next");
  assert.deepEqual([it.video.hidden, it.video.paused], [true, true]);
});

test("the curtain closes after the video, and a muted vault plays it muted", async () => {
  const it = await openPage({ hash: "#vault" });
  it.frame();
  it.press("sound");
  it.press("stop-1");
  it.run(2);
  it.press("curtain");
  it.run(1.2);
  assert.equal(it.video.muted, true);
  it.video.send("ended");
  it.run(1.2);
  assert.equal(it.video.hidden, true);
  assert.equal(it.find("curtain").getAttribute("aria-label"), "Raise the curtain");
});

test("the sound button also turns the video's sound off and on while it plays", async () => {
  const it = await openPage({ hash: "#vault" });
  it.frame();
  it.press("stop-1");
  it.run(2);
  it.press("curtain");
  it.run(1.2);
  it.press("sound");
  assert.deepEqual([it.video.muted, it.video.paused], [true, false]);
  it.press("sound");
  assert.equal(it.video.muted, false);
  assert.equal(it.plays, 1, "the video shouldn't start over");
  it.video.muted = true;
  it.run(1);
  assert.equal(it.video.muted, true, "the video's own sound button should keep working");
});

test("opening the vault in a new tab is left to the browser", async () => {
  const it = await openPage();
  it.frame();
  for (const held of ["ctrlKey", "metaKey", "shiftKey"]) {
    assert.equal(it.parts[".button"].send("click", { [held]: true }).prevented, false);
  }
  it.frame();
  assert.equal(it.location.hash, "");
});

test("the mouse wheel walks one stop at a time, however long a trackpad keeps going", async () => {
  const it = await openPage();
  const wheel = (deltaY, more) => it.root.send("wheel", { deltaX: 0, deltaY, timeStamp: it.now, ...more });
  const stop = () => it.controls.children.find((element) => element.getAttribute("aria-current")).dataset.id;
  it.frame();
  wheel(100);
  it.open();
  assert.equal(stop(), "stop-0");
  for (let i = 0; i < 40; i++) {
    wheel(100);
    it.frame(100);
  }
  assert.equal(stop(), "stop-1");
  it.run(1);
  wheel(100, { ctrlKey: true });
  it.run(2);
  assert.equal(stop(), "stop-1", "that is how you zoom in");
  wheel(-100);
  it.run(2);
  assert.equal(stop(), "stop-0");
  wheel(-100);
  it.run(2);
  assert.equal(stop(), "stop-0");
  wheel(10, { deltaX: 90 });
  it.run(2);
  assert.equal(stop(), "stop-1");
});

test("a browser that won't start the video causes no error", async () => {
  const it = await openPage({ hash: "#vault", playWorks: false });
  it.frame();
  it.press("stop-1");
  it.run(2);
  it.press("curtain");
  it.run(1.2);
  await new Promise((done) => setImmediate(done));
  assert.equal(it.video.hidden, false);
});

test("inside, less motion means nothing is drawn until you do something", async () => {
  const it = await openPage({ hash: "#vault", calm: true });
  it.run(2);
  const before = it.shown;
  it.run(2);
  assert.equal(it.shown, before);
  const wheel = it.controls.children.find(({ dataset }) => dataset.id.startsWith("wheel-"));
  wheel.send("pointerenter", { pointerType: "mouse" });
  it.frame();
  assert.equal(it.shown, before + 1);
});

test("turning on less motion while the page is open takes effect right away", async () => {
  const it = await openPage();
  it.frame();
  it.parts[".button"].send("click");
  it.frame();
  it.motion.matches = true;
  it.frame();
  it.frame();
  assert.match(it.words(), /Pick a wheel/);
});

test("the art follows the mouse, but not a finger", async () => {
  const it = await openPage({ hash: "#vault" });
  it.run(1);
  const view = (clientX, pointerType) => {
    it.header.send("pointermove", { clientX, pointerType });
    it.run(2);
    return it.pixels().slice(320 * 30, 320 * 60);
  };
  const middle = view(640, "mouse");
  const moved = (pixels) => pixels.reduce((count, color, i) => count + (color !== middle[i] ? 1 : 0), 0);
  assert.ok(moved(view(1280, "mouse")) > 2000);
  assert.ok(moved(view(1280, "touch")) < 1500);
});

test("the buttons follow when the window changes size", async () => {
  const it = await openPage({ hash: "#vault" });
  it.frame();
  const before = it.find("sound").style.left;
  Object.assign(it.header, { clientWidth: 390, clientHeight: 844 });
  it.root.devicePixelRatio = 3;
  it.frame();
  assert.deepEqual([it.picture.width, it.picture.height], [195, 422]);
  assert.notEqual(it.find("sound").style.left, before);
});
