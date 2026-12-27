import test from "node:test";
import assert from "node:assert/strict";
import { REWARDS, getUnlockedRewards, getNextReward, getProgress, getProgressDetails } from "../src/rewards.js";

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
  assert.deepEqual(getUnlockedRewards(499).map(item => item.id), []);
  assert.deepEqual(getUnlockedRewards(500).map(item => item.id), ["encourage"]);
  assert.deepEqual(getUnlockedRewards(998).map(item => item.id), ["encourage"]);
  assert.deepEqual(getUnlockedRewards(999).map(item => item.id), ["encourage"]);
  assert.deepEqual(getUnlockedRewards(1000).map(item => item.id), ["encourage", "standard"]);
  assert.deepEqual(getUnlockedRewards(1500).map(item => item.id), ["encourage", "standard", "full"]);
});

test("next reward and progress are calculated within the current tier", () => {
  assert.equal(getNextReward(0).id, "encourage");
  assert.equal(getNextReward(499).id, "encourage");
  assert.equal(getNextReward(500).id, "standard");
  assert.equal(getNextReward(999).id, "standard");
  assert.equal(getNextReward(1000).id, "full");
  assert.equal(getProgress(0), 0);
  assert.equal(getProgress(250), 50);
  assert.equal(getProgress(499), 99.8);
  assert.equal(getProgress(500), 0);
  assert.equal(getProgress(750), 50);
  assert.equal(getProgress(999), 99.8);
  assert.equal(getProgress(1000), 0);
  assert.equal(getProgress(1250), 50);
  assert.equal(getProgress(1499), 99.8);
  assert.equal(getNextReward(1500), null);
  assert.equal(getProgress(1500), 100);
});

test("progress details show exact remaining points and taps for each reward tier", () => {
  assert.deepEqual(getProgressDetails(498), { nextReward: REWARDS[0], remainingPoints: 2, tapsRemaining: 1, progress: 99.6 });
  assert.deepEqual(getProgressDetails(506), { nextReward: REWARDS[1], remainingPoints: 494, tapsRemaining: 247, progress: 1.2 });
  assert.deepEqual(getProgressDetails(1499), { nextReward: REWARDS[2], remainingPoints: 1, tapsRemaining: 1, progress: 99.8 });
  assert.deepEqual(getProgressDetails(1500), { nextReward: null, remainingPoints: 0, tapsRemaining: 0, progress: 100 });
});

test("progress never falls outside the visible range", () => {
  assert.equal(getProgress(-100), 0);
  assert.equal(getProgress(99999), 100);
});

test("unlocked illustration rewards clearly distinguish qualification from finished artwork", () => {
  for (const id of ["standard", "full"]) {
    const reward = REWARDS.find(item => item.id === id);
    assert.match(reward.detail, /正式插画仍在制作中/);
    assert.match(reward.detail, /完成后会在这里开放查看与收藏/);
    assert.equal(reward.asset, null);
  }
});

test("every reward has complete copy and keeps placeholder artwork disabled until final art is ready", () => {
  for (const reward of REWARDS) {
    assert.ok(reward.detail.length >= 20, `missing detail copy for ${reward.id}`);
    assert.equal(reward.asset, null, `placeholder artwork must stay disabled for ${reward.id}`);
  }
});
