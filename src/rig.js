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



// Canvas2D affine helpers. Composition follows left * right (right applies first).
export function multiplyAffineMatrices(left, right) {
  if (!left || !right || ![left.a,left.b,left.c,left.d,left.e,left.f,right.a,right.b,right.c,right.d,right.e,right.f].every(Number.isFinite)) {
    throw new TypeError("Affine matrices require six finite components.");
  }
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f
  };
}

export function invertAffineMatrix(matrix) {
  if (!matrix || ![matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f].every(Number.isFinite)) {
    throw new TypeError("Affine matrices require six finite components.");
  }
  const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
    throw new RangeError("Cannot invert a singular affine matrix.");
  }
  const inverseDeterminant = 1 / determinant;
  const a = matrix.d * inverseDeterminant;
  const b = -matrix.b * inverseDeterminant;
  const c = -matrix.c * inverseDeterminant;
  const d = matrix.a * inverseDeterminant;
  return {
    a, b, c, d,
    e: -(a * matrix.e + c * matrix.f),
    f: -(b * matrix.e + d * matrix.f)
  };
}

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
    }
    this.validateAcyclic();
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
    for (const key of TRANSFORM_KEYS) {
      if (transform[key] === undefined) continue;
      if (!Number.isFinite(transform[key])) {
        throw new TypeError(`Invalid ${key} for bone ${name}`);
      }
      bone.local[key] = transform[key];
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
    if (!bone.parent) return { ...local };

    const parent = this.getWorld(bone.parent);
    const angle = parent.rotation * Math.PI / 180;
    const x = local.x * parent.scaleX;
    const y = local.y * parent.scaleY;
    return {
      x: parent.x + x * Math.cos(angle) - y * Math.sin(angle),
      y: parent.y + x * Math.sin(angle) + y * Math.cos(angle),
      rotation: parent.rotation + local.rotation,
      scaleX: parent.scaleX * local.scaleX,
      scaleY: parent.scaleY * local.scaleY
    };
  }

  // Exact affine composition preserves shear created by rotated non-uniform scales.
  // Matrix fields follow the Canvas2D convention: x'=a*x+c*y+e, y'=b*x+d*y+f.
  getWorldMatrix(name) {
    const bone = this.bones.get(name);
    if (!bone) return null;
    const local = bone.local;
    const angle = local.rotation * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const own = {
      a: cos * local.scaleX,
      b: sin * local.scaleX,
      c: -sin * local.scaleY,
      d: cos * local.scaleY,
      e: local.x,
      f: local.y
    };
    if (!bone.parent) return own;
    const parent = this.getWorldMatrix(bone.parent);
    return {
      a: parent.a * own.a + parent.c * own.b,
      b: parent.b * own.a + parent.d * own.b,
      c: parent.a * own.c + parent.c * own.d,
      d: parent.b * own.c + parent.d * own.d,
      e: parent.a * own.e + parent.c * own.f + parent.e,
      f: parent.b * own.e + parent.d * own.f + parent.f
    };
  }

  getRelativeWorldMatrix(name, bindMatrix) {
    const current = this.getWorldMatrix(name);
    if (!current) return null;
    return multiplyAffineMatrices(current, invertAffineMatrix(bindMatrix));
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
