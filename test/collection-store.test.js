import test from "node:test";
import assert from "node:assert/strict";
import { parseCollection, readCollection, toggleCollectionItem, saveCollection } from "../src/collection-store.js";

test("collection parser accepts only known unique reward IDs",()=>{
 assert.deepEqual(parseCollection('["standard","full","standard","admin",3,null]'),["standard","full"]);
 for(const value of [null,"","{}","not-json"]) assert.deepEqual(parseCollection(value),[]);
});
test("collection storage survives reload and tolerates blocked storage",()=>{
 const data=new Map(); const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
 assert.equal(saveCollection(storage,["standard","full","standard","unknown"]),true);
 assert.deepEqual(readCollection(storage),["standard","full"]);
 assert.deepEqual(readCollection({getItem(){throw Error("blocked")}}),[]);
 assert.equal(saveCollection({setItem(){throw Error("blocked")}},["standard"]),false);
});
test("collection toggle adds and removes valid items but rejects unknown IDs",()=>{
 assert.deepEqual(toggleCollectionItem(["standard"],"full"),["standard","full"]);
 assert.deepEqual(toggleCollectionItem(["standard","full"],"standard"),["full"]);
 assert.deepEqual(toggleCollectionItem(["standard"],"not-a-reward"),["standard"]);
});
test("saving an empty collection clears the stored selection",()=>{
 const data=new Map(); const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
 saveCollection(storage,["full"]);
 saveCollection(storage,[]);
 assert.deepEqual(readCollection(storage),[]);
});
