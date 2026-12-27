import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DRAGON_GIRL_SKELETON, SkeletonRig } from "../src/rig.js";

test("default character skeleton has unique bones and valid parents", () => {
  const rig = new SkeletonRig();
  assert.equal(rig.validateAcyclic(), true);
  assert.equal(rig.bones.size, DRAGON_GIRL_SKELETON.length);
  for (const bone of DRAGON_GIRL_SKELETON) {
    if (bone.parent) assert.ok(rig.bones.has(bone.parent), `missing parent for ${bone.name}`);
  }
});

test("world transforms include parent translation and rotation", () => {
  const rig = new SkeletonRig([
    { name: "root", parent: null, x: 10, y: 20, rotation: 90 },
    { name: "child", parent: "root", x: 5, y: 0 }
  ]);
  const world = rig.getWorld("child");
  assert.ok(Math.abs(world.x - 10) < 1e-9);
  assert.ok(Math.abs(world.y - 25) < 1e-9);
  assert.equal(world.rotation, 90);
});

test("setLocal validates transforms and reports unknown bones", () => {
  const rig = new SkeletonRig();
  assert.equal(rig.setLocal("head", { rotation: 12 }), true);
  assert.equal(rig.getLocal("head").rotation, 12);
  assert.equal(rig.setLocal("not-a-bone", { rotation: 1 }), false);
  assert.throws(() => rig.setLocal("head", { x: Number.NaN }), TypeError);
});

test("reset restores authored bind pose", () => {
  const rig = new SkeletonRig();
  const original = rig.getLocal("tail-base");
  rig.setLocal("tail-base", { rotation: 999, x: 50 });
  rig.reset();
  assert.deepEqual(rig.getLocal("tail-base"), original);
});

test("invalid skeleton definitions are rejected", () => {
  assert.throws(() => new SkeletonRig([
    { name: "a", parent: "b" },
    { name: "b", parent: "a" }
  ]), /cycle/i);
  assert.throws(() => new SkeletonRig([{ name: "a", parent: "missing" }]), /missing parent/i);
  assert.throws(() => new SkeletonRig([
    { name: "a", parent: null },
    { name: "a", parent: null }
  ]), /duplicate/i);
});

test("approved portrait is the visible game character while layered rigging remains a separate milestone", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /class="dragon-portrait"[^>]+src="\.\/assets\/银白龙姬与云灵伙伴\(2\)\.png"/);
  assert.match(html, /class="character-rig character-portrait" id="character"/);
  assert.doesNotMatch(html, /data-bone="head"/, "the flattened master portrait must not be misrepresented as separated bone layers");
});

test("world transforms compose parent scale before child translation", () => {
  const rig = new SkeletonRig([
    { name: "root", parent: null, x: 10, y: 20, scaleX: 2, scaleY: 3, rotation: 0 },
    { name: "child", parent: "root", x: 5, y: 7, scaleX: 0.5, scaleY: 2 }
  ]);
  assert.deepEqual(rig.getWorld("child"), {
    x: 20, y: 41, rotation: 0, scaleX: 1, scaleY: 6
  });
});

test("nested head and fringe rotations accumulate through the parent chain", () => {
  const rig = new SkeletonRig([
    { name: "root", parent: null },
    { name: "head", parent: "root", x: 4, y: 8, rotation: 10 },
    { name: "bang", parent: "head", x: 0, y: -6, rotation: -8 }
  ]);
  rig.setLocal("head", { rotation: 18 });
  rig.setLocal("bang", { rotation: -13 });
  const world = rig.getWorld("bang");
  assert.equal(world.rotation, 5);
  assert.ok(Math.abs(world.x - (4 + 6 * Math.sin(18 * Math.PI / 180))) < 1e-9);
  assert.ok(Math.abs(world.y - (8 - 6 * Math.cos(18 * Math.PI / 180))) < 1e-9);
});

test("all approved head and hair bones remain children of the head anchor", () => {
  const rig = new SkeletonRig();
  const expected = ["ear-left", "ear-right", "horn-left", "horn-right",
    "hair-back", "hair-side-left", "hair-side-right",
    "hair-bang-left", "hair-bang-right"];
  for (const name of expected) {
    assert.equal(rig.bones.get(name).parent, "head", name + " must follow head movement");
  }
});


test("facial expression overlay follows the registered head layer transform", async () => {
  const { CharacterAnimationController } = await import("../src/animation.js");
  const previousWindow = globalThis.window;
  globalThis.window = { matchMedia: () => ({ matches: true }) };
  try {
    const overlay = { style: {} };
    const root = { querySelector: () => overlay, classList: { remove() {}, add() {} } };
    const controller = new CharacterAnimationController(root);
    const head = { style: {} };
    controller.registerBone("head", head, "neck", {
      canvasWidth: 1254, canvasHeight: 1254, pivotX: 610, pivotY: 190
    });
    controller.applyPose({ head: { rotation: 18, x: 4, y: -6 } });
    assert.ok(overlay.style.transformOrigin.includes("48.6443381180223") && overlay.style.transformOrigin.includes("15.151515151515152"));
    assert.ok(overlay.style.transform.includes("rotate(18deg)"));
    assert.ok(overlay.style.transform.includes("translate("));
    assert.equal(overlay.style.transformOrigin, head.style.transformOrigin);
    assert.equal(overlay.style.width, "100%");
    assert.equal(overlay.style.height, "100%");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});


test("world matrices preserve affine shear from rotated non-uniform parent scale", () => {
  const rig = new SkeletonRig([
    { name: "root", parent: null, scaleX: 2, scaleY: 1, rotation: 90 },
    { name: "child", parent: "root", x: 5, y: 0, rotation: 45 }
  ]);
  const matrix = rig.getWorldMatrix("child");
  const root2 = Math.SQRT1_2;
  assert.ok(Math.abs(matrix.a + root2) < 1e-9);
  assert.ok(Math.abs(matrix.b - 2 * root2) < 1e-9);
  assert.ok(Math.abs(matrix.c + root2) < 1e-9);
  assert.ok(Math.abs(matrix.d + 2 * root2) < 1e-9);
  assert.ok(Math.abs(matrix.e) < 1e-9);
  assert.ok(Math.abs(matrix.f - 10) < 1e-9);
  assert.equal(rig.getWorldMatrix("missing"), null);
});


test("affine matrix helpers compose and invert transforms", async () => {
  const { multiplyAffineMatrices, invertAffineMatrix } = await import("../src/rig.js");
  const transform = { a: 0, b: 2, c:: -3, d: 0, e: 7, f: -4 };
  const inverse = invertAffineMatrix(transform);
  const identity = multiplyAffineMatrices(transform, inverse);
  for (const key of ["a", "b", "c", "d", "e", "f"]) {
    const expected = key === "a" || key === "d" ? 1 : 0;
    assert.ok(Math.abs(identity[key] - expected) < 1e-9, key);
  }
  assert.throws(() => invertAffineMatrix({ a: 1, b: 2, c: 2, d: 4, e: 0, f: 0 }), RangeError);
  assert.throws(() => multiplyAffineMatrices({}, transform), TypeError);
});

test("relative world matrix maps a bone from its captured bind matrix", () => {
  const rig = new SkeletonRig([
    { name: "root", parent: null, x: 10, y: 20, rotation: 15, scaleX: 1.2, scaleY: 0.8 },
    { name: "child", parent: "root", x: 5, y: 7, rotation: -8 }
  ]);
  const bind = rig.getWorldMatrix("child");
  rig.setLocal("root", { x: 22, rotation: 31 });
  const delta = rig.getRelativeWorldMatrix("child", bind);
  const mappedBind = multiplyForTest(delta, bind);
  const current = rig.getWorldMatrix("child");
  for (const key of ["a", "b", "c", "d", "e", "f"]) assert.ok(Math.abs(mappedBind[key] - current[key]) < 1e-9, key);
});

function multiplyForTest(left, right) {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f
  };
}
