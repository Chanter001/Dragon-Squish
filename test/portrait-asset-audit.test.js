import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitAssets } from "../scripts/validate-portrait-assets.js";

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type, "ascii");
  const body = Buffer.concat([name, data]);
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0); name.copy(out, 4); data.copy(out, 8); out.writeUInt32BE(crc32(body), data.length + 8);
  return out;
}
function png(width, height, { colorType = 6, transparency = false } = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = colorType;
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const scanlines = Buffer.alloc(height * (1 + width * channels));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * channels);
    if (colorType === 6) {
      scanlines[row + 1 + 3] = 255;
      scanlines[row + 1 + 7] = 0;
    } else if (colorType === 3) {
      scanlines[row + 1] = 1;
      scanlines[row + 2] = 0;
    } else {
      scanlines[row + 1] = 255;
    }
  }
  const parts = [Buffer.from([137,80,78,71,13,10,26,10]), chunk("IHDR", header)];
  if (colorType === 3) parts.push(chunk("PLTE", Buffer.from([255,255,255])));
  if (transparency) parts.push(chunk("tRNS", Buffer.from([0])));
  parts.push(chunk("IDAT", deflateSync(scanlines)), chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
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
    const opaque = png(1254, 1254, { colorType: 2 });
    await writeFile(file, opaque);
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("must support transparency")));
  });
});


test("portrait asset audit accepts indexed PNGs with a tRNS transparency chunk", async () => {
  await fixture(async root => {
    const file = join(root, "assets/portrait-layers/head.png");
    const indexed = png(1254, 1254, { colorType: 3, transparency: true });
    await writeFile(file, indexed);
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, true, result.errors.join("\\n"));
  });
});

test("portrait asset audit rejects corrupted PNG chunk checksums", async () => {
  await fixture(async root => {
    const file = join(root, "assets/portrait-layers/head.png");
    const bytes = await (await import("node:fs/promises")).readFile(file);
    const idat = bytes.indexOf(Buffer.from("IDAT"));
    assert.ok(idat > 0);
    bytes[idat + 8] ^= 0xff;
    await writeFile(file, bytes);
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("IDAT chunk CRC mismatch")));
  });
});


test("portrait asset audit rejects alpha-capable PNGs whose pixels are all opaque", async () => {
  await fixture(async root => {
    const file = join(root, "assets/portrait-layers/head.png");
    const opaque = png(1254, 1254);
    for (let y = 0; y < 1254; y++) opaque[0]; // keep fixture construction deterministic
    const headerEnd = opaque.indexOf(Buffer.from("IDAT")) + 4;
    const compressedLength = opaque.readUInt32BE(headerEnd);
    const compressedStart = headerEnd + 4;
    const { inflateSync, deflateSync } = await import("node:zlib");
    const raw = inflateSync(opaque.subarray(compressedStart, compressedStart + compressedLength));
    for (let y = 0; y < 1254; y++) for (let x = 0; x < 1254; x++) raw[y * (1 + 1254 * 4) + 1 + x * 4 + 3] = 255;
    const rebuilt = pngFromRaw(1254, 1254, raw);
    await writeFile(file, rebuilt);
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("both transparent and visible pixels")));
  });
});

test("portrait asset audit rejects fully transparent PNG layers", async () => {
  await fixture(async root => {
    const file = join(root, "assets/portrait-layers/head.png");
    await writeFile(file, pngFromRaw(1254, 1254, Buffer.alloc(1254 * (1 + 1254 * 4))));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("both transparent and visible pixels")));
  });
});

function pngFromRaw(width, height, raw) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))
  ]);
}

test("portrait asset audit rejects IDAT payloads that pass CRC but cannot be decoded", async () => {
  await fixture(async root => {
    const file = join(root, "assets/portrait-layers/head.png");
    await writeFile(file, pngFromRaw(1254, 1254, Buffer.from([0, 1, 2, 3])));
    const result = await validatePortraitAssets({ root });
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(error => error.includes("cannot be decompressed") || error.includes("invalid length")));
  });
});
