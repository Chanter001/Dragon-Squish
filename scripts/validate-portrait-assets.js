import { readFile, realpath } from "node:fs/promises";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { validatePortraitLayerManifest } from "../src/portrait-layers.js";

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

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
    if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE) || bytes.toString("ascii", 12, 16) !== "IHDR") {
      errors.push(`Bone ${String(layer.bone)} is not a valid PNG image.`);
      continue;
    }
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    const colorType = bytes[25];
    // PNG transparency can be encoded by an alpha channel (types 4/6) or by
    // a tRNS chunk (palette, grayscale, or truecolor). Accept both standards.
    const hasAlphaChannel = colorType === 4 || colorType === 6;
    const hasTransparencyChunk = bytes.includes(Buffer.from("tRNS", "ascii"));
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
