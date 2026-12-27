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
  assert.equal(root.classList.contains("face-tap"), true);
  await new Promise(resolve => setTimeout(resolve, 410));
  assert.equal(root.classList.contains("squish"), false);
  assert.equal(root.classList.contains("bounce"), false);
  assert.equal(root.classList.contains("face-tap"), false);

  controller.play("win");
  assert.equal(root.classList.contains("win"), true);
  assert.equal(root.classList.contains("face-win"), true);
  await new Promise(resolve => setTimeout(resolve, 790));
  assert.equal(root.classList.contains("win"), false);
  assert.equal(root.classList.contains("face-win"), false);
  assert.equal(controller.state, "idle");
});

test("registered layers keep their bind position and respond to bone transforms", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const root = { classList: new FakeClassList() };
  const controller = new CharacterAnimationController(root);
  const element = { style: {} };
  globalThis.getComputedStyle = () => ({ transform: "matrix(-1, 0, 0, 1, 0, 0)" });

  assert.equal(controller.registerBone("head", element), true);
  assert.equal(element.style.position, "absolute");
  assert.equal(element.style.margin, "0");
  assert.ok(element.style.left.includes("calc(50% +"));
  assert.equal(controller.setBoneTransform("head", { rotation: 12, y: -4 }), true);
  assert.ok(element.style.transform.includes("translate(-50%, -50%)"));
  assert.ok(element.style.transform.endsWith("matrix(-1, 0, 0, 1, 0, 0)"));
  assert.ok(element.style.transform.includes("rotate(12deg)"));
  assert.ok(element.style.transform.includes("translate(0px, -4px)"));

  assert.equal(controller.setBoneTransform("missing-bone", { rotation: 1 }), false);
  controller.reset();
  assert.ok(element.style.transform.includes("rotate(0deg)"));
  assert.ok(element.style.transform.endsWith("matrix(-1, 0, 0, 1, 0, 0)"));
  assert.ok(element.style.transform.includes("translate(0px, 0px)"));
});

test("registerBone rejects a parent that does not match the skeleton", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  assert.throws(
    () => controller.registerBone("head", { style: {} }, "root"),
    /Unexpected parent for bone head/
  );
});


test("dragon accessory bones exist and react to tap and win poses", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  for (const name of ["wing-left", "wing-right", "hair-side-left", "hair-side-right", "skirt-left", "skirt-right", "companion"]) {
    assert.ok(controller.rig.bones.has(name), `missing bone: ${name}`);
  }
  controller.play("tap");
  assert.equal(controller.rig.getLocal("wing-left").rotation, -19);
  assert.equal(controller.rig.getLocal("companion").y, -78);
  controller.play("win");
  assert.equal(controller.rig.getLocal("wing-right").rotation, 34);
  assert.equal(controller.rig.getLocal("skirt-left").rotation, -11);
});


test("full-canvas layers use their own authored pivot and shared canvas sizing", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  const element = { style: {} };
  assert.equal(controller.registerBone("tail-base", element, null, {
    canvasWidth: 1254, canvasHeight: 1254, pivotX: 312, pivotY: 884
  }), true);
  assert.equal(element.style.left, "50%");
  assert.equal(element.style.top, "50%");
  assert.equal(element.style.width, "100%");
  assert.equal(element.style.height, "100%");
  assert.equal(element.style.transformOrigin, `${312 / 1254 * 100}% ${884 / 1254 * 100}%`);
  assert.equal(controller.setBoneTransform("tail-base", { rotation: 12 }), true);
  assert.ok(element.style.transform.includes("rotate(12deg)"));
});

test("full-canvas layer geometry rejects invalid pivots", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  assert.throws(() => controller.registerBone("head", { style: {} }, null, {
    canvasWidth: 1254, canvasHeight: 1254, pivotX: 1254, pivotY: 200
  }), /in-canvas pivot/);
});


test("explicit idle state restores the rig after a tap pose is interrupted", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const root = { classList: new FakeClassList() };
  const controller = new CharacterAnimationController(root);
  controller.play("tap");
  assert.equal(controller.rig.getLocal("head").rotation, -7);
  assert.equal(controller.rig.getLocal("wing-left").rotation, -19);
  controller.play("idle");
  assert.equal(controller.rig.getLocal("head").rotation, 0);
  assert.equal(controller.rig.getLocal("wing-left").rotation, -12);
  assert.equal(root.classList.contains("face-tap"), false);
  assert.equal(root.classList.contains("squish"), false);
});


test("unlock victory animation safely replaces the tap animation timer", async () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const root = { classList: new FakeClassList() };
  const controller = new CharacterAnimationController(root);
  controller.play("tap");
  controller.play("win");
  await new Promise(resolve => setTimeout(resolve, 410));
  assert.equal(root.classList.contains("win"), true);
  assert.equal(root.classList.contains("face-win"), true);
  assert.equal(root.classList.contains("face-tap"), false);
  await new Promise(resolve => setTimeout(resolve, 390));
  assert.equal(root.classList.contains("win"), false);
  assert.equal(controller.state, "idle");
});


test("standalone squish animation clears its state and returns to idle", async () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const root = { classList: new FakeClassList() };
  const controller = new CharacterAnimationController(root);
  controller.play("squish");
  assert.equal(controller.state, "squish");
  assert.equal(root.classList.contains("squish"), true);
  await new Promise(resolve => setTimeout(resolve, 230));
  assert.equal(controller.state, "idle");
  assert.equal(root.classList.contains("squish"), false);
});


test("controller can be constructed in a non-browser environment", () => {
  const previousWindow = globalThis.window;
  const previousMatchMedia = globalThis.matchMedia;
  try {
    delete globalThis.window;
    delete globalThis.matchMedia;
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    assert.equal(controller.reducedMotion, false);
    assert.equal(controller.state, "idle");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousMatchMedia === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = previousMatchMedia;
  }
});


test("play falls back to an immediate pose when animation frame APIs are unavailable", () => {
  const previousWindow = globalThis.window;
  const previousMatchMedia = globalThis.matchMedia;
  const previousRequest = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  try {
    delete globalThis.window;
    delete globalThis.matchMedia;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
    const root = { classList: new FakeClassList() };
    const controller = new CharacterAnimationController(root);
    assert.doesNotThrow(() => controller.play("tap"));
    assert.equal(controller.rig.getLocal("head").rotation, -7);
    assert.equal(controller.rig.getLocal("wing-left").rotation, -19);
    assert.equal(root.classList.contains("squish"), true);
    controller.reset();
    assert.equal(controller.rig.getLocal("head").rotation, 0);
    assert.equal(root.classList.contains("squish"), false);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousMatchMedia === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = previousMatchMedia;
    if (previousRequest === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = previousRequest;
    if (previousCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = previousCancel;
  }
});
