export function addScore(current, points) {
  if (!Number.isSafeInteger(current) || current < 0 ||
      !Number.isSafeInteger(points) || points < 0) {
    throw new TypeError("Score and points must be non-negative safe integers.");
  }
  return Math.min(Number.MAX_SAFE_INTEGER, current + points);
}
