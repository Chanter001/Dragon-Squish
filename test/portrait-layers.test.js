import test from "node:test";
import assert from "node:assert/strict";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitLayerManifest } from "../src/portrait-layers.js";

function completeManifest() {
  return {
    width: 1254,
    height: 1254,
    layers: DRAGON_GIRL_SKELETON.map((bone, index) => ({
      bone: bone.name,
      src: `./assets/portrait-layers/${bone.name}.png`,
      width: 1254,
      height: 1254,
      zIndex: index,
      pivotX: 627,
      pivotY: 627
    }))
  };
}

test("portrait layer manifest requires every unique bone, shared canvas and pivots", () => {
  const result = validatePortraitLayerManifest(completeManifest());
  assert.equal(result.valid, true);
  assert.deepEqual(result.canvas, { width: 1254, height: 1254 });
});

test("portrait layer manifest requires the approved top-level canvas dimensions", () => {
  const missing = completeManifest();
  delete missing.width;
  const wrong = completeManifest();
  wrong.width = 1024;
  wrong.height = 1024;
  for (const manifest of [missing, wrong]) {
    const result = validatePortraitLayerManifest(manifest);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("must declare the approved 1254x1254 canvas dimensions")));
  }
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
  assert.ok(result.errors.some(error => error.includes("local PNG inside assets/portrait-layers")));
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

test("portrait layer manifest rejects missing, non-integer and out-of-canvas pivots", () => {
  const manifest = completeManifest();
  delete manifest.layers[0].pivotX;
  manifest.layers[1].pivotY = 12.5;
  manifest.layers[2].pivotX = 1254;
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.filter(error => error.includes("pivot")).length >= 3);
});


test("portrait layer manifest rejects remote, traversal and non-PNG sources", () => {
  const manifest = completeManifest();
  manifest.layers[0].src = "https://example.com/portrait.png";
  manifest.layers[1].src = "./assets/portrait-layers/../../outside.png";
  manifest.layers[2].src = "./assets/portrait-layers/head.svg";
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.equal(result.errors.filter(error => error.includes("local PNG inside assets/portrait-layers")).length, 3);
});

test("portrait layer manifest rejects a uniformly scaled canvas that differs from the approved master", () => {
  const manifest = completeManifest();
  for (const layer of manifest.layers) {
    layer.width = 1024;
    layer.height = 1024;
    layer.pivotX = 512;
    layer.pivotY = 512;
  }
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("approved master canvas dimensions (1254x1254)")));
});


test("portrait layer manifest rejects reused image files and bone/file mismatches", () => {
  const manifest = completeManifest();
  manifest.layers[1].src = manifest.layers[0].src;
  const tailTip = manifest.layers.find(layer => layer.bone === "tail-tip");
  tailTip.src = "./assets/portrait-layers/not-the-tail.png";
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.startsWith("Duplicate image source")));
  assert.ok(result.errors.some(error => error.includes("must use its own dedicated tail-tip.png")));
});


test("portrait layer draw order is a complete bounded range below the facial overlay", () => {
  const negative = completeManifest();
  negative.layers[0].zIndex = -1;
  const tooHigh = completeManifest();
  tooHigh.layers[0].zIndex = 1000;
  const gap = completeManifest();
  gap.layers[0].zIndex = 34;
  gap.layers[1].zIndex = 34;
  for (const manifest of [negative, tooHigh, gap]) {
    const result = validatePortraitLayerManifest(manifest);
    assert.equal(result.valid, false);
  }
  assert.ok(validatePortraitLayerManifest(negative).errors.some(error => error.includes("zIndex must be between 0 and 34")));
  assert.ok(validatePortraitLayerManifest(tooHigh).errors.some(error => error.includes("facial overlay reserves zIndex 1000")));
});
