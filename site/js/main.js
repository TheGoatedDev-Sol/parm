import { createNight } from "./scenery.js";
import { createStage } from "./stage.js";

const opening = document.querySelector(".opening");
const stage = createStage(opening, opening.querySelector("canvas"));
const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let night;

function frame(now) {
  const resized = stage.fit();
  if (resized) night = createNight(stage.picture.width, stage.picture.height);
  if (resized || !lessMotion.matches) {
    const time = lessMotion.matches ? 0 : now / 1000;
    night.drawSky(stage.picture, time);
    night.drawLand(stage.picture, time);
    night.drawSnow(stage.picture, time);
    stage.show();
  }
  requestAnimationFrame(frame);
}

if (stage) requestAnimationFrame(frame);
