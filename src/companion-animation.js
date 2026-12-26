const IDLE_PERIOD_MS = 1800;
const TOUCH_DURATION_MS = 620;
const EASE = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

const TOUCH_KEYS = [
  { at: 0.00, x: 0, y: 0, sx: 1.00, sy: 1.00, r: 0 },
  { at: 0.12, x: 0, y: 1, sx: 1.02, sy: 0.98, r: 0 },
  { at: 0.30, x: 0, y: 3, sx: 1.10, sy: 0.88, r: 0 },
  { at: 0.52, x: 0, y: -4, sx: 0.94, sy: 1.08, r: -0.8 },
  { at: 0.70, x: 0, y: -3, sx: 1.02, sy: 1.02, r: 0.5 },
  { at: 0.86, x: 0, y: -1, sx: 1.01, sy: 0.99, r: 0.2 },
  { at: 1.00, x: 0, y: 0, sx: 1.00, sy: 1.00, r: 0 }
];

function interpolateKeys(keys, progress) {
  const p = Math.max(0, Math.min(1, progress));
  let index = keys.findIndex((key, i) => i < keys.length - 1 && p <= keys[i + 1].at);
  if (index < 0) index = keys.length - 2;
  const a = keys[index];
  const b = keys[index + 1];
  const local = b.at === a.at ? 1 : EASE((p - a.at) / (b.at - a.at));
  return {
    x: mix(a.x, b.x, local),
    y: mix(a.y, b.y, local),
    scaleX: mix(a.sx, b.sx, local),
    scaleY: mix(a.sy, b.sy, local),
    rotation: mix(a.r, b.r, local)
  };
}

/** Pure pose sampler shared by the preview and browser controller. */
export function sampleCompanionPose(timeMs, mode = "idle") {
  const time = Math.max(0, Number.isFinite(timeMs) ? timeMs : 0);
  if (mode === "touch") return interpolateKeys(TOUCH_KEYS, time / TOUCH_DURATION_MS);
  const phase = (time % IDLE_PERIOD_MS) / IDLE_PERIOD_MS * Math.PI * 2;
  const bob = 0.5 - 0.5 * Math.cos(phase);
  return {
    x: 0,
    y: -2 * bob,
    scaleX: 1 + 0.012 * bob,
    scaleY: 1 + 0.012 * bob,
    rotation: 0.45 * Math.sin(phase)
  };
}

/**
 * Controls one whole companion sprite. CSS individual transform properties
 * keep this motion additive to the skeleton's transform property, so the
 * rig can continue positioning the sprite without either controller
 * overwriting the other. This is still whole-sprite motion, not bone skinning.
 */
export class CompanionAnimationController {
  constructor(element, options = {}) {
    this.element = element;
    this.reducedMotion = options.reducedMotion ??
      globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    this.requestFrame = options.requestAnimationFrame ??
      globalThis.requestAnimationFrame?.bind(globalThis);
    this.cancelFrame = options.cancelAnimationFrame ??
      globalThis.cancelAnimationFrame?.bind(globalThis);
    this.now = options.now ?? (() => globalThis.performance?.now?.() ?? Date.now());
    this.frameId = null;
    this.mode = "idle";
    this.startedAt = 0;
    this.destroyed = false;
    this.render(sampleCompanionPose(0, "idle"));
  }

  render(pose) {
    if (!this.element) return;
    // Individual CSS transform properties compose with style.transform.
    this.element.style.translate = `${pose.x}px ${pose.y}px`;
    this.element.style.rotate = `${pose.rotation}deg`;
    this.element.style.scale = `${pose.scaleX} ${pose.scaleY}`;
  }

  stopFrame() {
    if (this.frameId !== null && this.cancelFrame) this.cancelFrame(this.frameId);
    this.frameId = null;
  }

  startIdle() {
    if (this.destroyed) return;
    this.stopFrame();
    this.mode = "idle";
    this.startedAt = this.now();
    if (this.reducedMotion || !this.requestFrame) {
      this.render(sampleCompanionPose(0, "idle"));
      return;
    }
    const tick = (now) => {
      if (this.destroyed || this.mode !== "idle") return;
      this.render(sampleCompanionPose(now - this.startedAt, "idle"));
      this.frameId = this.requestFrame(tick);
    };
    this.frameId = this.requestFrame(tick);
  }

  playTouch() {
    if (this.destroyed) return;
    this.stopFrame();
    this.mode = "touch";
    this.startedAt = this.now();
    if (this.reducedMotion || !this.requestFrame) {
      this.render(sampleCompanionPose(TOUCH_DURATION_MS, "touch"));
      this.startIdle();
      return;
    }
    const tick = (now) => {
      if (this.destroyed || this.mode !== "touch") return;
      const elapsed = now - this.startedAt;
      this.render(sampleCompanionPose(elapsed, "touch"));
      if (elapsed >= TOUCH_DURATION_MS) this.startIdle();
      else this.frameId = this.requestFrame(tick);
    };
    this.frameId = this.requestFrame(tick);
  }

  destroy() {
    this.destroyed = true;
    this.stopFrame();
    this.mode = "destroyed";
    if (this.element) {
      this.element.style.translate = "";
      this.element.style.rotate = "";
      this.element.style.scale = "";
    }
  }
}

export const COMPANION_MOTION_TIMING = Object.freeze({
  idlePeriodMs: IDLE_PERIOD_MS,
  touchDurationMs: TOUCH_DURATION_MS
});
