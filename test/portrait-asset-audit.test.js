import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitAssets } from "../scripts/validate-portrait-assets.js";

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const payload = Buffer.concat([typeBytes, data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(payload), 0);
  return Buffer.concat([length, payload, checksum]);
}

// Keep the audit fixture structurally valid under the production PNG inspector:
// signature, legal IHDR, an IDAT chunk, and a terminal IEND with correct CRCs.
function png(width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    signature,
    chunk("IHDR", header),
    chunk("IDAT", Buffer.from([0])),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function manifest() {
  return { layers: DRAGON_GIRL_SKELETON.map((bone, index) => ({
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
