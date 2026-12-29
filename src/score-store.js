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
