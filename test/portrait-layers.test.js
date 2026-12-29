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

test("portrait layer manifest rejects two bones sharing the same valid source", () => {
  const manifest = completeManifest();
  manifest.layers[1].src = manifest.layers[0].src;
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.startsWith("Duplicate layer source")));
});

test("portrait layer manifest rejects a source basename that does not match its bone", () => {
  const manifest = completeManifest();
  manifest.layers[0].src = "./assets/portrait-layers/not-the-bone.png";
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("basename must exactly match")));
});

test("portrait layer manifest basename match is case-sensitive", () => {
  const manifest = completeManifest();
  const bone = manifest.layers[0].bone;
  manifest.layers[0].src = `./assets/portrait-layers/${bone.toUpperCase()}.png`;
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("case-sensitive")));
});
