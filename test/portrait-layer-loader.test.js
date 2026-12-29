import test from "node:test";
import assert from "node:assert/strict";
import { loadPortraitLayers } from "../src/portrait-layer-loader.js";
import { DRAGON_GIRL_SKELETON } from "../src/rig.js";
import { validatePortraitLayerManifest } from "../src/portrait-layers.js";

function makeManifest() {
  return {
    width: 1254,
    height: 1254,
    layers: DRAGON_GIRL_SKELETON.map((bone, index) => ({
      bone: bone.name,
      src: "./assets/portrait-layers/" + bone.name + ".png",
      width: 1254,
      height: 1254,
      zIndex: index,
      pivotX: 627,
      pivotY: 627,
      pivotStatus: "reviewed",
      provisionalPivot: false,
      ...(bone.name === "root" ? { placeholder: true } : {})
    }))
  };
}
function makeRoot() {
  const master = { hidden: false };
  const children = [];
  const root = {
    master, children, classes: [],
    querySelector: selector => selector === ".dragon-portrait" ? master : null,
    append: child => children.push(child),
    classList: { add(value) { root.classes.push(value); } }
  };
  return root;
}
class FakeImage {
  constructor() { this.style = {}; this.dataset = {}; this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; }
  set src(value) { this._src = value; this.complete = true; this.naturalWidth = 1254; this.naturalHeight = 1254; queueMicrotask(() => this.onload?.()); }
  get src() { return this._src; }
  remove() { this.removed = true; }
}
function controllerStub() {
  return {
    rig: { definitions: DRAGON_GIRL_SKELETON },
    registered: [],
    registerBone(name, element, parent, geometry) {
      this.registered.push({ name, element, parent, geometry });
      assert.equal(element.style.visibility, "hidden", "uncommitted layers must remain invisible");
      return true;
    }
  };
}

test("keeps the master portrait visible when no layer manifest is deployed", async () => {
  const root = makeRoot();
  const result = await loadPortraitLayers({
    root, controller: controllerStub(), ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: false })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "manifest-unavailable");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.length, 0);
});

test("mounts all validated layers before hiding the master portrait", async () => {
  const root = makeRoot();
  const controller = controllerStub();
  const result = await loadPortraitLayers({
    root, controller, ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
  });
  assert.deepEqual(result, { mounted: true, layerCount: DRAGON_GIRL_SKELETON.length });
  assert.equal(controller.registered.length, DRAGON_GIRL_SKELETON.length);
  assert.equal(root.children.length, DRAGON_GIRL_SKELETON.length);
  assert.equal(root.master.hidden, true);
  assert.ok(root.children.every(image => image.style.visibility === "visible"));
  const manifest = makeManifest();
  assert.equal(validatePortraitLayerManifest(manifest).valid, true);
  assert.deepEqual(controller.registered.map(entry => entry.name), DRAGON_GIRL_SKELETON.map(bone => bone.name));
  for (const [index, entry] of controller.registered.entries()) {
    const definition = DRAGON_GIRL_SKELETON[index];
    assert.equal(entry.parent, definition.parent);
    assert.equal(entry.element.src, manifest.layers[index].src);
    assert.equal(entry.element.dataset.bone, definition.name);
    assert.equal(entry.element.style.zIndex, String(index));
    assert.equal(entry.element.style.objectFit, "contain", "layer canvas must align with the master portrait's contain fit");
    assert.deepEqual(entry.geometry, {
      canvasWidth: 1254, canvasHeight: 1254, pivotX: 627, pivotY: 627
    });
  }
  assert.ok(root.classes.includes("has-layered-portrait"));
});


test("keeps the intact master visible when any layer pivot is blocked or provisional", async () => {
  const root = makeRoot();
  const manifest = makeManifest();
  manifest.layers.find(layer => layer.bone === "tail-base").pivotStatus = "blocked";
  manifest.layers.find(layer => layer.bone === "tail-base").provisionalPivot = true;
  const controller = controllerStub();
  const result = await loadPortraitLayers({
    root, controller, ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: true, json: async () => manifest })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "unreviewed-pivots");
  assert.ok(result.bones.includes("tail-base"));
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.length, 0);
  assert.equal(controller.registered.length, 0);
});

test("rejects placeholder artwork outside the technical root anchor", async () => {
  const root = makeRoot();
  const manifest = makeManifest();
  manifest.layers.find(layer => layer.bone === "ear-left").placeholder = true;
  const result = await loadPortraitLayers({
    root, controller: controllerStub(), ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: true, json: async () => manifest })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "unreviewed-pivots");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.length, 0);
});

test("rejects an incomplete manifest without hiding the master portrait", async () => {
  const root = makeRoot();
  const manifest = makeManifest();
  manifest.layers.pop();
  const result = await loadPortraitLayers({
    root, controller: controllerStub(), ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: true, json: async () => manifest })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "invalid-manifest");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.length, 0);
});

test("keeps the master portrait when any layer image fails to decode", async () => {
  const root = makeRoot();
  class BrokenImage extends FakeImage {
    set src(value) { this._src = value; this.complete = true; this.naturalWidth = 0; queueMicrotask(() => this.onerror?.()); }
  }
  const result = await loadPortraitLayers({
    root, controller: controllerStub(), ImageCtor: BrokenImage,
    fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "layer-load-failed");
  assert.equal(root.master.hidden, false);
});


test("rolls back previously registered bones when a later bone is rejected", async () => {
  const root = makeRoot();
  const controller = controllerStub();
  const originalRegister = controller.registerBone;
  controller.registerBone = function(name, element, parent, geometry) {
    if (name === "head") return false;
    return originalRegister.call(this, name, element, parent, geometry);
  };
  controller.bones = new Map();
  const result = await loadPortraitLayers({
    root, controller, ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "skeleton-rejected-layer");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.every(image => image.removed), true);
  assert.equal(controller.registered.length, 5);
  assert.equal(controller.bones.size, 0);
});


test("removes already appended layers if the root rejects a later append", async () => {
  const root = makeRoot();
  let appendCount = 0;
  root.append = image => {
    appendCount += 1;
    if (appendCount === 2) throw new Error("simulated append failure");
    root.children.push(image);
  };
  const result = await loadPortraitLayers({
    root, controller: controllerStub(), ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "layer-mount-failed");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.length, 1);
  assert.equal(root.children[0].removed, true);
});


test("removes an image that was attached before append throws", async () => {
  const root = makeRoot();
  let appendCount = 0;
  root.append = image => {
    appendCount += 1;
    root.children.push(image);
    if (appendCount === 2) throw new Error("simulated append-after-attach failure");
  };
  const result = await loadPortraitLayers({
    root, controller: controllerStub(), ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "layer-mount-failed");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.length, 2);
  assert.ok(root.children.every(image => image.removed));
});

test("treats a synchronous image construction or src failure as a layer load failure", async () => {
  const root = makeRoot();
  class ThrowingImage extends FakeImage {
    set src(value) { throw new Error("simulated src assignment failure"); }
  }
  const result = await loadPortraitLayers({
    root, controller: controllerStub(), ImageCtor: ThrowingImage,
    fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "layer-load-failed");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.length, 0);
});

test("rejects decoded PNGs whose pixel dimensions differ from the shared rig canvas", async () => {
  const root = makeRoot();
  class WrongSizeImage extends FakeImage {
    set src(value) {
      this._src = value;
      this.complete = true;
      this.naturalWidth = 1024;
      this.naturalHeight = 1024;
      queueMicrotask(() => this.onload?.());
    }
  }
  const result = await loadPortraitLayers({
    root, controller: controllerStub(), ImageCtor: WrongSizeImage,
    fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "layer-dimensions-mismatch");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.length, 0);
});


test("rolls back a bone whose registration mutates controller state and then throws", async () => {
  const root = makeRoot();
  const controller = controllerStub();
  controller.bones = new Map();
  controller.unregisterBone = function(name) { this.bones.delete(name); };
  controller.registerBone = function(name, element, parent, geometry) {
    this.bones.set(name, { element, parent, geometry });
    if (name === "head") throw new Error("simulated failure after partial registration");
    return true;
  };
  const result = await loadPortraitLayers({
    root, controller, ImageCtor: FakeImage,
    fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
  });
  assert.equal(result.mounted, false);
  assert.equal(result.reason, "skeleton-rejected-layer");
  assert.equal(root.master.hidden, false);
  assert.equal(root.children.every(image => image.removed), true);
  assert.equal(controller.bones.size, 0);
});


test("integrates all portrait layers with the real animation controller and facial overlay", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  try {
    const master = { hidden: false };
    const overlay = { style: {} };
    const children = [];
    const root = {
      classList: new (class {
        values = new Set();
        add(value) { this.values.add(value); }
        remove(value) { this.values.delete(value); }
        contains(value) { return this.values.has(value); }
      })(),
      querySelector(selector) {
        if (selector === ".dragon-portrait") return master;
        if (selector === ".portrait-expression") return overlay;
        return null;
      },
      append(child) { children.push(child); }
    };
    const { CharacterAnimationController } = await import("../src/animation.js");
    const controller = new CharacterAnimationController(root);
    const result = await loadPortraitLayers({
      root, controller, ImageCtor: FakeImage,
      fetchImpl: async () => ({ ok: true, json: async () => makeManifest() })
    });

    assert.equal(result.mounted, true);
    assert.equal(controller.bones.size, DRAGON_GIRL_SKELETON.length);
    assert.equal(master.hidden, true);
    assert.equal(children.length, DRAGON_GIRL_SKELETON.length);
    assert.equal(overlay.style.zIndex, "1000");
    assert.equal(overlay.style.pointerEvents, "none");
    assert.equal(overlay.style.transformOrigin, "50% 50%");
    assert.ok(overlay.style.transform.includes("translate(-50%, -50%)"));

    controller.play("tap");
    assert.equal(controller.rig.getLocal("head").rotation, -7);
    const headElement = controller.bones.get("head").element;
    const tapMatrix = /matrix\(([^)]+)\)/.exec(overlay.style.transform);
    const tapHeadMatrix = /matrix\(([^)]+)\)/.exec(headElement.style.transform);
    assert.ok(tapMatrix && tapHeadMatrix, overlay.style.transform);
    assert.equal(tapMatrix[1], tapHeadMatrix[1]);
    controller.play("idle");
    assert.equal(controller.rig.getLocal("head").rotation, 0);
    const idleMatrix = /matrix\(([^)]+)\)/.exec(overlay.style.transform);
    const idleHeadMatrix = /matrix\(([^)]+)\)/.exec(headElement.style.transform);
    assert.ok(idleMatrix && idleHeadMatrix, overlay.style.transform);
    assert.equal(idleMatrix[1], idleHeadMatrix[1]);
    assert.notEqual(idleMatrix[1], tapMatrix[1]);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
