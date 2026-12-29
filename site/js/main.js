import { rgb, shadeDown } from "./pixels.js";
import { createStage } from "./stage.js";

const NIGHT = ["#0a0714", "#150b2e", "#25124e", "#3a1b70", "#54288a", "#7a3a98"].map(rgb);

const opening = document.querySelector(".opening");
const stage = createStage(opening, opening.querySelector("canvas"));

function frame() {
  if (stage.fit()) {
    shadeDown(stage.picture, NIGHT);
    stage.show();
  }
  requestAnimationFrame(frame);
}

if (stage) requestAnimationFrame(frame);
