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
