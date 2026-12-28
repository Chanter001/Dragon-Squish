import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REWARDS } from "../src/rewards.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const strip = s => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
function block(re) { const m = html.match(re); assert.ok(m, `missing ${re}`); return strip(m[1]); }

test("1000/1500 subtitles say eligibility and artwork in progress", () => {
  for (const id of ["standard", "full"]) {
    const text = block(new RegExp(`data-reward="${id}"[\\s\\S]*?<small>([\\s\\S]*?)</small>`));
    assert.match(text, /资格/);
    assert.match(text, /制作中|尚未完成|未完成/);
  }
});

test("static notice and dialog placeholder do not promise immediate illustration", () => {
  const notice = block(/id="asset-notice">([\s\S]*?)<\/p>/);
  const dialog = block(/id="reward-dialog-artwork">([\s\S]*?)<\/div>/);
  for (const text of [notice, dialog]) {
    assert.match(text, /制作中|资格/);
    assert.doesNotMatch(text, /即可查看|解锁后展示|即可解锁并查看/);
  }
});

test("500 reward is text-based, assets null and copy consistent", () => {
  const text = block(/data-reward="encourage"[\s\S]*?<small>([\s\S]*?)<\/small>/);
  assert.doesNotMatch(text, /插画/);
  for (const r of REWARDS) assert.equal(r.asset, null);
  for (const id of ["standard", "full"]) {
    const r = REWARDS.find(x => x.id === id);
    assert.match(r.detail, /制作中/);
  }
});
