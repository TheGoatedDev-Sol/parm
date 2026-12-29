// A small stand-in for a browser page: just the parts of elements that the site uses.

class Style {
  setProperty(name, value) {
    this[name] = value;
  }
}

export class FakeElement {
  constructor(tag, page) {
    Object.assign(this, { tag, ownerDocument: page, children: [], parent: null, style: new Style(), dataset: {} });
    Object.assign(this, { attributes: new Map(), listeners: {}, hidden: false, textContent: "", className: "" });
    this.classes = new Set();
    this.classList = {
      add: (name) => this.classes.add(name),
      toggle: (name, on) => (on ? this.classes.add(name) : this.classes.delete(name)),
    };
  }
  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  removeAttribute(name) {
    this.attributes.delete(name);
  }
  addEventListener(name, listener) {
    (this.listeners[name] ??= []).push(listener);
  }
  insertBefore(element, next) {
    element.remove();
    const at = next === null ? this.children.length : this.children.indexOf(next);
    this.children.splice(at, 0, element);
    element.parent = this;
  }
  append(element) {
    this.insertBefore(element, null);
  }
  // Like in a browser, taking an element away also takes its focus.
  remove() {
    if (!this.parent) return;
    if (this.contains(this.ownerDocument.activeElement)) this.ownerDocument.activeElement = this.ownerDocument.body;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
  contains(element) {
    for (let at = element; at; at = at.parent) if (at === this) return true;
    return false;
  }
  focus() {
    if (!this.disabled) this.ownerDocument.activeElement = this;
  }
  /** Sends an event to this element and everything around it. */
  send(name, details = {}) {
    const event = { target: this, prevented: false, stopped: false, ...details };
    event.preventDefault = () => (event.prevented = true);
    event.stopPropagation = () => (event.stopped = true);
    Object.defineProperty(event, "defaultPrevented", { get: () => event.prevented });
    for (let at = this; at && !event.stopped; at = at.parent) at.listeners[name]?.forEach((listener) => listener(event));
    return event;
  }
}

export function createPage() {
  const page = { createElement: (tag) => new FakeElement(tag, page) };
  page.body = page.createElement("body");
  page.activeElement = page.body;
  return page;
}
