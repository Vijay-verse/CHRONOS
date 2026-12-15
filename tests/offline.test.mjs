import test from "node:test";
import assert from "node:assert/strict";
import {prepare,mergePending,actionResult} from "../lib/offline.ts";
test("editing a pending item keeps the server revision for the first unsent change",()=>{
 const previous={id:"a",title:"First",revision:3};
 const updated=prepare({id:"a",title:"Second",revision:5},previous);
 assert.equal(updated.revision,3);
 assert.equal(updated.title,"Second");
 assert.equal(previous.title,"First");
});
test("merge pending notes and goals without duplicating them across pages",()=>{
 const saved={id:"a",title:"Saved"};
 const edit={id:"a",title:"Edited"};
 const goal={id:"b",title:"Goal"};
 assert.deepEqual(mergePending([saved],[edit,goal],true),[goal,edit]);
 assert.deepEqual(mergePending([saved],[edit,goal],false),[edit]);
 assert.deepEqual(mergePending([],[],true),[]);
});
test("only acknowledge successful writes and distinguish conflicts from outages",()=>{
 assert.equal(actionResult(200),"done");
 for(const status of [401,403])assert.equal(actionResult(status),"auth");
 for(const status of [503,429])assert.equal(actionResult(status),"retry");
 for(const status of [409,422,400])assert.equal(actionResult(status),"blocked");
});
