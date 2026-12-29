import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createSaveBackup, parseSaveBackup, mergeSaveBackup, restoreSaveData, probeStoragePersistence } from "../src/save-data.js";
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

test("restore merges higher progress already present in its entry snapshot", () => {
 const data=new Map([["dragon-squish-total-v1","1800"],["dragon-squish-best-round-v1","90"],["dragon-squish-collection-v1",'["full"]']]);
 const storage={getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 const result=restoreSaveData(storage,{totalScore:1000,bestRoundScore:30,collection:["encourage"]});
 assert.equal(result.ok,true);
 assert.deepEqual(result.state,{totalScore:1800,bestRoundScore:90,collection:["full","encourage"]});
 assert.equal(data.get("dragon-squish-total-v1"),"1800");
});

test("known race: progress written after the entry snapshot can be overwritten", () => {
 const data=new Map([["dragon-squish-total-v1","100"],["dragon-squish-best-round-v1","10"],["dragon-squish-collection-v1","[]"]]);
 const saveKeys=new Set(data.keys());
 let snapshotReads=0;
 let interveningWriteApplied=false;
 const storage={
  getItem(key){
   const value=data.has(key)?data.get(key):null;
   if(saveKeys.has(key)&&++snapshotReads===saveKeys.size){
    // Adversarial interleaving: the entry snapshot has captured
    // 100/10/[] above; before restoreSaveData performs any write, another
    // writer persists much higher progress. There is no lock or
    // compare-and-swap to stop the snapshot-derived writes that follow.
    data.set("dragon-squish-total-v1","1800");
    data.set("dragon-squish-best-round-v1","90");
    data.set("dragon-squish-collection-v1",'["full"]');
    interveningWriteApplied=true;
   }
   return value;
  },
  setItem:(key,value)=>data.set(key,value),
  removeItem:key=>data.delete(key)
 };
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.equal(interveningWriteApplied,true);
 // This intentionally locks in the current, unsafe-under-concurrency
 // behaviour rather than claiming a guarantee the code does not provide:
 // the call succeeds and overwrites the intervening 1800/90/["full"] with
 // values merged only from its older entry snapshot. If a real lock/CAS or
 // transactional store is introduced later, this test must be deliberately
 // updated to assert preservation instead.
 assert.deepEqual(result,{ok:true,attempted:true,rollbackSucceeded:true,state:{totalScore:500,bestRoundScore:40,collection:["encourage"]},persistence:{totalScore:true,bestRoundScore:true,collection:true}});
 assert.equal(data.get("dragon-squish-total-v1"),"500");
 assert.equal(data.get("dragon-squish-best-round-v1"),"40");
 assert.equal(data.get("dragon-squish-collection-v1"),'["encourage"]');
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
 const data=new Map([["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"],["dragon-squish-collection-v1","[]"]]);
 const writes=[];
 const storage={
  getItem(key){if(key==="dragon-squish-collection-v1")throw Error("blocked");
   return data.has(key)?data.get(key):null},
  setItem(key,value){writes.push(key);
   if(!key.startsWith("dragon-squish-storage-probe-v1:"))throw Error("must not write a save key");
   data.set(key,value)},
  removeItem:key=>data.delete(key)
 };
 const result=restoreSaveData(storage,{totalScore:1,bestRoundScore:1,collection:[]});
 assert.equal(result.ok,false);
 assert.equal(result.attempted,false);
 // total/best earn true from their own successful write probes; the
 // unreadable collection field fails closed. No save key was written and
 // no probe key is left behind.
 assert.deepEqual(result.persistence,{totalScore:true,bestRoundScore:true,collection:false});
 assert.ok(writes.length>0&&writes.every(key=>key.startsWith("dragon-squish-storage-probe-v1:")));
 assert.deepEqual([...data],[["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"],["dragon-squish-collection-v1","[]"]]);
});

test("restore snapshot failure does not report readable-but-unwritable fields as persistable", () => {
 const data=new Map([["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"],["dragon-squish-collection-v1","[]"]]);
 const writes=[];
 const storage={
  // total/best getItem succeeds; only the collection read breaks the snapshot.
  getItem(key){if(key==="dragon-squish-collection-v1")throw Error("blocked");
   return data.has(key)?data.get(key):null},
  setItem(key){writes.push(key);throw Error("read-only")},
  removeItem:key=>data.delete(key)
 };
 const result=restoreSaveData(storage,{totalScore:1,bestRoundScore:1,collection:[]});
 assert.equal(result.ok,false);
 assert.equal(result.attempted,false);
 // Readability alone must not be dressed up as persistence: every field
 // whose write probe was refused (or could not even read) is false.
 assert.deepEqual(result.persistence,{totalScore:false,bestRoundScore:false,collection:false});
 assert.ok(writes.every(key=>key.startsWith("dragon-squish-storage-probe-v1:")));
 assert.deepEqual([...data],[["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"],["dragon-squish-collection-v1","[]"]]);
});

test("restore snapshot failure reports each field from its own probe result", () => {
 const data=new Map([["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"],["dragon-squish-collection-v1","[]"]]);
 let collectionReads=0;
 const writes=[];
 const storage={
  getItem(key){
   // Only the snapshot read of the collection fails; its later probe read works.
   if(key==="dragon-squish-collection-v1"&&++collectionReads===1)throw Error("transient");
   return data.has(key)?data.get(key):null},
  setItem(key,value){writes.push(key);
   if(!key.startsWith("dragon-squish-storage-probe-v1:"))throw Error("must not write a save key");
   if(key.includes(":dragon-squish-best-round-v1:"))throw Error("quota");
   data.set(key,value)},
  removeItem:key=>data.delete(key)
 };
 const result=restoreSaveData(storage,{totalScore:1,bestRoundScore:1,collection:[]});
 assert.equal(result.ok,false);
 assert.equal(result.attempted,false);
 // Three independent probe outcomes: total and collection fully available,
 // best-round readable but its probe write was refused.
 assert.deepEqual(result.persistence,{totalScore:true,bestRoundScore:false,collection:true});
 assert.ok(writes.every(key=>key.startsWith("dragon-squish-storage-probe-v1:")));
 assert.deepEqual([...data],[["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"],["dragon-squish-collection-v1","[]"]]);
});

test("probe retries with a fresh token when the first probe key already exists", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const checkedProbeKeys=[];
 const writes=[];
 const removals=[];
 let firstProbeKey=null;
 const storage={
  getItem(key){
   if(key.startsWith("dragon-squish-storage-probe-v1:")){
    if(firstProbeKey===null){firstProbeKey=key;data.set(key,"keep-me");}
    if(!checkedProbeKeys.includes(key))checkedProbeKeys.push(key);
   }
   return data.has(key)?data.get(key):null},
  setItem(key,value){writes.push(key);data.set(key,value)},
  removeItem(key){removals.push(key);data.delete(key)}
 };
 const result=probeStoragePersistence(storage,"dragon-squish-total-v1");
 assert.deepEqual(result,{available:true,readable:true,writable:true,cleanupSucceeded:true});
 // The occupied first candidate was neither overwritten nor removed; the
 // probe moved on to a different token and cleaned only its own key up.
 assert.equal(checkedProbeKeys.length,2);
 assert.notEqual(checkedProbeKeys[1],firstProbeKey);
 assert.deepEqual(writes,[checkedProbeKeys[1]]);
 assert.deepEqual(removals,[checkedProbeKeys[1]]);
 assert.equal(data.get(firstProbeKey),"keep-me");
 assert.equal(data.get("dragon-squish-total-v1"),"12");
 assert.equal(data.size,2);
});

test("probe fails closed after bounded probe-key collisions without touching existing keys", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const checkedProbeKeys=[];
 const writes=[];
 const removals=[];
 const storage={
  getItem(key){
   if(key.startsWith("dragon-squish-storage-probe-v1:")&&!data.has(key)){
    checkedProbeKeys.push(key);data.set(key,"occupied");
   }
   return data.has(key)?data.get(key):null},
  setItem(key,value){writes.push(key);data.set(key,value)},
  removeItem(key){removals.push(key);data.delete(key)}
 };
 const result=probeStoragePersistence(storage,"dragon-squish-total-v1");
 // Every candidate collided, so availability is honestly false and nothing
 // was written or removed: neither the save nor any existing key changed.
 assert.deepEqual(result,{available:false,readable:true,writable:false,cleanupSucceeded:null});
 assert.equal(checkedProbeKeys.length,8);
 assert.equal(new Set(checkedProbeKeys).size,8);
 assert.deepEqual(writes,[]);
 assert.deepEqual(removals,[]);
 assert.equal(data.get("dragon-squish-total-v1"),"12");
 assert.ok(checkedProbeKeys.every(key=>data.get(key)==="occupied"));
});

test("restore rolls back a write that took effect and then threw", () => {
 const data=new Map([["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"],["dragon-squish-collection-v1","[]"]]);
 const calls=[];
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){calls.push(["set",key]);data.set(key,value);
   if(key==="dragon-squish-best-round-v1"&&value==="40")throw Error("side effect then throw");},
  removeItem(key){calls.push(["remove",key]);data.delete(key)}
 };
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.equal(result.ok,false);
 assert.equal(result.rollbackSucceeded,true);
 assert.deepEqual(result.state,{totalScore:12,bestRoundScore:7,collection:[]});
 assert.deepEqual(result.persistence,{totalScore:true,bestRoundScore:false,collection:null});
 assert.equal(data.get("dragon-squish-total-v1"),"12");
 assert.equal(data.get("dragon-squish-best-round-v1"),"7");
 // Collection was never attempted: no write or remove may touch it.
 assert.equal(data.get("dragon-squish-collection-v1"),"[]");
 assert.deepEqual(calls.filter(([,key])=>key==="dragon-squish-collection-v1"),[]);
});

test("restore never touches unattempted keys, so their refused removeItem cannot fail rollback", () => {
 const data=new Map([["dragon-squish-total-v1","12"],["dragon-squish-best-round-v1","7"],["dragon-squish-collection-v1",'["encourage"]']]);
 const calls=[];
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){calls.push(["set",key]);
   if(key==="dragon-squish-best-round-v1")throw Error("quota");data.set(key,value);},
  removeItem(key){calls.push(["remove",key]);
   if(key==="dragon-squish-collection-v1")throw Error("refused");data.delete(key);}
 };
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.equal(result.ok,false);
 assert.equal(result.rollbackSucceeded,true);
 // Parsed state filters the collection entry above the rolled-back total,
 // but the untouched raw collection value itself is preserved verbatim.
 assert.deepEqual(result.state,{totalScore:12,bestRoundScore:7,collection:[]});
 assert.equal(data.get("dragon-squish-total-v1"),"12");
 assert.equal(data.get("dragon-squish-collection-v1"),'["encourage"]');
 assert.deepEqual(calls.filter(([,key])=>key==="dragon-squish-collection-v1"),[]);
});

test("restore reports rollback failure when a touched key truly cannot be restored", () => {
 const data=new Map([["dragon-squish-best-round-v1","7"]]);
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){if(key==="dragon-squish-best-round-v1")throw Error("quota");data.set(key,value);},
  removeItem(){throw Error("refused")}
 };
 const result=restoreSaveData(storage,{totalScore:500,bestRoundScore:40,collection:["encourage"]});
 assert.equal(result.ok,false);
 // Total had no snapshot value and its removal is refused, so the imported
 // value is still really there: rollback must not be dressed up as success,
 // and state must match the actual persisted contents.
 assert.equal(result.rollbackSucceeded,false);
 assert.equal(data.get("dragon-squish-total-v1"),"500");
 assert.deepEqual(result.state,{totalScore:500,bestRoundScore:7,collection:[]});
 assert.deepEqual(result.persistence,{totalScore:true,bestRoundScore:false,collection:null});
});

test("probe reports not persistable when reads succeed but writes are refused", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem(){throw Error("read-only")},
  removeItem:key=>data.delete(key)
 };
 const result=probeStoragePersistence(storage,"dragon-squish-total-v1");
 assert.deepEqual(result,{available:false,readable:true,writable:false,cleanupSucceeded:true});
 assert.deepEqual([...data],[["dragon-squish-total-v1","12"]]);
});

test("probe cleans up a probe write that took effect and then threw", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem(key,value){data.set(key,value);throw Error("side effect then throw");},
  removeItem:key=>data.delete(key)
 };
 const result=probeStoragePersistence(storage,"dragon-squish-total-v1");
 assert.deepEqual(result,{available:false,readable:true,writable:false,cleanupSucceeded:true});
 assert.deepEqual([...data],[["dragon-squish-total-v1","12"]]);
});

test("probe does not claim full availability when cleanup fails", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem:(key,value)=>data.set(key,value),
  removeItem(){throw Error("refused")}
 };
 const result=probeStoragePersistence(storage,"dragon-squish-total-v1");
 assert.deepEqual(result,{available:false,readable:true,writable:true,cleanupSucceeded:false});
 // The existing save is untouched; only the namespaced probe key is left.
 assert.equal(data.get("dragon-squish-total-v1"),"12");
 const leftovers=[...data.keys()].filter(key=>key!=="dragon-squish-total-v1");
 assert.equal(leftovers.length,1);
 assert.ok(leftovers[0].startsWith("dragon-squish-storage-probe-v1:dragon-squish-total-v1:"));
});

test("probe detects silently ignored cleanup", () => {
 const data=new Map([["dragon-squish-total-v1","12"]]);
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem:(key,value)=>data.set(key,value),
  removeItem(){}
 };
 const result=probeStoragePersistence(storage,"dragon-squish-total-v1");
 assert.deepEqual(result,{available:false,readable:true,writable:true,cleanupSucceeded:false});
 assert.equal(data.get("dragon-squish-total-v1"),"12");
});

test("probe is non-destructive and the three fields stay independent", () => {
 const data=new Map([
  ["dragon-squish-total-v1","1200"],
  ["dragon-squish-best-round-v1","40"],
  ["dragon-squish-collection-v1",'["encourage","standard"]']
 ]);
 const storage={
  getItem:key=>data.has(key)?data.get(key):null,
  setItem:(key,value)=>data.set(key,value),
  removeItem(key){
   if(key.includes("dragon-squish-collection-v1"))throw Error("refused");
   data.delete(key);
  }
 };
 const total=probeStoragePersistence(storage,"dragon-squish-total-v1");
 const best=probeStoragePersistence(storage,"dragon-squish-best-round-v1");
 const collection=probeStoragePersistence(storage,"dragon-squish-collection-v1");
 assert.deepEqual(total,{available:true,readable:true,writable:true,cleanupSucceeded:true});
 assert.deepEqual(best,{available:true,readable:true,writable:true,cleanupSucceeded:true});
 assert.deepEqual(collection,{available:false,readable:true,writable:true,cleanupSucceeded:false});
 assert.equal(data.get("dragon-squish-total-v1"),"1200");
 assert.equal(data.get("dragon-squish-best-round-v1"),"40");
 assert.equal(data.get("dragon-squish-collection-v1"),'["encourage","standard"]');
});

test("game startup probes persistence and UI adopts the actual post-rollback state", async () => {
 const game=await readFile(new URL("../src/game.js",import.meta.url),"utf8");
 // Startup availability comes from the write probe, not a bare getItem.
 assert.match(game,/probeStoragePersistence\(storage,key\)\.available/);
 assert.doesNotMatch(game,/storageReadable/);
 assert.match(game,/scorePersistenceAvailable=storagePersistenceAvailable\(STORAGE_KEY\)/);
 assert.match(game,/bestRoundPersistenceAvailable=storagePersistenceAvailable\(BEST_ROUND_STORAGE_KEY\)/);
 assert.match(game,/collectionPersistenceAvailable=storagePersistenceAvailable\(COLLECTION_STORAGE_KEY\)/);
 // After a restore attempt the UI variables are replaced from the verified
 // actual state and re-rendered even when the restore failed, so what the
 // player sees is what storage really holds.
 assert.match(game,/if\(restored\.state\)\{totalScore=restored\.state\.totalScore;bestRoundScore=restored\.state\.bestRoundScore;collection=restored\.state\.collection;/);
 assert.match(game,/if\(!restored\.ok\)\{render\(\);throw new Error\(restored\.error\);\}/);
});
