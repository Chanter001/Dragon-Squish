export function parseBestRoundScore(value) {
  if (value === null || value === undefined || value === "") return 0;
  const score = Number(value);
  return Number.isSafeInteger(score) && score >= 0 ? score : 0;
}

export function readBestRoundScore(storage, key = "dragon-squish-best-round-v1") {
  try { return parseBestRoundScore(storage.getItem(key)); } catch { return 0; }
}

export function saveBestRoundScore(storage, score, key = "dragon-squish-best-round-v1") {
  if (!Number.isSafeInteger(score) || score < 0) return false;
  try {
    const current = readBestRoundScore(storage, key);
    if (score <= current) return true;
    storage.setItem(key, String(score));
    return true;
  } catch {
    return false;
  }
}
