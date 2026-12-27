import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitAssets } from "../scripts/validate-portrait-assets.js";

const WIDTH = 1254;
const HEIGHT = 1254;
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function rgbaPng({ visible = true } = {}) {
  const stride = WIDTH * 4;
  const raw = Buffer.alloc(HEIGHT * (stride + 1));
  if (visible) raw[4] = 255; // One visible pixel; all remaining pixels are transparent.
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header[8] = 8;
  header[9] = 6;
  const compressed = deflateSync(raw);
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", compressed),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

async function createAssetProject() {
  const root = await mkdtemp(join(tmpdir(), "dragon-squish-portrait-"));
  const assetDir = join(root, "assets", "portrait-layers");
  await mkdir(assetDir, { recursive: true });
  const layers = DRAGON_GIRL_SKELETON.map((bone, index) => ({
    bone: bone.name,
    src: `./assets/portrait-layers/${bone.name}.png`,
    width: WIDTH,
    height: HEIGHT,
    zIndex: index,
    pivotX: 627,
    pivotY: 627
  }));
  await writeFile(join(root, "assets", "portrait-layers.json"), JSON.stringify({
    width: WIDTH, height: HEIGHT, layers
  }));
  const png = rgbaPng();
  for (const layer of layers) {
    await writeFile(join(assetDir, `${layer.bone}.png`), png);
  }
  return { root, assetDir };
}

test("portrait asset validator accepts complete RGBA layers with visible and transparent pixels", async () => {
  const { root } = await createAssetProject();
  try {
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, true, result.errors.join("\n"));
    assert.equal(result.layerCount, DRAGON_GIRL_SKELETON.length);
    assert.deepEqual(result.canvas, { width: WIDTH, height: HEIGHT });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("portrait asset validator rejects a fully transparent layer", async () => {
  const { root, assetDir } = await createAssetProject();
  try {
    await writeFile(join(assetDir, "head.png"), rgbaPng({ visible: false }));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error =>
      error.includes("Bone head PNG must contain both transparent and visible pixels")
    ), result.errors.join("\n"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
