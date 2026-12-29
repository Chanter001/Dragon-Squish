import test from "node:test";
import assert from "node:assert/strict";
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

test("reward names and content stay aligned with the three product milestones", () => {
  assert.deepEqual(REWARDS.map(({ id, title }) => [id, title]), [
    ["encourage", "再接再厉"],
    ["standard", "普通版龙娘"],
    ["full", "丰满版龙娘"]
  ]);
  const encouragement = REWARDS.find(item => item.id === "encourage");
  assert.match(encouragement.detail, /专属鼓励|第一阶段挑战/);
  assert.equal(encouragement.asset, null, "500-point reward is a message, not an illustration");
  assert.match(REWARDS.find(item => item.id === "standard").detail, /普通版龙娘/);
  assert.match(REWARDS.find(item => item.id === "full").detail, /丰满版龙娘/);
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
