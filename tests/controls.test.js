import assert from "node:assert/strict";
import { test } from "node:test";
import { createControls, moveInGroup } from "../site/js/controls.js";
import { createPage } from "./page.js";

const place = { x: 10, y: 20, width: 30, height: 15 };
const button = (id, more) => ({ id, label: `The ${id} button`, ...place, ...more });
const shelf = (current) =>
  Array.from({ length: 7 }, (_, i) => button(`shelf-${i}`, { group: "wheels", columns: 3, current: i === current }));

function setUp() {
  const page = createPage();
  const box = page.createElement("div");
  page.body.append(box);
  const log = [];
  const controls = createControls(box, {
    press: (id) => log.push(["press", id]),
    slide: (id, value) => log.push(["slide", id, value]),
    hover: (id) => log.push(["hover", id]),
  });
  const find = (id) => box.children.find((element) => element.dataset.id === id);
  return { page, box, log, controls, find };
}

test("each control becomes a named button in the right place", () => {
  const { box, controls } = setUp();
  controls.show([button("a"), button("b")], 4);
  assert.deepEqual(box.children.map(({ tag, dataset }) => [tag, dataset.id]), [["button", "a"], ["button", "b"]]);
  const { left, top, width, height } = box.children[0].style;
  assert.deepEqual([left, top, width, height], ["40px", "80px", "120px", "60px"]);
  assert.equal(box.children[0].getAttribute("aria-label"), "The a button");
  assert.equal(box.children[0].type, "button");
});

test("pressing a button reports it once, even after many updates", () => {
  const { controls, find, log } = setUp();
  for (let i = 0; i < 5; i++) controls.show([button("a")], 4);
  find("a").send("click");
  assert.deepEqual(log, [["press", "a"]]);
});

test("the order follows the list, and buttons that stay are kept", () => {
  const { box, controls, find } = setUp();
  controls.show([button("a"), button("b"), button("c")], 4);
  const kept = find("c");
  controls.show([button("c"), button("d"), button("a")], 4);
  assert.deepEqual(box.children.map(({ dataset }) => dataset.id), ["c", "d", "a"]);
  assert.equal(find("c"), kept);
});

test("labels, states and sizes are kept up to date, and removed when they no longer apply", () => {
  const { controls, find } = setUp();
  controls.show([button("a", { pressed: true, current: true, disabled: true })], 4);
  assert.deepEqual(["aria-pressed", "aria-current"].map((name) => find("a").getAttribute(name)), ["true", "true"]);
  assert.equal(find("a").disabled, true);
  controls.show([button("a", { pressed: false, label: "New" })], 2);
  assert.deepEqual(["aria-pressed", "aria-current"].map((name) => find("a").getAttribute(name)), ["false", null]);
  assert.equal(find("a").disabled, false);
  assert.equal(find("a").getAttribute("aria-label"), "New");
  assert.equal(find("a").style.left, "20px");
});

test("a slider is a real one, with words for its value", () => {
  const { controls, find, log } = setUp();
  const slider = { slider: true, min: 12, max: 24, value: 12, text: "12 months" };
  controls.show([button("age", slider)], 4);
  const element = find("age");
  assert.deepEqual([element.tag, element.type, element.min, element.max, element.value], ["input", "range", 12, 24, 12]);
  element.value = "18";
  element.send("input");
  assert.deepEqual(log, [["slide", "age", 18]]);
  controls.show([button("age", { ...slider, value: 18, text: "18 months" })], 4);
  assert.equal(element.value, "18", "writing the same value back would disturb a drag");
  assert.equal(element.getAttribute("aria-valuetext"), "18 months");
});

test("a link opens safely in a new tab", () => {
  const { controls, find } = setUp();
  controls.show([button("sources", { href: "https://example.com/" })], 4);
  const { tag, href, target, rel } = find("sources");
  assert.deepEqual([tag, href, target, rel], ["a", "https://example.com/", "_blank", "noopener"]);
});

test("the mouse is followed, but a finger isn't", () => {
  const { controls, find, log } = setUp();
  controls.show([button("a")], 4);
  find("a").send("pointerenter", { pointerType: "touch" });
  find("a").send("pointerenter", { pointerType: "mouse" });
  find("a").send("pointerleave");
  assert.deepEqual(log, [["hover", "a"], ["hover", null]]);
});

test("a button that disappears under the mouse is no longer hovered", () => {
  const { controls, find, log } = setUp();
  controls.show([button("a"), button("b")], 4);
  find("a").send("pointerenter", { pointerType: "mouse" });
  controls.show([button("a")], 4);
  assert.deepEqual(log, [["hover", "a"]]);
  controls.show([button("c")], 4);
  assert.deepEqual(log.at(-1), ["hover", null]);
});

test("the focus moves on to the next step when its button disappears", () => {
  const { page, box, controls, find } = setUp();
  const nav = button("next", { nav: true });
  controls.show([nav, button("take")], 4);
  find("take").focus();
  controls.show([nav, button("off", { disabled: true }), button("sell")], 4);
  assert.ok(page.activeElement === find("sell"));
  controls.show([nav], 4);
  assert.ok(page.activeElement === box, "Enter on a button nobody chose could do anything");
  controls.show([nav, button("arrived")], 4);
  assert.ok(page.activeElement === find("arrived"));
});

test("the focus stays where it is when nothing happened to it", () => {
  const { page, box, controls, find } = setUp();
  controls.show([button("a"), button("b")], 4);
  assert.ok(page.activeElement === page.body, "the page shouldn't grab the focus by itself");
  find("b").focus();
  controls.show([button("c"), button("b")], 4);
  assert.ok(page.activeElement === find("b"));
  controls.show([button("b"), button("c")], 4);
  assert.ok(page.activeElement === find("b"), "moving a button takes its focus away");
  controls.show([], 4);
  assert.equal(box.children.length, 0);
});

test("the focus goes from the box itself to the first button that appears", () => {
  const { page, box, controls, find } = setUp();
  box.focus();
  controls.show([], 4);
  controls.show([button("skip")], 4);
  assert.ok(page.activeElement === find("skip"));
});

test("arrow keys go through a group, and Tab stops there only once", () => {
  const { page, controls, find, log } = setUp();
  controls.show(shelf(1), 4);
  const stops = shelf(1).filter(({ id }) => find(id).getAttribute("tabindex") !== "-1");
  assert.deepEqual(stops.map(({ id }) => id), ["shelf-1"]);
  find("shelf-1").focus();
  assert.equal(find("shelf-1").send("keydown", { key: "ArrowDown" }).prevented, true);
  assert.ok(page.activeElement === find("shelf-4"));
  assert.deepEqual(log, [["press", "shelf-4"]]);
  assert.equal(find("shelf-4").send("keydown", { key: "Tab" }).prevented, false);
  assert.equal(find("shelf-6").send("keydown", { key: "ArrowRight" }).stopped, true, "the page would walk away");
  assert.equal(log.length, 1);
});

test("a group gets the focus on the one that is chosen", () => {
  const { page, box, controls, find } = setUp();
  box.focus();
  controls.show(shelf(3), 4);
  assert.ok(page.activeElement === find("shelf-3"));
});

test("browser shortcuts with Alt, Ctrl or Cmd still work inside a group", () => {
  const { controls, find, log } = setUp();
  controls.show(shelf(3), 4);
  for (const held of ["altKey", "ctrlKey", "metaKey"]) {
    assert.equal(find("shelf-3").send("keydown", { key: "ArrowLeft", [held]: true }).prevented, false);
  }
  assert.deepEqual(log, []);
});

test("arrow keys leave other buttons to the page", () => {
  const { controls, find } = setUp();
  controls.show([button("a")], 4);
  const event = find("a").send("keydown", { key: "ArrowRight" });
  assert.deepEqual([event.prevented, event.stopped], [false, false]);
});

test("moving through a group never leaves it", () => {
  assert.equal(moveInGroup("ArrowRight", 2, 7, 3), 3);
  assert.equal(moveInGroup("ArrowLeft", 0, 7, 3), 0);
  assert.equal(moveInGroup("ArrowUp", 4, 7, 3), 1);
  assert.equal(moveInGroup("ArrowDown", 5, 7, 3), 5);
  assert.equal(moveInGroup("Home", 5, 7, 3), 0);
  assert.equal(moveInGroup("End", 1, 7, 3), 6);
  assert.equal(moveInGroup("Enter", 1, 7, 3), null);
});
