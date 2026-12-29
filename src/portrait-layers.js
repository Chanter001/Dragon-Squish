import { DRAGON_GIRL_SKELETON } from "./rig.js";

// A manifest is accepted only when every skeletal node has its own image,
// shared full-canvas coordinates, explicit draw order, and a valid pivot.
export function validatePortraitLayerManifest(manifest) {
  if (!manifest || !Array.isArray(manifest.layers)) {
    return { valid: false, errors: ["Portrait layer manifest must contain a layers array."] };
  }

  const errors = [];
  const MASTER_CANVAS = { width: 1254, height: 1254 };
  const expected = new Set(DRAGON_GIRL_SKELETON.map((bone) => bone.name));
  const seen = new Set();
  const zOrders = new Set();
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
      /^\.\/assets\/portrait-layers\/[a-z0-9-]+\.png$/i.test(src);
    if (!safeLayerPath) {
      errors.push(`Bone ${String(bone)} must reference a local PNG inside assets/portrait-layers/.`);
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
    if (!Number.isInteger(zIndex)) errors.push(`Bone ${String(bone)} must declare an integer zIndex.`);
    else if (zOrders.has(zIndex)) errors.push(`Duplicate zIndex: ${zIndex}`);
    else zOrders.add(zIndex);

    if (layer.pivotReviewed !== undefined && typeof layer.pivotReviewed !== "boolean") {
      errors.push(`Bone ${String(bone)} pivotReviewed must be a boolean when present.`);
    }
    if (layer.available !== undefined && typeof layer.available !== "boolean") {
      errors.push(`Bone ${String(bone)} available must be a boolean when present.`);
    }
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

  // Status is an editor claim, not art-quality approval. Reject unknown
  // statuses and claims the layer flags do not support; legacy manifests
  // without a status remain structurally readable.
  const knownStatuses = new Set([
    "incomplete-draft",
    "all-images-present-pivots-unverified",
    "all-images-present-pivots-reviewed"
  ]);
  if (manifest.status !== undefined && !knownStatuses.has(manifest.status)) {
    errors.push(`Unknown portrait manifest status: ${String(manifest.status)}`);
  }
  if (typeof manifest.status === "string" && manifest.status.startsWith("all-images-present")) {
    if (manifest.layers.some((layer) => layer?.available !== true)) {
      errors.push("Manifest claims all images are present but a layer is not explicitly marked available.");
    }
  }
  if (manifest.status === "all-images-present-pivots-reviewed" &&
      manifest.layers.some((layer) => layer?.pivotReviewed !== true)) {
    errors.push("Manifest claims all pivots are reviewed but a layer is not pivotReviewed.");
  }

  return { valid: errors.length === 0, errors, canvas };
}
