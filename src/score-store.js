export function parseTotalScore(value) {
  if (value === null || value === undefined || value === "") return 0;
  const score = Number(value);
  return Number.isSafeInteger(score) && score >= 0 ? score : 0;
}

export function readTotalScore(storage, key) {
  try {
    return parseTotalScore(storage.getItem(key));
  } catch {
    return 0;
  }
}

/**
 * Persist max(the total read at entry, the requested score), then read the
 * result back. This avoids lowering a higher total that was already stored
 * when this call read it, but it is not a cross-tab monotonicity guarantee:
 * localStorage does not provide an atomic read-modify-write, lock, or
 * compare-and-swap operation here, so another writer can update the total
 * after this call's entry read and before its write, and this call can then
 * overwrite that newer value. Simultaneous increments can likewise race.
 */
export function saveTotalScore(storage, score, key) {
  if (!Number.isSafeInteger(score) || score < 0) return { ok: false, score: 0 };
  try {
    // A failed read must not be treated as an empty store: doing so could
    // overwrite a higher persisted total while falsely reporting success.
    const persisted = parseTotalScore(storage.getItem(key));
    const next = Math.max(persisted, score);
    storage.setItem(key, String(next));
    // A setItem that does not throw is not proof of persistence: read back.
    // A higher value means another tab raced ahead, which is still success.
    const actual = parseTotalScore(storage.getItem(key));
    if (actual < next) return { ok: false, score };
    return { ok: true, score: actual };
  } catch {
    return { ok: false, score };
  }
}
