// Offline work is scoped to the last authenticated account in the current tab.
// The outbox never receives login requests, cookies, vault keys or attachments.
import type { Account } from "./account";
import type { Entity } from "./model";

type Row = { owner:string; token:string; id:string; updated:number; iv:Uint8Array<ArrayBuffer>; data:ArrayBuffer; failed?:boolean };
type Pending = { record:Entity; row:Row };
type Status = { offline:boolean; pending:number; blocked:number; syncing:boolean; error?:string };
const sessionKey="chronos-active-tab-v1";
let active="", dbPromise:Promise<IDBDatabase>|undefined;
let status:Status={offline:false,pending:0,blocked:0,syncing:false};
let sessionConfirmed=false;
const recent=new Map<string,Entity[]>();
let lastProfile:unknown={};

function announce(patch:Partial<Status>) {
  status={...status,...patch};
  window.dispatchEvent(new CustomEvent("chronos-queue",{detail:status}));
}
export const getStatus=()=>status;

function db():Promise<IDBDatabase> {
  if (!dbPromise) dbPromise=new Promise<IDBDatabase>((resolve,reject)=>{
    const open=indexedDB.open("chronos-pending-v1",1);
    open.onupgradeneeded=()=>{
      open.result.createObjectStore("entries",{keyPath:["owner","id"]}).createIndex("owner","owner");
      open.result.createObjectStore("keys");
    };
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>resolve(open.result);
  }).catch(e=>{dbPromise=undefined;throw e});
  return dbPromise;
}
async function transaction<T>(name:string,mode:IDBTransactionMode,run:(store:IDBObjectStore,done:(v:T)=>void)=>void) {
  const handle=await db();
  return new Promise<T>((resolve,reject)=>{
    const tx=handle.transaction(name,mode);
    let value:T;
    tx.oncomplete=()=>resolve(value);
    tx.onabort=()=>reject(tx.error || Error("The browser could not save the offline edit."));
    run(tx.objectStore(name),v=>{value=v});
  });
}
async function keyFor(owner:string) {
  const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  return transaction<CryptoKey>("keys","readwrite",(s,done)=>{
    const get=s.get(owner);
    get.onsuccess=()=>{if(!get.result)s.add(key,owner);done(get.result||key)};
  });
}
const context=(owner:string,id:string)=>new TextEncoder().encode(JSON.stringify([owner,id]));
async function entries(owner:string):Promise<Pending[]> {
  const rows=await transaction<Row[]>("entries","readonly",(s,done)=>{
    const get=s.index("owner").getAll(owner);
    get.onsuccess=()=>done(get.result);
  });
  if (!rows.length) return [];
  const key=await keyFor(owner);
  return Promise.all(rows.sort((a,b)=>a.updated-b.updated).map(async row=>{
    const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:row.iv,additionalData:context(owner,row.id)},key,row.data);
    return {row,record:JSON.parse(new TextDecoder().decode(bytes)) as Entity};
  }));
}
async function updateRow(row:Row,action:"delete"|"block") {
  await transaction<void>("entries","readwrite",s=>{
    const get=s.get([row.owner,row.id]);
    get.onsuccess=()=>{
      if(get.result?.token!==row.token)return;
      if(action==="delete")s.delete([row.owner,row.id]);else s.put({...row,failed:true});
    };
  });
}
export function prepare(record:Entity,old?:Entity) {
  return old?{...record,revision:old.revision}:record;
}
async function put(owner:string,record:Entity,prior?:Pending) {
  if(!owner||active!==owner||!record?.id)throw Error("Sign in before saving an offline edit.");
  const value=prepare(record,prior?.record);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:context(owner,value.id)},await keyFor(owner),new TextEncoder().encode(JSON.stringify(value)));
  const updated=Date.now();
  const row:Row={owner,id:value.id,data,iv,token:crypto.randomUUID(),updated};
  const saved=await transaction<boolean>("entries","readwrite",(s,done)=>{
    const get=s.get([owner,value.id]);
    get.onsuccess=()=>{
      if(get.result?.token!==prior?.row.token){done(false);return}
      s.put(row);done(true);
    };
  });
  if(!saved)throw Error("Another tab just edited this entry. Refresh before continuing.");
  await refreshStatus(owner);
  return display({record:value,row});
}
function display(item:Pending) {
  const date=new Date(item.row.updated).toISOString();
  return {...item.record,created_at:item.record.created_at||date,updated_at:date};
}
async function refreshStatus(owner:string) {
  const queue=await entries(owner);
  if(active===owner)announce({pending:queue.length,blocked:queue.filter(x=>x.row.failed).length});
}
export function restoreTab():Account|null {
  try{
    const data=JSON.parse(sessionStorage.getItem(sessionKey)||"null");
    return data?.id && data.until>Date.now()?{id:data.id,username:data.username}:null;
  }catch{return null}
}
function remember(user:Account|null) {
  try{
    if(user)sessionStorage.setItem(sessionKey,JSON.stringify({id:user.id,username:user.username,until:Date.now()+12*3600000}));
    else sessionStorage.removeItem(sessionKey);
  }catch{/* A private tab may disable session storage. */}
}
export function setQueueOwner(user:Account|null,verified=true) {
  if(typeof window==="undefined")return;
  if(active!==(user?.id||"")){
    recent.clear();lastProfile={};
    announce({pending:0,blocked:0,error:undefined,syncing:false});
  }
  active=user?.id||"";
  sessionConfirmed=verified && !!active;
  if(verified||!user)remember(user);
  if(active){
    refreshStatus(active).catch(storageError);
    if(sessionConfirmed)void sync();
  }
}
function storageError(){
  if(active)announce({error:"The offline queue is unavailable on this device."});
}
async function request(owner:string,action:string,payload:object) {
  const control=new AbortController();
  const timer=setTimeout(()=>control.abort(),30000);
  try{
    return await fetch("/api/universe",{method:"POST",cache:"no-store",credentials:"same-origin",
      headers:{"Content-Type":"application/json","X-Chronos-Account":owner},
      body:JSON.stringify({...payload,action}),signal:control.signal});
  }finally{clearTimeout(timer)}
}
export function mergePending(rows:Entity[],pending:Entity[],first:boolean) {
  const map=new Map(pending.map(r=>[r.id,r]));
  const result=rows.map(r=>map.get(r.id)||r);
  const seen=new Set(rows.map(r=>r.id));
  return first?[...pending.filter(r=>!seen.has(r.id)).reverse(),...result]:result;
}
export function actionResult(code:number) {
  if(code===401||code===403)return "auth";
  if(code===429||code>=500)return "retry";
  if(code>=200&&code<300)return "done";
  return "blocked";
}
let serial:Promise<unknown>=Promise.resolve();
function exclusive<T>(owner:string,fn:()=>Promise<T>):Promise<T>{
  const lock=async():Promise<T>=>navigator.locks?await navigator.locks.request("chronos-sync-"+owner,fn):await fn();
  const work=serial.then(lock,lock);
  serial=work.catch(()=>{});
  return work;
}
export async function sync() {
  const owner=active;
  if(!owner||!navigator.onLine||status.syncing)return;
  try{
    await exclusive(owner,async()=>{
      if(active!==owner)return;
      const pending=await entries(owner);
      if(!pending.length&&!status.offline&&sessionConfirmed)return;
      announce({syncing:true});
      const auth=await request(owner,"session",{});
      if(!auth.ok || (await auth.json())?.id!==owner){
        sessionConfirmed=false;
        announce({error:"Sign in to the original account to sync these edits."});
        return;
      }
      sessionConfirmed=true;
      announce({offline:false,error:undefined});
      let changed=false;
      for(const item of pending){
        if(active!==owner||!sessionConfirmed)break;
        if(item.row.failed)continue;
        const r=await request(owner,"save",{record:item.record});
        const result=actionResult(r.status);
        if(result==="auth"){announce({error:"Sign in again to sync your changes."});break}
        if(result==="retry"){announce({offline:true});break}
        if(result==="blocked"){await updateRow(item.row,"block");continue}
        const response=await r.json();
        if(response?.id!==item.record.id)throw Error("Missing save acknowledgment");
        await updateRow(item.row,"delete");
        changed=true;
      }
      await refreshStatus(owner);
      if(changed&&active===owner){
        recent.clear();
        window.dispatchEvent(new Event("focus"));
      }
    });
  }catch{if(active===owner)announce({offline:true})}
  finally{if(active===owner)announce({syncing:false})}
}
export async function downloadPending() {
  const owner=active;
  if(!owner)return;
  const records=(await entries(owner)).map(x=>x.record);
  if(active!==owner||!records.length)return;
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([JSON.stringify(records,null,2)],{type:"application/json"}));
  a.download="chronos-unsynced-edits.json";a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
export async function resolveCopies(){
  const owner=active;
  if(!owner)return;
  await exclusive(owner,async()=>{
    for(const {row,record} of await entries(owner)){
      if(!row.failed||owner!==active)continue;
      await put(owner,{...record,id:crypto.randomUUID(),revision:0,title:(record.title.slice(0,215)+" (offline copy)")});
      await updateRow(row,"delete");
    }
    await refreshStatus(owner);
  });
  await sync();
}
export function subscribe(listener:(s:Status)=>void) {
  const onStatus=(e:Event)=>listener((e as CustomEvent<Status>).detail);
  const online=()=>{if(active)void sync();else announce({offline:false})};
  const offline=()=>announce({offline:true});
  const wake=()=>{if(!document.hidden)online()};
  window.addEventListener("chronos-queue",onStatus);
  window.addEventListener("online",online);
  window.addEventListener("offline",offline);
  document.addEventListener("visibilitychange",wake);
  const interval=setInterval(()=>{if(active&&(status.pending||status.offline)&&!document.hidden)void sync()},25000);
  if(!navigator.onLine)offline();
  listener(status);
  return ()=>{
    window.removeEventListener("chronos-queue",onStatus);
    window.removeEventListener("online",online);
    window.removeEventListener("offline",offline);
    document.removeEventListener("visibilitychange",wake);
    clearInterval(interval);
  };
}

async function available(owner:string,action:string,payload:object):Promise<Response|null> {
  if(!navigator.onLine){announce({offline:true});return null}
  try{
    const r=await request(owner,action,payload);
    if([502,503,504].includes(r.status)){announce({offline:true});return null}
    announce({offline:false});
    return r;
  }catch{announce({offline:true});return null}
}
export async function offlineRequest(owner:string,action:string,payload:object):Promise<Response> {
  if(action==="session"){
    const r=await available(owner,action,payload);
    if(!r){
      const user=restoreTab();
      if(!user)throw Error("Reconnect to sign in on this device.");
      return Response.json(user);
    }
    return r;
  }
  if(!owner||owner!==active||location.pathname==="/classic"||!["save","search","profile"].includes(action))return request(owner,action,payload);
  if(action==="save"){
    return exclusive(owner,async()=>{
      if(active!==owner)throw Error("Your account changed. Please refresh.");
      const record=(payload as {record:Entity}).record;
      const previous=(await entries(owner).catch(()=>[])).find(x=>x.record.id===record?.id);
      if(!previous&&sessionConfirmed){
        const response=await available(owner,action,payload);
        if(response)return response;
      }
      if(!record?.id)throw Error("This edit needs a connection.");
      const local=await put(owner,record,previous);
      if(navigator.onLine)setTimeout(()=>void sync(),1000);
      return Response.json(local);
    });
  }
  const response=await available(owner,action,payload);
  if(response&&!response.ok)return response;
  if(active!==owner)throw Error("Your account changed. Please refresh.");
  if(action==="profile"){
    if(response)lastProfile=await response.json();
    return Response.json(lastProfile);
  }
  const key=JSON.stringify(payload);
  if(response){
    const result=await response.json();
    if(!Array.isArray(result))return Response.json(result);
    recent.set(key,result);
  }
  const rows=recent.get(key)||[];
  const first=!Number((payload as {offset?:number}).offset);
  const pending=await entries(owner).catch(()=>[]);
  if(active!==owner)throw Error("Your account changed. Please refresh.");
  return Response.json(mergePending(rows,pending.map(display),first));
}
