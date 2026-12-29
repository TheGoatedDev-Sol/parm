import { coverWithSnow } from "./card.js";
import { createOpening } from "./opening.js";
import { createNight } from "./scenery.js";
import { createStage } from "./stage.js";

const FRAME_MS = 1000 / 30;

const page = document.documentElement;
const cards = document.querySelectorAll(".card");
const header = document.querySelector(".opening");
const heading = header.querySelector("h1");
const notice = header.querySelector(".notice");
const video = document.querySelector("video");
const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const stage = createStage(header, header.querySelector("canvas"));
const opening = createOpening();

let night;
let nightSize = "";
let startedAt = null;
let lastFrame = -Infinity;
let lastLayout = "";

function draw(time, nameY) {
  const { picture } = stage;
  const sceneTime = lessMotion.matches ? 0 : time;
  const openingTime = lessMotion.matches ? Infinity : time;
  const nameX = Math.floor(picture.width / 2);
  night.drawSky(picture, sceneTime);
  opening.drawMoon(picture, openingTime, nameX, nameY);
  night.drawLand(picture, sceneTime);
  night.drawSnow(picture, sceneTime);
  opening.drawName(picture, openingTime, nameX, nameY);
  stage.show();
}

function frame(now) {
  requestAnimationFrame(frame);
  startedAt ??= now;
  const resized = stage.fit();
  if (resized) {
    page.style.setProperty("--pixel", `${stage.pixelSize}px`);
    coverWithSnow(cards, stage.pixelSize);
  }
  if (header.getBoundingClientRect().bottom <= 0) return;

  // The words decide where the art goes, so their places are measured every time.
  const nameY = Math.round((heading.offsetTop + heading.offsetHeight / 2) / stage.pixelSize);
  const depth = Math.ceil(notice.offsetHeight / stage.pixelSize);
  const { width, height } = stage.picture;
  const layout = [stage.pixelSize, width, height, depth, nameY, lessMotion.matches].join();
  const due = !lessMotion.matches && now - lastFrame >= FRAME_MS - 1;
  if (layout === lastLayout && !due) return;

  const size = [width, height, depth].join();
  if (size !== nightSize) {
    night = createNight(width, height, depth);
    nightSize = size;
  }
  lastLayout = layout;
  lastFrame = now;
  draw((now - startedAt) / 1000, nameY);
}

if (stage) {
  header.classList.add("drawn");
  requestAnimationFrame(frame);
  // Bigger text can change a card's width without changing the size of the window.
  const watcher = new ResizeObserver(() => coverWithSnow(cards, stage.pixelSize));
  cards.forEach((card) => watcher.observe(card));
}

// The pitch starts with the vault opening, so the button plays it. If the browser says no, it stays paused.
header.querySelector(".button").addEventListener("click", () => {
  video.play().catch(() => {});
});
