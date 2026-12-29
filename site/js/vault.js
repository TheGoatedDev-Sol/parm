// Everything that happens once you open the vault: the door, walking from stop to stop, and what each press does.
//
// This knows nothing about the page. It is told the time and what was pressed, and it can be asked for its
// controls, its words and a drawing. All times are in seconds.

import { drawAisle, drawDust, drawLamps, lookFrom } from "./aisle.js";
import { newGameFromBatch } from "./batch.js";
import { benchControls, benchWords, drawBench } from "./bench.js";
import { cabinetControls, cabinetWords, drawCabinet } from "./cabinet.js";
import { createDoor } from "./door.js";
import { clamp, createPicture, ease, threshold } from "./pixels.js";
import { TITLE, drawPrices, pricesControls, pricesLines } from "./prices.js";
import {
  FIRST_MONTH, LAST_MONTH, WHEEL_KG, centsPerKg, chooseKg, claimCheese, formatEuros, judgeWheel, pickAgain, pickWheel,
  ringsClean, sellShare, setMonth, splitWheel, takeShare, tapWheel,
} from "./rules.js";
import { STOPS, barControls, divide, drawBar, drawButton, walkControls } from "./screen.js";
import { STEPS, STILL_MOMENTS, drawStory, storyControls } from "./story.js";
import { drawTheatre, screenBox, theatreControls } from "./theatre.js";

const [PLAY, WATCH, HOW, WHEELS, PRICES] = STOPS.keys();

// The door swings open, you step through it, and then you walk up to the bench.
const DOOR = { opens: [0.4, 2.1], through: [2.1, 3.5], walk: [3.5, 5.3], bench: [4.9, 5.6] };
const SKIP_AFTER = 0.8;

// One stop slides out of the way, you walk, and the next one slides in.
const WALK = { leave: [0, 0.35], go: [0.3, 1.35], arrive: [1.2, 1.75] };
const FIRST_STOP = 5.5;
const STOP_GAP = 5.2;
const DOORSTEP = 1.2;

const HAMMER_LANDS = 0.1;
const CURTAIN_SECONDS = 0.9;
const FADE_SECONDS = 0.4;
const LAMP_POWER = 0.85;
const SWAY = 5;

const within = (time, [from, to]) => clamp((time - from) / (to - from));
const placeOf = (stop) => FIRST_STOP + stop * STOP_GAP;

// Slides past its place a little and settles back.
function settle(t) {
  const x = t - 1;
  return 1 + 2.2 * x * x * x + 1.2 * x * x;
}

function eyeFor({ width, height, tall }) {
  const eye = lookFrom(width, height, tall ? 0.27 : 0.32);
  return tall ? { ...eye, zoom: height * 0.4 } : eye;
}

/**
 * `sound` is what createSound returns. `calm` is true for people who asked for less motion: they get
 * finished pictures that fade into each other. `newGame` can be replaced to know which wheel is cracked.
 */
export function createVault({ sound, newGame = newGameFromBatch, calm = false }) {
  let inside = false;
  let enteredAt = 0;
  let stop = PLAY;
  let from = PLAY;
  let walkedAt = -Infinity;
  // When this stop came into view, and the one before it, which keeps its own time while it slides away.
  let arrivedAt = -Infinity;
  let cameFromAt = -Infinity;
  let bench = { game: newGame(), spot: null, at: -Infinity };
  let story = { step: 0, at: 0 };
  let wheelId = 37;
  let curtain = { playing: false, from: 0, at: -Infinity };
  let changes = 0;
  let sway = 0;
  let wantsFade = false;
  let fade = null;
  let door = null;
  let aisle = null;
  let aisleKey = "";

  const enterTime = (now) => (vault.calm ? Infinity : now - enteredAt);
  const walkTime = (now) => (vault.calm ? Infinity : now - walkedAt);
  const isEntering = (now) => inside && enterTime(now) < DOOR.bench[1];
  const isWalking = (now) => walkTime(now) < WALK.arrive[1];
  const isMoving = (now) => isEntering(now) || isWalking(now);

  function curtainAt(now) {
    if (vault.calm) return curtain.playing ? 1 : 0;
    return clamp(curtain.from + ((curtain.playing ? 1 : -1) * (now - curtain.at)) / CURTAIN_SECONDS);
  }

  function moveCurtain(playing, now) {
    if (playing === curtain.playing) return;
    curtain = { playing, from: curtainAt(now), at: now };
    sound.curtain();
  }

  // Moves the game on. The new step fades in, except while you are only tapping or sliding.
  function play(game, now, { spot = null, fades = true } = {}) {
    if (game === bench.game && spot === null) return;
    bench = { game, spot, at: now };
    wantsFade ||= fades;
  }

  function tap(spot, now) {
    const { game } = bench;
    if (game.step !== "tap") return;
    play(tapWheel(game, spot), now, { spot, fades: false });
    const wait = vault.calm ? 0 : HAMMER_LANDS;
    if (ringsClean(game, spot)) sound.ring(wait);
    else sound.thud(wait);
  }

  const PRESS = {
    leave: () => vault.leave(),
    skip: () => {
      enteredAt = -Infinity;
      sound.hush();
    },
    sound: () => {
      sound.on = !sound.on;
      sound.hush();
      sound.click();
    },
    back: (now) => vault.walkTo(stop - 1, now),
    next: (now) => vault.walkTo(stop + 1, now),
    curtain: (now) => moveCurtain(!curtain.playing, now),
    good: (now) => play(judgeWheel(bench.game, true), now),
    cracked: (now) => play(judgeWheel(bench.game, false), now),
    another: (now) => play(pickAgain(bench.game), now),
    split: (now) => {
      play(splitWheel(bench.game), now);
      sound.tokens();
    },
    take: (now) => play(takeShare(bench.game), now),
    sell: (now) => {
      play(sellShare(bench.game), now);
      sound.coins();
    },
    claim: (now) => {
      play(claimCheese(bench.game), now);
      sound.coins(3);
    },
    again: (now) => play(newGame(), now),
  };
  const QUIET = ["sound", "curtain", "skip", "leave", "back", "next", "spot", "stop"];

  function pressNumbered(kind, number, now) {
    if (kind === "stop") vault.walkTo(number, now);
    else if (kind === "spot") tap(number, now);
    else if (kind === "wheel") play(pickWheel(bench.game, number), now);
    else if (kind === "shelf") wheelId = number;
    else if (kind === "step" && number !== story.step) {
      story = { step: number, at: now };
      wantsFade = true;
    }
  }

  function stopControls(view) {
    if (stop === PLAY) return benchControls(bench, view);
    if (stop === WATCH) return theatreControls(curtain, view);
    if (stop === HOW) return storyControls(story, view);
    if (stop === WHEELS) return cabinetControls({ id: wheelId }, view);
    return pricesControls({}, view);
  }

  // The bar and the walking buttons are marked, because they are there at every stop.
  const listControls = (view, now) => [
    ...[...barControls(view, stop, sound.on), ...walkControls(view, stop)].map((control) => ({ ...control, nav: true })),
    ...(isMoving(now) ? [] : stopControls(view)),
  ];

  function drawStop(picture, view, which, away, now, hovered) {
    const seconds = vault.calm ? 0 : now;
    const since = which === stop ? arrivedAt : cameFromAt;
    if (which === PLAY) {
      const state = { ...bench, since: vault.calm ? Infinity : now - bench.at };
      drawBench(picture, state, view, hovered, Math.round(away * view.height * 0.75));
    } else if (which === WATCH) {
      drawTheatre(picture, { playing: curtain.playing, open: ease(curtainAt(now)), seconds }, view, hovered, away);
    } else if (which === HOW) {
      const shown = vault.calm ? STILL_MOMENTS[story.step] : Math.max(0, now - Math.max(story.at, since));
      drawStory(picture, { step: story.step, seconds: shown }, view, hovered, away);
    } else if (which === WHEELS) {
      drawCabinet(picture, { id: wheelId }, view, hovered, away);
    } else {
      drawPrices(picture, { seconds: vault.calm ? Infinity : Math.max(0, now - since) }, view, hovered, away);
    }
  }

  function drawInside(picture, view, now, { hovered, mouse }) {
    const eye = eyeFor(view);
    sway = vault.calm ? 0 : sway + (mouse - sway) * 0.12;
    eye.x = Math.round(view.width / 2 - sway * SWAY);
    let shown = stop;
    let away = 0;
    let travel = placeOf(stop);

    const walking = walkTime(now);
    if (isEntering(now)) {
      const time = enterTime(now);
      const along = ease(within(time, DOOR.walk));
      const start = lookFrom(view.width, view.height, 0.45);
      travel = DOORSTEP + (placeOf(PLAY) - DOORSTEP) * along;
      eye.y = Math.round(start.y + (eye.y - start.y) * along);
      eye.zoom = start.zoom + (eye.zoom - start.zoom) * along;
      away = 1 - settle(within(time, DOOR.bench));
    } else if (walking < WALK.leave[1]) {
      shown = from;
      away = ease(within(walking, WALK.leave));
      travel = placeOf(from);
    } else if (walking < WALK.arrive[1]) {
      travel = placeOf(from) + (placeOf(stop) - placeOf(from)) * ease(within(walking, WALK.go));
      away = 1 - settle(within(walking, WALK.arrive));
    }

    drawBackground(picture, eye, travel);
    const flicker = vault.calm ? 0 : 0.07 * Math.sin(now * 9) * Math.sin(now * 3.7);
    drawLamps(picture, eye, travel, 0.55 + flicker);
    if (!vault.calm) drawDust(picture, now, view.bar);
    if (away < 1) drawStop(picture, view, shown, away, now, hovered);
    drawBar(picture, view, barControls(view, stop, sound.on), hovered);
    for (const control of walkControls(view, stop)) drawButton(picture, control, hovered);
  }

  // The aisle takes the most work, so it is only drawn again when you move.
  function drawBackground(picture, eye, travel) {
    const { width, height } = picture;
    const key = [width, height, eye.x, eye.y, eye.zoom, travel].join();
    if (key !== aisleKey) {
      if (aisle?.width !== width || aisle.height !== height) aisle = createPicture(width, height);
      drawAisle(aisle, eye, travel, LAMP_POWER);
      aisleKey = key;
    }
    picture.pixels.set(aisle.pixels);
  }

  function drawFade(picture, now) {
    if (fade === null) return;
    const shown = (now - fade.at) / FADE_SECONDS;
    if (shown >= 1 || fade.width !== picture.width || fade.pixels.length !== picture.pixels.length) {
      fade = null;
      return;
    }
    picture.pixels.forEach((_, i) => {
      if (threshold(i % picture.width, Math.floor(i / picture.width)) >= shown) picture.pixels[i] = fade.pixels[i];
    });
  }

  const vault = {
    /** Whether to skip the door and the walking. The page keeps this up to date. */
    calm,

    get inside() {
      return inside;
    },

    get stop() {
      return stop;
    },

    /** `quickly` goes straight to the bench, without the door. */
    enter(now, quickly = false) {
      if (inside) return;
      inside = true;
      enteredAt = quickly ? -Infinity : now;
      stop = PLAY;
      walkedAt = -Infinity;
      arrivedAt = -Infinity;
      wantsFade = true;
      changes++;
      if (quickly) return;
      sound.vaultDoor();
      if (!vault.calm) sound.steps(7, 0.38, DOOR.through[0]);
    },

    leave() {
      if (!inside) return;
      inside = false;
      sound.hush();
      curtain = { playing: false, from: 0, at: -Infinity };
      wantsFade = true;
      changes++;
    },

    walkTo(next, now) {
      if (!inside || isMoving(now) || next === stop || !(next in STOPS)) return;
      if (curtain.playing) moveCurtain(false, now);
      from = stop;
      stop = next;
      walkedAt = now;
      cameFromAt = arrivedAt;
      arrivedAt = now + WALK.arrive[0];
      if (vault.calm) wantsFade = true;
      else sound.steps(4);
      changes++;
    },

    /** Presses a control by its id. Ones that aren't on the screen right now do nothing. */
    press(id, view, now) {
      const control = vault.controls(view, now).find((candidate) => candidate.id === id);
      if (!control || control.disabled || control.slider) return;
      const [, kind, number] = id.match(/^([a-z]+)(?:-(\d+))?$/);
      if (!QUIET.includes(kind)) sound.click();
      if (number === undefined) PRESS[kind]?.(now);
      else pressNumbered(kind, Number(number), now);
      changes++;
    },

    /** Moves a slider to a new value. */
    slide(id, value, now) {
      const { game } = bench;
      const next = id === "share" ? chooseKg(game, value) : id === "age" ? setMonth(game, value) : game;
      const isSame = (id === "share" ? game.kg : game.month) === value;
      if (next === game || isSame || stop !== PLAY) return;
      bench = { ...bench, game: next };
      const [low, high] = id === "share" ? [1, WHEEL_KG] : [FIRST_MONTH, LAST_MONTH];
      sound.tick((value - low) / (high - low));
      changes++;
    },

    /** Call this when the video reaches its end. */
    endVideo(now) {
      moveCurtain(false, now);
      changes++;
    },

    /** Everything that can be pressed right now, in the order the keyboard goes through it. */
    controls(view, now) {
      if (!inside) return [];
      if (!isEntering(now)) return listControls(view, now);
      if (enterTime(now) < SKIP_AFTER) return [];
      return [{ id: "skip", label: "Skip ahead", x: 0, y: 0, width: view.width, height: view.height }];
    },

    /** Changes whenever the controls or the words might have. */
    version(now) {
      return [changes, isMoving(now), isEntering(now) && enterTime(now) < SKIP_AFTER, vault.calm].join();
    },

    /** What a screen reader says about where you are. */
    words(now) {
      if (!inside || isMoving(now)) return "";
      if (stop === PLAY) return benchWords(bench).join(" ");
      if (stop === WATCH) return "A small theatre. The 30-second pitch is behind the curtain.";
      if (stop === HOW) return [STEPS[story.step].title, ...STEPS[story.step].words].join(" ");
      if (stop === WHEELS) return ["A made-up batch.", ...cabinetWords({ id: wheelId })].join(". ").replaceAll("..", ".");
      const price = (month) => `${formatEuros(centsPerKg(month))} at ${month} months`;
      const lines = pricesLines(divide(320, 180)).map(({ text }) => text);
      return `${TITLE.wide}: ${price(FIRST_MONTH)}, ${price(LAST_MONTH)}. ${lines.join(" ")}`;
    },

    /** Where the video should be on the screen, or null while it should be hidden. */
    film(view, now) {
      const ready = inside && stop === WATCH && !isMoving(now) && curtain.playing && curtainAt(now) >= 1;
      return ready ? screenBox(view) : null;
    },

    /** Whether the picture will change by itself, without anyone pressing anything. */
    isAnimating() {
      return !vault.calm || wantsFade || fade !== null;
    },

    /**
     * Draws the vault. `drawOutside` draws the front page, for when you are not inside. `hovered` is the id
     * of the control under the mouse, and `mouse` is how far right it is, from -1 to 1.
     */
    draw(picture, now, drawOutside, { hovered = null, mouse = 0 } = {}) {
      if (wantsFade) {
        fade = { at: now, width: picture.width, pixels: picture.pixels.slice() };
        wantsFade = false;
      }
      const time = enterTime(now);
      if (!inside) {
        drawOutside(picture);
      } else if (time < DOOR.walk[0]) {
        const size = [picture.width, picture.height].join();
        if (door?.size !== size) door = { size, ...createDoor(picture.width, picture.height) };
        door.draw(picture, ease(within(time, DOOR.opens)), ease(within(time, DOOR.through)));
      } else {
        door = null;
        drawInside(picture, divide(picture.width, picture.height), now, { hovered, mouse });
      }
      drawFade(picture, now);
    },
  };
  return vault;
}
