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

// The words inside the vault need room: at least 183 by 360 art pixels when it is tall, or 316 by 176 when
// it is wide. This picks the largest art pixels that leave that much.
export function fitVault(boxWidth, boxHeight, ratio) {
  const screenWidth = Math.round(boxWidth * ratio);
  const screenHeight = Math.round(boxHeight * ratio);
  const hasRoom = (width, height) => (width >= 183 && width < 300 && height >= 360) || (width >= 316 && height >= 176);
  let scale = Math.max(1, Math.floor(screenWidth / 183));
  while (scale > 1 && !hasRoom(screenWidth / scale, screenHeight / scale)) scale--;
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
  let lastChoose = null;
  const stage = {
    picture: null,
    pixelSize: 1,

    // Matches the canvas to its box, with `choose` picking the size of the art pixels.
    // Returns true when the picture changed and needs drawing again.
    fit(choose = fitPixels) {
      const now = [box.clientWidth, box.clientHeight, window.devicePixelRatio].join();
      if (now === last && choose === lastChoose) return false;
      last = now;
      lastChoose = choose;
      const { width, height, pixelSize } = choose(box.clientWidth, box.clientHeight, window.devicePixelRatio);
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width * pixelSize}px`;
      canvas.style.height = `${height * pixelSize}px`;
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
