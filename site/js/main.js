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
let startedAt = null;
let lastFrame = -Infinity;

function draw(time) {
  const { picture, pixelSize } = stage;
  const sceneTime = lessMotion.matches ? 0 : time;
  const openingTime = lessMotion.matches ? Infinity : time;
  const nameX = Math.floor(picture.width / 2);
  const nameY = Math.round((heading.offsetTop + heading.offsetHeight / 2) / pixelSize);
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
    const { width, height } = stage.picture;
    page.style.setProperty("--pixel", `${stage.pixelSize}px`);
    night = createNight(width, height, Math.ceil(notice.offsetHeight / stage.pixelSize));
    coverWithSnow(cards, stage.pixelSize);
  }
  const due = !lessMotion.matches && now - lastFrame >= FRAME_MS - 1;
  if (!resized && !due) return;
  lastFrame = now;
  draw((now - startedAt) / 1000);
}

if (stage) {
  header.classList.add("drawn");
  requestAnimationFrame(frame);
}

// The pitch starts with the vault opening, so the button plays it. If the browser says no, it stays paused.
header.querySelector(".button").addEventListener("click", () => {
  video.play().catch(() => {});
});
