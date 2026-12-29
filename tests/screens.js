// Shared checks for everything that can be pressed inside the vault.

import assert from "node:assert/strict";

// Every size the vault can have, in art pixels, including the smallest of both shapes.
export const SIZES = [
  [183, 360], [195, 369], [195, 422], [216, 480], [299, 640],
  [316, 176], [320, 180], [372, 180], [430, 197], [534, 246], [632, 352], [900, 300],
];

const touches = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Every control is on the screen, big enough to press, has a name of its own and covers no other. */
export function checkControls(controls, { width, height }) {
  const size = `${width}x${height}`;
  assert.equal(new Set(controls.map(({ id }) => id)).size, controls.length, `two controls share a name at ${size}`);
  controls.forEach((control, i) => {
    const { id, label } = control;
    for (const side of ["x", "y", "width", "height"]) assert.ok(Number.isInteger(control[side]), `${id} ${side} at ${size}`);
    assert.ok(label.length > 0, `${id} has no label`);
    assert.ok(control.x >= 0 && control.y >= 0, `${id} starts off the screen at ${size}`);
    assert.ok(control.x + control.width <= width && control.y + control.height <= height, `${id} ends off the screen at ${size}`);
    assert.ok(control.width >= 13 && control.height >= 11, `${id} is too small at ${size}`);
    for (const other of controls.slice(i + 1)) assert.ok(!touches(control, other), `${id} covers ${other.id} at ${size}`);
  });
}
