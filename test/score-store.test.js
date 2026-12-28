import test from "node:test";
import assert from "node:assert/strict";
import { parseTotalScore, readTotalScore } from "../src/score-store.js";

test("score parsing accepts only non-negative safe integers", () => {
  assert.equal(parseTotalScore("0"), 0);
  assert.equal(parseTotalScore("1500"), 1500);
  for (const value of [null, undefined, "", " ", " 42", "42 ", "+2", "01", "0x10", "1e3", "-2", "1.5", "NaN", "Infinity", "9007199254740992"]) {
    assert.equal(parseTotalScore(value), 0, String(value));
  }
});

test("score reading tolerates unavailable or throwing storage", () => {
  assert.equal(readTotalScore({ getItem: () => "42" }, "score"), 42);
  assert.equal(readTotalScore({ getItem: () => "bad" }, "score"), 0);
  assert.equal(readTotalScore({ getItem: () => { throw new Error("blocked"); } }, "score"), 0);
});
