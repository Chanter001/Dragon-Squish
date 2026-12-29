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
 * Persist a score without allowing a stale tab to lower the stored total.
 * localStorage does not provide an atomic read-modify-write operation, so
 * simultaneous increments from multiple tabs can still race.
 */
export function saveTotalScore(storage, score, key) {
  if (!Number.isSafeInteger(score) || score < 0) return { ok: false, score: 0 };
  try {
    const persisted = readTotalScore(storage, key);
    const next = Math.max(persisted, score);
    storage.setItem(key, String(next));
    return { ok: true, score: next };
  } catch {
    return { ok: false, score };
  }
}
