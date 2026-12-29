// Puts a real, see-through button over every drawn one.
//
// That way the vault works with a mouse, a finger, a keyboard and a screen reader, and the browser takes
// care of focus, clicks and dragging. The art underneath only has to look right.

const ARROWS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: "up", ArrowDown: "down", Home: "first", End: "last" };

function setAttribute(element, name, value) {
  if (value === undefined || value === null) element.removeAttribute(name);
  else if (element.getAttribute(name) !== String(value)) element.setAttribute(name, value);
}

/** Which one of a group an arrow key leads to. `columns` is how many there are in a row. */
export function moveInGroup(key, index, count, columns) {
  const step = ARROWS[key];
  if (step === undefined) return null;
  if (step === "first") return 0;
  if (step === "last") return count - 1;
  const next = index + (step === "up" ? -columns : step === "down" ? columns : step);
  return next >= 0 && next < count ? next : index;
}

/**
 * Keeps the buttons inside `box` the same as a list of controls. `press(id)` is called when one is
 * pressed, `slide(id, value)` when a slider moves, and `hover(id)` when the mouse is over one, or null.
 */
export function createControls(box, { press, slide, hover }) {
  const { ownerDocument: page } = box;
  const elements = new Map();
  let current = [];
  let hovered = null;

  function point(id) {
    hovered = id;
    hover(id);
  }

  function create({ id, slider, href }) {
    const element = page.createElement(slider ? "input" : href ? "a" : "button");
    element.className = "control";
    element.dataset.id = id;
    if (slider) {
      element.type = "range";
      element.step = 1;
      element.addEventListener("input", () => slide(id, Number(element.value)));
    } else if (href) {
      element.href = href;
      element.target = "_blank";
      element.rel = "noopener";
    } else {
      element.type = "button";
      element.addEventListener("click", () => press(id));
    }
    element.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "touch") point(id);
    });
    element.addEventListener("pointerleave", () => point(null));
    return element;
  }

  function update(element, control, pixelSize) {
    const { label, slider, group, x, y, width, height } = control;
    Object.assign(element.style, {
      left: `${x * pixelSize}px`,
      top: `${y * pixelSize}px`,
      width: `${width * pixelSize}px`,
      height: `${height * pixelSize}px`,
    });
    setAttribute(element, "aria-label", label);
    setAttribute(element, "aria-pressed", control.pressed);
    setAttribute(element, "aria-current", control.current ? "true" : null);
    setAttribute(element, "tabindex", group && !control.current ? "-1" : null);
    if (slider) {
      element.min = control.min;
      element.max = control.max;
      if (Number(element.value) !== control.value) element.value = control.value;
      setAttribute(element, "aria-valuetext", control.text);
    } else if (!control.href) {
      element.disabled = control.disabled ?? false;
    }
  }

  // Arrow keys move between things in a group, so the Tab key doesn't have to pass all of them.
  box.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { id } = event.target.dataset;
    const { group, columns } = current.find((control) => control.id === id) ?? {};
    if (!group) return;
    const members = current.filter((control) => control.group === group);
    const index = members.findIndex((control) => control.id === id);
    const next = moveInGroup(event.key, index, members.length, columns);
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (next === index) return;
    elements.get(members[next].id).focus();
    press(members[next].id);
  });

  return {
    /**
     * If the button with the focus is gone, the focus moves to the first one that isn't `nav`, so a keyboard
     * continues where the action is. `nav` marks the bar and the walking buttons. While there is nothing
     * else, the box itself holds the focus, because Enter on a button you didn't choose could do anything.
     */
    show(controls, pixelSize) {
      const wanted = new Set(controls.map(({ id }) => id));
      const hadFocus = box.contains(page.activeElement) ? page.activeElement.dataset.id : null;
      for (const [id, element] of elements) {
        if (wanted.has(id)) continue;
        element.remove();
        elements.delete(id);
        if (hovered === id) point(null);
      }
      controls.forEach((control, i) => {
        if (!elements.has(control.id)) elements.set(control.id, create(control));
        const element = elements.get(control.id);
        update(element, control, pixelSize);
        if (box.children[i] !== element) box.insertBefore(element, box.children[i] ?? null);
      });
      current = controls;
      if (hadFocus === null || page.activeElement === elements.get(hadFocus)) return;
      const kept = controls.find(({ id, disabled }) => id === hadFocus && !disabled);
      const first = controls.find((control) => !control.disabled && !control.nav);
      const chosen = controls.find(({ group, current }) => group && group === first?.group && current);
      const next = kept ?? chosen ?? first;
      (next ? elements.get(next.id) : box).focus({ preventScroll: true });
    },
  };
}
