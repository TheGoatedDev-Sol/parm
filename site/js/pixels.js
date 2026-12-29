// Draws shapes into a plain grid of colors. Nothing here smooths an edge, so the art stays sharp
// at any size, and it can be tested without a browser.
//
// A picture is { width, height, pixels }. Each pixel is one number, and 0 means see-through.

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((step) => step / 16);
const LIGHT_STEPS = 5;

export const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));

export function ease(t) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

// The dither pattern: 16 thresholds from 0 up to just under 1, repeating every 4 pixels.
export const threshold = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

// The canvas reads red, green, blue, alpha. As one number that runs backwards, with red last.
const pack = (red, green, blue) => ((255 << 24) | (blue << 16) | (green << 8) | red) >>> 0;

export function rgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return pack(value >> 16, (value >> 8) & 255, value & 255);
}

// Mixes one part of two colors: red at shift 0, green at 8 or blue at 16.
function blend(from, to, t, shift) {
  const a = (from >> shift) & 255;
  const b = (to >> shift) & 255;
  return Math.round(a + (b - a) * t);
}

export function mix(from, to, amount) {
  const t = clamp(amount);
  return pack(blend(from, to, t, 0), blend(from, to, t, 8), blend(from, to, t, 16));
}

// Random numbers that come out the same every time, so the scenery never changes between visits.
export function seeded(seed) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function createPicture(width, height) {
  return { width, height, pixels: new Uint32Array(width * height) };
}

export function rect(picture, x, y, width, height, color) {
  const left = Math.max(0, Math.round(x));
  const right = Math.min(picture.width, Math.round(x) + Math.round(width));
  const top = Math.max(0, Math.round(y));
  const bottom = Math.min(picture.height, Math.round(y) + Math.round(height));
  if (left >= right) return;
  for (let row = top; row < bottom; row++) {
    const start = row * picture.width;
    picture.pixels.fill(color, start + left, start + right);
  }
}

export const dot = (picture, x, y, color) => rect(picture, x, y, 1, 1, color);

export function ellipse(picture, centerX, centerY, radiusX, radiusY, color) {
  for (let y = -radiusY; y <= radiusY; y++) {
    const half = Math.round(radiusX * Math.sqrt(1 - (y / (radiusY + 0.4)) ** 2));
    rect(picture, Math.round(centerX) - half, Math.round(centerY) + y, half * 2 + 1, 1, color);
  }
}

export function line(picture, x0, y0, x1, y1, color, size = 1) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  const offset = Math.floor(size / 2);
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps);
    const y = Math.round(y0 + ((y1 - y0) * i) / steps);
    rect(picture, x - offset, y - offset, size, size, color);
  }
}

export function polygon(picture, points, color) {
  const heights = points.map(([, y]) => y);
  for (let y = Math.ceil(Math.min(...heights)); y < Math.max(...heights); y++) {
    const crossings = [];
    points.forEach(([x0, y0], i) => {
      const [x1, y1] = points[(i + 1) % points.length];
      if (y0 <= y !== y1 <= y) crossings.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    });
    crossings.sort((a, b) => a - b);
    for (let i = 0; i < crossings.length; i += 2) {
      const left = Math.round(crossings[i]);
      rect(picture, left, y, Math.round(crossings[i + 1]) - left + 1, 1, color);
    }
  }
}

// Fills the picture from the top color to the bottom one, reaching the last color at `height`.
export function shadeDown(picture, colors, height = picture.height) {
  const last = colors.length - 1;
  for (let y = 0; y < picture.height; y++) {
    const shade = Math.min(y / height, 0.999) * last;
    for (let x = 0; x < picture.width; x++) {
      picture.pixels[y * picture.width + x] = colors[Math.floor(shade + threshold(x, y))];
    }
  }
}

// Light that fades out in dithered steps from the middle, instead of a smooth blur.
export function glow(picture, centerX, centerY, radiusX, radiusY, color, strength) {
  const left = Math.max(0, Math.ceil(centerX - radiusX));
  const right = Math.min(picture.width - 1, Math.floor(centerX + radiusX));
  const top = Math.max(0, Math.ceil(centerY - radiusY));
  const bottom = Math.min(picture.height - 1, Math.floor(centerY + radiusY));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const across = (x - centerX) / radiusX;
      const down = (y - centerY) / radiusY;
      const distance = across * across + down * down;
      if (distance >= 1) continue;
      const light = (1 - Math.sqrt(distance)) * strength * LIGHT_STEPS;
      const step = Math.floor(light + threshold(x, y)) / LIGHT_STEPS;
      if (step > 0) {
        const at = y * picture.width + x;
        picture.pixels[at] = mix(picture.pixels[at], color, step);
      }
    }
  }
}

// Copies one picture onto another, leaving out the see-through parts.
export function stamp(picture, source, x, y) {
  const left = Math.round(x);
  const top = Math.round(y);
  const firstColumn = Math.max(0, -left);
  const lastColumn = Math.min(source.width, picture.width - left);
  const firstRow = Math.max(0, -top);
  const lastRow = Math.min(source.height, picture.height - top);
  for (let row = firstRow; row < lastRow; row++) {
    for (let column = firstColumn; column < lastColumn; column++) {
      const color = source.pixels[row * source.width + column];
      if (color !== 0) picture.pixels[(top + row) * picture.width + left + column] = color;
    }
  }
}
