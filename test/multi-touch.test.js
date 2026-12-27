import test from "node:test";
import assert from "node:assert/strict";
import { bindMultiTouchTap } from "../src/multi-touch.js";

class FakeButton {
  listeners = new Map();
  addEventListener(type, callback) { this.listeners.set(type, callback); }
  removeEventListener(type, callback) {
    if (this.listeners.get(type) === callback) this.listeners.delete(type);
  }
  fire(type, event) { this.listeners.get(type)?.(event); }
}

test("each simultaneous touch pointer is counted independently", () => {
  const button = new FakeButton();
  let taps = 0;
  bindMultiTouchTap(button, () => taps++);
  const firstFinger = { pointerType: "touch", pointerId: 1, button: 0, preventDefault() { this.prevented = true; } };
  const secondFinger = { pointerType: "touch", pointerId: 2, button: 0, preventDefault() { this.prevented = true; } };
  button.fire("pointerdown", firstFinger);
  button.fire("pointerdown", secondFinger);
  assert.equal(taps, 2);
  assert.equal(firstFinger.prevented, true);
  assert.equal(secondFinger.prevented, true);
});

test("primary pen and mouse buttons work, secondary buttons are ignored", () => {
  const button = new FakeButton();
  let taps = 0;
  const originalNow = Date.now;
  let now = 1000;
  Date.now = () => now;
  try {
    bindMultiTouchTap(button, () => taps++);
    button.fire("pointerdown", { pointerType: "pen", button: 0, preventDefault() {} });
    button.fire("pointerdown", { pointerType: "mouse", button: 0, preventDefault() {} });
    button.fire("pointerdown", { pointerType: "pen", button: 2, preventDefault() {} });
    button.fire("pointerdown", { pointerType: "mouse", button: 2, preventDefault() {} });
    button.fire("pointerdown", { pointerType: "mouse", button: 1, preventDefault() {} });
    button.fire("click", { detail: 1 });
    button.fire("click", { detail: 0 });
    assert.equal(taps, 2, "compatibility click immediately after pointerdown must not duplicate the tap");
    now += 751;
    button.fire("click", { detail: 0 });
    assert.equal(taps, 3, "standalone keyboard/assistive activation must still work");
  } finally {
    Date.now = originalNow;
  }
});

test("unsupported pointer types are ignored and listeners can be removed", () => {
  const button = new FakeButton();
  let taps = 0;
  const unbind = bindMultiTouchTap(button, () => taps++);
  button.fire("pointerdown", { pointerType: "unknown", button: 0, preventDefault() {} });
  unbind();
  button.fire("pointerdown", { pointerType: "touch", button: 0, preventDefault() {} });
  button.fire("click", { detail: 0 });
  assert.equal(taps, 0);
});
