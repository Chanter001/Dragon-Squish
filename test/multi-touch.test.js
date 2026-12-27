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
  const firstFinger = { pointerType: "touch", pointerId: 1, preventDefault() { this.prevented = true; } };
  const secondFinger = { pointerType: "touch", pointerId: 2, preventDefault() { this.prevented = true; } };
  button.fire("pointerdown", firstFinger);
  button.fire("pointerdown", secondFinger);
  assert.equal(taps, 2);
  assert.equal(firstFinger.prevented, true);
  assert.equal(secondFinger.prevented, true);
});

test("touch compatibility clicks never double count, including detail zero", () => {
  const button = new FakeButton();
  let taps = 0;
  bindMultiTouchTap(button, () => taps++);
  button.fire("pointerdown", { pointerType: "touch", preventDefault() {} });
  button.fire("click", { detail: 0, pointerType: "touch" });
  assert.equal(taps, 1);
});

test("pen, mouse, and keyboard activation work", () => {
  const button = new FakeButton();
  let taps = 0;
  bindMultiTouchTap(button, () => taps++);
  button.fire("pointerdown", { pointerType: "pen", preventDefault() {} });
  button.fire("pointerdown", { pointerType: "mouse", preventDefault() {} });
  button.fire("click", { detail: 0 });
  assert.equal(taps, 3);
});

test("unsupported pointer types are ignored and listeners can be removed", () => {
  const button = new FakeButton();
  let taps = 0;
  const unbind = bindMultiTouchTap(button, () => taps++);
  button.fire("pointerdown", { pointerType: "unknown", preventDefault() {} });
  unbind();
  button.fire("pointerdown", { pointerType: "touch", preventDefault() {} });
  button.fire("click", { detail: 0 });
  assert.equal(taps, 0);
});


test("secondary mouse and pen buttons do not count as squeezes", () => {
  const button = new FakeButton();
  let taps = 0;
  bindMultiTouchTap(button, () => taps++);
  button.fire("pointerdown", { pointerType: "mouse", button: 2, preventDefault() {} });
  button.fire("pointerdown", { pointerType: "pen", button: 2, preventDefault() {} });
  button.fire("pointerdown", { pointerType: "mouse", button: 0, preventDefault() {} });
  assert.equal(taps, 1);
});


test("secondary pointer buttons are ignored without cancelling the browser interaction", () => {
  const button = new FakeButton();
  let taps = 0;
  const rightClick = {
    pointerType: "mouse",
    button: 2,
    prevented: false,
    preventDefault() { this.prevented = true; }
  };
  const barrelButton = {
    pointerType: "pen",
    button: 2,
    prevented: false,
    preventDefault() { this.prevented = true; }
  };
  bindMultiTouchTap(button, () => taps++);

  button.fire("pointerdown", rightClick);
  button.fire("pointerdown", barrelButton);

  assert.equal(taps, 0, "secondary buttons must not score");
  assert.equal(rightClick.prevented, false, "right-click context behavior must remain available");
  assert.equal(barrelButton.prevented, false, "pen barrel-button behavior must remain available");
});
