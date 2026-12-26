import test from "node:test";
import assert from "node:assert/strict";
import {
  CompanionAnimationController,
  COMPANION_MOTION_TIMING,
  sampleCompanionPose
} from "../src/companion-animation.js";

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
  const element = { style: {} };
  const controller = new CompanionAnimationController(element, {
    reducedMotion: true,
    now: () => 100
  });
  controller.playTouch();
  assert.match(element.style.transform, /scale\(1, 1\)/);
  controller.destroy();
  assert.equal(controller.mode, "destroyed");
});

test("controller schedules idle frames and cancels them on destroy", () => {
  const element = { style: {} };
  let nextId = 0;
  let cancelled = null;
  const callbacks = new Map();
  const controller = new CompanionAnimationController(element, {
    reducedMotion: false,
    now: () => 100,
    requestAnimationFrame: (callback) => {
      const id = ++nextId;
      callbacks.set(id, callback);
      return id;
    },
    cancelAnimationFrame: (id) => { cancelled = id; callbacks.delete(id); }
  });
  controller.startIdle();
  assert.equal(callbacks.size, 1);
  controller.destroy();
  assert.equal(cancelled, 1);
  assert.equal(callbacks.size, 0);
});
