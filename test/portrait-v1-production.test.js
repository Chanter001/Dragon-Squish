import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitLayerManifest } from "../src/portrait-layers.js";
import { loadPortraitLayers } from "../src/portrait-layer-loader.js";
import { validatePortraitAssets } from "../scripts/validate-portrait-assets.js";

const rootUrl = new URL("../", import.meta.url);

async function productionManifest() {
  return JSON.parse(await readFile(new URL("assets/portrait-layers.json", rootUrl), "utf8"));
}

test("v1 production manifest registers all 35 bones with explicit placeholders", async () => {
  const manifest = await productionManifest();
  assert.equal(validatePortraitLayerManifest(manifest).valid, true,
    validatePortraitLayerManifest(manifest).errors.join("\n"));
  assert.equal(manifest.layers.length, 35);
  assert.deepEqual(
    new Set(manifest.layers.map(layer => layer.bone)),
    new Set(DRAGON_GIRL_SKELETON.map(bone => bone.name))
  );
  assert.deepEqual(
    manifest.layers.filter(layer => layer.placeholder).map(layer => layer.bone).sort(),
    ["ear-left", "root"],
    "only root and ear-left are explicit v1 placeholders"
  );
  for (const layer of manifest.layers) {
    assert.equal(layer.width, 1254);
    assert.equal(layer.height, 1254);
    if (layer.pivotStatus !== "reviewed") {
      assert.equal(layer.provisionalPivot, true,
        `${layer.bone} pivot must be marked provisional v1, not art-approved`);
    }
  }
});

test("v1 layer transport decodes to the exact Batch 7 PNG bytes", async () => {
  const manifest = await productionManifest();
  for (const layer of manifest.layers) {
    const encoded = await readFile(new URL(layer.src.replace(/^\.\//, ""), rootUrl), "utf8");
    const png = Buffer.from(encoded.replace(/\s+/g, ""), "base64");
    assert.equal(createHash("sha256").update(png).digest("hex"), layer.sha256, layer.bone);
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], layer.bone);
    assert.equal(png.readUInt32BE(16), 1254, layer.bone);
    assert.equal(png.readUInt32BE(20), 1254, layer.bone);
    if (layer.placeholder) assert.equal(layer.visiblePixels, 0, layer.bone);
    else assert.ok(layer.visiblePixels > 0, layer.bone);
  }
});

test("portrait asset validator accepts v1 placeholders and ordinary layers", async () => {
  const result = await validatePortraitAssets({ root: rootUrl.pathname });
  assert.equal(result.valid, true, result.errors.join("\n"));
  assert.equal(result.layerCount, 35);
  const placeholders = result.layerQuality.filter(layer => layer.placeholder);
  assert.deepEqual(placeholders.map(layer => layer.bone).sort(), ["ear-left", "root"]);
  assert.ok(placeholders.every(layer => layer.visiblePixels === 0));
  assert.ok(result.layerQuality
    .filter(layer => !layer.placeholder)
    .every(layer => layer.visiblePixels > 0 && layer.transparentPixels > 0));
});

test("manifest validator rejects placeholder declarations on ordinary bones", async () => {
  const manifest = await productionManifest();
  manifest.layers.find(layer => layer.bone === "head").placeholder = true;
  const result = validatePortraitLayerManifest(manifest);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes("only root and ear-left may")));
});

test("loader keeps the complete master visible while production rig pivots remain provisional", async () => {
  const manifest = await productionManifest();
  const master = { hidden: false };
  const children = [];
  const root = {
    querySelector: selector => selector === ".dragon-portrait" ? master : null,
    append: child => children.push(child),
    classList: { add: () => {}, remove: () => {} }
  };
  let registrations = 0;
  const result = await loadPortraitLayers({
    root,
    controller: {
      rig: { definitions: DRAGON_GIRL_SKELETON },
      registerBone() { registrations += 1; return true; }
    },
    ImageCtor: class FakeImage {},
    fetchImpl: async () => ({ ok: true, json: async () => manifest })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "unreviewed-pivots");
  assert.ok(result.bones.includes("ear-left"));
  assert.equal(registrations, 0, "unreviewed layers must never enter the animation rig");
  assert.equal(children.length, 0);
  assert.equal(master.hidden, false, "complete master artwork remains visible");
});

test("loader keeps the fallback master when a v1 layer transport fails", async () => {
  const manifest = await productionManifest();
  const master = { hidden: false };
  const root = {
    querySelector: () => master,
    append: () => { throw new Error("must not append on failed load"); },
    classList: { add: () => {}, remove: () => {} }
  };
  class FakeImage {
    constructor() { this.style = {}; this.dataset = {}; }
    set src(value) { this._src = value; queueMicrotask(() => this.onload?.()); }
    get src() { return this._src; }
    remove() {}
  }
  const result = await loadPortraitLayers({
    root,
    controller: { rig: { definitions: DRAGON_GIRL_SKELETON }, registerBone: () => true },
    ImageCtor: FakeImage,
    fetchImpl: async (url) => String(url).endsWith("portrait-layers.json")
      ? { ok: true, json: async () => manifest }
      : { ok: false }
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "unreviewed-pivots");
  assert.equal(master.hidden, false);
});
