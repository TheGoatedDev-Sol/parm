// Runs the page: the opening screen, and the vault behind it.

import { createControls } from "./controls.js";
import { createOpening } from "./opening.js";
import { createNight } from "./scenery.js";
import { divide } from "./screen.js";
import { createSound } from "./sound.js";
import { createStage, fitPixels, fitVault } from "./stage.js";
import { createVault } from "./vault.js";

const FRAME_MS = 1000 / 30;
const WHEEL_RESTS_MS = 200;
const INSIDE = "#vault";

const page = document.documentElement;
const header = document.querySelector(".opening");
const heading = header.querySelector("h1");
const notice = header.querySelector(".notice");
const door = header.querySelector(".button");
const room = header.querySelector(".room");
const buttons = room.querySelector(".controls");
const spoken = header.querySelector(".spoken");
const video = document.querySelector("video");
const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const stage = createStage(header, header.querySelector("canvas"));

function start() {
  const opening = createOpening();
  const sound = createSound(window.AudioContext);
  const vault = createVault({ sound, calm: lessMotion.matches });
  const controls = createControls(buttons, {
    press,
    slide: (id, value) => change(() => vault.slide(id, value, clock())),
    hover: (id) => change(() => (hovered = id)),
  });

  let night;
  let nightSize = "";
  let startedAt = null;
  let lastFrame = -Infinity;
  let lastWheel = -Infinity;
  let lastLayout = "";
  let lastControls = "";
  let hovered = null;
  let mouse = 0;
  let isStale = true;
  let isFilmOn = false;
  let isLeaving = false;

  const clock = () => performance.now() / 1000;
  const view = () => divide(stage.picture.width, stage.picture.height);

  // Does something that could change the picture, and makes sure it is drawn again.
  function change(action) {
    action();
    isStale = true;
  }

  function press(id) {
    if (id === "leave") return leave();
    change(() => vault.press(id, view(), clock()));
    // Only on a press, so the video's own sound button keeps working too.
    if (id === "sound") video.muted = !sound.on;
    // The video is large, so it only loads for people who want to see it.
    if (id === "curtain") video.preload = "auto";
  }

  // The words on the opening decide where its art goes, so their places are measured every time.
  function measure() {
    return {
      nameY: Math.round((heading.offsetTop + heading.offsetHeight / 2) / stage.pixelSize),
      depth: Math.ceil(notice.offsetHeight / stage.pixelSize),
    };
  }

  function drawOpening(picture, seconds, { nameY, depth }) {
    const { width, height } = picture;
    const size = [width, height, depth].join();
    if (size !== nightSize) {
      night = createNight(width, height, depth);
      nightSize = size;
    }
    const sceneTime = lessMotion.matches ? 0 : seconds;
    const openingTime = lessMotion.matches ? Infinity : seconds;
    const nameX = Math.floor(width / 2);
    night.drawSky(picture, sceneTime);
    opening.drawMoon(picture, openingTime, nameX, nameY);
    night.drawLand(picture, sceneTime);
    night.drawSnow(picture, sceneTime);
    opening.drawName(picture, openingTime, nameX, nameY);
  }

  // Lays the video exactly over the screen in the theatre, and plays it once the curtains are open.
  function showFilm(now) {
    const box = vault.film(view(), now);
    if (box) {
      for (const [side, value] of [["left", box.x], ["top", box.y], ["width", box.width], ["height", box.height]]) {
        video.style[side] = `${value * stage.pixelSize}px`;
      }
    }
    if (isFilmOn === (box !== null)) return;
    isFilmOn = box !== null;
    // Hiding something also takes its focus away, so the buttons get it first.
    if (!isFilmOn && document.activeElement === video) buttons.focus({ preventScroll: true });
    video.hidden = !isFilmOn;
    if (!isFilmOn) return video.pause();
    video.muted = !sound.on;
    video.currentTime = 0;
    // If the browser won't start it, the video's own play button is there.
    video.play().catch(() => {});
  }

  function showControls(now) {
    const key = [vault.version(now), stage.pixelSize, stage.picture.width, stage.picture.height].join();
    if (key === lastControls) return;
    lastControls = key;
    controls.show(vault.controls(view(), now), stage.pixelSize);
    const words = vault.words(now);
    if (spoken.textContent !== words) spoken.textContent = words;
    isStale = true;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    startedAt ??= now;
    if (stage.fit(vault.inside ? fitVault : fitPixels)) {
      page.style.setProperty("--pixel", `${stage.pixelSize}px`);
      isStale = true;
    }
    if (vault.calm !== lessMotion.matches) change(() => (vault.calm = lessMotion.matches));
    const seconds = clock();
    showFilm(seconds);
    showControls(seconds);

    const places = vault.inside ? null : measure();
    const layout = places ? [places.nameY, places.depth].join() : "";
    const isDue = vault.isAnimating() && now - lastFrame >= FRAME_MS - 1;
    if (!isStale && !isDue && layout === lastLayout) return;
    isStale = false;
    lastFrame = now;
    lastLayout = layout;
    vault.draw(stage.picture, seconds, (picture) => drawOpening(picture, (now - startedAt) / 1000, places), { hovered, mouse });
    stage.show();
  }

  // Whether you are inside is kept in the address, so the browser's Back button closes the vault.
  function follow(quickly) {
    isLeaving = false;
    const inside = window.location.hash === INSIDE;
    if (inside === vault.inside) return;
    change(() => (inside ? vault.enter(clock(), quickly) : vault.leave()));
    header.classList.toggle("inside", inside);
    room.hidden = !inside;
    (inside ? buttons : door).focus({ preventScroll: true });
  }

  function leave() {
    // Going back takes a moment. A second one in the meantime would leave the site.
    if (isLeaving) return;
    if (window.history.state?.opened) {
      isLeaving = true;
      return window.history.back();
    }
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    follow(true);
  }

  door.addEventListener("click", (event) => {
    // With one of these held, the browser opens the vault in a new tab or window.
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    window.history.pushState({ opened: true }, "", INSIDE);
    follow(false);
  });
  window.addEventListener("popstate", () => follow(true));
  window.addEventListener("hashchange", () => follow(true));

  window.addEventListener("keydown", (event) => {
    if (!vault.inside || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") leave();
    if (["VIDEO", "INPUT"].includes(event.target.tagName)) return;
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (way) change(() => vault.walkTo(vault.stop + way, clock()));
  });
  // One turn of the wheel is one stop. A trackpad keeps sending for a while, so it has to rest in between.
  window.addEventListener("wheel", ({ deltaX, deltaY, ctrlKey, timeStamp }) => {
    const hasRested = timeStamp - lastWheel > WHEEL_RESTS_MS;
    lastWheel = timeStamp;
    const distance = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
    if (!vault.inside || ctrlKey || !hasRested || distance === 0) return;
    change(() => vault.walkTo(vault.stop + Math.sign(distance), clock()));
  }, { passive: true });
  header.addEventListener("pointermove", (event) => {
    mouse = event.pointerType === "touch" ? 0 : (event.clientX / header.clientWidth - 0.5) * 2;
  });
  video.addEventListener("ended", () => change(() => vault.endVideo(clock())));

  // Without scripts the video is part of the text below. With them it belongs in the theatre.
  video.hidden = true;
  room.insertBefore(video, buttons);
  header.classList.add("drawn");
  follow(true);
  requestAnimationFrame(frame);
}

if (stage) start();
