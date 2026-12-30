import test from "node:test";
import assert from "node:assert/strict";
import { REWARDS, getUnlockedRewards, getNextReward, getProgress, getProgressDetails, resolveRewardAsset } from "../src/rewards.js";
import { readFile } from "node:fs/promises";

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

test("1000/1500 rewards ship finished illustration assets that decode to WebP", async () => {
  const version = "20261229-reward-refresh";
  const expected = { standard: "standard-1000", full: "full-1500" };
  for (const [id, name] of Object.entries(expected)) {
    const reward = REWARDS.find(item => item.id === id);
    assert.match(reward.detail, /正式插画已解锁/);
    assert.match(reward.detail, /粉色长发/ , `${id} copy must describe the approved pink-haired dragon girl`);
    assert.match(reward.detail, /紫色龙角/ , `${id} copy must preserve the approved purple-horn character design`);
    assert.doesNotMatch(reward.detail, /银白龙姬/ , `${id} copy must not refer to the obsolete silver-white character concept`);
    assert.ok(reward.asset.startsWith(`./assets/rewards/${name}.webp.b64?v=${version}`));
    for (const suffix of [".webp.b64", "-source.webp.b64"]) {
      const encoded = await readFile(new URL(`../assets/rewards/${name}${suffix}`, import.meta.url), "utf8");
      const bytes = Buffer.from(encoded.replace(/\s+/g, ""), "base64");
      assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF", `${name}${suffix} must be a WebP container`);
      assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP", `${name}${suffix} must be WebP`);
      assert.ok(bytes.length > 50000, `${name}${suffix} must be a real illustration, not a placeholder`);
    }
  }
});

test("resolveRewardAsset decodes .webp.b64 transport and passes plain paths through", async () => {
  const reward = REWARDS.find(item => item.id === "standard");
  const encoded = await readFile(new URL("../assets/rewards/standard-1000.webp.b64", import.meta.url), "utf8");
  const src = await resolveRewardAsset(reward, async () => ({ ok: true, text: async () => encoded }));
  assert.ok(src.startsWith("data:image/webp;base64,"));
  assert.equal(await resolveRewardAsset({ asset: "./x.png" }), "./x.png");
  assert.equal(await resolveRewardAsset({ asset: null }), null);
  assert.equal(await resolveRewardAsset(reward, async () => ({ ok: false })), null);
});

test("every reward has complete copy; only the 500 encouragement stays asset-free", () => {
  for (const reward of REWARDS) {
    assert.ok(reward.detail.length >= 20, `missing detail copy for ${reward.id}`);
  }
  assert.equal(REWARDS[0].asset, null);
});
