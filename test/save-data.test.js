import test from "node:test";
import assert from "node:assert/strict";
import { createSaveBackup, parseSaveBackup, mergeSaveBackup, restoreSaveData } from "../src/save-data.js";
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


test("restore writes all save fields and preserves the expected values", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const storage={getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.deepEqual(result,{ok:true,attempted:true,rollbackSucceeded:true,state:{totalScore:500,bestRoundScore:40,collection:["encourage"]},persistence:{totalScore:true,bestRoundScore:true,collection:true}});
 assert.equal(data.get("dragon-squish-total-v1"),"500");
 assert.equal(data.get("dragon-squish-best-round-v1"),"40");
 assert.equal(data.get("dragon-squish-collection-v1"),'["encourage"]');
});

test("restore rolls back earlier writes when a later write fails", () => {
 const data=new Map([["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"]]);
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){if(key==="dragon-squish-collection-v1")throw Error("quota");data.set(key,value)},
  removeItem:key=>data.delete(key)
 };
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.deepEqual(result,{ok:false,attempted:true,rollbackSucceeded:true,state:{totalScore:12,bestRoundScore:7,collection:[]},persistence:{totalScore:true,bestRoundScore:true,collection:false},error:"存档写入失败，已恢复导入前的数据。"});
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

test("restore re-merges persisted progress so another tab's higher values survive", () => {
 const data=new Map([["dragon-squish-total-v1","1800"],["dragon-squish-best-round-v1","90"],["dragon-squish-collection-v1",'["full"]']]);
 const storage={getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 const result=restoreSaveData(storage,{totalScore:1000,bestRoundScore:30,collection:["encourage"]});
 assert.equal(result.ok,true);
 assert.deepEqual(result.state,{totalScore:1800,bestRoundScore:90,collection:["full","encourage"]});
 assert.equal(data.get("dragon-squish-total-v1"),"1800");
});

test("restore detects silent write drops via read-back and rolls back", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const storage={getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){if(key!=="dragon-squish-best-round-v1")data.set(key,value)},
  removeItem:key=>data.delete(key)};
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.equal(result.ok,false);
 assert.equal(result.rollbackSucceeded,true);
 assert.deepEqual(result.state,{totalScore:12,bestRoundScore:0,collection:[]});
 assert.equal(data.get("dragon-squish-total-v1"),"12");
});

test("restore reports actual partial state when rollback is also refused", () => {
 const data=new Map([["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"]]);
 let writes=0;
 const storage={getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){writes++;if(writes>1)throw Error("refused");data.set(key,value)},
  removeItem(){throw Error("refused")}};
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.equal(result.ok,false);
 assert.equal(result.rollbackSucceeded,false);
 assert.deepEqual(result.state,{totalScore:500,bestRoundScore:7,collection:[]});
});

test("restore reports the three persistence states separately, unattempted stays unknown", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const storage={getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){if(key==="dragon-squish-best-round-v1")throw Error("quota");data.set(key,value)},
  removeItem:key=>data.delete(key)};
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.equal(result.ok,false);
 // total was written+read back, best refused, collection never attempted:
 // three different answers, not one blanket false.
 assert.deepEqual(result.persistence,{totalScore:true,bestRoundScore:false,collection:null});
 assert.deepEqual(result.state,{totalScore:12,bestRoundScore:0,collection:[]});
});

test("restore snapshot failure probes each key separately", () => {
 const storage={getItem(key){if(key==="dragon-squish-collection-v1")throw Error("blocked");return null},
  setItem(){throw Error("must not write")}};
 const result=restoreSaveData(storage,{totalScore:1,bestRoundScore:1,collection:[]});
 assert.equal(result.ok,false);
 assert.equal(result.attempted,false);
 assert.deepEqual(result.persistence,{totalScore:true,bestRoundScore:true,collection:false});
});
