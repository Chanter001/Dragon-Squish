import test from "node:test";
import assert from "node:assert/strict";
import { parseTotalScore, readTotalScore, saveTotalScore } from "../src/score-store.js";

test("score parsing accepts only non-negative safe integers", () => {
  assert.equal(parseTotalScore("0"), 0);
  assert.equal(parseTotalScore("1500"), 1500);
  for (const value of [null, undefined, "", "-2", "1.5", "NaN", "Infinity", "9007199254740992"]) {
    assert.equal(parseTotalScore(value), 0, String(value));
  }
});

test("score reading tolerates unavailable or throwing storage", () => {
  assert.equal(readTotalScore({ getItem: () => "42" }, "score"), 42);
  assert.equal(readTotalScore({ getItem: () => "bad" }, "score"), 0);
  assert.equal(readTotalScore({ getItem: () => { throw new Error("blocked"); } }, "score"), 0);
});

test("sequential stale score write merges with the total read at entry", () => {
  const data = new Map([["score", "120"]]);
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
  assert.deepEqual(saveTotalScore(storage, 80, "score"), { ok: true, score: 120 });
  assert.equal(data.get("score"), "120");
  assert.deepEqual(saveTotalScore(storage, 150, "score"), { ok: true, score: 150 });
  assert.equal(data.get("score"), "150");
});

test("total score persistence rejects invalid values and tolerates blocked storage", () => {
  assert.equal(saveTotalScore({ getItem: () => null, setItem() {} }, -1, "score").ok, false);
  let writes = 0;
  assert.deepEqual(saveTotalScore({ getItem() { throw Error("blocked"); }, setItem() { writes++; } }, 20, "score"), { ok: false, score: 20 });
  assert.equal(writes, 0, "a failed read must not be followed by a write");
});

test("failed score writes report the attempted session score without claiming persistence", () => {
  const storage = {
    getItem: () => "498",
    setItem() { throw new Error("quota exceeded"); }
  };
  assert.deepEqual(saveTotalScore(storage, 500, "score"), { ok: false, score: 500 });
});

test("silently dropped score writes are detected by read-back", () => {
  const storage={getItem:()=>"498",setItem(){}};
  assert.deepEqual(saveTotalScore(storage,500,"score"),{ok:false,score:500});
});
