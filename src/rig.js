export const DRAGON_GIRL_SKELETON = [
  { name: "root", parent: null, x: 0, y: 0 },
  { name: "pelvis", parent: "root", x: 0, y: 0 },
  { name: "spine", parent: "pelvis", x: 0, y: -34 },
  { name: "chest", parent: "spine", x: 0, y: -22 },
  { name: "neck", parent: "chest", x: 0, y: -23 },
  { name: "head", parent: "neck", x: 0, y: -20 },
  { name: "ear-left", parent: "head", x: -46, y: 12, rotation: -20 },
  { name: "ear-right", parent: "head", x: 46, y: 12, rotation: 20 },
  { name: "horn-left", parent: "head", x: -27, y: -48, rotation: -16 },
  { name: "horn-right", parent: "head", x: 27, y: -48, rotation: 16 },
  { name: "hair-back", parent: "head", x: 0, y: 18 },
  { name: "hair-side-left", parent: "head", x: -48, y: 20, rotation: -8 },
  { name: "hair-side-right", parent: "head", x: 48, y: 20, rotation: 8 },
  { name: "hair-bang-left", parent: "head", x: -15, y: -25, rotation: -8 },
  { name: "hair-bang-right", parent: "head", x: 15, y: -25, rotation: 8 },
  { name: "arm-left", parent: "chest", x: -28, y: -10, rotation: -12 },
  { name: "forearm-left", parent: "arm-left", x: 0, y: 34, rotation: -8 },
  { name: "hand-left", parent: "forearm-left", x: 0, y: 30 },
  { name: "arm-right", parent: "chest", x: 28, y: -10, rotation: 12 },
  { name: "forearm-right", parent: "arm-right", x: 0, y: 34, rotation: 8 },
  { name: "hand-right", parent: "forearm-right", x: 0, y: 30 },
  { name: "leg-left", parent: "pelvis", x: -15, y: 8, rotation: -2 },
  { name: "shin-left", parent: "leg-left", x: 0, y: 48 },
  { name: "foot-left", parent: "shin-left", x: 0, y: 44 },
  { name: "leg-right", parent: "pelvis", x: 15, y: 8, rotation: 2 },
  { name: "shin-right", parent: "leg-right", x: 0, y: 48 },
  { name: "foot-right", parent: "shin-right", x: 0, y: 44 },
  { name: "tail-base", parent: "pelvis", x: 0, y: 8, rotation: 28 },
  { name: "tail-mid", parent: "tail-base", x: 0, y: 42, rotation: 18 },
  { name: "tail-tip", parent: "tail-mid", x: 0, y: 38, rotation: -12 },
  { name: "wing-left", parent: "chest", x: -52, y: 4, rotation: -12 },
  { name: "wing-right", parent: "chest", x: 52, y: 4, rotation: 12 },
  { name: "skirt-left", parent: "pelvis", x: -18, y: 18, rotation: -4 },
  { name: "skirt-right", parent: "pelvis", x: 18, y: 18, rotation: 4 },
  { name: "companion", parent: "root", x: 86, y: -72, rotation: 0 }
];

const identity = () => ({ x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 });
const TRANSFORM_KEYS = ["x", "y", "rotation", "scaleX", "scaleY"];

export class SkeletonRig {
  constructor(definitions = DRAGON_GIRL_SKELETON) {
    this.definitions = definitions.map((item) => ({ ...item }));
    this.bones = new Map();

    for (const item of this.definitions) {
      if (!item.name || this.bones.has(item.name)) {
        throw new Error(`Duplicate or empty bone: ${item.name}`);
      }
      const local = { ...identity() };
      for (const key of TRANSFORM_KEYS) {
        if (item[key] !== undefined) local[key] = item[key];
      }
      this.bones.set(item.name, {
        name: item.name,
        parent: item.parent ?? null,
        local
      });
    }

    for (const bone of this.bones.values()) {
      if (bone.parent && !this.bones.has(bone.parent)) {
        throw new Error(`Missing parent bone: ${bone.parent}`);
      }
      for (const key of TRANSFORM_KEYS) {
        if (!Number.isFinite(bone.local[key])) {
          throw new TypeError(`Invalid ${key} for bone ${bone.name}`);
        }
        if ((key === "scaleX" || key === "scaleY") && bone.local[key] === 0) {
          throw new RangeError(`Bone ${bone.name} cannot have zero ${key}`);
        }
      }
    }
    this.validateAcyclic();

    const roots = [...this.bones.values()].filter(bone => bone.parent === null);
    if (roots.length !== 1) {
      throw new Error(`Skeleton must have exactly one root bone; found ${roots.length}`);
    }
  }

  validateAcyclic() {
    const visited = new Set();
    const visiting = new Set();
    const visit = (name) => {
      if (visiting.has(name)) throw new Error(`Skeleton cycle at bone: ${name}`);
      if (visited.has(name)) return;
      visiting.add(name);
      const parent = this.bones.get(name).parent;
      if (parent) visit(parent);
      visiting.delete(name);
      visited.add(name);
    };
    for (const name of this.bones.keys()) visit(name);
    return true;
  }

  setLocal(name, transform = {}) {
    const bone = this.bones.get(name);
    if (!bone) return false;
    // Validate the complete patch before mutating anything.
    for (const key of Object.keys(transform)) {
      if (!TRANSFORM_KEYS.includes(key)) {
        throw new TypeError(`Unsupported transform key for bone ${name}: ${key}`);
      }
    }
    for (const key of TRANSFORM_KEYS) {
      if (transform[key] === undefined) continue;
      if (!Number.isFinite(transform[key])) {
        throw new TypeError(`Invalid ${key} for bone ${name}`);
      }
      if ((key === "scaleX" || key === "scaleY") && transform[key] === 0) {
        throw new RangeError(`Bone ${name} cannot have zero ${key}`);
      }
    }
    for (const key of TRANSFORM_KEYS) {
      if (transform[key] !== undefined) bone.local[key] = transform[key];
    }
    return true;
  }

  getLocal(name) {
    const bone = this.bones.get(name);
    return bone ? { ...bone.local } : null;
  }

  getWorld(name) {
    const bone = this.bones.get(name);
    if (!bone) return null;
    const local = bone.local;
    const angle = local.rotation * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const localMatrix = {
      a: cos * local.scaleX,
      b: sin * local.scaleX,
      c: -sin * local.scaleY,
      d: cos * local.scaleY,
      x: local.x,
      y: local.y
    };
    if (!bone.parent) {
      return {
        ...local,
        ...localMatrix
      };
    }

    const parent = this.getWorld(bone.parent);
    const a = parent.a * localMatrix.a + parent.c * localMatrix.b;
    const b = parent.b * localMatrix.a + parent.d * localMatrix.b;
    const c = parent.a * localMatrix.c + parent.c * localMatrix.d;
    const d = parent.b * localMatrix.c + parent.d * localMatrix.d;
    const x = parent.a * localMatrix.x + parent.c * localMatrix.y + parent.x;
    const y = parent.b * localMatrix.x + parent.d * localMatrix.y + parent.y;
    // Keep the legacy decomposed fields for callers that only need an
    // approximate orientation/scale. Rendering uses the exact affine matrix.
    return {
      x,
      y,
      rotation: Math.atan2(b, a) * 180 / Math.PI,
      scaleX: Math.hypot(a, b),
      scaleY: Math.hypot(c, d) * (a * d - b * c < 0 ? -1 : 1),
      a, b, c, d
    };
  }

  reset() {
    for (const item of this.definitions) {
      const bone = this.bones.get(item.name);
      bone.local = { ...identity() };
      for (const key of TRANSFORM_KEYS) {
        if (item[key] !== undefined) bone.local[key] = item[key];
      }
    }
  }
}
