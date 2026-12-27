import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitAssets } from "../scripts/validate-portrait-assets.js";

function png(width, height) {
  const bytes = Buffer.alloc(26);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);
  bytes.write("IHDR", 12, "ascii");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  bytes[24] = 8;
  bytes[25] = 6;
  return bytes;
}
function manifest() {
  return { width: 1254, height: 1254, layers: DRAGON_GIRL_SKELETON.map((bone, index) => ({
    bone: bone.name, src: `./assets/portrait-layers/${bone.name}.png`,
    width: 1254, height: 1254, zIndex: index, pivotX: 627, pivotY: 627
  })) };
}
async function fixture(run) {
  const root = await mkdtemp(join(tmpdir(), "dragon-portrait-"));
  try {
    await mkdir(join(root, "assets/portrait-layers"), { recursive: true });
    await writeFile(join(root, "assets/portrait-layers.json"), JSON.stringify(manifest()));
    for (const bone of DRAGON_GIRL_SKELETON) {
      await writeFile(join(root, "assets/portrait-layers", bone.name + ".png"), png(1254, 1254));
    }
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("portrait asset audit checks all exported PNGs against the manifest", async () => {
  await fixture(async root => {
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, true, result.errors.join("\n"));
    assert.equal(result.layerCount, DRAGON_GIRL_SKELETON.length);
  });
});

test("portrait asset audit catches missing and wrongly sized images", async () => {
  await fixture(async root => {
    await rm(join(root, "assets/portrait-layers/head.png"));
    await writeFile(join(root, "assets/portrait-layers/horn-left.png"), png(640, 640));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("Missing image for bone head")));
    assert.ok(result.errors.some(error => error.includes("is 640x640")));
  });
});


test("portrait asset audit rejects symlinks that escape the project root", async () => {
  const outside = await mkdtemp(join(tmpdir(), "dragon-outside-"));
  try {
    await fixture(async root => {
      const target = join(outside, "external.png");
      await writeFile(target, png(1254, 1254));
      const linked = join(root, "assets/portrait-layers/external.png");
      await symlink(target, linked);
      const manifestFile = join(root, "assets/portrait-layers.json");
      const data = JSON.parse(await (await import("node:fs/promises")).readFile(manifestFile, "utf8"));
      data.layers[0].src = "./assets/portrait-layers/external.png";
      await writeFile(manifestFile, JSON.stringify(data));
      const result = await validatePortraitAssets({ root });
      assert.equal(result.valid, false);
      assert.ok(result.errors.some(error => error.includes("asset path escapes the project root")));
    });
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});


test("portrait asset audit rejects PNG layers without alpha transparency", async () => {
  await fixture(async root => {
    const file = join(root, "assets/portrait-layers/head.png");
    const opaque = png(1254, 1254);
    opaque[25] = 2;
    await writeFile(file, opaque);
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("must support transparency")));
  });
});


test("portrait asset audit accepts indexed PNGs with a tRNS transparency chunk", async () => {
  await fixture(async root => {
    const file = join(root, "assets/portrait-layers/head.png");
    const indexed = png(1254, 1254);
    indexed[25] = 3;
    const transparencyChunkMarker = Buffer.from([0, 0, 0, 0, 116, 82, 78, 83, 0, 0, 0, 0]);
    await writeFile(file, Buffer.concat([indexed, transparencyChunkMarker]));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, true, result.errors.join("\\n"));
  });
});
