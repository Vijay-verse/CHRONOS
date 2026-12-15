import { useState,useEffect } from "react";
import {ChevronLeft,ChevronRight,Plus,ArrowUpRight,Orbit,Heart,CalendarDays,Layers} from "lucide-react";
import type {Entity} from "@/lib/model";
import { type Tab, sample, loved, when, today } from "@/lib/collection";
import {call} from "@/lib/account";
import EntryCard from "./EntryCard";

type Props={rows:Entity[];example:boolean;open:(e:Entity)=>void;favorite:(e:Entity)=>void;pending:boolean};
const short=(d:string)=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"long",year:"numeric"});
function Row({row,props}:{row:Entity;props:Props}){
 return <EntryCard entry={row} example={props.example} open={()=>props.open(row)} toggle={()=>props.favorite(row)} disabled={props.pending} list/>;
}
export function Timeline(props:Props){
 return <div className="stream">{props.rows.map((r,i)=><div key={r.id} className="stream-group">
 {(props.rows[i-1]?.event_date.slice(0,7)!==r.event_date.slice(0,7))&&<h2>{short(r.event_date)}</h2>}
 <div className="event-row"><time>{new Date(r.event_date+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",day:"numeric",month:"short"})}</time>
 <Row row={r} props={props}/></div></div>)}</div>
}
export function Calendar(props:Props&{date:string;select:(date:string)=>void;add:(date:string)=>void;busy:boolean}) {
 const {rows,select,date,example,busy}=props;
 const first=date.slice(0,7)+"-01",month=new Date(first+"T12:00:00"),days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const current=rows.filter(x=>x.event_date===date);
 const step=(n:number)=>{const d=new Date(month);d.setMonth(d.getMonth()+n);select(today(d))};
 return <div className="calendar-view">
 <div className="month">
 <div className="month-bar"><h2>{short(first)}</h2>
 <div><button onClick={()=>step(-1)} aria-label="Previous month"><ChevronLeft size={18}/></button>
 <button onClick={()=>select(example?"2025-06-18":today())}>{example?"Reset":"Today"}</button>
 <button onClick={()=>step(1)} aria-label="Next month"><ChevronRight size={18}/></button></div></div>
 <div className="date-grid">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d=><small key={d}>{d}</small>)}
 {Array.from({length:month.getDay()},(_,i)=><div key={"space"+i}/>)}
 {Array.from({length:days},(_,i)=>{
 const stamp=first.slice(0,8)+String(i+1).padStart(2,"0");
 const items=rows.filter(x=>x.event_date===stamp);
 return <button key={stamp} aria-label={when(stamp,true)+", "+items.length+" entries"} aria-pressed={date===stamp} onClick={()=>select(stamp)}>
 {i+1}<div className="date-dots">{items.slice(0,3).map(e=><i key={e.id}/>)}</div></button>})}</div>
 <input aria-label="Go to date" type="date" value={date} onChange={e=>{if(e.target.value)select(e.target.value)}}/>
 </div>
 <div className="daily"><div className="month-bar"><h2>{when(date,true)}</h2><button aria-label="Add on this date" onClick={()=>props.add(date)}><Plus size={18}/></button></div>
 {busy?<p>Loading entries…</p>:current.length?current.map(r=><Row row={r} props={props} key={r.id}/>):<p>No entries for this day.</p>}
 </div></div>
}
type Overview={counts:{category:string;total:number}[];months:{month:string;total:number}[];entries:number;days:number;favorites:number};
function examples():Overview{
 const rows=sample(),counts=new Map<string,number>(),months=new Map<string,number>();
 for(const row of rows){
 const month=row.event_date.slice(0,7),category=row.kind==="Memory"?"Memories":row.kind+"s";
 counts.set(category,(counts.get(category)||0)+1);
 months.set(month,(months.get(month)||0)+1)
 }
 return {entries:rows.length,days:new Set(rows.map(x=>x.event_date)).size,favorites:rows.filter(loved).length,
 counts:Array.from(counts,([category,total])=>({category,total})),
 months:Array.from(months,([month,total])=>({month,total})).sort((a,b)=>b.month.localeCompare(a.month))};
}
const colors=["#ad9cfa","#fa997e","#79b5ed","#83d6c2","#f0c77c","#df94ba"];
export function Insights({example,filter,calendar,tick}:{example:boolean;filter:(t:Tab)=>void;calendar:(stamp:string)=>void;tick:number}){
 const [stats,setStats]=useState<Overview|null>(()=>example?examples():null),[error,setError]=useState("");
 useEffect(()=>{if(example)return;let active=true;call<Overview>("constellation").then(s=>{if(active)setStats(s)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[example,tick]);
 if(error)return <p className="notice">{error}</p>;
 if(!stats)return <p role="status">Gathering your entries…</p>;
 const peak=Math.max(...stats.months.map(m=>m.total),1);
 return <div className="overview">
 <div className="figures">
 <button onClick={()=>filter("All")}><Layers/><span>Saved entries</span><strong>{stats.entries}</strong></button>
 <button onClick={()=>calendar("")}><CalendarDays/><span>Days recorded</span><strong>{stats.days}</strong></button>
 <button onClick={()=>filter("Favorites")}><Heart/><span>Favorites</span><strong>{stats.favorites}</strong></button>
 </div>
 <div className="insight-pair">
 <div className="constellation">
 <div className="month-bar"><h2>Your constellation</h2><Orbit/></div>
 <div className="sky">
 <svg viewBox="0 0 500 300" preserveAspectRatio="none" width="100%" height="100%" aria-hidden>
 <ellipse cx="250" cy="150" rx="165" ry="99" fill="none" stroke="currentColor" strokeDasharray="3 6"/>
 <ellipse cx="250" cy="150" rx="120" ry="60" fill="none" stroke="currentColor" opacity=".45" transform="rotate(-23 250 150)"/>
 <ellipse cx="250" cy="150" rx="88" ry="38" fill="none" stroke="currentColor" opacity=".45" transform="rotate(29 250 150)"/></svg>
 <b>{stats.entries}</b>
 {stats.counts.map(({category,total},i)=>{
 const angle=i*2*Math.PI/stats.counts.length-.94;
 return <button key={category} onClick={()=>filter(category as Tab)} style={{left:(50+33*Math.cos(angle))+"%",top:(50+33*Math.sin(angle))+"%"}}>
 <i style={{background:colors[i%6],color:colors[i%6],width:Math.min(24,10+3*Math.log2(total))}}/>{category} · {total}
 </button>})}
 </div>
 <p>{stats.entries?"Select a star to see entries of that type.":"Your first entry will light up this map."}</p>
 </div>
 <div className="months"><div className="month-bar"><h2>Activity by month</h2><CalendarDays size={20}/></div>
 {stats.months.map(m=><button key={m.month} onClick={()=>calendar(m.month+"-01")}><span>{short(m.month+"-01")}</span><i><b style={{width:(m.total*100/peak)+"%"}}/></i><strong>{m.total}</strong><ArrowUpRight size={14}/></button>)}
 {!stats.entries&&<p>Record a memory to start your history.</p>}</div></div></div>
}
