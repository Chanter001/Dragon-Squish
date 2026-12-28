import { parseTotalScore } from "./score-store.js";
import { parseCollection, toggleCollectionItem, COLLECTION_STORAGE_KEY } from "./collection-store.js";

export const SCORE_STORAGE_KEY = "dragon-squish-total-v1";
export const STORAGE_LOCK_NAME = "dragon-squish-storage-v1";
let localQueue = Promise.resolve();

function serializeLocally(operation) {
  const result = localQueue.then(operation);
  localQueue = result.catch(() => {});
  return result;
}

async function withStorageLock(locks, operation) {
  if (!locks || typeof locks.request !== "function") return serializeLocally(() => operation({ locked: false }));
  let entered = false;
  try {
    return await locks.request(STORAGE_LOCK_NAME, async () => {
      entered = true;
      return serializeLocally(() => operation({ locked: true }));
    });
  } catch (error) {
    // A rejected request before callback entry means locking was unavailable.
    // Do not retry a transaction that already entered and may have committed.
    if (entered) throw error;
    return serializeLocally(() => operation({ locked: false }));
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

export async function incrementStoredScore({ locks, storage, currentScore, points, key = SCORE_STORAGE_KEY }) {
  if (!Number.isSafeInteger(points) || points < 0) throw new TypeError("Points must be a non-negative safe integer.");
  return withStorageLock(locks, () => {
    const stored = readValue(storage, key);
    const fallbackScore = typeof currentScore === "function" ? currentScore() : currentScore;
    const base = stored.ok ? parseTotalScore(stored.value) : fallbackScore;
    const score = Math.min(Number.MAX_SAFE_INTEGER, base + points);
    return { value: score, persisted: stored.ok && writeValue(storage, key, String(score)) };
  });
}

export async function toggleStoredCollection({ locks, storage, currentCollection, id, key = COLLECTION_STORAGE_KEY }) {
  return withStorageLock(locks, () => {
    const stored = readValue(storage, key);
    const fallbackCollection = typeof currentCollection === "function" ? currentCollection() : currentCollection;
    const base = stored.ok ? parseCollection(stored.value) : fallbackCollection;
    const value = toggleCollectionItem(base, id);
    return { value, persisted: stored.ok && writeValue(storage, key, JSON.stringify(value)) };
  });
}
