import test from "node:test";
import assert from "node:assert/strict";
import { CharacterAnimationController, sampleIdlePose } from "../src/animation.js";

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
  assert.ok(element.style.transform.startsWith("translate(-50%, -50%) matrix("));
  assert.ok(element.style.transform.includes("matrix("));
  assert.ok(element.style.transform.includes("matrix("));

  assert.equal(controller.setBoneTransform("missing-bone", { rotation: 1 }), false);
  controller.reset();
  assert.ok(element.style.transform.includes("matrix(1, 0, 0, 1, 0, 0)"));
  assert.ok(element.style.transform.endsWith("matrix(-1, 0, 0, 1, 0, 0)"));
  assert.ok(element.style.transform.includes("matrix(1, 0, 0, 1, 0, 0)"));
});

test("registerBone refuses duplicate bone registration without replacing the original layer", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  const first = { style: {} };
  const duplicate = { style: {} };
  assert.equal(controller.registerBone("head", first), true);
  const originalTransform = first.style.transform;
  assert.equal(controller.registerBone("head", duplicate), false);
  assert.equal(controller.bones.get("head").element, first);
  assert.equal(first.style.transform, originalTransform);
  assert.deepEqual(duplicate.style, {});
});

test("registerBone rejects a parent that does not match the skeleton", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  assert.throws(
    () => controller.registerBone("head", { style: {} }, "root"),
    /Unexpected parent for bone head/
  );
});

test("registerBone distinguishes an omitted parent from an explicitly missing parent", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  assert.equal(controller.registerBone("root", { style: {} }, null), true,
    "the root bone must accept an explicit null parent");
  assert.throws(
    () => controller.registerBone("head", { style: {} }, null),
    /Unexpected parent for bone head/,
    "a child bone must not accept an explicit null parent"
  );
  assert.equal(controller.registerBone("neck", { style: {} }), true,
    "omitting the parent remains backward compatible");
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
  assert.equal(controller.registerBone("tail-base", element, "pelvis", {
    canvasWidth: 1254, canvasHeight: 1254, pivotX: 312, pivotY: 884
  }), true);
  assert.equal(element.style.left, "50%");
  assert.equal(element.style.top, "50%");
  assert.equal(element.style.width, "100%");
  assert.equal(element.style.height, "100%");
  assert.equal(element.style.transformOrigin, `${312 / 1254 * 100}% ${884 / 1254 * 100}%`);
  assert.equal(controller.setBoneTransform("tail-base", { rotation: 12 }), true);
  assert.ok(element.style.transform.includes("matrix("));
});


test("full-canvas CSS pivot compensation preserves the exact centered rig affine transform", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  const element = { style: {} };
  const geometry = { canvasWidth: 1254, canvasHeight: 1254, pivotX: 312, pivotY: 884 };
  assert.equal(controller.registerBone("tail-base", element, "pelvis", geometry), true);
  controller.setBoneTransform("tail-base", { rotation: 12, x: 7, y: -3 });

  const match = /matrix\(([^)]+)\)/.exec(element.style.transform);
  assert.ok(match, element.style.transform);
  const [a, b, c, d, cssX, cssY] = match[1].split(",").map(Number);
  const px = geometry.pivotX - geometry.canvasWidth / 2;
  const py = geometry.pivotY - geometry.canvasHeight / 2;
  const effectiveX = cssX + px - a * px - c * py;
  const effectiveY = cssY + py - b * px - d * py;
  const bind = controller.bones.get("tail-base").bind;
  const world = controller.rig.getWorld("tail-base");
  const determinant = bind.a * bind.d - bind.b * bind.c;
  const ia = bind.d / determinant;
  const ib = -bind.b / determinant;
  const ic = -bind.c / determinant;
  const id = bind.a / determinant;
  const expectedA = world.a * ia + world.c * ib;
  const expectedB = world.b * ia + world.d * ib;
  const expectedC = world.a * ic + world.c * id;
  const expectedD = world.b * ic + world.d * id;
  const expectedX = world.x - expectedA * bind.x - expectedC * bind.y;
  const expectedY = world.y - expectedB * bind.x - expectedD * bind.y;
  for (const [actual, expected] of [
    [a, expectedA], [b, expectedB], [c, expectedC], [d, expectedD],
    [effectiveX, expectedX], [effectiveY, expectedY]
  ]) assert.ok(Math.abs(actual - expected) < 1e-5, `expected ${expected}, got ${actual}`);
});

test("full-canvas layer geometry rejects invalid pivots", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  assert.throws(() => controller.registerBone("head", { style: {} }, "neck", {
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


test("interrupted pose transitions continue from the visible pose and finish at the new target", () => {
  const previousWindow = globalThis.window;
  const previousPerformance = globalThis.performance;
  const previousRequest = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  let now = 0;
  let nextId = 1;
  const frames = new Map();
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.performance = { now: () => now };
  globalThis.requestAnimationFrame = callback => {
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = id => frames.delete(id);

  try {
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    controller.reducedMotion = false;

    controller.animateTo("tap", 100);
    const first = [...frames.entries()][0];
    frames.delete(first[0]);
    now = 50;
    first[1](now);
    const halfwayTap = controller.rig.getLocal("head").rotation;
    assert.ok(halfwayTap < 0 && halfwayTap > -7);

    now = 50;
    controller.animateTo("win", 100);
    assert.equal(frames.size, 1, "the previous transition must be cancelled");
    const second = [...frames.entries()][0];
    frames.delete(second[0]);
    now = 100;
    second[1](now);
    const halfwayWin = controller.rig.getLocal("head").rotation;
    assert.ok(halfwayWin > halfwayTap && halfwayWin < 8);

    const last = [...frames.entries()][0];
    frames.delete(last[0]);
    now = 150;
    last[1](now);
    assert.equal(controller.rig.getLocal("head").rotation, 8);
    assert.equal(controller.frameId, null);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousPerformance === undefined) delete globalThis.performance;
    else globalThis.performance = previousPerformance;
    if (previousRequest === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = previousRequest;
    if (previousCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = previousCancel;
  }
});

test("reset cancels a pending animation frame and restores every registered bone", () => {
  const previousWindow = globalThis.window;
  const previousPerformance = globalThis.performance;
  const previousRequest = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  const frames = new Map();
  let nextId = 1;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.performance = { now: () => 0 };
  globalThis.requestAnimationFrame = callback => {
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = id => frames.delete(id);

  try {
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    controller.reducedMotion = false;
    const head = { style: {} };
    controller.registerBone("head", head);
    controller.animateTo("win", 200);
    assert.equal(frames.size, 1);

    controller.reset();
    assert.equal(frames.size, 0);
    assert.equal(controller.frameId, null);
    assert.equal(controller.rig.getLocal("head").rotation, 0);
    assert.ok(head.style.transform.includes("matrix(1, 0, 0, 1, 0, 0)"));
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousPerformance === undefined) delete globalThis.performance;
    else globalThis.performance = previousPerformance;
    if (previousRequest === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = previousRequest;
    if (previousCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = previousCancel;
  }
});


test("explicit pose and manual bone edits cancel stale animation frames", () => {
  const previousWindow = globalThis.window;
  const previousPerformance = globalThis.performance;
  const previousRequest = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  const frames = new Map();
  let nextId = 1;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.performance = { now: () => 0 };
  globalThis.requestAnimationFrame = callback => {
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = id => frames.delete(id);

  try {
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    controller.reducedMotion = false;
    const head = { style: {} };
    controller.registerBone("head", head);

    controller.animateTo("win", 200);
    assert.equal(frames.size, 1);
    controller.applyPose({ head: { rotation: 3 } });
    assert.equal(frames.size, 0);
    assert.equal(controller.frameId, null);
    assert.equal(controller.rig.getLocal("head").rotation, 3);

    controller.animateTo("win", 200);
    assert.equal(frames.size, 1);
    assert.equal(controller.setBoneTransform("head", { rotation: 5 }), true);
    assert.equal(frames.size, 0);
    assert.equal(controller.frameId, null);
    assert.equal(controller.rig.getLocal("head").rotation, 5);
    assert.ok(head.style.transform.includes("matrix("));
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousPerformance === undefined) delete globalThis.performance;
    else globalThis.performance = previousPerformance;
    if (previousRequest === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = previousRequest;
    if (previousCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = previousCancel;
  }
});


test("applyPose rejects invalid or unknown entries without partially changing the rig", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  controller.applyPose({ head: { rotation: 9 }, "tail-base": { rotation: 20 } });
  const beforeHead = controller.rig.getLocal("head");
  const beforeTail = controller.rig.getLocal("tail-base");
  assert.throws(() => controller.applyPose({
    head: { rotation: 30 }, "tail-base": { x: 12, rotation: Number.NaN }
  }), TypeError);
  assert.throws(() => controller.applyPose({
    head: { rotation: 30 }, missing: { x: 1 }
  }), /Unknown bone/);
  assert.deepEqual(controller.rig.getLocal("head"), beforeHead);
  assert.deepEqual(controller.rig.getLocal("tail-base"), beforeTail);
});

test("manual bone edits reject non-finite values and zero scales without changing pose", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  controller.registerBone("head", { style: {} });
  controller.applyPose({ head: { x: 7, rotation: 4 } });
  const before = controller.rig.getLocal("head");
  assert.throws(() => controller.setBoneTransform("head", { x: Number.POSITIVE_INFINITY }), TypeError);
  assert.throws(() => controller.setBoneTransform("head", { scaleX: 0 }), RangeError);
  assert.deepEqual(controller.rig.getLocal("head"), before);
});


test("pose APIs reject unsupported transform keys without changing the rig", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  controller.registerBone("head", { style: {} });
  controller.applyPose({ head: { x: 4, rotation: 2 } });
  const before = controller.rig.getLocal("head");
  assert.throws(() => controller.applyPose({ head: { rotation: 30, rotate: 90 } }), /Unsupported transform key/);
  assert.throws(() => controller.setBoneTransform("head", { rotate: 90 }), /Unsupported transform key/);
  assert.deepEqual(controller.rig.getLocal("head"), before);
  assert.throws(() => controller.rig.setLocal("head", { x: 10, opacity: 0.5 }), /Unsupported transform key/);
  assert.deepEqual(controller.rig.getLocal("head"), before);
});


test("animation durations must be finite and non-negative", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  controller.applyPose({ head: { rotation: 6 } });
  const before = controller.rig.getLocal("head");
  for (const duration of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.throws(() => controller.animateTo("tap", duration), RangeError);
    assert.deepEqual(controller.rig.getLocal("head"), before);
  }
  controller.animateTo("tap", 0);
  assert.equal(controller.rig.getLocal("head").rotation, -7);
});


test("tap, squish and win animate the complete accessory chains", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });

  controller.play("tap");
  assert.equal(controller.rig.getLocal("forearm-left").rotation, -18);
  assert.equal(controller.rig.getLocal("hand-right").rotation, 8);
  assert.equal(controller.rig.getLocal("hair-bang-left").rotation, -12);
  assert.equal(controller.rig.getLocal("ear-right").rotation, 24);

  controller.play("squish");
  assert.equal(controller.rig.getLocal("spine").scaleY, 0.82);
  assert.equal(controller.rig.getLocal("wing-left").scaleY, 0.9);

  controller.play("win");
  assert.equal(controller.rig.getLocal("forearm-right").rotation, 42);
  assert.equal(controller.rig.getLocal("hand-left").rotation, -18);
  assert.equal(controller.rig.getLocal("hair-bang-right").rotation, 14);
  assert.equal(controller.rig.getLocal("ear-left").rotation, -28);
  controller.reset();
});

test("unknown animation states are rejected without changing the current pose", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  controller.play("tap");
  const before = controller.rig.getLocal("head");
  assert.throws(() => controller.play("dance"), /Unknown animation state/);
  assert.throws(() => controller.animateTo("fly", 100), /Unknown animation state/);
  assert.deepEqual(controller.rig.getLocal("head"), before);
  controller.reset();
});


test("idle pose sampling stays subtle, deterministic and periodic", () => {
  const first = sampleIdlePose(0);
  const repeated = sampleIdlePose(0);
  const cycle = sampleIdlePose(3800);
  assert.deepEqual(first, repeated);
  assert.ok(Math.abs(first.spine.y - cycle.spine.y) < 1e-9);
  assert.ok(Math.abs(first.spine.y) <= 0.8);
  assert.ok(Math.abs(first["tail-tip"].rotation) <= 3.2);
  assert.ok(Math.abs(first.companion.y) <= 2.1);
  assert.throws(() => sampleIdlePose(Number.NaN), TypeError);
});

test("idle loop updates registered bones once per frame and stops cleanly", () => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousRequest = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  const frames = new Map();
  let nextId = 1;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.requestAnimationFrame = callback => {
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  try {
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    controller.reducedMotion = false;
    const spine = { style: {} };
    controller.registerBone("spine", spine);
    assert.equal(controller.startIdleLoop(), true);
    assert.equal(controller.startIdleLoop(), false);
    assert.equal(frames.size, 1);
    const [id, tick] = [...frames.entries()][0];
    frames.delete(id);
    tick(950);
    assert.equal(frames.size, 1);
    assert.notEqual(controller.rig.getLocal("spine").y, -34);
    assert.ok(spine.style.transform.includes("matrix("));
    controller.stopIdleLoop();
    assert.equal(frames.size, 0);
    assert.equal(controller.idleLoopActive, false);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousRequest === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = previousRequest;
    if (previousCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = previousCancel;
  }
});

test("reduced motion disables the continuous idle loop", () => {
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  const controller = new CharacterAnimationController({ classList: new FakeClassList() });
  assert.equal(controller.startIdleLoop(), false);
  assert.equal(controller.idleLoopActive, false);
});


test("idle loop waits for portrait setup and follows page visibility", () => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousRequest = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  const frames = new Map();
  let nextId = 1;
  let visibilityHandler = null;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.document = {
    hidden: false,
    addEventListener(type, callback) {
      if (type === "visibilitychange") visibilityHandler = callback;
    }
  };
  globalThis.requestAnimationFrame = callback => {
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = id => frames.delete(id);
  try {
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    controller.reducedMotion = false;
    const spine = { style: {} };
    controller.registerBone("spine", spine);
    visibilityHandler();
    assert.equal(frames.size, 0, "visibility events must not start idle motion before setup");
    assert.equal(controller.idleReady, false);
    controller.startIdleLoop();
    assert.equal(frames.size, 1);
    globalThis.document.hidden = true;
    visibilityHandler();
    assert.equal(frames.size, 0, "hidden pages must cancel the pending frame");
    globalThis.document.hidden = false;
    visibilityHandler();
    assert.equal(frames.size, 1, "visible pages resume the ready idle loop");
    controller.reset();
    assert.equal(frames.size, 0);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousRequest === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = previousRequest;
  }
});


test("idle loop does not waste frames when only the flattened portrait is present", () => {
  const previousWindow = globalThis.window;
  const previousRequest = globalThis.requestAnimationFrame;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  let requested = 0;
  globalThis.requestAnimationFrame = () => { requested += 1; return requested; };
  try {
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    controller.reducedMotion = false;
    assert.equal(controller.startIdleLoop(), false);
    assert.equal(controller.idleLoopActive, false);
    assert.equal(requested, 0);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousRequest === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = previousRequest;
  }
});


test("layer registration omits the CSS none keyword from composed transforms", () => {
  const previousWindow = globalThis.window;
  const previousComputedStyle = globalThis.getComputedStyle;
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  globalThis.getComputedStyle = () => ({ transform: "none" });
  try {
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    const element = { style: {} };
    controller.registerBone("head", element, "neck", {
      canvasWidth: 1254, canvasHeight: 1254, pivotX: 627, pivotY: 250
    });
    assert.ok(element.style.transform.includes("matrix("));
    assert.equal(element.style.transform.includes(" none"), false);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousComputedStyle === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = previousComputedStyle;
  }
});


test("explicit idle playback schedules only one transition frame", () => {
  const previousWindow = globalThis.window;
  const previousPerformance = globalThis.performance;
  const previousRequest = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  const frames = new Map();
  let nextId = 1;
  let requested = 0;
  let cancelled = 0;
  globalThis.window = { matchMedia: () => ({ matches: false }) };
  globalThis.performance = { now: () => 0 };
  globalThis.requestAnimationFrame = callback => {
    requested += 1;
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = id => {
    cancelled += 1;
    frames.delete(id);
  };
  try {
    const controller = new CharacterAnimationController({ classList: new FakeClassList() });
    controller.reducedMotion = false;
    controller.play("tap");
    // Discard the tap transition frame to isolate the explicit idle request.
    frames.clear();
    controller.frameId = null;
    requested = 0;
    cancelled = 0;

    controller.play("idle");
    assert.equal(requested, 1, "idle playback should request one transition frame");
    assert.equal(cancelled, 0, "idle playback should not schedule and immediately cancel a duplicate frame");
    assert.equal(frames.size, 1);
    controller.reset();
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
    if (previousPerformance === undefined) delete globalThis.performance;
    else globalThis.performance = previousPerformance;
    if (previousRequest === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = previousRequest;
    if (previousCancel === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = previousCancel;
  }
});
