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

import { restoreSaveData } from "../src/save-data.js";

test("restore writes all save fields and preserves the expected values", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const storage={getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.deepEqual(result,{ok:true,rollbackSucceeded:true});
 assert.equal(data.get("dragon-squish-total-v1"),"500");
 assert.equal(data.get("dragon-squish-best-round-v1"),"40");
 assert.equal(data.get("dragon-squish-collection-v1"),'["encourage"]');
});

test("restore rolls back earlier writes when a later write fails", () => {
 const data=new Map([["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"]]);
 let fail=true;
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){if(key==="dragon-squish-collection-v1"&&fail)throw Error("quota");data.set(key,value)},
  removeItem:key=>data.delete(key)
 };
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.deepEqual(result,{ok:false,rollbackSucceeded:true,error:"存档写入失败，已恢复导入前的数据。"});
 assert.equal(data.get("dragon-squish-total-v1"),"12");
 assert.equal(data.get("dragon-squish-best-round-v1"),"7");
 assert.equal(data.has("dragon-squish-collection-v1"),false);
});

test("restore aborts before writing if snapshot reads fail", () => {
 let writes=0;
 const storage={getItem(){throw Error("blocked")},setItem(){writes++}};
 const result=restoreSaveData(storage,{totalScore:1,bestRoundScore:1,collection:[]});
 assert.equal(result.ok,false);
 assert.equal(writes,0);
});
