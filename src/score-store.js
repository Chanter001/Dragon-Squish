export function parseTotalScore(value) {
  if (typeof value === "string" && !/^(0|[1-9]\\d*)$/.test(value)) return 0;
  if (typeof value !== "string" && typeof value !== "number") return 0;
  if (value === "") return 0;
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
