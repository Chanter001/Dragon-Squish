import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { REWARDS, getUnlockedRewards, getNextReward, getProgress } from "../src/rewards.js";

test("reward thresholds and descriptions are explicit and ordered", () => {
  assert.deepEqual(REWARDS.map(({ id, threshold }) => [id, threshold]), [
    ["encourage", 500],
    ["standard", 1000],
    ["full", 1500]
  ]);
  for (const reward of REWARDS) {
    assert.ok(reward.title.length > 0);
    assert.ok(reward.description.length > 0);
  }
});

test("rewards unlock exactly at their thresholds", () => {
  assert.deepEqual(getUnlockedRewards(498).map(item => item.id), []);
  assert.deepEqual(getUnlockedRewards(500).map(item => item.id), ["encourage"]);
  assert.deepEqual(getUnlockedRewards(998).map(item => item.id), ["encourage"]);
  assert.deepEqual(getUnlockedRewards(1000).map(item => item.id), ["encourage", "standard"]);
  assert.deepEqual(getUnlockedRewards(1500).map(item => item.id), ["encourage", "standard", "full"]);
});

test("next reward and progress are calculated within the current tier", () => {
  assert.equal(getNextReward(0).id, "encourage");
  assert.equal(getProgress(250), 50);
  assert.equal(getProgress(750), 50);
  assert.equal(getProgress(1250), 50);
  assert.equal(getNextReward(1500), null);
  assert.equal(getProgress(1500), 100);
});

test("progress never falls outside the visible range", () => {
  assert.equal(getProgress(-100), 0);
  assert.equal(getProgress(99999), 100);
});

test("every reward has a useful detail description and a real artwork file", () => {
  for (const reward of REWARDS) {
    assert.ok(reward.detail.length >= 20, `missing detail copy for ${reward.id}`);
    assert.ok(reward.asset?.endsWith(".webp"), `missing artwork path for ${reward.id}`);
    assert.equal(existsSync(new URL(`../${reward.asset.replace(/^\.\//, "")}`, import.meta.url)), true, `missing artwork file for ${reward.id}`);
  }
});
