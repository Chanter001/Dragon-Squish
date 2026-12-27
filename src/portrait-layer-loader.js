import { validatePortraitLayerManifest } from "./portrait-layers.js";

// Keep the approved master portrait visible until every independent layer is
// fetched, decoded, mounted, and accepted by the skeleton controller.
export async function loadPortraitLayers({
  root,
  controller,
  manifestUrl = "./assets/portrait-layers.json",
  fetchImpl = globalThis.fetch,
  ImageCtor = globalThis.Image,
  imageLoadTimeoutMs = 15000
} = {}) {
  if (!root || !controller || typeof fetchImpl !== "function" || typeof ImageCtor !== "function") {
    return { mounted: false, reason: "unsupported-environment" };
  }

  let manifest;
  try {
    const response = await fetchImpl(manifestUrl, { cache: "no-cache" });
    if (!response.ok) return { mounted: false, reason: "manifest-unavailable" };
    manifest = await response.json();
  } catch {
    return { mounted: false, reason: "manifest-unavailable" };
  }

  const validation = validatePortraitLayerManifest(manifest);
  if (!validation.valid) {
    return { mounted: false, reason: "invalid-manifest", errors: validation.errors };
  }

  const master = root.querySelector(".dragon-portrait");
  if (!master) return { mounted: false, reason: "master-portrait-missing" };

  const ordered = [...manifest.layers].sort((a, b) => a.zIndex - b.zIndex);
  // Image construction and src assignment can throw synchronously in browsers
  // (for example under memory pressure or a patched image implementation).
  // Normalize those failures to the same per-layer null result as onerror so
  // Promise.all never rejects and the master portrait remains the safe fallback.
  const decoded = await Promise.all(ordered.map(layer => new Promise(resolve => {
    let image;
    let timeout;
    const settle = value => {
      if (timeout !== undefined) globalThis.clearTimeout(timeout);
      resolve(value);
    };
    try {
      // A broken request or browser edge case may never emit load/error.
      // Bound each layer's wait so the approved master portrait stays usable.
      timeout = globalThis.setTimeout(() => settle(null), imageLoadTimeoutMs);
      image = new ImageCtor();
      image.onload = () => settle({ layer, image });
      image.onerror = () => settle(null);
      image.src = layer.src;
      if (image.complete && image.naturalWidth > 0) settle({ layer, image });
    } catch {
      settle(null);
    }
  })));
  if (decoded.some(item => !item)) {
    return { mounted: false, reason: "layer-load-failed" };
  }
  // Manifest dimensions describe the shared rig canvas, not just CSS sizing.
  // Reject a successfully decoded but incorrectly exported PNG before it can
  // be stretched into place and silently misalign every pivot.
  if (decoded.some(({ layer, image }) =>
    image.naturalWidth !== layer.width || image.naturalHeight !== layer.height
  )) {
    return { mounted: false, reason: "layer-dimensions-mismatch" };
  }

  const elements = new Map();
  const appendedImages = [];
  try {
    for (const { layer, image } of decoded) {
      image.alt = "";
      image.draggable = false;
      image.dataset.bone = layer.bone;
      image.className = "portrait-bone-layer";
      image.style.position = "absolute";
      image.style.inset = "0";
      image.style.width = "100%";
      image.style.height = "100%";
      image.style.objectFit = "fill";
      // Keep the approved master visible until the complete rig transaction commits.
      image.style.visibility = "hidden";
      image.style.zIndex = String(layer.zIndex);
      elements.set(layer.bone, { layer, image });
      root.append(image);
      appendedImages.push(image);
    }
  } catch (error) {
    for (const image of appendedImages) image.remove();
    return { mounted: false, reason: "layer-mount-failed", error };
  }

  const registeredBones = [];
  try {
    for (const definition of controller.rig.definitions) {
      const entry = elements.get(definition.name);
      if (!entry) throw new Error("Validated layer unexpectedly missing: " + definition.name);
      const { layer, image } = entry;
      const accepted = controller.registerBone(layer.bone, image, definition.parent, {
        canvasWidth: layer.width,
        canvasHeight: layer.height,
        pivotX: layer.pivotX,
        pivotY: layer.pivotY
      });
      if (!accepted) throw new Error("Skeleton rejected layer: " + layer.bone);
      registeredBones.push(layer.bone);
    }
  } catch (error) {
    // Roll back both DOM nodes and controller registrations. A partial rig
    // must never survive while the approved master portrait remains visible.
    for (const bone of registeredBones.reverse()) {
      if (typeof controller.unregisterBone === "function") controller.unregisterBone(bone);
      else controller.bones?.delete?.(bone);
    }
    for (const { image } of decoded) image.remove();
    return { mounted: false, reason: "skeleton-rejected-layer", error };
  }

  for (const { image } of decoded) image.style.visibility = "visible";
  master.hidden = true;
  root.classList.add("has-layered-portrait");
  return { mounted: true, layerCount: decoded.length };
}
