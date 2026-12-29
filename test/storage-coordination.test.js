import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  incrementStoredScore,
  toggleStoredCollection,
  invalidateStoredFallback,
  invalidateAllStoredFallbacks
} from "../src/storage-coordination.js";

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

test("write-only storage failure accumulates score in memory and recovers", async () => {
  const values = new Map([["dragon-squish-total-v1", "18"]]);
  let writesBlocked = true;
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem(key, value) { if (writesBlocked) throw new Error("quota"); values.set(key, String(value)); }
  };
  const first = await incrementStoredScore({ locks: null, storage, currentScore: 18, points: 2 });
  assert.deepEqual(first, { value: 20, persisted: false });
  const second = await incrementStoredScore({ locks: null, storage, currentScore: 20, points: 2 });
  assert.deepEqual(second, { value: 22, persisted: false });
  writesBlocked = false;
  const recovered = await incrementStoredScore({ locks: null, storage, currentScore: 22, points: 2 });
  assert.deepEqual(recovered, { value: 24, persisted: true });
  assert.equal(values.get("dragon-squish-total-v1"), "24");
  values.clear();
  const afterClear = await incrementStoredScore({ locks: null, storage, currentScore: 24, points: 2 });
  assert.equal(afterClear.value, 2);
});

test("write-only storage failure accumulates collection in memory and recovers", async () => {
  const values = new Map([["dragon-squish-collection-v1", "[]"]]);
  let writesBlocked = true;
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem(key, value) { if (writesBlocked) throw new Error("quota"); values.set(key, String(value)); }
  };
  const first = await toggleStoredCollection({ locks: null, storage, currentCollection: [], id: "standard" });
  assert.deepEqual(first, { value: ["standard"], persisted: false });
  const second = await toggleStoredCollection({ locks: null, storage, currentCollection: ["standard"], id: "full" });
  assert.deepEqual(second.value.sort(), ["full", "standard"]);
  assert.equal(second.persisted, false);
  writesBlocked = false;
  const recovered = await toggleStoredCollection({ locks: null, storage, currentCollection: second.value, id: "standard" });
  assert.deepEqual(recovered, { value: ["full"], persisted: true });
  assert.equal(values.get("dragon-squish-collection-v1"), JSON.stringify(["full"]));
  values.clear();
  const afterClear = await toggleStoredCollection({ locks: null, storage, currentCollection: ["full"], id: "standard" });
  assert.deepEqual(afterClear.value, ["standard"]);
});

test("external clear while writes are blocked does not resurrect dirty score", async () => {
  const values = new Map([["dragon-squish-total-v1", "18"]]);
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem() { throw new Error("quota"); }
  };
  await incrementStoredScore({ locks: null, storage, currentScore: 18, points: 2 });
  values.clear();
  const result = await incrementStoredScore({ locks: null, storage, currentScore: 20, points: 2 });
  assert.equal(result.value, 2);
});

// Regression: absent key (raw null) -> failed write (dirty, staleRaw null)
// -> another tab clears storage (raw still null). Raw comparison cannot
// see that clear, so the storage-event invalidation must drop the dirty
// fallback instead of resurrecting it on the next operation.
function createWriteBlockedStorage(values = new Map()) {
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem() { throw new Error("quota"); },
    values
  };
}

test("absent score key, failed write, then external clear does not resurrect dirty score", async () => {
  const storage = createWriteBlockedStorage();
  const first = await incrementStoredScore({ locks: null, storage, currentScore: 0, points: 2 });
  assert.deepEqual(first, { value: 2, persisted: false });
  const second = await incrementStoredScore({ locks: null, storage, currentScore: 2, points: 2 });
  assert.deepEqual(second, { value: 4, persisted: false });
  // Another tab clears storage; the absent key's raw value stays null.
  // The game observes the storage event (key === null) and invalidates all.
  storage.values.clear();
  assert.equal(invalidateAllStoredFallbacks(storage), 1);
  // The game also reloads its in-memory score from the cleared storage.
  const afterClear = await incrementStoredScore({ locks: null, storage, currentScore: 0, points: 2 });
  assert.deepEqual(afterClear, { value: 2, persisted: false });
});

test("absent collection key, failed write, then external clear does not resurrect dirty collection", async () => {
  const storage = createWriteBlockedStorage();
  const first = await toggleStoredCollection({ locks: null, storage, currentCollection: [], id: "standard" });
  assert.deepEqual(first, { value: ["standard"], persisted: false });
  const second = await toggleStoredCollection({ locks: null, storage, currentCollection: ["standard"], id: "full" });
  assert.deepEqual(second.value.sort(), ["full", "standard"]);
  assert.equal(second.persisted, false);
  storage.values.clear();
  assert.equal(invalidateAllStoredFallbacks(storage), 1);
  const afterClear = await toggleStoredCollection({ locks: null, storage, currentCollection: [], id: "full" });
  assert.deepEqual(afterClear, { value: ["full"], persisted: false });
});

test("invalidating one absent key leaves the other key's dirty fallback intact", async () => {
  const storage = createWriteBlockedStorage();
  await incrementStoredScore({ locks: null, storage, currentScore: 0, points: 2 });
  await toggleStoredCollection({ locks: null, storage, currentCollection: [], id: "standard" });
  // Score-key removal event invalidates only the score fallback.
  assert.equal(invalidateStoredFallback(storage, "dragon-squish-total-v1"), true);
  const score = await incrementStoredScore({ locks: null, storage, currentScore: 0, points: 2 });
  assert.equal(score.value, 2);
  // Collection dirty fallback still accumulates from memory.
  const collection = await toggleStoredCollection({ locks: null, storage, currentCollection: ["standard"], id: "full" });
  assert.deepEqual(collection.value.sort(), ["full", "standard"]);
  assert.equal(collection.persisted, false);
});

test("invalidating an unrelated key does not drop dirty score or collection fallbacks", async () => {
  const storage = createWriteBlockedStorage();
  await incrementStoredScore({ locks: null, storage, currentScore: 0, points: 2 });
  await toggleStoredCollection({ locks: null, storage, currentCollection: [], id: "standard" });
  assert.equal(invalidateStoredFallback(storage, "some-unrelated-key"), false);
  const score = await incrementStoredScore({ locks: null, storage, currentScore: 2, points: 2 });
  assert.equal(score.value, 4);
  const collection = await toggleStoredCollection({ locks: null, storage, currentCollection: ["standard"], id: "full" });
  assert.deepEqual(collection.value.sort(), ["full", "standard"]);
});

test("game storage listener invalidates on removal and clear, not unrelated keys", async () => {
  const game = await readFile(new URL("../src/game.js", import.meta.url), "utf8");
  assert.match(game, /invalidateAllStoredFallbacks\(storage\)/);
  assert.match(game, /event\.key===null\)invalidateAllStoredFallbacks/);
  assert.match(
    game,
    /event\.newValue===null&&\(event\.key===STORAGE_KEY\|\|event\.key===COLLECTION_STORAGE_KEY\)\)invalidateStoredFallback\(storage,event\.key\)/
  );
});

test("incrementStoredScore saturates at MAX_SAFE_INTEGER on the runtime path", async () => {
  const max = Number.MAX_SAFE_INTEGER;
  for (const [stored, points] of [[String(max - 2), 2], [String(max), 2], [String(max), max]]) {
    const storage = createStorage({ "dragon-squish-total-v1": stored });
    const result = await incrementStoredScore({ locks: null, storage, currentScore: 0, points });
    assert.equal(result.value, max);
    assert.equal(storage.getItem("dragon-squish-total-v1"), String(max));
  }
});

test("incrementStoredScore rejects invalid points without touching storage", async () => {
  const backing = createStorage({ "dragon-squish-total-v1": "42" });
  let getCalls = 0;
  let setCalls = 0;
  const storage = {
    getItem(key) { getCalls += 1; return backing.getItem(key); },
    setItem(key, value) { setCalls += 1; backing.setItem(key, value); }
  };
  for (const points of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "2", null, undefined]) {
    await assert.rejects(
      incrementStoredScore({ locks: null, storage, currentScore: 42, points }),
      /non-negative safe integer/
    );
    assert.equal(getCalls, 0, `getItem called for invalid points ${String(points)}`);
    assert.equal(setCalls, 0, `setItem called for invalid points ${String(points)}`);
  }
  assert.equal(backing.getItem("dragon-squish-total-v1"), "42");
});
