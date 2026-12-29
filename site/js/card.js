// The snow lying along the top of a caption card. The card itself is plain HTML and CSS.

import { createPicture, dot, rect, rgb } from "./pixels.js";

const WHITE = rgb("#f6f2ff");
const SHADE = rgb("#c3b5ec");

// Rows of snow above the card's top edge, and the overhang on each side.
export const SNOW_ABOVE = 5;
export const SNOW_BESIDE = 1;
const DRIP = 6;

// `cardWidth` is in art pixels. `shift` moves the bumps along, so no two cards look the same.
export function snowCap(cardWidth, shift = 0) {
  const width = cardWidth + SNOW_BESIDE * 2;
  const picture = createPicture(width, SNOW_ABOVE + 1 + DRIP);
  for (let x = 0; x < width; x++) {
    const fromEnd = Math.min(x, width - 1 - x);
    const bumps = 1.5 * Math.sin((x + shift) / 9) + 1.2 * Math.sin((x + shift) / 4.3);
    const top = Math.min(SNOW_ABOVE, SNOW_ABOVE - 2 - Math.trunc(bumps) + (fromEnd < 1 ? 2 : 0));
    const bottom = SNOW_ABOVE + 1 + (fromEnd < 3 ? DRIP - 1 : 0);
    rect(picture, x, top, 1, bottom - top, WHITE);
    dot(picture, x, bottom, SHADE);
  }
  return picture;
}

// Draws fresh snow on every card. Call it again whenever the cards or the art pixels change size.
export function coverWithSnow(cards, pixelSize) {
  cards.forEach((card, i) => {
    let canvas = card.querySelector(".snow");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "snow";
      canvas.setAttribute("aria-hidden", "true");
      card.prepend(canvas);
    }
    const picture = snowCap(Math.round(card.offsetWidth / pixelSize), i * 23);
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.style.width = `${picture.width * pixelSize}px`;
    canvas.style.height = `${picture.height * pixelSize}px`;
    canvas.style.left = `${-SNOW_BESIDE * pixelSize}px`;
    canvas.style.top = `${-SNOW_ABOVE * pixelSize}px`;
    const context = canvas.getContext("2d");
    const image = context.createImageData(picture.width, picture.height);
    new Uint32Array(image.data.buffer).set(picture.pixels);
    context.putImageData(image, 0, 0);
  });
}
