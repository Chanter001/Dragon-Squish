import test from "node:test";
import assert from "node:assert/strict";
import {
  CompanionAnimationController,
  COMPANION_MOTION_TIMING,
  sampleCompanionPose
} from "../src/companion-animation.js";

function createFrameHarness() {
  let clock = 0;
  let nextId = 0;
  const callbacks = new Map();
  return {
    now: () => clock,
    callbacks,
    requestAnimationFrame(callback) {
      const id = ++nextId;
      callbacks.set(id, callback);
      return id;
    },
    cancelAnimationFrame(id) {
      callbacks.delete(id);
    },
    step(time) {
      clock = time;
      const pending = [...callbacks.entries()];
      callbacks.clear();
      for (const [, callback] of pending) callback(time);
    }
  };
}

test("idle motion is periodic and returns to its starting pose", () => {
  const start = sampleCompanionPose(0, "idle");
  const end = sampleCompanionPose(COMPANION_MOTION_TIMING.idlePeriodMs, "idle");
  assert.deepEqual(end, start);
});

test("touch response starts and ends at the neutral pose", () => {
  const start = sampleCompanionPose(0, "touch");
  const end = sampleCompanionPose(COMPANION_MOTION_TIMING.touchDurationMs, "touch");
  assert.deepEqual(start, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 });
  assert.deepEqual(end, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 });
});

test("touch response contains a visible squash and rebound", () => {
  const squash = sampleCompanionPose(COMPANION_MOTION_TIMING.touchDurationMs * 0.30, "touch");
  const rebound = sampleCompanionPose(COMPANION_MOTION_TIMING.touchDurationMs * 0.52, "touch");
  assert.ok(squash.scaleX > 1);
  assert.ok(squash.scaleY < 1);
  assert.ok(rebound.scaleY > 1);
  assert.ok(rebound.y < 0);
});

test("controller respects reduced motion and can be destroyed safely", () => {
  const element = { style: { transform: "translate(12px, 18px)" } };
  const controller = new CompanionAnimationController(element, {
    reducedMotion: true,
    now: () => 100
  });
  controller.playTouch();
  assert.equal(element.style.transform, "translate(12px, 18px)");
  assert.equal(element.style.scale, "1 1");
  controller.destroy();
  assert.equal(controller.mode, "destroyed");
  assert.equal(element.style.translate, "");
  assert.equal(element.style.rotate, "");
  assert.equal(element.style.scale, "");
});

test("controller schedules idle frames and cancels them on destroy", () => {
  const element = { style: { transform: "rig transform" } };
  const harness = createFrameHarness();
  const controller = new CompanionAnimationController(element, {
    reducedMotion: false,
    now: harness.now,
    requestAnimationFrame: harness.requestAnimationFrame,
    cancelAnimationFrame: harness.cancelAnimationFrame
  });
  controller.startIdle();
  assert.equal(harness.callbacks.size, 1);
  harness.step(450);
  assert.equal(element.style.transform, "rig transform");
  assert.notEqual(element.style.translate, "");
  controller.destroy();
  assert.equal(harness.callbacks.size, 0);
});

test("touch playback advances through the response and returns to idle", () => {
  const element = { style: { transform: "rig transform" } };
  const harness = createFrameHarness();
  const controller = new CompanionAnimationController(element, {
    reducedMotion: false,
    now: harness.now,
    requestAnimationFrame: harness.requestAnimationFrame,
    cancelAnimationFrame: harness.cancelAnimationFrame
  });
  controller.playTouch();
  harness.step(186);
  assert.equal(controller.mode, "touch");
  assert.equal(element.style.scale, "1.1 0.88");
  assert.equal(element.style.transform, "rig transform");
  harness.step(COMPANION_MOTION_TIMING.touchDurationMs);
  assert.equal(controller.mode, "idle");
  assert.equal(harness.callbacks.size, 1);
  controller.destroy();
});

test("a second touch restarts the response without leaving duplicate frame loops", () => {
  const element = { style: {} };
  const harness = createFrameHarness();
  const controller = new CompanionAnimationController(element, {
    reducedMotion: false,
    now: harness.now,
    requestAnimationFrame: harness.requestAnimationFrame,
    cancelAnimationFrame: harness.cancelAnimationFrame
  });
  controller.playTouch();
  harness.step(100);
  controller.playTouch();
  assert.equal(harness.callbacks.size, 1);
  harness.step(100 + COMPANION_MOTION_TIMING.touchDurationMs);
  assert.equal(controller.mode, "idle");
  assert.equal(harness.callbacks.size, 1);
  controller.destroy();
  assert.equal(harness.callbacks.size, 0);
});

test("companion motion uses additive CSS properties without overwriting rig transform", () => {
  const element = { style: { transform: "translate(-50%, -50%) rotate(12deg)" } };
  const controller = new CompanionAnimationController(element, { reducedMotion: true });
  controller.playTouch();
  assert.equal(element.style.transform, "translate(-50%, -50%) rotate(12deg)");
  assert.equal(element.style.translate, "0px 0px");
  assert.equal(element.style.rotate, "0deg");
  assert.equal(element.style.scale, "1 1");
  controller.destroy();
  assert.equal(element.style.transform, "translate(-50%, -50%) rotate(12deg)");
});
