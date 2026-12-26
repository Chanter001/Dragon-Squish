import test from "node:test";
import assert from "node:assert/strict";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitLayerManifest } from "../src/portrait-layers.js";

function completeManifest() {
  return {
    layers: DRAGON_GIRL_SKELETON.map((bone, index) => ({
      bone: bone.name,
      src: `./assets/portrait-layers/${bone.name}.png`,
      width: 1254,
      height: 1254,
      zIndex: index
    }))
  };
}

test("portrait layer manifest requires every unique bone and shared canvas", () => {
  const result = validatePortraitLayerManifest(completeManifest());
  assert.equal(result.valid, true);
  assert.deepEqual(result.canvas, { width: 1254, height: 1254 });
});

test("portrait layer manifest rejects missing and duplicate bones", () => {
  const manifest = completeManifest();
  manifest.layers.pop();
  manifest.layers.push({ ...manifest.layers[0] });
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.startsWith("Duplicate layer")));
  assert.ok(result.errors.some(error => error.startsWith("Missing layer")));
});

test("portrait layer manifest rejects master-image reuse and mismatched dimensions", () => {
  const manifest = completeManifest();
  manifest.layers[0].src = "./assets/银白龙姬与云灵伙伴(2).png";
  manifest.layers[1].width = 640;
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("own exported layer image")));
  assert.ok(result.errors.some(error => error.includes("master canvas dimensions")));
});

test("portrait layer manifest rejects duplicate draw order and unknown bones", () => {
  const manifest = completeManifest();
  manifest.layers[0].zIndex = manifest.layers[1].zIndex;
  manifest.layers[0].bone = "made-up-bone";
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.startsWith("Unknown bone")));
  assert.ok(result.errors.some(error => error.startsWith("Duplicate zIndex")));
});
