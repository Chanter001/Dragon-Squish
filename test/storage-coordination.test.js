import test from "node:test";
import assert from "node:assert/strict";
import { incrementStoredScore, toggleStoredCollection } from "../src/storage-coordination.js";

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    clear() { values.clear(); },
    values
  };
}

function createLocks() {
  let tail = Promise.resolve();
  return {
    request(_name, callback) {
      const result = tail.then(callback);
      tail = result.catch(() => {});
      return result;
    }
  };
}

test("isolated tab modules lose a stale score update without a shared lock", async () => {
  const storage = createStorage({ "dragon-squish-total-v1": "100" });
  let reads = 0;
  const racingStorage = {
    getItem(key) {
      if (key === "dragon-squish-total-v1" && reads++ < 2) return "100";
      return storage.getItem(key);
    },
    setItem: (key, value) => storage.setItem(key, value)
  };
  const tabA = await import("../src/storage-coordination.js?tab=score-a");
  const tabB = await import("../src/storage-coordination.js?tab=score-b");
  const [a, b] = await Promise.all([
    tabA.incrementStoredScore({ locks: null, storage: racingStorage, currentScore: 100, points: 2 }),
    tabB.incrementStoredScore({ locks: null, storage: racingStorage, currentScore: 100, points: 2 })
  ]);
  assert.deepEqual([a.value, b.value], [102, 102]);
  assert.equal(storage.getItem("dragon-squish-total-v1"), "102");
});

test("isolated tab modules preserve both score increments with a shared lock", async () => {
  const storage = createStorage({ "dragon-squish-total-v1": "100" });
  const locks = createLocks();
  const tabA = await import("../src/storage-coordination.js?tab=locked-score-a");
  const tabB = await import("../src/storage-coordination.js?tab=locked-score-b");
  const [a, b] = await Promise.all([
    tabA.incrementStoredScore({ locks, storage, currentScore: 100, points: 2 }),
    tabB.incrementStoredScore({ locks, storage, currentScore: 100, points: 2 })
  ]);
  assert.deepEqual([a.value, b.value].sort((x, y) => x - y), [102, 104]);
  assert.equal(storage.getItem("dragon-squish-total-v1"), "104");
});

test("isolated tab modules preserve different collection additions with a shared lock", async () => {
  const storage = createStorage();
  const locks = createLocks();
  const tabA = await import("../src/storage-coordination.js?tab=collection-a");
  const tabB = await import("../src/storage-coordination.js?tab=collection-b");
  await Promise.all([
    tabA.toggleStoredCollection({ locks, storage, currentCollection: [], id: "standard" }),
    tabB.toggleStoredCollection({ locks, storage, currentCollection: [], id: "full" })
  ]);
  assert.deepEqual(JSON.parse(storage.getItem("dragon-squish-collection-v1")).sort(), ["full", "standard"]);
});

test("same-item double toggle serializes to the original state", async () => {
  const storage = createStorage({ "dragon-squish-collection-v1": "[]" });
  const locks = createLocks();
  await Promise.all([
    toggleStoredCollection({ locks, storage, currentCollection: [], id: "standard" }),
    toggleStoredCollection({ locks, storage, currentCollection: [], id: "standard" })
  ]);
  assert.deepEqual(JSON.parse(storage.getItem("dragon-squish-collection-v1")), []);
});

test("missing and rejected Web Locks use fresh-read best-effort fallback", async () => {
  const storage = createStorage({ "dragon-squish-total-v1": "40" });
  const first = await incrementStoredScore({ locks: null, storage, currentScore: 900, points: 2 });
  assert.equal(first.value, 42);
  const rejected = await incrementStoredScore({
    locks: { request: async () => { throw new Error("lock denied"); } },
    storage, currentScore: 900, points: 2
  });
  assert.equal(rejected.value, 44);
  assert.equal(storage.getItem("dragon-squish-total-v1"), "44");
});

test("storage exceptions keep the game responsive and report unpersisted values", async () => {
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  const score = await incrementStoredScore({ locks: null, storage: broken, currentScore: 18, points: 2 });
  assert.equal(score.value, 20);
  assert.equal(score.persisted, false);
  const collection = await toggleStoredCollection({ locks: null, storage: broken, currentCollection: [], id: "full" });
  assert.deepEqual(collection.value, ["full"]);
  assert.equal(collection.persisted, false);
});

test("a running tab cannot resurrect its stale score after storage clear", async () => {
  const storage = createStorage({ "dragon-squish-total-v1": "800" });
  storage.clear();
  const result = await incrementStoredScore({
    locks: createLocks(), storage, currentScore: 800, points: 2
  });
  assert.equal(result.value, 2);
  assert.equal(storage.getItem("dragon-squish-total-v1"), "2");
});

test("same-tab operations remain ordered when storage is unavailable", async () => {
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  let inMemoryScore = 10;
  const update = () => incrementStoredScore({
    locks: null, storage: broken, currentScore: () => inMemoryScore, points: 2
  }).then(result => { inMemoryScore = result.value; return result; });
  await Promise.all([update(), update(), update()]);
  assert.equal(inMemoryScore, 16);
});

test("same-tab collection changes remain ordered when storage is unavailable", async () => {
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  let collection = [];
  const update = id => toggleStoredCollection({
    locks: null, storage: broken, currentCollection: () => collection, id
  }).then(result => { collection = result.value; return result; });
  await Promise.all([update("standard"), update("full")]);
  assert.deepEqual(collection.sort(), ["full", "standard"]);
});
