import test from "node:test";
import assert from "node:assert/strict";
import { createSaveBackup, parseSaveBackup, mergeSaveBackup } from "../src/save-data.js";
test("export keeps only valid unlocked collection entries", () => {
 const b=createSaveBackup({totalScore:1000,bestRoundScore:42,collection:["encourage","standard","full","bad"]});
 assert.deepEqual(b.collection,["encourage","standard"]); assert.equal(b.version,1);
});
test("parser rejects malformed, foreign, unsupported and invalid score data", () => {
 assert.equal(parseSaveBackup("{").ok,false);
 assert.equal(parseSaveBackup({app:"other",version:1}).ok,false);
 assert.equal(parseSaveBackup({app:"dragon-squish",version:99}).ok,false);
 assert.equal(parseSaveBackup({app:"dragon-squish",version:1,totalScore:-1,bestRoundScore:0,collection:[]}).ok,false);
});
test("parser filters collection to unlocked known rewards", () => {
 const p=parseSaveBackup({app:"dragon-squish",version:1,totalScore:500,bestRoundScore:12,collection:["encourage","standard","bad"]});
 assert.equal(p.ok,true); assert.deepEqual(p.backup.collection,["encourage"]);
});
test("restore merges without lowering local progress", () => {
 assert.deepEqual(mergeSaveBackup({totalScore:1800,bestRoundScore:90,collection:["full"]},{totalScore:1000,bestRoundScore:30,collection:["encourage","standard"]}),
 {totalScore:1800,bestRoundScore:90,collection:["full","encourage","standard"]});
});
test("restore filters entries above merged score", () => {
 const m=mergeSaveBackup({totalScore:400,bestRoundScore:10,collection:[]},{totalScore:400,bestRoundScore:12,collection:["full","encourage"]});
 assert.deepEqual(m.collection,[]);
});
