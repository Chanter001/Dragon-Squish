export const ROUND_SECONDS = 30;
export const POINTS_PER_TAP = 2;

export function createRound(now = Date.now()) {
  if (!Number.isFinite(now)) throw new TypeError("Round start time must be finite.");
  return { score: 0, deadline: now + ROUND_SECONDS * 1000 };
}

export function applyRoundTap(round, now = Date.now()) {
  if (!round || !Number.isSafeInteger(round.score) || round.score < 0 ||
      !Number.isFinite(round.deadline) || !Number.isFinite(now)) {
    throw new TypeError("Invalid round state or tap time.");
  }
  if (now >= round.deadline) return { round, accepted: false };
  return {
    round: { ...round, score: round.score + POINTS_PER_TAP },
    accepted: true
  };
}

export function getRoundSecondsLeft(deadline, now = Date.now()) {
  if (!Number.isFinite(deadline) || !Number.isFinite(now)) {
    throw new TypeError("Round deadline and current time must be finite.");
  }
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
