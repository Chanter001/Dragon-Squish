import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DRAGON_GIRL_SKELETON, SkeletonRig } from "../src/rig.js";

const assertClose = (actual, expected, epsilon = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be within ${epsilon} of ${expected}`);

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
  const world = rig.getWorld("child");
  assert.equal(world.x, 20);
  assert.equal(world.y, 41);
  assert.equal(world.rotation, 0);
  assert.equal(world.scaleX, 1);
  assert.equal(world.scaleY, 6);
  assertClose(world.a, 1);
  assertClose(world.b, 0);
  assertClose(world.c, 0);
  assertClose(world.d, 6);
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
  assertClose(world.rotation, 5);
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
    assert.ok(overlay.style.transform.includes("matrix("));
    assert.ok(overlay.style.transform.includes("translate("));
    assert.equal(overlay.style.transformOrigin, head.style.transformOrigin);
    assert.equal(overlay.style.width, "100%");
    assert.equal(overlay.style.height, "100%");
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});


test("skeleton rejects disconnected roots and invalid bind transforms", () => {
  assert.throws(() => new SkeletonRig([
    { name: "root-a", parent: null },
    { name: "root-b", parent: null }
  ]), /exactly one root/);
  assert.throws(() => new SkeletonRig([
    { name: "root", parent: null },
    { name: "child", parent: "root", rotation: Number.NaN }
  ]), /Invalid rotation/);
  assert.throws(() => new SkeletonRig([
    { name: "root", parent: null, scaleX: 0 }
  ]), /cannot have zero scaleX/);
});

test("default 35-bone skeleton has one connected root and finite nonzero bind transforms", () => {
  const rig = new SkeletonRig();
  const roots = [...rig.bones.values()].filter(bone => bone.parent === null);
  assert.equal(roots.length, 1);
  assert.equal(roots[0].name, "root");
  for (const bone of rig.bones.values()) {
    for (const value of Object.values(bone.local)) assert.ok(Number.isFinite(value));
    assert.notEqual(bone.local.scaleX, 0);
    assert.notEqual(bone.local.scaleY, 0);
  }
});


test("runtime transforms reject zero scale without corrupting the previous pose", () => {
  const rig = new SkeletonRig();
  const before = rig.getLocal("head");
  assert.throws(() => rig.setLocal("head", { scaleX: 0 }), /zero scaleX/);
  assert.throws(() => rig.setLocal("head", { scaleY: 0 }), /zero scaleY/);
  assert.deepEqual(rig.getLocal("head"), before);
});

test("arm, forearm and hand rotations propagate continuously through the chain", () => {
  const rig = new SkeletonRig();
  rig.setLocal("arm-left", { rotation: 18 });
  rig.setLocal("forearm-left", { rotation: -6 });
  rig.setLocal("hand-left", { rotation: 12 });
  assertClose(rig.getWorld("arm-left").rotation, 18);
  assertClose(rig.getWorld("forearm-left").rotation, 12);
  assertClose(rig.getWorld("hand-left").rotation, 24);
  for (const name of ["arm-left", "forearm-left", "hand-left"]) {
    const world = rig.getWorld(name);
    assert.ok(Object.values(world).every(Number.isFinite), name + " world transform must remain finite");
  }
});

test("head rotation carries horns and fringe while preserving their local offsets", () => {
  const rig = new SkeletonRig();
  rig.setLocal("head", { rotation: 20 });
  const horn = rig.getWorld("horn-left");
  const bang = rig.getWorld("hair-bang-right");
  assert.equal(horn.rotation, 4);
  assert.equal(bang.rotation, 28);
  assert.ok(Math.abs(horn.x - (rig.getWorld("head").x - 27 * Math.cos(20 * Math.PI / 180) + 48 * Math.sin(20 * Math.PI / 180))) < 1e-9);
  assert.ok(Object.values(bang).every(Number.isFinite));
});

test("tail base, middle and tip accumulate rotations along the full chain", () => {
  const rig = new SkeletonRig();
  rig.setLocal("tail-base", { rotation: 40 });
  rig.setLocal("tail-mid", { rotation: 25 });
  rig.setLocal("tail-tip", { rotation: -15 });
  assert.equal(rig.getWorld("tail-base").rotation, 40);
  assert.equal(rig.getWorld("tail-mid").rotation, 65);
  assert.equal(rig.getWorld("tail-tip").rotation, 50);
  assert.ok(Object.values(rig.getWorld("tail-tip")).every(Number.isFinite));
});

test("left and right wings remain independently controllable from the chest anchor", () => {
  const rig = new SkeletonRig();
  rig.setLocal("wing-left", { rotation: -30, scaleY: 1.1 });
  rig.setLocal("wing-right", { rotation: 30, scaleY: 1.1 });
  const left = rig.getWorld("wing-left");
  const right = rig.getWorld("wing-right");
  assertClose(left.rotation, -30);
  assertClose(right.rotation, 30);
  assert.equal(left.scaleY, 1.1);
  assert.equal(right.scaleY, 1.1);
  assert.ok(left.x < 0 && right.x > 0);
});


test("setLocal validates a complete patch before changing any transform", () => {
  const rig = new SkeletonRig();
  const before = rig.getLocal("head");
  assert.throws(() => rig.setLocal("head", { x: 25, rotation: Number.NaN }), TypeError);
  assert.throws(() => rig.setLocal("head", { y: 12, scaleX: 0 }), RangeError);
  assert.deepEqual(rig.getLocal("head"), before);
});

test("world matrices preserve shear from a rotated child under non-uniform parent scale", () => {
  const rig = new SkeletonRig([
    { name: "root", parent: null, scaleX: 2, scaleY: 1 },
    { name: "child", parent: "root", rotation: 45 }
  ]);
  const world = rig.getWorld("child");
  assert.ok(Math.abs(world.a - Math.SQRT2) < 1e-9);
  assert.ok(Math.abs(world.b - Math.SQRT1_2) < 1e-9);
  assert.ok(Math.abs(world.c + Math.SQRT2) < 1e-9);
  assert.ok(Math.abs(world.d - Math.SQRT1_2) < 1e-9);
  const columnDot = world.a * world.c + world.b * world.d;
  assert.ok(Math.abs(columnDot + 1.5) < 1e-9, "non-orthogonal columns prove shear is retained");
});

test("world matrices compose nested translations through scaled and rotated ancestors", () => {
  const rig = new SkeletonRig([
    { name: "root", parent: null, x: 10, y: 20, rotation: 90, scaleX: 2, scaleY: 3 },
    { name: "child", parent: "root", x: 5, y: 0 },
    { name: "leaf", parent: "child", x: 0, y: 4 }
  ]);
  const world = rig.getWorld("leaf");
  assert.ok(Math.abs(world.x - (-2)) < 1e-9);
  assert.ok(Math.abs(world.y - 30) < 1e-9);
});

test("world matrix fields are finite and do not mutate authored local transforms", () => {
  const rig = new SkeletonRig();
  const before = rig.getLocal("hair-bang-left");
  const world = rig.getWorld("hair-bang-left");
  assert.ok(["a", "b", "c", "d", "x", "y"].every(key => Number.isFinite(world[key])));
  assert.deepEqual(rig.getLocal("hair-bang-left"), before);
});


test("game starts idle motion only after portrait layer loading settles", async () => {
  const game = await readFile(new URL("../src/game.js", import.meta.url), "utf8");
  const load = game.indexOf('import("./portrait-layer-loader.js?v=20261230-rig-fallback")');
  const ready = game.indexOf(".finally(()=>animation.startIdleLoop())");
  const registration = game.indexOf('ui.character.querySelectorAll("[data-bone]")');
  assert.ok(load >= 0 && ready > load, "idle must start after the asynchronous portrait loader");
  assert.ok(registration < load && load < ready, "static rig anchors register before layer loading and idle startup");
  const idleCalls = [...game.matchAll(/animation\.startIdleLoop\(\)/g)].map(match => match.index);
  assert.equal(idleCalls.length, 2, "one deferred initial startup and one round-reset restart");
  assert.ok(idleCalls[0] > ready && idleCalls[1] > idleCalls[0],
    "neither idle startup may run before the portrait loader settles");
});


test("portrait workbench bone list and parent labels stay synchronized with the runtime skeleton", async () => {
  const workbench = await readFile(new URL("../tools/portrait-layer-workbench.html", import.meta.url), "utf8");
  const match = /const bones=\[([\s\S]*?)\];/.exec(workbench);
  assert.ok(match, "workbench must declare its bone list");
  const listed = [...match[1].matchAll(/\["([^"]+)",\s*"([^"]+)"\]/g)]
    .map(([, name, parent]) => ({ name, parent: parent === "—" ? null : parent }));
  const canonical = DRAGON_GIRL_SKELETON.map(({ name, parent }) => ({ name, parent }));
  assert.deepEqual(listed, canonical,
    "workbench order and parent labels must match the runtime 35-bone skeleton exactly");
});
