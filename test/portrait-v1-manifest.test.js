import test from "node:test";
import assert from "node:assert/strict";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitLayerManifest } from "../src/portrait-layers.js";
import { validatePortraitAssets } from "../scripts/validate-portrait-assets.js";
import { readFile } from "node:fs/promises";
const manifest = JSON.parse(await readFile(new URL("../assets/portrait-layers.json", import.meta.url), "utf8"));

test("v1 production portrait contains all 35 runtime bones and declared placeholders", async () => {
  const structural = validatePortraitLayerManifest(manifest);
  assert.equal(structural.valid, true, structural.errors.join("\n"));
  assert.equal(manifest.layers.length, 35);
  assert.deepEqual(
    manifest.layers.map(layer => layer.bone).sort(),
    DRAGON_GIRL_SKELETON.map(bone => bone.name).sort()
  );
  assert.deepEqual(
    manifest.layers.filter(layer => layer.placeholder).map(layer => layer.bone).sort(),
    ["ear-left", "root"]
  );
  const assets = await validatePortraitAssets();
  assert.equal(assets.valid, true, assets.errors.join("\n"));
  assert.equal(assets.layerCount, 35);
});
