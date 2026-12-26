import test from "node:test";
import assert from "node:assert/strict";
import {
  ROUND_SECONDS, POINTS_PER_TAP, createRound, applyRoundTap, getRoundSecondsLeft
} from "../src/round-rules.js";

test("a round lasts 30 seconds and starts with zero round points", () => {
  const round = createRound(1000);
  assert.equal(ROUND_SECONDS, 30);
  assert.deepEqual(round, { score: 0, deadline: 31000 });
  assert.equal(getRoundSecondsLeft(round.deadline, 1000), 30);
});

test("each accepted tap adds exactly two points", () => {
  const first = applyRoundTap(createRound(0), 1);
  assert.equal(first.accepted, true);
  assert.equal(first.round.score, POINTS_PER_TAP);
  const second = applyRoundTap(first.round, 2);
  assert.equal(second.round.score, 4);
});

test("taps at or after the deadline are rejected without changing score", () => {
  const round = { score: 18, deadline: 30000 };
  assert.deepEqual(applyRoundTap(round, 30000), { round, accepted: false });
  assert.deepEqual(applyRoundTap(round, 30001), { round, accepted: false });
  assert.equal(getRoundSecondsLeft(round.deadline, 30000), 0);
});

test("round helpers reject invalid time and score values", () => {
  assert.throws(() => createRound(Number.NaN), /finite/);
  assert.throws(() => applyRoundTap({ score: -1, deadline: 10 }, 0), /Invalid round/);
  assert.throws(() => getRoundSecondsLeft(Infinity, 0), /finite/);
});
