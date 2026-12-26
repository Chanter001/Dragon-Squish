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
