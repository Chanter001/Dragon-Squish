import { SkeletonRig } from "./rig.js";

const POSES = {
  idle: {},
  tap: {
    spine: { scaleX: 1.06, scaleY: 0.94, y: 2 },
    pelvis: { scaleX: 1.035, scaleY: 0.97, y: 1 },
    head: { rotation: -7, y: -3 },
    chest: { rotation: -4 },
    "arm-left": { rotation: -24 },
    "forearm-left": { rotation: -18 },
    "hand-left": { rotation: -8 },
    "arm-right": { rotation: 24 },
    "forearm-right": { rotation: 18 },
    "hand-right": { rotation: 8 },
    "tail-base": { rotation: 42 },
    "tail-mid": { rotation: 28 },
    "tail-tip": { rotation: -20 },
    "wing-left": { rotation: -19, scaleY: 0.96 },
    "wing-right": { rotation: 19, scaleY: 0.96 },
    "hair-back": { rotation: 2 },
    "hair-side-left": { rotation: -12 },
    "hair-side-right": { rotation: 12 },
    "hair-bang-left": { rotation: -12 },
    "hair-bang-right": { rotation: 12 },
    "ear-left": { rotation: -24 },
    "ear-right": { rotation: 24 },
    "skirt-left": { rotation: -7 },
    "skirt-right": { rotation: 7 },
    companion: { x: 91, y: -78, rotation: 5 },
    "leg-left": { rotation: -5 },
    "leg-right": { rotation: 5 }
  },
  squish: {
    spine: { scaleX: 1.12, scaleY: 0.82, y: 3 },
    pelvis: { scaleX: 1.04, scaleY: 0.96, y: 2 },
    head: { rotation: 2, y: 3 },
    "wing-left": { rotation: -8, scaleY: 0.9 },
    "wing-right": { rotation: 8, scaleY: 0.9 },
    "tail-base": { rotation: 34 },
    "tail-mid": { rotation: 22 },
    "tail-tip": { rotation: -16 }
  },
  win: {
    head: { rotation: 8, y: -8 },
    "arm-left": { rotation: -65 },
    "forearm-left": { rotation: -42 },
    "hand-left": { rotation: -18 },
    "arm-right": { rotation: 65 },
    "forearm-right": { rotation: 42 },
    "hand-right": { rotation: 18 },
    "tail-base": { rotation: 55 },
    "tail-mid": { rotation: 35 },
    "tail-tip": { rotation: -28 },
    "wing-left": { rotation: -34, scaleY: 1.08 },
    "wing-right": { rotation: 34, scaleY: 1.08 },
    "hair-back": { rotation: -3 },
    "hair-side-left": { rotation: -17 },
    "hair-side-right": { rotation: 17 },
    "hair-bang-left": { rotation: -14 },
    "hair-bang-right": { rotation: 14 },
    "ear-left": { rotation: -28 },
    "ear-right": { rotation: 28 },
    "skirt-left": { rotation: -11 },
    "skirt-right": { rotation: 11 },
    companion: { x: 86, y: -92, rotation: -8 }
  }
};

export function sampleIdlePose(timeMs) {
  if (!Number.isFinite(timeMs)) throw new TypeError("Idle animation time must be finite.");
  const t = timeMs / 1000;
  const wave = (period, phase = 0) => Math.sin((t / period) * Math.PI * 2 + phase);
  return {
    spine: { y: wave(3.8) * 0.8, scaleY: 1 + wave(3.8) * 0.003 },
    chest: { rotation: wave(4.2, 0.25) * 0.45 },
    head: { rotation: wave(5.4, 0.6) * 0.55, y: wave(4.8, 0.2) * 0.45 },
    "hair-back": { rotation: wave(3.6, 0.8) * 0.65 },
    "hair-side-left": { rotation: wave(3.1, 0.2) * 1.1 },
    "hair-side-right": { rotation: wave(3.1, 0.2) * -1.1 },
    "hair-bang-left": { rotation: wave(4.1, 0.5) * 0.65 },
    "hair-bang-right": { rotation: wave(4.1, 0.5) * -0.65 },
    "tail-base": { rotation: wave(4.7, 0.1) * 1.5 },
    "tail-mid": { rotation: wave(4.1, 0.65) * 2.2 },
    "tail-tip": { rotation: wave(3.5, 1.1) * 3.2 },
    "wing-left": { rotation: wave(5.2, 0.3) * 0.75 },
    "wing-right": { rotation: wave(5.2, 0.3) * -0.75 },
    companion: { x: wave(3.2, 0.5) * 0.7, y: wave(2.8, 0.1) * 2.1, rotation: wave(3.6, 0.8) * 1.2 }
  };
}

const EASE_OUT = (value) => 1 - Math.pow(1 - value, 3);
const cssNumber = (value) => Number(value.toFixed(12));

function relativeAffineTransform(world, bind) {
  const determinant = bind.a * bind.d - bind.b * bind.c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
    throw new RangeError("Cannot render a bone with a singular bind transform.");
  }
  const inverse = {
    a: bind.d / determinant,
    b: -bind.b / determinant,
    c: -bind.c / determinant,
    d: bind.a / determinant
  };
  const a = world.a * inverse.a + world.c * inverse.b;
  const b = world.b * inverse.a + world.d * inverse.b;
  const c = world.a * inverse.c + world.c * inverse.d;
  const d = world.b * inverse.c + world.d * inverse.d;
  const x = world.x - (a * bind.x + c * bind.y);
  const y = world.y - (b * bind.x + d * bind.y);
  return { a, b, c, d, x, y };
}

function affineCss(transform, geometry = null) {
  // CSS applies transform-origin around the authored pivot. The rig matrix
  // already maps centered canvas coordinates, so compensate its translation
  // to keep the resulting CSS transform exactly equal to that affine map.
  let x = transform.x;
  let y = transform.y;
  if (geometry) {
    const pivotX = geometry.pivotX - geometry.canvasWidth / 2;
    const pivotY = geometry.pivotY - geometry.canvasHeight / 2;
    x += -pivotX + transform.a * pivotX + transform.c * pivotY;
    y += -pivotY + transform.b * pivotX + transform.d * pivotY;
  }
  return `matrix(${cssNumber(transform.a)}, ${cssNumber(transform.b)}, ${cssNumber(transform.c)}, ${cssNumber(transform.d)}, ${cssNumber(x)}, ${cssNumber(y)})`;
}

function validateLayerGeometry(geometry) {
  if (!geometry) return null;
  const { canvasWidth, canvasHeight, pivotX, pivotY } = geometry;
  if (![canvasWidth, canvasHeight, pivotX, pivotY].every(Number.isFinite) ||
      canvasWidth <= 0 || canvasHeight <= 0 ||
      pivotX < 0 || pivotX >= canvasWidth ||
      pivotY < 0 || pivotY >= canvasHeight) {
    throw new TypeError("Layer geometry requires a positive canvas and an in-canvas pivot.");
  }
  return { canvasWidth, canvasHeight, pivotX, pivotY };
}

export class CharacterAnimationController {
  constructor(root) {
    this.root = root;
    this.expressionOverlay = root?.querySelector?.(".portrait-expression") ?? null;
    this.state = "idle";
    this.bones = new Map();
    this.rig = new SkeletonRig();
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    this.motionTimer = null;
    this.idleResumeTimer = null;
    this.idleLoopActive = false;
    this.idleReady = false;
    this.frameId = null;
    this.pose = new Map();
    this.visibilityTarget = typeof document === "undefined" ? null : document;
    this.onVisibilityChange = () => {
      if (this.visibilityTarget?.hidden) this.stopIdleLoop();
      else if (this.idleReady && this.state === "idle") this.startIdleLoop();
    };
    this.visibilityTarget?.addEventListener?.("visibilitychange", this.onVisibilityChange);
  }

  registerBone(name, element, parent = undefined, geometry = null) {
    if (!name || !element || !this.rig.bones.has(name) || this.bones.has(name)) return false;
    const expectedParent = this.rig.bones.get(name).parent;
    if (parent !== undefined && parent !== expectedParent) {
      throw new Error(`Unexpected parent for bone ${name}: expected ${expectedParent}`);
    }
    const bind = this.rig.getWorld(name);
    const computedTransform = typeof getComputedStyle === "function"
      ? getComputedStyle(element).transform
      : "none";
    // CSS only accepts `none` by itself; appending it after a matrix makes
    // the entire transform declaration invalid in real browsers.
    const baseTransform = computedTransform && computedTransform !== "none"
      ? computedTransform
      : "";
    const layerGeometry = validateLayerGeometry(geometry);
    element.style.position = "absolute";
    element.style.margin = "0";
    if (layerGeometry) {
      // Full-canvas transparent layers share one coordinate system. Align
      // their canvas centers, then rotate around each layer's authored pivot.
      element.style.left = "50%";
      element.style.top = "50%";
      element.style.width = "100%";
      element.style.height = "100%";
      element.style.transformOrigin =
        `${layerGeometry.pivotX / layerGeometry.canvasWidth * 100}% ${layerGeometry.pivotY / layerGeometry.canvasHeight * 100}%`;
    } else {
      element.style.left = `calc(50% + ${bind.x}px)`;
      element.style.top = `calc(50% + ${bind.y}px)`;
      element.style.transformOrigin = "50% 50%";
    }
    this.bones.set(name, {
      name, element, bind, baseTransform,
      bindLocal: this.rig.getLocal(name),
      geometry: layerGeometry
    });
    this.renderRig();
    return true;
  }

  unregisterBone(name) {
    const registered = this.bones.get(name);
    if (!registered) return false;
    registered.element.style.transform = "";
    this.bones.delete(name);
    this.renderRig();
    return true;
  }

  renderRig() {
    for (const definition of this.rig.definitions) {
      const bone = this.bones.get(definition.name);
      if (!bone) continue;
      const world = this.rig.getWorld(definition.name);
      const delta = relativeAffineTransform(world, bone.bind);
      bone.element.style.transform =
        `translate(-50%, -50%) ${affineCss(delta, bone.geometry)} ${bone.baseTransform}`;
    }

    // The facial SVG uses the same full-canvas coordinates as the head layer.
    // Apply the head's exact delta so expressions never drift when the head rig moves.
    const head = this.bones.get("head");
    if (this.expressionOverlay && head?.geometry) {
      const world = this.rig.getWorld("head");
      const delta = relativeAffineTransform(world, head.bind);
      const { canvasWidth, canvasHeight, pivotX, pivotY } = head.geometry;
      this.expressionOverlay.style.position = "absolute";
      this.expressionOverlay.style.left = "50%";
      this.expressionOverlay.style.top = "50%";
      this.expressionOverlay.style.width = "100%";
      this.expressionOverlay.style.height = "100%";
      // Keep facial reactions above every independently ordered PNG layer.
      this.expressionOverlay.style.zIndex = "1000";
      this.expressionOverlay.style.pointerEvents = "none";
      this.expressionOverlay.style.transformOrigin =
        `${pivotX / canvasWidth * 100}% ${pivotY / canvasHeight * 100}%`;
      this.expressionOverlay.style.transform =
        `translate(-50%, -50%) ${affineCss(delta, head.geometry)}`;
    } else if (this.expressionOverlay) {
      this.expressionOverlay.style.transform = "";
    }
  }

  stopIdleLoop() {
    this.idleLoopActive = false;
    this.cancelPendingFrame();
  }

  startIdleLoop() {
    this.idleReady = true;
    if (this.reducedMotion || this.state !== "idle" || this.visibilityTarget?.hidden ||
        this.bones.size === 0 || this.idleLoopActive ||
        typeof requestAnimationFrame !== "function") return false;
    clearTimeout(this.idleResumeTimer);
    this.idleResumeTimer = null;
    this.idleLoopActive = true;
    const tick = (now) => {
      if (!this.idleLoopActive || this.state !== "idle" || this.visibilityTarget?.hidden) {
        this.idleLoopActive = false;
        this.frameId = null;
        return;
      }
      const offsets = sampleIdlePose(now);
      this.rig.reset();
      for (const [name, offset] of Object.entries(offsets)) {
        const base = this.rig.bones.get(name)?.local;
        if (!base) continue;
        const transform = {};
        for (const key of ["x", "y", "rotation"]) transform[key] = base[key] + (offset[key] ?? 0);
        for (const key of ["scaleX", "scaleY"]) transform[key] = base[key] * (offset[key] ?? 1);
        this.rig.setLocal(name, transform);
      }
      this.renderRig();
      this.frameId = requestAnimationFrame(tick);
    };
    this.frameId = requestAnimationFrame(tick);
    return true;
  }

  resumeIdleAfter(duration) {
    clearTimeout(this.idleResumeTimer);
    this.idleResumeTimer = setTimeout(() => {
      this.idleResumeTimer = null;
      this.startIdleLoop();
    }, Math.max(0, duration) + 34);
  }

  cancelPendingFrame() {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.frameId = null;
  }

  applyPose(pose = {}) {
    // An explicit pose is authoritative: an older RAF must not overwrite it.
    // Validate the entire pose first so a bad entry cannot leave a partial pose.
    for (const [name, transform] of Object.entries(pose)) {
      if (!this.rig.bones.has(name)) throw new Error(`Unknown bone in pose: ${name}`);
      if (!transform || typeof transform !== "object" || Array.isArray(transform)) {
        throw new TypeError(`Invalid transform for bone ${name}`);
      }
      for (const [key, value] of Object.entries(transform)) {
        if (!["x", "y", "rotation", "scaleX", "scaleY"].includes(key)) {
          throw new TypeError(`Unsupported transform key for bone ${name}: ${key}`);
        }
        if (!Number.isFinite(value)) throw new TypeError(`Invalid ${key} for bone ${name}`);
        if ((key === "scaleX" || key === "scaleY") && value === 0) {
          throw new RangeError(`Bone ${name} cannot have zero ${key}`);
        }
      }
    }
    this.stopIdleLoop();
    this.rig.reset();
    for (const [name, transform] of Object.entries(pose)) this.rig.setLocal(name, transform);
    this.renderRig();
  }

  animateTo(state, duration = 220) {
    if (!Object.hasOwn(POSES, state)) throw new RangeError(`Unknown animation state: ${state}`);
    if (!Number.isFinite(duration) || duration < 0) {
      throw new RangeError("Animation duration must be a finite non-negative number.");
    }
    this.stopIdleLoop();
    const from = new Map();
    const target = POSES[state] ?? {};
    for (const definition of this.rig.definitions) from.set(definition.name, this.rig.getLocal(definition.name));
    const start = performance.now();
    const finish = () => { this.applyPose(target); this.frameId = null; };
    if (this.reducedMotion || duration <= 0) return finish();

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = EASE_OUT(progress);
      this.rig.reset();
      for (const definition of this.rig.definitions) {
        const name = definition.name;
        const initial = from.get(name);
        const final = { ...initial, ...(target[name] ?? {}) };
        const mixed = {};
        for (const key of ["x", "y", "rotation", "scaleX", "scaleY"]) {
          mixed[key] = initial[key] + (final[key] - initial[key]) * eased;
        }
        this.rig.setLocal(name, mixed);
      }
      this.renderRig();
      if (progress < 1) this.frameId = requestAnimationFrame(tick);
      else this.frameId = null;
    };
    this.frameId = requestAnimationFrame(tick);
  }

  play(state = "idle") {
    if (!Object.hasOwn(POSES, state)) throw new RangeError(`Unknown animation state: ${state}`);
    if (!this.root) return;
    this.state = state;
    this.stopIdleLoop();
    clearTimeout(this.idleResumeTimer);
    this.idleResumeTimer = null;
    clearTimeout(this.motionTimer);
    this.root.classList.remove("bounce", "squish", "win", "face-tap", "face-win");
    const returnToIdle = (duration) => {
      this.state = "idle";
      this.animateTo("idle", duration);
      if (!this.reducedMotion) this.resumeIdleAfter(duration);
    };
    if (state === "idle") {
      returnToIdle(this.reducedMotion ? 0 : 180);
      return;
    }
    this.animateTo(state, state === "tap" ? 110 : 220);
    if (state === "tap") {
      this.root.classList.add("bounce", "squish", "face-tap");
      this.motionTimer = setTimeout(() => {
        this.root?.classList.remove("bounce", "squish", "face-tap");
        returnToIdle(this.reducedMotion ? 0 : 180);
      }, 380);
    } else if (state === "squish") {
      this.root.classList.add("squish");
      this.motionTimer = setTimeout(() => {
        this.root?.classList.remove("squish");
        returnToIdle(this.reducedMotion ? 0 : 180);
      }, 200);
    } else if (state === "win") {
      this.root.classList.add("win", "face-win");
      this.motionTimer = setTimeout(() => {
        this.root?.classList.remove("win", "face-win");
        returnToIdle(this.reducedMotion ? 0 : 220);
      }, 760);
    }
  }

  setBoneTransform(name, transform = {}) {
    const registered = this.bones.get(name);
    if (!registered) return false;
    const bindLocal = registered.bindLocal;
    for (const [key, value] of Object.entries(transform)) {
      if (!["x", "y", "rotation", "scaleX", "scaleY"].includes(key)) {
        throw new TypeError(`Unsupported transform key for bone ${name}: ${key}`);
      }
      if (!Number.isFinite(value)) throw new TypeError(`Invalid ${key} for bone ${name}`);
      if ((key === "scaleX" || key === "scaleY") && value === 0) {
        throw new RangeError(`Bone ${name} cannot have zero ${key}`);
      }
    }
    const next = {
      x: bindLocal.x + (transform.x ?? 0),
      y: bindLocal.y + (transform.y ?? 0),
      rotation: bindLocal.rotation + (transform.rotation ?? 0),
      scaleX: bindLocal.scaleX * (transform.scaleX ?? 1),
      scaleY: bindLocal.scaleY * (transform.scaleY ?? 1)
    };
    if (!this.rig.setLocal(name, next)) return false;
    // Manual bone edits supersede any in-flight pose or idle loop.
    this.stopIdleLoop();
    this.renderRig();
    return true;
  }

  reset() {
    clearTimeout(this.motionTimer);
    clearTimeout(this.idleResumeTimer);
    this.idleResumeTimer = null;
    this.stopIdleLoop();
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    this.frameId = null;
    this.state = "idle";
    this.rig.reset();
    this.pose.clear();
    this.root?.classList.remove("bounce", "squish", "win", "face-tap", "face-win");
    for (const bone of this.bones.values()) bone.element.style.transform = "";
    this.renderRig();
  }
}
