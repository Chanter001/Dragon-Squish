import { DRAGON_GIRL_SKELETON } from "./rig.js";

// A manifest is accepted only when every skeletal node has its own image,
// shared full-canvas coordinates, explicit draw order, and a valid pivot.
export function validatePortraitLayerManifest(manifest) {
  if (!manifest || !Array.isArray(manifest.layers)) {
    return { valid: false, errors: ["Portrait layer manifest must contain a layers array."] };
  }

  const errors = [];
  const MASTER_CANVAS = { width: 1254, height: 1254 };
  if (manifest.width !== MASTER_CANVAS.width || manifest.height !== MASTER_CANVAS.height) {
    errors.push(`Portrait manifest must declare the approved ${MASTER_CANVAS.width}x${MASTER_CANVAS.height} canvas dimensions.`);
  }
  const expected = new Set(DRAGON_GIRL_SKELETON.map((bone) => bone.name));
  const seen = new Set();
  const zOrders = new Set();
  const sources = new Set();
  let canvas = null;

  for (const layer of manifest.layers) {
    if (!layer || typeof layer !== "object") {
      errors.push("Every layer entry must be an object.");
      continue;
    }
    const { bone, src, width, height, zIndex, pivotX, pivotY } = layer;
    if (!expected.has(bone)) errors.push(`Unknown bone layer: ${String(bone)}`);
    if (seen.has(bone)) errors.push(`Duplicate layer for bone: ${bone}`);
    seen.add(bone);
    const safeLayerPath = typeof src === "string" &&
      /^\.\/assets\/portrait-layers\/[a-z0-9-]+\.png(?:\.b64)?$/i.test(src);
    if (!safeLayerPath) {
      errors.push(`Bone ${String(bone)} must reference a local PNG inside assets/portrait-layers/.`);
    } else {
      if (sources.has(src)) errors.push(`Duplicate image source: ${src}`);
      sources.add(src);
      if (typeof bone === "string" &&
          src !== `./assets/portrait-layers/${bone}.png` &&
          src !== `./assets/portrait-layers/${bone}.png.b64`) {
        errors.push(`Bone ${bone} must use its own dedicated ${bone}.png layer file (or its .png.b64 transport form).`);
      }
    }
    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
      errors.push(`Bone ${String(bone)} must declare positive integer canvas dimensions.`);
    } else if (width !== MASTER_CANVAS.width || height !== MASTER_CANVAS.height) {
      errors.push(`Bone ${String(bone)} must match the approved master canvas dimensions (${MASTER_CANVAS.width}x${MASTER_CANVAS.height}).`);
      if (!canvas) canvas = { width, height };
    } else if (!canvas) {
      canvas = { width, height };
    } else if (canvas.width !== width || canvas.height !== height) {
      errors.push(`Bone ${String(bone)} does not share the master canvas dimensions.`);
    }
    // Only the two explicit v1 placeholders may be declared transparent:
    // the root technical anchor and the not-yet-drawn ear-left.
    if (layer.placeholder !== undefined && typeof layer.placeholder !== "boolean") {
      errors.push(`Bone ${String(bone)} placeholder flag must be a boolean.`);
    } else if (layer.placeholder === true && bone !== "root" && bone !== "ear-left") {
      errors.push(`Bone ${String(bone)} may not declare a v1 placeholder; only root and ear-left may.`);
    }
    if (!Number.isInteger(zIndex)) errors.push(`Bone ${String(bone)} must declare an integer zIndex.`);
    else if (zOrders.has(zIndex)) errors.push(`Duplicate zIndex: ${zIndex}`);
    else zOrders.add(zIndex);

    if (!Number.isInteger(pivotX) || !Number.isInteger(pivotY)) {
      errors.push(`Bone ${String(bone)} must declare integer pivotX and pivotY coordinates.`);
    } else if (Number.isInteger(width) && Number.isInteger(height) &&
      (pivotX < 0 || pivotX >= width || pivotY < 0 || pivotY >= height)) {
      errors.push(`Bone ${String(bone)} pivot must be inside its full canvas.`);
    }
  }

  for (const name of expected) {
    if (!seen.has(name)) errors.push(`Missing layer for bone: ${name}`);
  }

  return { valid: errors.length === 0, errors, canvas };
}
