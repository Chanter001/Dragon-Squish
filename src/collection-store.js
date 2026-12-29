export const COLLECTION_STORAGE_KEY = "dragon-squish-collection-v1";
const VALID_REWARD_IDS = new Set(["encourage", "standard", "full"]);

export function parseCollection(value) {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter(id => typeof id === "string" && VALID_REWARD_IDS.has(id)))];
  } catch {
    return [];
  }
}

export function readCollection(storage, key = COLLECTION_STORAGE_KEY) {
  try { return parseCollection(storage.getItem(key)); } catch { return []; }
}

/** Like readCollection, but distinguishes "empty" from "unreadable". */
export function tryReadCollection(storage, key = COLLECTION_STORAGE_KEY) {
  try { return { ok: true, collection: parseCollection(storage.getItem(key)) }; }
  catch { return { ok: false, collection: [] }; }
}

export function toggleCollectionItem(collection, id) {
  if (!VALID_REWARD_IDS.has(id)) return [...collection];
  return collection.includes(id) ? collection.filter(item => item !== id) : [...collection, id];
}

export function saveCollection(storage, collection, key = COLLECTION_STORAGE_KEY) {
  try {
    const valid = [...new Set(collection.filter(id => VALID_REWARD_IDS.has(id)))];
    storage.setItem(key, JSON.stringify(valid));
    const actual = parseCollection(storage.getItem(key));
    return actual.length === valid.length && valid.every(id => actual.includes(id));
  } catch {
    return false;
  }
}
