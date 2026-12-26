import test from "node:test";
import assert from "node:assert/strict";
import { CharacterAnimationController } from "../src/animation.js";

class FakeClassList {
  values = new Set();
  add(...names) { names.forEach(name => this.values.add(name)); }
  remove(...names) { names.forEach(name => this.values.delete(name)); }
  contains(name) { return this.values.has(name); }
}

test("tap and win poses always return to idle with reduced motion enabled", async () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const root = { classList: new FakeClassList() };
  const controller = new CharacterAnimationController(root);

  controller.play("tap");
  assert.equal(root.classList.contains("squish"), true);
  await new Promise(resolve => setTimeout(resolve, 410));
  assert.equal(root.classList.contains("squish"), false);
  assert.equal(root.classList.contains("bounce"), false);

  controller.play("win");
  assert.equal(root.classList.contains("win"), true);
  await new Promise(resolve => setTimeout(resolve, 790));
  assert.equal(root.classList.contains("win"), false);
  assert.equal(controller.state, "idle");
});
