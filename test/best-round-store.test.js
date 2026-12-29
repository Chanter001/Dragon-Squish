import test from "node:test";
import assert from "node:assert/strict";
import { parseBestRoundScore, readBestRoundScore, saveBestRoundScore } from "../src/best-round-store.js";

function memoryStorage(initial = null) {
  let value = initial;
  return {
    getItem() { return value; },
    setItem(_key, next) { value = next; },
    value: () => value
  };
}

test("best round score parses only safe non-negative integers", () => {
  assert.equal(parseBestRoundScore(null), 0);
  assert.equal(parseBestRoundScore("24"), 24);
  assert.equal(parseBestRoundScore("-2"), 0);
  assert.equal(parseBestRoundScore("1.5"), 0);
  assert.equal(parseBestRoundScore("not-a-score"), 0);
});

test("best round score persists improvements but never overwrites a record with a lower score", () => {
  const storage = memoryStorage("18");
  assert.equal(readBestRoundScore(storage), 18);
  assert.equal(saveBestRoundScore(storage, 16), true);
  assert.equal(storage.value(), "18");
  assert.equal(saveBestRoundScore(storage, 22), true);
  assert.equal(storage.value(), "22");
  assert.equal(readBestRoundScore(storage), 22);
});

test("best round score handles unavailable storage and invalid writes", () => {
  const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.equal(readBestRoundScore(blocked), 0);
  let writes = 0;
  const readBlocked = { getItem() { throw new Error("blocked"); }, setItem() { writes++; } };
  assert.equal(saveBestRoundScore(readBlocked, 10), false);
  assert.equal(writes, 0, "a failed read must not be followed by a write");
  assert.equal(saveBestRoundScore(blocked, 10), false);
  assert.equal(saveBestRoundScore(memoryStorage(), -1), false);
});


test("best round score reports failed writes without claiming persistence", () => {
  const storage = {
    getItem: () => "18",
    setItem() { throw new Error("quota exceeded"); }
  };
  assert.equal(saveBestRoundScore(storage, 22), false);
});

test("silently dropped best-round writes are detected by read-back", () => {
  assert.equal(saveBestRoundScore({getItem:()=>"18",setItem(){}},22),false);
});
