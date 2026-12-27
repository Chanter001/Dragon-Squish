import { readFile, realpath } from "node:fs/promises";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePortraitLayerManifest } from "../src/portrait-layers.js";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function inspectPngChunks(bytes) {
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return { valid: false, error: "invalid PNG signature" };
  const chunks = [];
  let offset = 8;
  let ended = false;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) return { valid: false, error: "truncated PNG chunk header" };
    const length = bytes.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) return { valid: false, error: "truncated PNG chunk data" };
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    const payload = bytes.subarray(offset + 4, offset + 8 + length);
    if (crc32(payload) !== bytes.readUInt32BE(offset + 8 + length)) return { valid: false, error: "PNG " + type + " chunk CRC mismatch" };
    chunks.push({ type, data: bytes.subarray(offset + 8, offset + 8 + length) });
    offset = end;
    if (type === "IEND") {
      if (length !== 0 || offset !== bytes.length) return { valid: false, error: "invalid PNG IEND chunk or trailing data" };
      ended = true;
      break;
    }
  }
  const types = chunks.map(chunk => chunk.type);
  if (!ended || types[0] !== "IHDR" || types.filter(type => type === "IHDR").length !== 1 || !types.includes("IDAT") || types.at(-1) !== "IEND") return { valid: false, error: "PNG must contain one leading IHDR, image data, and a final IEND chunk" };
  const header = chunks[0].data;
  if (header.length !== 13) return { valid: false, error: "invalid PNG IHDR length" };
  return { valid: true, chunks, width: header.readUInt32BE(0), height: header.readUInt32BE(4), colorType: header[9] };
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
  for (const layer of manifest.layers ?? []) {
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
    const inspected = inspectPngChunks(bytes);
    if (!inspected.valid) {
      errors.push("Bone " + String(layer.bone) + " is not a valid PNG image: " + inspected.error + ".");
      continue;
    }
    const { width, height, colorType, chunks } = inspected;
    // PNG transparency can be encoded by an alpha channel (types 4/6) or by
    // a tRNS chunk (palette, grayscale, or truecolor). Accept both standards.
    const hasAlphaChannel = colorType === 4 || colorType === 6;
    const hasTransparencyChunk = chunks.some(chunk => chunk.type === "tRNS");
    if (!hasAlphaChannel && !hasTransparencyChunk) {
      errors.push(`Bone ${String(layer.bone)} PNG must support transparency via an alpha channel or tRNS chunk.`);
    }
    if (width !== layer.width || height !== layer.height) {
      errors.push(`Bone ${String(layer.bone)} PNG is ${width}x${height}, manifest declares ${layer.width}x${layer.height}.`);
    }
  }
  return { valid: errors.length === 0, errors, layerCount: manifest.layers?.length ?? 0, canvas: structural.canvas };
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
