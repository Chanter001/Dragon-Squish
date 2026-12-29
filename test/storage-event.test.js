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
// restarts to ["full"]. currentScore/currentCollection model an empty UI
// state and are only consulted when the storage read itself fails; here
// reads succeed (absent raw value), so an invalidated fallback bases the
// transaction on the parsed absent value (0 / []), never on these.
async function probe(storage) {
  const score = await incrementStoredScore({ locks: null, storage, currentScore: 0, points: 2 });
  const collection = await toggleStoredCollection({
    locks: null, storage, currentCollection: [], id: "full"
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

// Reflecting variant: external tabs mutate the raw map directly (local
// setItem still fails), so event sequences model the full storage
// lifecycle instead of dispatching events over an unchanged raw value.
async function seededReflectingHandler() {
  const raw = new Map();
  const storage = {
    getItem(key) { return raw.has(key) ? raw.get(key) : null; },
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
  return { raw, storage, handler, refreshes };
}

test("sequence: dirty absent key, external write adopted, later removal restarts", async () => {
  const { raw, storage, handler, refreshes } = await seededReflectingHandler();
  // External tab writes score 10; the dirty fallback (2, staleRaw null)
  // must not shadow it: the next transaction bases on 10, not 2.
  raw.set(SCORE_STORAGE_KEY, "10");
  handler({ key: SCORE_STORAGE_KEY, newValue: "10", storageArea: storage });
  const adopted = await incrementStoredScore({ locks: null, storage, currentScore: 2, points: 2 });
  assert.equal(adopted.value, 12);
  // External removal after that: fallback invalidated, restart from absent
  // instead of resurrecting the dirty 12.
  raw.delete(SCORE_STORAGE_KEY);
  handler({ key: SCORE_STORAGE_KEY, newValue: null, storageArea: storage });
  assert.deepEqual(refreshes, { score: 2, collection: 0 });
  const restarted = await incrementStoredScore({ locks: null, storage, currentScore: 12, points: 2 });
  assert.equal(restarted.value, 2);
});

test("sequence: dirty absent key, external write then removal without a local transaction", async () => {
  const { raw, storage, handler } = await seededReflectingHandler();
  raw.set(SCORE_STORAGE_KEY, "10");
  handler({ key: SCORE_STORAGE_KEY, newValue: "10", storageArea: storage });
  raw.delete(SCORE_STORAGE_KEY);
  handler({ key: SCORE_STORAGE_KEY, newValue: null, storageArea: storage });
  assert.deepEqual(await probe(storage), { score: 2, collection: ["full", "standard"] });
});

test("sequence: removal then external write adopts the written value", async () => {
  const { raw, storage, handler, refreshes } = await seededReflectingHandler();
  handler({ key: SCORE_STORAGE_KEY, newValue: null, storageArea: storage });
  raw.set(SCORE_STORAGE_KEY, "10");
  handler({ key: SCORE_STORAGE_KEY, newValue: "10", storageArea: storage });
  assert.deepEqual(refreshes, { score: 2, collection: 0 });
  const adopted = await incrementStoredScore({ locks: null, storage, currentScore: 0, points: 2 });
  assert.equal(adopted.value, 12);
});

test("sequence: remove one dirty key, then clear drops the other too", async () => {
  const { storage, handler, refreshes } = await seededHandler();
  handler({ key: SCORE_STORAGE_KEY, newValue: null, storageArea: storage });
  handler({ key: null, newValue: null, storageArea: storage });
  assert.deepEqual(refreshes, { score: 2, collection: 1 });
  assert.deepEqual(await probe(storage), { score: 2, collection: ["full"] });
});

test("storage access unavailable: null-storage fallback accumulates, area-less clear invalidates it", async () => {
  // Unique keys isolate the shared no-storage fallback bucket from other tests.
  const scoreKey = "audit-null-storage-score";
  const collectionKey = "audit-null-storage-collection";
  const first = await incrementStoredScore({ locks: null, storage: null, currentScore: 0, points: 2, key: scoreKey });
  assert.deepEqual(first, { value: 2, persisted: false });
  const second = await incrementStoredScore({ locks: null, storage: null, currentScore: 0, points: 2, key: scoreKey });
  assert.equal(second.value, 4);
  const refreshes = { score: 0, collection: 0 };
  const handler = createStorageEventHandler({
    storage: null, scoreKey, collectionKey,
    onScore() { refreshes.score += 1; },
    onCollection() { refreshes.collection += 1; }
  });
  // No storageArea to verify against: the clear still applies.
  handler({ key: null, newValue: null });
  assert.deepEqual(refreshes, { score: 1, collection: 1 });
  const restarted = await incrementStoredScore({ locks: null, storage: null, currentScore: 0, points: 2, key: scoreKey });
  assert.equal(restarted.value, 2);
});

test("null storage: events carrying any storageArea are ignored entirely", async () => {
  // With storage access failed (storage === null) the handler cannot
  // establish that an event's storageArea is the area this page meant to
  // observe, so clear/removal/write events from an unverifiable area must
  // neither invalidate the no-storage fallback nor fire refresh callbacks
  // (which would re-read unavailable storage and display defaults).
  const scoreKey = "audit-null-storage-foreign-score";
  const collectionKey = "audit-null-storage-foreign-collection";
  await incrementStoredScore({ locks: null, storage: null, currentScore: 0, points: 2, key: scoreKey });
  await toggleStoredCollection({ locks: null, storage: null, currentCollection: [], id: "standard", key: collectionKey });
  const refreshes = { score: 0, collection: 0 };
  const handler = createStorageEventHandler({
    storage: null, scoreKey, collectionKey,
    onScore() { refreshes.score += 1; },
    onCollection() { refreshes.collection += 1; }
  });
  const foreignArea = { getItem: () => null, setItem() {} };
  handler({ key: null, newValue: null, storageArea: foreignArea });
  handler({ key: scoreKey, newValue: null, storageArea: foreignArea });
  handler({ key: collectionKey, newValue: null, storageArea: foreignArea });
  handler({ key: scoreKey, newValue: "10", storageArea: foreignArea });
  assert.deepEqual(refreshes, { score: 0, collection: 0 });
  // Fallbacks survived: score accumulates 2 -> 4, collection keeps standard.
  const score = await incrementStoredScore({ locks: null, storage: null, currentScore: 0, points: 2, key: scoreKey });
  assert.equal(score.value, 4);
  const collection = await toggleStoredCollection({ locks: null, storage: null, currentCollection: [], id: "full", key: collectionKey });
  assert.deepEqual([...collection.value].sort(), ["full", "standard"]);
  // Clean the shared no-storage bucket for other tests.
  handler({ key: null, newValue: null });
});
