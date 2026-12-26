import { SkeletonRig } from "./rig.js";

const POSES = {
  idle: {},
  tap: {
    spine: { scaleX: 1.06, scaleY: 0.94, y: 2 },
    pelvis: { scaleX: 1.035, scaleY: 0.97, y: 1 },
    head: { rotation: -7, y: -3 },
    chest: { rotation: -4 },
    "arm-left": { rotation: -24 },
    "arm-right": { rotation: 24 },
    "tail-base": { rotation: 42 },
    "tail-mid": { rotation: 28 },
    "tail-tip": { rotation: -20 },
    "wing-left": { rotation: -19, scaleY: 0.96 },
    "wing-right": { rotation: 19, scaleY: 0.96 },
    "hair-side-left": { rotation: -12 },
    "hair-side-right": { rotation: 12 },
    "skirt-left": { rotation: -7 },
    "skirt-right": { rotation: 7 },
    companion: { x: 91, y: -78, rotation: 5 },
    "leg-left": { rotation: -5 },
    "leg-right": { rotation: 5 }
  },
  win: {
    head: { rotation: 8, y: -8 },
    "arm-left": { rotation: -65 },
    "arm-right": { rotation: 65 },
    "tail-base": { rotation: 55 },
    "tail-mid": { rotation: 35 },
    "tail-tip": { rotation: -28 },
    "wing-left": { rotation: -34, scaleY: 1.08 },
    "wing-right": { rotation: 34, scaleY: 1.08 },
    "hair-side-left": { rotation: -17 },
    "hair-side-right": { rotation: 17 },
    "skirt-left": { rotation: -11 },
    "skirt-right": { rotation: 11 },
    companion: { x: 86, y: -92, rotation: -8 }
  }
};

const EASE_OUT = (value) => 1 - Math.pow(1 - value, 3);

export class CharacterAnimationController {
  constructor(root) {
    this.root = root;
    this.state = "idle";
    this.bones = new Map();
    this.rig = new SkeletonRig();
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    this.motionTimer = null;
    this.frameId = null;
    this.pose = new Map();
  }

  registerBone(name, element, parent = null) {
    if (!name || !element || !this.rig.bones.has(name)) return false;
    const expectedParent = this.rig.bones.get(name).parent;
    if (parent !== null && parent !== expectedParent) {
      throw new Error(`Unexpected parent for bone ${name}: expected ${expectedParent}`);
    }
    const bind = this.rig.getWorld(name);
    // Keep any authored CSS rotation/flip (for example mirrored ears) as
    // the art-layer basis; skeletal motion is applied on top of it.
    const baseTransform = typeof getComputedStyle === "function"
      ? getComputedStyle(element).transform
      : "none";
    element.style.position = "absolute";
    element.style.left = `calc(50% + ${bind.x}px)`;
    element.style.top = `calc(50% + ${bind.y}px)`;
    // Bone coordinates describe each layer pivot, not its top-left corner.
    // Clear prototype margins and center the layer on that pivot explicitly.
    element.style.margin = "0";
    this.bones.set(name, { name, element, bind, baseTransform, bindLocal: this.rig.getLocal(name) });
    this.renderRig();
    return true;
  }

  renderRig() {
    // The rig remains useful before all art layers are supplied. Registered
    // DOM layers are updated in skeleton order so parent transforms are stable.
    for (const definition of this.rig.definitions) {
      const bone = this.bones.get(definition.name);
      if (!bone) continue;
      const world = this.rig.getWorld(definition.name);
      // Each art layer is positioned at its authored bind pose in the DOM.
      // Apply only the delta from that pose to avoid jumping on registration.
      const dx = world.x - bone.bind.x;
      const dy = world.y - bone.bind.y;
      const rotation = world.rotation - bone.bind.rotation;
      const scaleX = world.scaleX / bone.bind.scaleX;
      const scaleY = world.scaleY / bone.bind.scaleY;
      bone.element.style.transformOrigin = "50% 50%";
      bone.element.style.transform =
        `translate(-50%, -50%) translate(${dx}px, ${dy}px) rotate(${rotation}deg) scale(${scaleX}, ${scaleY}) ${bone.baseTransform}`;
    }
  }

  applyPose(pose = {}) {
    this.rig.reset();
    for (const [name, transform] of Object.entries(pose)) {
      this.rig.setLocal(name, transform);
    }
    this.renderRig();
  }

  animateTo(state, duration = 220) {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId);
    const from = new Map();
    const target = POSES[state] ?? {};
    for (const definition of this.rig.definitions) {
      from.set(definition.name, this.rig.getLocal(definition.name));
    }
    const start = performance.now();
    const finish = () => {
      this.applyPose(target);
      this.frameId = null;
    };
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
    if (!this.root) return;
    this.state = state;
    clearTimeout(this.motionTimer);
    this.root.classList.remove("bounce", "squish", "win", "face-tap", "face-win");
    this.animateTo(state, state === "tap" ? 110 : 220);

    if (state === "tap") {
      this.root.classList.add("bounce", "squish", "face-tap");
      this.motionTimer = setTimeout(() => {
        this.root?.classList.remove("bounce", "squish", "face-tap");
        this.state = "idle";
        this.animateTo("idle", this.reducedMotion ? 0 : 180);
      }, 380);
    } else if (state === "squish") {
      this.root.classList.add("squish");
      this.motionTimer = setTimeout(() => this.root?.classList.remove("squish"), 200);
    } else if (state === "win") {
      this.root.classList.add("win", "face-win");
      this.motionTimer = setTimeout(() => {
        this.root?.classList.remove("win", "face-win");
        this.state = "idle";
        this.animateTo("idle", this.reducedMotion ? 0 : 220);
      }, 760);
    } else if (state === "idle") {
      this.root.classList.remove("bounce", "squish", "win");
    }
  }

  setBoneTransform(name, transform = {}) {
    const registered = this.bones.get(name);
    if (!registered) return false;
    const bindLocal = registered.bindLocal;
    const next = {
      x: bindLocal.x + (transform.x ?? 0),
      y: bindLocal.y + (transform.y ?? 0),
      rotation: bindLocal.rotation + (transform.rotation ?? 0),
      scaleX: bindLocal.scaleX * (transform.scaleX ?? 1),
      scaleY: bindLocal.scaleY * (transform.scaleY ?? 1)
    };
    if (!this.rig.setLocal(name, next)) return false;
    this.renderRig();
    return true;
  }

  reset() {
    clearTimeout(this.motionTimer);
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
