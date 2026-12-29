import { parseTotalScore } from "./score-store.js";
import { parseCollection, toggleCollectionItem, COLLECTION_STORAGE_KEY } from "./collection-store.js";

export const SCORE_STORAGE_KEY = "dragon-squish-total-v1";
export const STORAGE_LOCK_NAME = "dragon-squish-storage-v1";
let localQueue = Promise.resolve();

// Storage can fail after the page has already accumulated progress. Keep the
// last committed in-memory value here, inside the serialized transaction,
// rather than relying on the caller's later promise continuation to update it.
const fallbackByStorage = new WeakMap();
const fallbackWithoutStorage = new Map();

function fallbackBucket(storage) {
  if (storage && (typeof storage === "object" || typeof storage === "function")) {
    let bucket = fallbackByStorage.get(storage);
    if (!bucket) {
      bucket = new Map();
      fallbackByStorage.set(storage, bucket);
    }
    return bucket;
  }
  return fallbackWithoutStorage;
}

function serializeLocally(operation) {
  const result = localQueue.then(operation);
  localQueue = result.catch(() => {});
  return result;
}

async function withStorageLock(locks, operation) {
  if (!locks || typeof locks.request !== "function") return serializeLocally(() => operation());
  let entered = false;
  try {
    return await locks.request(STORAGE_LOCK_NAME, async () => {
      entered = true;
      return serializeLocally(() => operation());
    });
  } catch (error) {
    // A rejected request before callback entry means locking was unavailable.
    // Do not retry a transaction that already entered and may have committed.
    if (entered) throw error;
    return serializeLocally(() => operation());
  }
}

function readValue(storage, key) {
  try { return { ok: true, value: storage.getItem(key) }; }
  catch { return { ok: false, value: null }; }
}

function writeValue(storage, key, value) {
  try { storage.setItem(key, value); return true; }
  catch { return false; }
}

// Bucket entries: { value, dirty, staleRaw }. dirty means value is newer
// than storage because setItem failed while getItem still returned the
// stale raw value recorded in staleRaw. While storage still shows exactly
// staleRaw, the in-memory value is the base; any other raw value means an
// external write or a real clear happened and storage wins.
//
// One case raw comparison cannot see: the key was absent (staleRaw null),
// the write failed, then another tab cleared storage. The raw value is
// still null, so equality alone would resurrect the dirty value. The
// storage event is the only signal for that clear/removal, so the caller
// must invalidate the fallback entry when it observes one. Invalidating
// drops the entry; the next transaction re-reads storage (absent parses
// as the empty value) instead of reusing the dirty in-memory value.
export function invalidateStoredFallback(storage, key) {
  return fallbackBucket(storage).delete(key);
}

export function invalidateAllStoredFallbacks(storage) {
  const bucket = fallbackBucket(storage);
  const cleared = bucket.size;
  bucket.clear();
  return cleared;
}

// Cross-tab storage-event handling, extracted from game.js so the exact
// listener logic is behaviorally testable:
// - events carrying a storageArea other than the observed storage are
//   ignored entirely, including when storage access failed and storage is
//   null: identity cannot be established then, so an unverifiable area must
//   neither invalidate the no-storage fallback nor fire refresh callbacks
//   that would re-read unavailable storage and display defaults. Events
//   with no storageArea (synthetic/legacy) still apply;
// - a full clear (key === null) invalidates every fallback and refreshes
//   both score and collection;
// - removal (newValue === null) of the score/collection key invalidates
//   only that key's fallback and refreshes only that side;
// - a normal write to either key refreshes that side without invalidating;
// - unrelated keys neither invalidate nor refresh.
export function createStorageEventHandler({ storage, scoreKey = SCORE_STORAGE_KEY, collectionKey = COLLECTION_STORAGE_KEY, onScore, onCollection }) {
  return function handleStorageEvent(event) {
    if (!event) return;
    if (event.storageArea && event.storageArea !== storage) return;
    if (event.key === null) invalidateAllStoredFallbacks(storage);
    else if (event.newValue === null && (event.key === scoreKey || event.key === collectionKey)) {
      invalidateStoredFallback(storage, event.key);
    }
    if (event.key === scoreKey || event.key === null) onScore?.();
    if (event.key === collectionKey || event.key === null) onCollection?.();
  };
}

function transact({ locks, storage, key, fallback, parse, apply, serialize }) {
  return withStorageLock(locks, () => {
    const bucket = fallbackBucket(storage);
    const entry = bucket.get(key);
    const stored = readValue(storage, key);
    let base;
    if (stored.ok && entry?.dirty && stored.value === entry.staleRaw) base = entry.value;
    else if (stored.ok) base = parse(stored.value);
    else base = entry ? entry.value : fallback();
    const value = apply(base);
    const raw = serialize(value);
    const persisted = writeValue(storage, key, raw);
    bucket.set(key, persisted
      ? { value, dirty: false, staleRaw: raw }
      : { value, dirty: true, staleRaw: stored.ok ? stored.value : entry?.staleRaw });
    return { value, persisted };
  });
}

export async function incrementStoredScore({ locks, storage, currentScore, points, key = SCORE_STORAGE_KEY }) {
  if (!Number.isSafeInteger(points) || points < 0) throw new TypeError("Points must be a non-negative safe integer.");
  return transact({
    locks, storage, key,
    fallback: () => (typeof currentScore === "function" ? currentScore() : currentScore),
    parse: parseTotalScore,
    apply: base => Math.min(Number.MAX_SAFE_INTEGER, base + points),
    serialize: String
  });
}

export async function toggleStoredCollection({ locks, storage, currentCollection, id, key = COLLECTION_STORAGE_KEY }) {
  const result = await transact({
    locks, storage, key,
    fallback: () => [...(typeof currentCollection === "function" ? currentCollection() : currentCollection)],
    parse: parseCollection,
    apply: base => toggleCollectionItem([...base], id),
    serialize: value => JSON.stringify(value)
  });
  return { value: [...result.value], persisted: result.persisted };
}
