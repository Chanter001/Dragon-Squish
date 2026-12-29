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

function rgbaPng({ visible = true, visibleRect = { x: 627, y: 627, width: 1, height: 1 }, partialRect = null } = {}) {
  const stride = WIDTH * 4;
  const raw = Buffer.alloc(HEIGHT * (stride + 1));
  if (visible) {
    for (let y = visibleRect.y; y < visibleRect.y + visibleRect.height; y++) {
      for (let x = visibleRect.x; x < visibleRect.x + visibleRect.width; x++) {
        const inPartial = partialRect && x >= partialRect.x && x < partialRect.x + partialRect.width && y >= partialRect.y && y < partialRect.y + partialRect.height;
        raw[y * (stride + 1) + 1 + x * 4 + 3] = inPartial ? 128 : 255;
      }
    }
  }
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
  for (let index = 0; index < layers.length; index++) {
    const layer = layers[index];
    const png = layer.bone === "root"
      ? rgbaPng({ visible: false })
      : rgbaPng({ visibleRect: { x: 627 + index, y: 627, width: 1, height: 1 } });
    await writeFile(join(assetDir, `${layer.bone}.png`), png);
  }
  return { root, assetDir };
}

test("portrait asset validator accepts drawable RGBA layers and a fully transparent root anchor", async () => {
  const { root } = await createAssetProject();
  try {
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, true, result.errors.join("\n"));
    assert.equal(result.layerCount, DRAGON_GIRL_SKELETON.length);
    assert.deepEqual(result.canvas, { width: WIDTH, height: HEIGHT });
    assert.equal(result.layerQuality.length, DRAGON_GIRL_SKELETON.length);
    assert.equal(result.layerQuality[0].bone, "root");
    assert.equal(result.layerQuality[0].visiblePixels, 0);
    assert.equal(result.layerQuality[0].visibleBounds, null);
    assert.equal(result.layerQuality[0].visibleRatio, 0);
    assert.equal(result.layerQuality[0].boundsAreaRatio, 0);
    assert.deepEqual(result.layerQuality[0].touchesCanvasEdge, {
      left: false, top: false, right: false, bottom: false
    });
    assert.equal(result.warnings.length, DRAGON_GIRL_SKELETON.length - 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("portrait asset validator rejects duplicated alpha silhouettes across bones", async () => {
  const { root, assetDir } = await createAssetProject();
  try {
    const rootPng = await import("node:fs/promises").then(fs => fs.readFile(join(assetDir, "root.png")));
    await writeFile(join(assetDir, "head.png"), rootPng);
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error =>
      error.includes("Bone head has an identical alpha silhouette to bone root")
    ), result.errors.join("\\n"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("portrait asset validator rejects visible pixels in the root anchor", async () => {
  const { root, assetDir } = await createAssetProject();
  try {
    await writeFile(join(assetDir, "root.png"), rgbaPng());
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error =>
      error.includes("Bone root PNG must be fully transparent")
    ), result.errors.join("\\n"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("portrait asset validator rejects a fully transparent drawable layer", async () => {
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


test("portrait asset validator reports the occupied pixel bounds and coverage of a layer", async () => {
  const { root, assetDir } = await createAssetProject();
  try {
    await writeFile(join(assetDir, "head.png"), rgbaPng({
      visibleRect: { x: 10, y: 20, width: 4, height: 3 }
    }));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, true, result.errors.join("\\n"));
    const head = result.layerQuality.find(layer => layer.bone === "head");
    assert.equal(head.visiblePixels, 12);
    assert.equal(head.visibleRatio, 12 / (WIDTH * HEIGHT));
    assert.deepEqual(head.visibleBounds, {
      minX: 10, minY: 20, maxX: 13, maxY: 22, width: 4, height: 3
    });
    assert.ok(result.warnings.some(warning => warning.includes("head") && warning.includes("12 visible pixel")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("portrait asset validator warns when visible pixels touch the canvas edge", async () => {
  const { root, assetDir } = await createAssetProject();
  try {
    await writeFile(join(assetDir, "wing-left.png"), rgbaPng({
      visibleRect: { x: 0, y: 20, width: 8, height: 6 }
    }));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, true, result.errors.join("\\n"));
    const wing = result.layerQuality.find(layer => layer.bone === "wing-left");
    assert.deepEqual(wing.touchesCanvasEdge, {
      left: true, top: false, right: false, bottom: false
    });
    assert.equal(wing.boundsAreaRatio, 48 / (WIDTH * HEIGHT));
    assert.ok(result.warnings.some(warning =>
      warning.includes("wing-left") && warning.includes("touching the canvas edge (left)")
    ));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});


test("portrait asset validator reports opaque and anti-aliased alpha pixel counts", async () => {
  const { root, assetDir } = await createAssetProject();
  try {
    await writeFile(join(assetDir, "head.png"), rgbaPng({
      visibleRect: { x: 10, y: 20, width: 4, height: 3 },
      partialRect: { x: 10, y: 20, width: 2, height: 3 }
    }));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, true, result.errors.join("\\n"));
    const head = result.layerQuality.find(layer => layer.bone === "head");
    assert.equal(head.visiblePixels, 12);
    assert.equal(head.opaquePixels, 6);
    assert.equal(head.partialAlphaPixels, 6);
    assert.equal(head.opaquePixels + head.partialAlphaPixels, head.visiblePixels);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
