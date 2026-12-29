import test from "node:test";
import assert from "node:assert/strict";
import {
  incrementStoredScore,
  toggleStoredCollection,
  createStorageEventHandler,
  SCORE_STORAGE_KEY
} from "../src/storage-coordination.js";
import { COLLECTION_STORAGE_KEY } from "../src/collection-store.js";

// Storage whose writes always fail, so both keys hold dirty in-memory
// fallbacks (score 2, collection ["standard"]) with absent raw values —
// the exact state where a cross-tab removal/clear is invisible to raw
// comparison and only the storage event can invalidate the fallback.
async function seededHandler() {
  const storage = {
    getItem() { return null; },
    setItem() { throw new Error("write blocked"); }
  };
  await incrementStoredScore({ locks: null, storage, currentScore: 0, points: 2 });
  await toggleStoredCollection({ locks: null, storage, currentCollection: [], id: "standard" });
  const refreshes = { score: 0, collection: 0 };
  const handler = createStorageEventHandler({
    storage,
    onScore() { refreshes.score += 1; },
    onCollection() { refreshes.collection += 1; }
  });
  return { storage, handler, refreshes };
}

// Probe whether each dirty fallback survived: a surviving score fallback
// accumulates 2 -> 4, an invalidated one restarts 0 -> 2; a surviving
// collection fallback toggles to ["full", "standard"], an invalidated one
// restarts to ["full"].
async function probe(storage) {
  const score = await incrementStoredScore({ locks: null, storage, currentScore: 2, points: 2 });
  const collection = await toggleStoredCollection({
    locks: null, storage, currentCollection: ["standard"], id: "full"
  });
  return { score: score.value, collection: [...collection.value].sort() };
}

test("storage event from a different storageArea is ignored entirely", async () => {
  const { storage, handler, refreshes } = await seededHandler();
  const otherArea = { getItem: () => null, setItem() {} };
  handler({ key: null, newValue: null, storageArea: otherArea });
  handler({ key: SCORE_STORAGE_KEY, newValue: null, storageArea: otherArea });
  assert.deepEqual(refreshes, { score: 0, collection: 0 });
  assert.deepEqual(await probe(storage), { score: 4, collection: ["full", "standard"] });
});

test("score-key removal invalidates only the score fallback and refreshes score", async () => {
  const { storage, handler, refreshes } = await seededHandler();
  handler({ key: SCORE_STORAGE_KEY, newValue: null, storageArea: storage });
  assert.deepEqual(refreshes, { score: 1, collection: 0 });
  assert.deepEqual(await probe(storage), { score: 2, collection: ["full", "standard"] });
});

test("collection-key removal invalidates only the collection fallback and refreshes collection", async () => {
  const { storage, handler, refreshes } = await seededHandler();
  handler({ key: COLLECTION_STORAGE_KEY, newValue: null, storageArea: storage });
  assert.deepEqual(refreshes, { score: 0, collection: 1 });
  assert.deepEqual(await probe(storage), { score: 4, collection: ["full"] });
});

test("clear (key === null) invalidates both fallbacks and refreshes both", async () => {
  const { storage, handler, refreshes } = await seededHandler();
  handler({ key: null, newValue: null, storageArea: storage });
  assert.deepEqual(refreshes, { score: 1, collection: 1 });
  assert.deepEqual(await probe(storage), { score: 2, collection: ["full"] });
});

test("unrelated-key events neither invalidate nor refresh", async () => {
  const { storage, handler, refreshes } = await seededHandler();
  handler({ key: "some-unrelated-key", newValue: null, storageArea: storage });
  handler({ key: "some-unrelated-key", newValue: "x", storageArea: storage });
  assert.deepEqual(refreshes, { score: 0, collection: 0 });
  assert.deepEqual(await probe(storage), { score: 4, collection: ["full", "standard"] });
});

test("normal writes refresh their side without invalidating the fallback", async () => {
  const { storage, handler, refreshes } = await seededHandler();
  handler({ key: SCORE_STORAGE_KEY, newValue: "10", storageArea: storage });
  handler({ key: COLLECTION_STORAGE_KEY, newValue: "[]", storageArea: storage });
  assert.deepEqual(refreshes, { score: 1, collection: 1 });
  assert.deepEqual(await probe(storage), { score: 4, collection: ["full", "standard"] });
});

test("events without storageArea still apply (identity check only when present)", async () => {
  const { storage, handler, refreshes } = await seededHandler();
  handler({ key: null, newValue: null });
  assert.deepEqual(refreshes, { score: 1, collection: 1 });
  assert.deepEqual(await probe(storage), { score: 2, collection: ["full"] });
});
