// Offline integration check, run with fake-indexeddb 6.2.4 on Node 24.
import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import {setQueueOwner, offlineRequest, sync, getStatus, restoreTab,resolveCopies,subscribe} from "../lib/offline.ts";
import {setTimeout as delay} from "node:timers/promises";

test("encrypted local edits, reconnection, account switching and stale revisions",async()=>{
  globalThis.window=new EventTarget();
  globalThis.document=new EventTarget();
  globalThis.location={pathname:"/"};
  const storage=new Map();
  Object.defineProperty(globalThis,"sessionStorage",{value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},configurable:true});
  Object.defineProperty(navigator,"onLine",{value:false,writable:true,configurable:true});
  let current="user-A";
  const writes=[];
  let conflict=false;
  globalThis.fetch=async(url,{headers,body})=>{
    assert.equal(url,"/api/universe");
    assert.equal(headers["X-Chronos-Account"],current);
    const data=JSON.parse(body);
    if(data.action==="session")return Response.json({id:current});
    if(data.action==="save"){
      if(conflict)return Response.json({error:"Out of date"},{status:409});
      writes.push(data.record);
      return Response.json({...data.record,revision:data.record.revision+1});
    }
    throw Error("Unexpected action");
  };
  const unsub=subscribe(()=>{});
  try{
    setQueueOwner({id:current});
    const note={id:crypto.randomUUID(),title:"Private note",revision:2};
    await offlineRequest(current,"save",{record:note});
    await offlineRequest(current,"save",{record:{...note,title:"Edited note",revision:3}});
    assert.equal(getStatus().pending,1);
    assert.equal(writes.length,0);
    assert.equal(restoreTab().id,current);
    const open=indexedDB.open("chronos-pending-v1");
    await new Promise(resolve=>open.onsuccess=resolve);
    const pending=open.result.transaction("entries").objectStore("entries").getAll();
    await new Promise(resolve=>pending.onsuccess=resolve);
    assert.equal(pending.result.length,1);
    assert.equal(JSON.stringify(pending.result).includes("Edited note"),false);
    assert.ok(pending.result[0].data instanceof ArrayBuffer);
    open.result.close();
    setQueueOwner(null);
    assert.equal(restoreTab(),null);
    current="user-B";setQueueOwner({id:current});
    assert.deepEqual(await (await offlineRequest(current,"search",{})).json(),[]);
    current="user-A";setQueueOwner({id:current});
    const [saved]=await (await offlineRequest(current,"search",{})).json();
    assert.equal(saved.title,"Edited note");
    assert.equal(saved.revision,2);
    navigator.onLine=true; window.dispatchEvent(new Event("online"));
    for(let i=0;i<100&&(writes.length===0||getStatus().syncing);i++)await delay(10);
    assert.equal(writes.length,1);
    assert.equal(getStatus().pending,0);
    assert.equal(writes[0].revision,2);
    await sync();
    assert.equal(writes.length,1);
    navigator.onLine=false;
    await offlineRequest(current,"save",{record:note});
    navigator.onLine=true;
    conflict=true;
    await sync();
    assert.equal(getStatus().pending,1);
    assert.equal(getStatus().blocked,1);
    conflict=false;await resolveCopies();
    assert.equal(getStatus().pending,0);
    assert.notEqual(writes[1].id,note.id);
    assert.equal(writes[1].revision,0);
  }finally{unsub()}
});
