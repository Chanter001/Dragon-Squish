export const COLLECTION_STORAGE_KEY = "dragon-squish-collection-v1";

export function parseCollection(value) {
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter(id => typeof id === "string" && id.length <= 40))];
  } catch {
    return [];
  }
}

export function readCollection(storage, key = COLLECTION_STORAGE_KEY) {
  try { return parseCollection(storage.getItem(key)); } catch { return []; }
}

export function toggleCollectionItem(collection, id) {
  if (typeof id !== "string" || !id) return [...collection];
  return collection.includes(id) ? collection.filter(item => item !== id) : [...collection, id];
}

export function saveCollection(storage, collection, key = COLLECTION_STORAGE_KEY) {
  try { storage.setItem(key, JSON.stringify([...new Set(collection)])); return true; }
  catch { return false; }
}
