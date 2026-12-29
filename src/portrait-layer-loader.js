import { validatePortraitLayerManifest } from "./portrait-layers.js";

// Keep the approved master portrait visible until every independent layer is
// fetched, decoded, mounted, and accepted by the skeleton controller.
export async function loadPortraitLayers({
  root,
  controller,
  manifestUrl = "./assets/portrait-layers.json",
  fetchImpl = globalThis.fetch,
  ImageCtor = globalThis.Image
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

  // Never expose a partially authored rig. A dimensionally valid PNG is not
  // production-ready until its pivot has been reviewed against the master.
  // Keep the intact master portrait visible while any layer is blocked,
  // provisional, or a placeholder (the root is the sole technical exception).
  const unapprovedLayers = manifest.layers.filter(layer =>
    layer.bone !== "root" &&
    (layer.pivotStatus !== "reviewed" || layer.provisionalPivot === true || layer.placeholder === true)
  );
  if (unapprovedLayers.length) {
    return {
      mounted: false,
      reason: "unreviewed-pivots",
      bones: unapprovedLayers.map(layer => layer.bone)
    };
  }

  const master = root.querySelector(".dragon-portrait");
  if (!master) return { mounted: false, reason: "master-portrait-missing" };

  const ordered = [...manifest.layers].sort((a, b) => a.zIndex - b.zIndex);
  // Layers may ship as .png.b64 text transport (the GitHub connector cannot
  // push binary PNGs). Decode those to a PNG data URL before mounting; any
  // fetch/decode failure keeps the fallback master portrait visible.
  const resolveLayerSrc = async (layer) => {
    if (!layer.src.endsWith(".png.b64")) return layer.src;
    const response = await fetchImpl(layer.src, { cache: "no-cache" });
    if (!response.ok || typeof response.text !== "function") return null;
    const encoded = (await response.text()).replace(/\s+/g, "");
    if (!encoded || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
    return "data:image/png;base64," + encoded;
  };
  const decoded = await Promise.all(ordered.map(async layer => {
    let src;
    try { src = await resolveLayerSrc(layer); } catch { return null; }
    if (!src) return null;
    return new Promise(resolve => {
      try {
        const image = new ImageCtor();
        image.onload = () => resolve({ layer, image });
        image.onerror = () => resolve(null);
        image.src = src;
        if (image.complete && image.naturalWidth > 0) resolve({ layer, image });
      } catch {
        resolve(null);
      }
    });
  }));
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
      if (layer.placeholder) image.dataset.placeholder = "v1";
      image.className = "portrait-bone-layer";
      image.style.position = "absolute";
      image.style.inset = "0";
      image.style.width = "100%";
      image.style.height = "100%";
      image.style.objectFit = "contain";
      // Keep the approved master visible until the complete rig transaction commits.
      image.style.visibility = "hidden";
      image.style.zIndex = String(layer.zIndex);
      elements.set(layer.bone, { layer, image });
      // Track before append: custom DOM roots may attach the node and then throw.
      appendedImages.push(image);
      root.append(image);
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
      // Track the attempt before calling user/controller code: registration may
      // mutate its map and then throw, so rollback must include this bone too.
      registeredBones.push(layer.bone);
      const accepted = controller.registerBone(layer.bone, image, definition.parent, {
        canvasWidth: layer.width,
        canvasHeight: layer.height,
        pivotX: layer.pivotX,
        pivotY: layer.pivotY
      });
      if (!accepted) throw new Error("Skeleton rejected layer: " + layer.bone);
    }
  } catch (error) {
    // Roll back both DOM nodes and controller registrations. A partial rig
    // must never survive while the approved master portrait remains visible.
    for (const bone of registeredBones.reverse()) {
      try {
        if (typeof controller.unregisterBone === "function") controller.unregisterBone(bone);
        else controller.bones?.delete?.(bone);
      } catch {
        // A faulty unregister hook must not prevent the remaining rollback.
        controller.bones?.delete?.(bone);
      }
    }
    for (const { image } of decoded) image.remove();
    return { mounted: false, reason: "skeleton-rejected-layer", error };
  }

  try {
    for (const { image } of decoded) image.style.visibility = "visible";
    master.hidden = true;
    root.classList.add("has-layered-portrait");
  } catch (error) {
    master.hidden = false;
    root.classList.remove?.("has-layered-portrait");
    for (const bone of registeredBones.reverse()) {
      try {
        if (typeof controller.unregisterBone === "function") controller.unregisterBone(bone);
        else controller.bones?.delete?.(bone);
      } catch {
        controller.bones?.delete?.(bone);
      }
    }
    for (const { image } of decoded) image.remove();
    return { mounted: false, reason: "layer-commit-failed", error };
  }
  return { mounted: true, layerCount: decoded.length };
}
