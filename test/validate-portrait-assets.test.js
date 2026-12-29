import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspectPng, validatePortraitAssets } from "../scripts/validate-portrait-assets.js";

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
  const header = Buffer.alloc(4);
  header.writeUInt32BE(data.length, 0);
  const payload = Buffer.concat([typeBytes, data]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(payload), 0);
  return Buffer.concat([header, payload, checksum]);
}

function pngFixture(width = 1254, height = 1254, {
  includeData = true, colorType = 6, bitDepth = 8, palette = null, beforeData = [], afterData = []
} = {}) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  const chunks = [chunk("IHDR", ihdr), ...beforeData];
  if (palette) chunks.push(chunk("PLTE", palette));
  if (includeData) chunks.push(chunk("IDAT", Buffer.from([0])));
  chunks.push(...afterData, chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat([signature, ...chunks]);
}

test("PNG inspector accepts a complete chunk envelope and reads its dimensions", () => {
  assert.deepEqual(inspectPng(pngFixture()), { width: 1254, height: 1254 });
});

test("PNG inspector rejects a signature-only or truncated PNG", () => {
  const valid = pngFixture();
  assert.equal(inspectPng(valid.subarray(0, 24)), null);
  assert.equal(inspectPng(valid.subarray(0, valid.length - 3)), null);
  assert.equal(inspectPng(Buffer.from("not a png")), null);
});

test("PNG inspector requires image data before IEND", () => {
  assert.equal(inspectPng(pngFixture(1254, 1254, { includeData: false })), null);
});

test("PNG inspector rejects zero dimensions, duplicate headers and trailing bytes", () => {
  assert.equal(inspectPng(pngFixture(0, 1254)), null);
  const valid = pngFixture();
  const duplicateHeader = Buffer.concat([
    valid.subarray(0, 8),
    chunk("IHDR", valid.subarray(16, 29)),
    valid.subarray(33, valid.length - 12),
    chunk("IHDR", valid.subarray(16, 29)),
    valid.subarray(valid.length - 12)
  ]);
  assert.equal(inspectPng(duplicateHeader), null);
  assert.equal(inspectPng(Buffer.concat([valid, Buffer.from([0])])), null);
});

test("PNG inspector rejects a corrupted chunk CRC", () => {
  const corrupt = pngFixture();
  corrupt[corrupt.length - 1] ^= 0xff;
  assert.equal(inspectPng(corrupt), null);
});

test("PNG inspector rejects illegal IHDR color-depth combinations", () => {
  const invalid = pngFixture();
  invalid[24] = 16;
  invalid[25] = 3;
  invalid.writeUInt32BE(crc32(invalid.subarray(12, 29)), 29);
  assert.equal(inspectPng(invalid), null);
});

test("indexed PNG requires a valid palette and accepts a correctly ordered PLTE", () => {
  assert.equal(inspectPng(pngFixture(10, 10, { colorType: 3 })), null);
  assert.deepEqual(
    inspectPng(pngFixture(10, 10, { colorType: 3, bitDepth: 2, palette: Buffer.from([255, 0, 0, 0, 255, 0]) })),
    { width: 10, height: 10 }
  );
});

test("PNG inspector rejects forbidden, oversized, duplicate and late palettes", () => {
  const palette = Buffer.from([255, 0, 0]);
  assert.equal(inspectPng(pngFixture(10, 10, { colorType: 0, palette })), null);
  assert.equal(inspectPng(pngFixture(10, 10, { palette: Buffer.alloc(771) })), null);
  assert.equal(inspectPng(pngFixture(10, 10, {
    palette, afterData: [chunk("PLTE", palette)]
  })), null);
});

test("PNG inspector rejects unknown critical chunks and non-contiguous IDAT chunks", () => {
  assert.equal(inspectPng(pngFixture(10, 10, {
    beforeData: [chunk("ABCD", Buffer.alloc(0))]
  })), null);
  assert.equal(inspectPng(pngFixture(10, 10, {
    afterData: [chunk("tEXt", Buffer.from("note")), chunk("IDAT", Buffer.from([0]))]
  })), null);
});

test("PNG inspector rejects a palette larger than indexed bit depth allows", () => {
  assert.equal(inspectPng(pngFixture(10, 10, {
    colorType: 3, bitDepth: 1, palette: Buffer.alloc(9)
  })), null);
});


test("PNG inspector rejects chunk types with a lowercase reserved bit", () => {
  assert.equal(inspectPng(pngFixture(10, 10, {
    beforeData: [chunk("abct", Buffer.alloc(0))]
  })), null);
});


test("asset validator reports malformed manifest layers without crashing", async () => {
  const root = await mkdtemp(join(tmpdir(), "dragon-portrait-"));
  try {
    await writeFile(join(root, "manifest.json"), JSON.stringify({ layers: {} }));
    const result = await validatePortraitAssets({ root, manifestPath: "manifest.json" });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("layers array")));
    assert.equal(result.layerCount, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

import { mkdir, symlink } from "node:fs/promises";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";

function completeManifest(mutate) {
  const manifest = {
    status: "all-images-present-pivots-unverified",
    layers: DRAGON_GIRL_SKELETON.map((bone, index) => ({
      bone: bone.name,
      src: `./assets/portrait-layers/${bone.name}.png`,
      width: 1254, height: 1254, zIndex: index,
      pivotX: 627, pivotY: 627, available: true, pivotReviewed: false
    }))
  };
  mutate?.(manifest);
  return manifest;
}

async function fixtureRoot(manifest, { writeAssets = true, assetBytes = pngFixture() } = {}) {
  const root = await mkdtemp(join(tmpdir(), "dragon-portrait-"));
  await mkdir(join(root, "assets/portrait-layers"), { recursive: true });
  await writeFile(join(root, "assets/portrait-layers.json"), JSON.stringify(manifest));
  if (writeAssets) {
    for (const layer of manifest.layers) {
      if (typeof layer.src === "string" && layer.src.startsWith("./assets/portrait-layers/")) {
        await writeFile(join(root, layer.src.slice(2)), assetBytes);
      }
    }
  }
  return root;
}

test("PNG inspector rejects bad signature, missing IEND and IDAT before IHDR", () => {
  const valid = pngFixture();
  const badSig = Buffer.from(valid); badSig[0] = 0;
  assert.equal(inspectPng(badSig), null);
  assert.equal(inspectPng(valid.subarray(0, valid.length - 12)), null);
  const ihdr = valid.subarray(8, 33);
  const idatFirst = Buffer.concat([valid.subarray(0, 8), chunk("IDAT", Buffer.from([0])), ihdr, chunk("IEND", Buffer.alloc(0))]);
  assert.equal(inspectPng(idatFirst), null);
  assert.equal(inspectPng(null), null);
  assert.equal(inspectPng("not bytes"), null);
});

test("asset validator accepts a complete 35-layer temp fixture", async () => {
  const root = await fixtureRoot(completeManifest());
  try {
    const result = await validatePortraitAssets({ root });
    assert.deepEqual(result.errors, []);
    assert.equal(result.valid, true);
    assert.equal(result.layerCount, 35);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("asset validator rejects missing layer file and dimension mismatch", async () => {
  const root = await fixtureRoot(completeManifest(), { assetBytes: pngFixture(10, 10) });
  try {
    await rm(join(root, "assets/portrait-layers/root.png"));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(e => e.includes("Missing image for bone root")));
    assert.ok(result.errors.some(e => e.includes("PNG is 10x10")));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("asset validator rejects duplicate, unknown-status and false reviewed claims", async () => {
  for (const mutate of [
    m => { m.layers.push({ ...m.layers[0], zIndex: 99 }); },
    m => { m.status = "production-approved"; },
    m => { m.status = "all-images-present-pivots-reviewed"; },
    m => { m.layers[0].pivotReviewed = "true"; },
    m => { m.layers[0].available = false; },
    m => { m.status = "incomplete-draft"; }
  ]) {
    const root = await fixtureRoot(completeManifest(mutate));
    try {
      const result = await validatePortraitAssets({ root });
      assert.equal(result.valid, false, JSON.stringify(result.errors));
    } finally { await rm(root, { recursive: true, force: true }); }
  }
});

test("asset validator rejects manifest and asset symlink escapes", async () => {
  const outside = await mkdtemp(join(tmpdir(), "dragon-outside-"));
  const root = await fixtureRoot(completeManifest());
  try {
    await writeFile(join(outside, "evil.png"), pngFixture());
    await rm(join(root, "assets/portrait-layers/root.png"));
    await symlink(join(outside, "evil.png"), join(root, "assets/portrait-layers/root.png"));
    let result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(e => e.includes("escapes the project root")));
    await writeFile(join(outside, "manifest.json"), JSON.stringify(completeManifest()));
    result = await validatePortraitAssets({ root, manifestPath: join(outside, "manifest.json") });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(e => e.includes("escapes the project root")));
    result = await validatePortraitAssets({ root, manifestPath: "../outside.json" });
    assert.equal(result.valid, false);
  } finally {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});

test("all-images-present statuses require every layer available === true", async () => {
  for (const status of [
    "all-images-present-pivots-unverified",
    "all-images-present-pivots-reviewed"
  ]) {
    const root = await fixtureRoot(completeManifest(m => {
      m.status = status;
      m.layers.forEach(layer => { layer.pivotReviewed = true; });
      delete m.layers[0].available;
    }));
    try {
      const result = await validatePortraitAssets({ root });
      assert.equal(result.valid, false, status);
      assert.ok(result.errors.some(e => e.includes("not explicitly marked available")), status);
    } finally { await rm(root, { recursive: true, force: true }); }
  }
  // Legacy manifests without a status remain structurally readable even
  // when available is absent.
  const { validatePortraitLayerManifest } = await import("../src/portrait-layers.js");
  const legacy = completeManifest(m => {
    delete m.status;
    m.layers.forEach(layer => { delete layer.available; });
  });
  assert.equal(validatePortraitLayerManifest(legacy).valid, true);
});

test("PNG inspector rejects IHDR chunks whose length is not exactly 13", () => {
  const valid = pngFixture(10, 10);
  const ihdrData = valid.subarray(16, 29);
  for (const data of [ihdrData.subarray(0, 12), Buffer.concat([ihdrData, Buffer.from([0])])]) {
    const png = Buffer.concat([
      valid.subarray(0, 8),
      chunk("IHDR", data),
      chunk("IDAT", Buffer.from([0])),
      chunk("IEND", Buffer.alloc(0))
    ]);
    assert.equal(inspectPng(png), null, `IHDR length ${data.length}`);
  }
});

test("PNG inspector accepts contiguous split IDAT and empty IDAT envelope only", () => {
  // Multiple contiguous IDAT chunks are legal PNG; inspectPng checks the
  // chunk envelope/CRC only and does not inflate or validate pixel data,
  // so an empty IDAT is accepted as an envelope, not as valid pixels.
  const split = pngFixture(10, 10, {
    afterData: [chunk("IDAT", Buffer.from([1, 2])), chunk("IDAT", Buffer.alloc(0))]
  });
  assert.deepEqual(inspectPng(split), { width: 10, height: 10 });
  const emptyOnly = pngFixture(10, 10, { includeData: false, afterData: [chunk("IDAT", Buffer.alloc(0))] });
  assert.deepEqual(inspectPng(emptyOnly), { width: 10, height: 10 });
});

test("asset validator reports missing root and missing manifest clearly", async () => {
  let result = await validatePortraitAssets({ root: join(tmpdir(), "dragon-no-such-root-xyz") });
  assert.equal(result.valid, false);
  assert.ok(result.errors[0].includes("Cannot resolve project root"));
  const root = await mkdtemp(join(tmpdir(), "dragon-portrait-"));
  try {
    result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors[0].includes("Cannot read portrait manifest"));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("PNG inspector rejects dimensions and chunk lengths above the PNG 2^31-1 limit", () => {
  assert.deepEqual(inspectPng(pngFixture(0x7fffffff, 1)), { width: 0x7fffffff, height: 1 });
  assert.equal(inspectPng(pngFixture(0x80000000, 1)), null);
  assert.equal(inspectPng(pngFixture(1, 0xffffffff)), null);
  const oversizedLength = pngFixture();
  oversizedLength.writeUInt32BE(0x80000000, 8);
  assert.equal(inspectPng(oversizedLength), null);
});
