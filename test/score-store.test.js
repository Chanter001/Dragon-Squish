import test from "node:test";
import assert from "node:assert/strict";
import { parseTotalScore, readTotalScore } from "../src/score-store.js";

test("score parsing accepts only canonical non-negative safe integers", () => {
  assert.equal(parseTotalScore("0"), 0);
  assert.equal(parseTotalScore("1500"), 1500);
  assert.equal(parseTotalScore(42), 42);
  for (const value of [null, undefined, "", " ", " 42", "42 ", "+2", "01", "0x10", "1e3", true, false, [], {}, Symbol("score"), "-2", "1.5", "NaN", "Infinity", 1.5, Number.NaN, Number.POSITIVE_INFINITY, "9007199254740992"]) {
    assert.equal(parseTotalScore(value), 0, String(value));
  }
});

test("score accumulation saturates safely instead of overflowing persisted integers", async () => {
  const { addScore } = await import("../src/score-math.js");
  assert.equal(addScore(0, 2), 2);
  assert.equal(addScore(Number.MAX_SAFE_INTEGER - 2, 2), Number.MAX_SAFE_INTEGER);
  assert.equal(addScore(Number.MAX_SAFE_INTEGER, 2), Number.MAX_SAFE_INTEGER);
  assert.throws(() => addScore(-1, 2), /non-negative safe integers/);
  assert.throws(() => addScore(0, 1.5), /non-negative safe integers/);
});

test("score reading tolerates unavailable or throwing storage", () => {
  assert.equal(readTotalScore({ getItem: () => "42" }, "score"), 42);
  assert.equal(readTotalScore({ getItem: () => "bad" }, "score"), 0);
  assert.equal(readTotalScore({ getItem: () => { throw new Error("blocked"); } }, "score"), 0);
});
