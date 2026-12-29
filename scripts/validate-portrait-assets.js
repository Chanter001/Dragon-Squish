import { readFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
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
  return {
    valid: true, chunks, width: header.readUInt32BE(0), height: header.readUInt32BE(4),
    bitDepth: header[8], colorType: header[9], compression: header[10], filter: header[11], interlace: header[12]
  };
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePngTransparency(inspected) {
  const { width, height, bitDepth, colorType, chunks, compression, filter, interlace } = inspected;
  const channelCounts = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelCounts[colorType];
  if (!channels || bitDepth !== 8 || compression !== 0 || filter !== 0 || interlace !== 0) {
    return { valid: false, error: "unsupported PNG encoding (requires 8-bit, non-interlaced grayscale, truecolor, indexed, grayscale-alpha, or RGBA)" };
  }
  if (!width || !height || width > 10000 || height > 10000) return { valid: false, error: "invalid or excessive PNG dimensions" };
  const palette = chunks.find(chunk => chunk.type === "PLTE")?.data;
  const transparency = chunks.find(chunk => chunk.type === "tRNS")?.data;
  if (colorType === 3 && (!palette || palette.length === 0 || palette.length % 3 !== 0 || palette.length > 768)) {
    return { valid: false, error: "indexed PNG has an invalid palette" };
  }
  if (colorType === 3 && transparency && transparency.length > palette.length / 3) return { valid: false, error: "indexed PNG has an invalid tRNS table" };
  if ((colorType === 0 && transparency && transparency.length !== 2) || (colorType === 2 && transparency && transparency.length !== 6)) {
    return { valid: false, error: "PNG has an invalid tRNS transparency key" };
  }
  const stride = width * channels;
  const expected = height * (stride + 1);
  // Check the expansion bound before inflateSync: a tiny compressed file must
  // not be able to allocate hundreds of megabytes during validation.
  // Approved 1254x1254 RGBA layers are approximately 6.3 MB decoded.
  const MAX_DECODED_PNG_BYTES = 64 * 1024 * 1024;
  if (!Number.isSafeInteger(expected) || expected > MAX_DECODED_PNG_BYTES) {
    return { valid: false, error: "PNG decoded pixel data exceeds the 64 MiB safety limit" };
  }
  const compressed = Buffer.concat(chunks.filter(chunk => chunk.type === "IDAT").map(chunk => chunk.data));
  let raw;
  try { raw = inflateSync(compressed, { maxOutputLength: MAX_DECODED_PNG_BYTES }); }
  catch { return { valid: false, error: "PNG image data cannot be decompressed within the 64 MiB safety limit" }; }
  if (raw.length !== expected) return { valid: false, error: "PNG decompressed pixel data has an invalid length" };

  let previous = Buffer.alloc(stride);
  let transparentPixels = 0;
  let visiblePixels = 0;
  let opaquePixels = 0;
  let partialAlphaPixels = 0;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  let offset = 0;
  const alphaMaskHash = createHash("sha256");
  for (let y = 0; y < height; y++) {
    const filterType = raw[offset++];
    if (filterType > 4) return { valid: false, error: "PNG scanline uses an invalid filter" };
    const scanline = Buffer.from(raw.subarray(offset, offset + stride));
    offset += stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? scanline[x - channels] : 0;
      const above = previous[x];
      const upperLeft = x >= channels ? previous[x - channels] : 0;
      let predictor = 0;
      if (filterType === 1) predictor = left;
      else if (filterType === 2) predictor = above;
      else if (filterType === 3) predictor = Math.floor((left + above) / 2);
      else if (filterType === 4) predictor = paethPredictor(left, above, upperLeft);
      scanline[x] = (scanline[x] + predictor) & 255;
    }
    const alphaRow = Buffer.alloc(width);
    for (let x = 0; x < width; x++) {
      const p = x * channels;
      let alpha = 255;
      if (colorType === 6) alpha = scanline[p + 3];
      else if (colorType === 4) alpha = scanline[p + 1];
      else if (colorType === 3) {
        const index = scanline[p];
        if (index >= palette.length / 3) return { valid: false, error: "indexed PNG references a missing palette entry" };
        alpha = transparency && index < transparency.length ? transparency[index] : 255;
      } else if (colorType === 0 && transparency) {
        if (scanline[p] === transparency.readUInt16BE(0)) alpha = 0;
      } else if (colorType === 2 && transparency) {
        if (scanline[p] === transparency.readUInt16BE(0) && scanline[p + 1] === transparency.readUInt16BE(2) && scanline[p + 2] === transparency.readUInt16BE(4)) alpha = 0;
      }
      alphaRow[x] = alpha;
      if (alpha === 0) transparentPixels++;
      else {
        visiblePixels++;
        if (alpha === 255) opaquePixels++;
        else partialAlphaPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    alphaMaskHash.update(alphaRow);
    previous = scanline;
  }
  const visibleBounds = visiblePixels > 0 ? {
    minX, minY, maxX, maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1
  } : null;
  const boundsAreaRatio = visibleBounds
    ? (visibleBounds.width * visibleBounds.height) / (width * height)
    : 0;
  const touchesCanvasEdge = visibleBounds ? {
    left: minX === 0,
    top: minY === 0,
    right: maxX === width - 1,
    bottom: maxY === height - 1
  } : { left: false, top: false, right: false, bottom: false };
  return {
    valid: true,
    alphaMaskHash: alphaMaskHash.digest("hex"),
    transparentPixels,
    visiblePixels,
    opaquePixels,
    partialAlphaPixels,
    visibleRatio: visiblePixels / (width * height),
    boundsAreaRatio,
    touchesCanvasEdge,
    visibleBounds
  };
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
  const warnings = [];
  const layerQuality = [];
  const alphaMasks = new Map();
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
      if (relativeAsset.endsWith(".png.b64")) {
        // Text transport form: validate the exact PNG bytes it decodes to.
        const encoded = bytes.toString("utf8").replace(/\s+/g, "");
        if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
          errors.push(`Bone ${String(layer.bone)} .png.b64 transport is not valid base64.`);
          continue;
        }
        bytes = Buffer.from(encoded, "base64");
      }
    } catch {
      errors.push(`Missing image for bone ${String(layer.bone)}: ${layer.src}`);
      continue;
    }
    const inspected = inspectPngChunks(bytes);
    if (!inspected.valid) {
      errors.push("Bone " + String(layer.bone) + " is not a valid PNG image: " + inspected.error + ".");
      continue;
    }
    const { width, height } = inspected;
    if (width !== layer.width || height !== layer.height) {
      errors.push(`Bone ${String(layer.bone)} PNG is ${width}x${height}, manifest declares ${layer.width}x${layer.height}.`);
      continue;
    }
    const hasAlphaChannel = inspected.colorType === 4 || inspected.colorType === 6;
    const hasTransparencyKey = inspected.chunks.some(chunk => chunk.type === "tRNS");
    if (!hasAlphaChannel && !hasTransparencyKey) {
      errors.push(`Bone ${String(layer.bone)} PNG must support transparency via an alpha channel or tRNS chunk.`);
      continue;
    }
    const decoded = decodePngTransparency(inspected);
    if (!decoded.valid) {
      errors.push(`Bone ${String(layer.bone)} PNG cannot be pixel-validated: ${decoded.error}.`);
      continue;
    }
    const isDeclaredPlaceholder = layer.placeholder === true &&
      (layer.bone === "root" || layer.bone === "ear-left");
    const duplicate = alphaMasks.get(decoded.alphaMaskHash);
    if (duplicate && !(isDeclaredPlaceholder && duplicate.placeholder)) {
      errors.push(`Bone ${String(layer.bone)} has an identical alpha silhouette to bone ${duplicate.bone}; each bone must contain its own independently separated artwork.`);
    } else if (!duplicate) {
      alphaMasks.set(decoded.alphaMaskHash, { bone: String(layer.bone), placeholder: isDeclaredPlaceholder });
    }
    layerQuality.push({
      bone: layer.bone,
      placeholder: isDeclaredPlaceholder,
      visiblePixels: decoded.visiblePixels,
      opaquePixels: decoded.opaquePixels,
      partialAlphaPixels: decoded.partialAlphaPixels,
      transparentPixels: decoded.transparentPixels,
      visibleRatio: decoded.visibleRatio,
      boundsAreaRatio: decoded.boundsAreaRatio,
      touchesCanvasEdge: decoded.touchesCanvasEdge,
      visibleBounds: decoded.visibleBounds
    });
    if (isDeclaredPlaceholder) {
      // Explicit v1 placeholders (root anchor, ear-left) must stay fully
      // transparent; ordinary layers below still need visible pixels.
      if (decoded.visiblePixels !== 0 || decoded.transparentPixels === 0) {
        errors.push(`Bone ${String(layer.bone)} is a declared v1 placeholder and must be fully transparent (found ${decoded.transparentPixels} transparent, ${decoded.visiblePixels} visible).`);
      }
    } else if (decoded.transparentPixels === 0 || decoded.visiblePixels === 0) {
      errors.push(`Bone ${String(layer.bone)} PNG must contain both transparent and visible pixels (found ${decoded.transparentPixels} transparent, ${decoded.visiblePixels} visible).`);
    } else if (decoded.visiblePixels < 32) {
      warnings.push(`Bone ${String(layer.bone)} has only ${decoded.visiblePixels} visible pixel(s); review this layer for accidental specks or an incomplete selection.`);
    }
    const touchedEdges = Object.entries(decoded.touchesCanvasEdge)
      .filter(([, touched]) => touched)
      .map(([edge]) => edge);
    if (touchedEdges.length) {
      warnings.push(`Bone ${String(layer.bone)} has visible pixels touching the canvas edge (${touchedEdges.join(", ")}); review for unintended clipping.`);
    }
  }
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    layerQuality,
    layerCount: manifest.layers?.length ?? 0,
    canvas: structural.canvas
  };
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
    for (const layer of result.layerQuality) {
      const bounds = layer.visibleBounds;
      const area = bounds ? `${bounds.width}x${bounds.height} at (${bounds.minX},${bounds.minY})` : "none";
      console.log(` - ${layer.bone}: ${layer.visiblePixels} visible pixels (${(layer.visibleRatio * 100).toFixed(4)}%), bounds ${area}, bounds area ${(layer.boundsAreaRatio * 100).toFixed(2)}%`);
    }
    for (const warning of result.warnings) console.warn(" - WARNING: " + warning);
  }
}
