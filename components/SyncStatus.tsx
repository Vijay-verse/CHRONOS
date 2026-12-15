"use client";
import {useEffect,useState} from "react";
import {getStatus,subscribe,resolveCopies,downloadPending,sync} from "../lib/offline";

export default function SyncStatus(){
  const [s,update]=useState(getStatus);
  const [problem,setProblem]=useState("");
  useEffect(()=>{
    if(process.env.NODE_ENV==="production" && "serviceWorker" in navigator){
      navigator.serviceWorker.register("/sw.js").catch(()=>{
        if(!navigator.onLine)setProblem("Reconnect once to enable offline page loading.");
      });
    }
    return subscribe(update);
  },[]);
  if(!s.offline&&!s.pending&&!s.error&&!problem)return null;
  const text=s.syncing?"Syncing your changes…":s.error||(
    s.blocked?"An edit could not sync. Keep both versions or download your changes.":
    s.pending?s.pending+" "+(s.pending===1?"edit":"edits")+" saved on this device. Sync resumes when connected.":
    "Offline · Save entries and attachments here. They’ll sync when you reconnect.");
  const run=(action:()=>Promise<void>)=>{setProblem("");action().catch(()=>setProblem("Could not access saved edits. Try again."))};
  return <aside aria-label="Sync status" style={{zIndex:40,position:"fixed",bottom:12,left:"50%",transform:"translateX(-50%)",width:"min(94vw,590px)",background:"#181424",padding:"12px 16px",color:"white",borderRadius:14,border:"1px solid #76669f",boxShadow:"0 4px 18px #08061155",font:"14px/1.45 system-ui"}}>
    <span role="status">{problem||text}</span>
    {s.pending>0&&<div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:8}}>
      <button type="button" disabled={s.syncing} onClick={()=>run(sync)}>Sync now</button>
      {s.blocked>0&&<button type="button" disabled={s.syncing} onClick={()=>run(resolveCopies)}>Save as new copies</button>}
      <button type="button" onClick={()=>run(downloadPending)}>Download pending edits</button>
    </div>}
  </aside>;
}
