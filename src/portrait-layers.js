import { DRAGON_GIRL_SKELETON } from "./rig.js";

// A manifest is only accepted when every skeletal node has its own exported
// transparent image layer. The master portrait is deliberately not a fallback.
export function validatePortraitLayerManifest(manifest) {
  if (!manifest || !Array.isArray(manifest.layers)) {
    return { valid: false, errors: ["Portrait layer manifest must contain a layers array."] };
  }

  const errors = [];
  const expected = new Set(DRAGON_GIRL_SKELETON.map((bone) => bone.name));
  const seen = new Set();
  const zOrders = new Set();
  let canvas = null;

  for (const layer of manifest.layers) {
    if (!layer || typeof layer !== "object") {
      errors.push("Every layer entry must be an object.");
      continue;
    }
    const { bone, src, width, height, zIndex } = layer;
    if (!expected.has(bone)) errors.push(`Unknown bone layer: ${String(bone)}`);
    if (seen.has(bone)) errors.push(`Duplicate layer for bone: ${bone}`);
    seen.add(bone);
    if (typeof src !== "string" || !src.trim() || src === "./assets/银白龙姬与云灵伙伴(2).png") {
      errors.push(`Bone ${String(bone)} must reference its own exported layer image.`);
    }
    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
      errors.push(`Bone ${String(bone)} must declare positive integer canvas dimensions.`);
    } else if (!canvas) {
      canvas = { width, height };
    } else if (canvas.width !== width || canvas.height !== height) {
      errors.push(`Bone ${String(bone)} does not share the master canvas dimensions.`);
    }
    if (!Number.isInteger(zIndex)) errors.push(`Bone ${String(bone)} must declare an integer zIndex.`);
    else if (zOrders.has(zIndex)) errors.push(`Duplicate zIndex: ${zIndex}`);
    else zOrders.add(zIndex);
  }

  for (const name of expected) {
    if (!seen.has(name)) errors.push(`Missing layer for bone: ${name}`);
  }

  return { valid: errors.length === 0, errors, canvas };
}
