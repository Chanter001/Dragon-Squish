export function parseBestRoundScore(value) {
  if (value === null || value === undefined || value === "") return 0;
  const score = Number(value);
  return Number.isSafeInteger(score) && score >= 0 ? score : 0;
}

export function readBestRoundScore(storage, key = "dragon-squish-best-round-v1") {
  try { return parseBestRoundScore(storage.getItem(key)); } catch { return 0; }
}

/**
 * Persist an improvement over the record read at entry and verify it by
 * read-back. Without an atomic lock/compare-and-swap, this cannot guarantee
 * cross-tab monotonicity: a newer record written after the entry read but
 * before this write can still be overwritten.
 */
export function saveBestRoundScore(storage, score, key = "dragon-squish-best-round-v1") {
  if (!Number.isSafeInteger(score) || score < 0) return false;
  try {
    // Do not interpret a failed read as an empty record. That could overwrite
    // an existing best score that this tab was unable to inspect.
    const current = parseBestRoundScore(storage.getItem(key));
    if (score <= current) return true;
    storage.setItem(key, String(score));
    return parseBestRoundScore(storage.getItem(key)) >= score;
  } catch {
    return false;
  }
}
