import { readFile, realpath } from "node:fs/promises";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePortraitLayerManifest } from "../src/portrait-layers.js";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function pngCrc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

// Validate PNG chunk structure and ordering. Pixel decompression/filter validation
// is intentionally separate; this function does not claim a full image decode.
export function inspectPng(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 45 ||
      !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return null;

  let offset = 8;
  let width;
  let height;
  let bitDepth;
  let colorType;
  let sawHeader = false;
  let sawPalette = false;
  let paletteEntries = 0;
  let sawImageData = false;
  let endedImageData = false;
  let sawEnd = false;

  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    if (length > 0x7fffffff) return null;
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > bytes.length || !/^[A-Za-z]{4}$/.test(type) || type[2] !== type[2].toUpperCase()) return null;

    const expectedCrc = bytes.readUInt32BE(offset + 8 + length);
    const actualCrc = pngCrc32(bytes.subarray(offset + 4, offset + 8 + length));
    if (expectedCrc !== actualCrc) return null;

    if (!sawHeader) {
      if (type !== "IHDR" || length !== 13) return null;
      width = bytes.readUInt32BE(offset + 8);
      height = bytes.readUInt32BE(offset + 12);
      bitDepth = bytes[offset + 16];
      colorType = bytes[offset + 17];
      const compression = bytes[offset + 18];
      const filter = bytes[offset + 19];
      const interlace = bytes[offset + 20];
      const legalDepths = {
        0: [1, 2, 4, 8, 16],
        2: [8, 16],
        3: [1, 2, 4, 8],
        4: [8, 16],
        6: [8, 16]
      };
      if (width === 0 || height === 0 || width > 0x7fffffff || height > 0x7fffffff || !legalDepths[colorType]?.includes(bitDepth) ||
          compression !== 0 || filter !== 0 || ![0, 1].includes(interlace)) return null;
      sawHeader = true;
    } else if (type === "IHDR") {
      return null;
    }

    if (type === "PLTE") {
      if (sawPalette || sawImageData || colorType === 0 || colorType === 4 ||
          length === 0 || length > 768 || length % 3 !== 0) return null;
      paletteEntries = length / 3;
      if (colorType === 3 && paletteEntries > 2 ** bitDepth) return null;
      sawPalette = true;
    }

    // Unknown critical chunks (uppercase first byte) cannot safely be ignored.
    const knownChunks = new Set(["IHDR", "PLTE", "IDAT", "IEND"]);
    if (!knownChunks.has(type) && type[0] === type[0].toUpperCase()) return null;

    if (type === "IDAT") {
      if (endedImageData) return null;
      sawImageData = true;
    } else if (sawImageData && type !== "IEND") {
      endedImageData = true;
    }

    if (type === "IEND") {
      if (length !== 0 || !sawImageData || chunkEnd !== bytes.length ||
          (colorType === 3 && !sawPalette)) return null;
      sawEnd = true;
      break;
    }
    offset = chunkEnd;
  }

  return sawHeader && sawImageData && sawEnd ? { width, height } : null;
}

export async function validatePortraitAssets({ root = process.cwd(), manifestPath = "assets/portrait-layers.json" } = {}) {
  const manifestFile = resolve(root, manifestPath);
  let realRoot;
  try {
    realRoot = await realpath(root);
  } catch (error) {
    return { valid: false, errors: [`Cannot resolve project root: ${error.message}`] };
  }
  let manifest;
  try {
    const realManifestFile = await realpath(manifestFile);
    const manifestRelative = relative(realRoot, realManifestFile);
    if (!manifestRelative || manifestRelative === ".." ||
        manifestRelative.startsWith(`..${sep}`) || isAbsolute(manifestRelative)) {
      return { valid: false, errors: ["Portrait manifest path escapes the project root."] };
    }
    manifest = JSON.parse(await readFile(realManifestFile, "utf8"));
  } catch (error) {
    return { valid: false, errors: [`Cannot read portrait manifest: ${error.message}`] };
  }

  const structural = validatePortraitLayerManifest(manifest);
  const errors = [...structural.errors];
  if (manifest?.status === "incomplete-draft") {
    errors.push("Portrait manifest is an incomplete draft, not an acceptance manifest.");
  }
  const layers = Array.isArray(manifest?.layers) ? manifest.layers : [];
  for (const layer of layers) {
    if (!layer || typeof layer.src !== "string") continue;
    const relativeAsset = layer.src.replace(/^\.\//, "");
    const assetPath = resolve(realRoot, relativeAsset);
    let bytes;
    try {
      const realAssetPath = await realpath(assetPath);
      const fromRoot = relative(realRoot, realAssetPath);
      if (!fromRoot || fromRoot === ".." || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) {
        errors.push(`Bone ${String(layer.bone)} asset path escapes the project root.`);
        continue;
      }
      bytes = await readFile(realAssetPath);
    } catch {
      errors.push(`Missing image for bone ${String(layer.bone)}: ${layer.src}`);
      continue;
    }
    const png = inspectPng(bytes);
    if (!png) {
      errors.push(`Bone ${String(layer.bone)} does not have a valid PNG chunk envelope (IHDR, IDAT, IEND).`);
      continue;
    }
    if (png.width !== layer.width || png.height !== layer.height) {
      errors.push(`Bone ${String(layer.bone)} PNG is ${png.width}x${png.height}, manifest declares ${layer.width}x${layer.height}.`);
    }
  }
  return { valid: errors.length === 0, errors, layerCount: Array.isArray(manifest?.layers) ? manifest.layers.length : 0, canvas: structural.canvas };
}

const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const result = await validatePortraitAssets();
  if (!result.valid) {
    console.error("Portrait asset validation failed:");
    for (const error of result.errors) console.error(" - " + error);
    process.exitCode = 1;
  } else {
    console.log(`Portrait assets valid: ${result.layerCount} layers, ${result.canvas.width}x${result.canvas.height}.`);
  }
}
