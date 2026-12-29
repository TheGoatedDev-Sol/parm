// Puts a small pixel picture on a canvas and enlarges it to fill its box.

const WIDE_VIEW = 320;
const TALL_VIEW = 180;
const SHORTEST_VIEW = 180;

// Picks how many screen pixels each art pixel covers. It is always a whole number, because anything
// else makes some art pixels look fatter than others. `ratio` is the browser's devicePixelRatio.
export function fitPixels(boxWidth, boxHeight, ratio) {
  const screenWidth = boxWidth * ratio;
  const screenHeight = boxHeight * ratio;
  const narrowest = screenWidth > screenHeight ? WIDE_VIEW : TALL_VIEW;
  const scale = Math.max(1, Math.floor(Math.min(screenWidth / narrowest, screenHeight / SHORTEST_VIEW)));
  return {
    width: Math.max(1, Math.ceil(screenWidth / scale)),
    height: Math.max(1, Math.ceil(screenHeight / scale)),
    pixelSize: scale / ratio,
  };
}

export function createStage(box, canvas) {
  const context = canvas.getContext("2d");
  if (!context) return null;
  let image;
  let last = "";
  const stage = {
    picture: null,
    pixelSize: 1,

    // Matches the canvas to its box. Returns true when the picture changed and needs drawing again.
    fit() {
      const now = [box.clientWidth, box.clientHeight, window.devicePixelRatio].join();
      if (now === last) return false;
      last = now;
      const { width, height, pixelSize } = fitPixels(box.clientWidth, box.clientHeight, window.devicePixelRatio);
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width * pixelSize}px`;
      canvas.style.height = `${height * pixelSize}px`;
      box.style.setProperty("--pixel", `${pixelSize}px`);
      image = context.createImageData(width, height);
      stage.picture = { width, height, pixels: new Uint32Array(image.data.buffer) };
      stage.pixelSize = pixelSize;
      return true;
    },

    show() {
      context.putImageData(image, 0, 0);
    },
  };
  return stage;
}
