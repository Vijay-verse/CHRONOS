import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { ledger as previous, mutations as writes, RequestError } from "./ledger-base";
export { initialize, readPrefs, RequestError } from "./ledger-base";
export const mutations = new Set([...writes, "palette"]);
export function ledger(db:DatabaseSync,action:string,p:Record<string,unknown>):unknown {
 if(action==="palette"){
   const color=z.enum(["eclipse","paper","lilac","forest","night"]).parse(p.palette);
   db.prepare("update account set prefs=json_set(prefs,'$.palette',?)").run(color);
   return true;
 }
 if(action==="photoUnused") {
   const id=z.uuid().parse(p.id);
   return !db.prepare("select 1 from entities where instr(body,?)>0 limit 1").get(id);
 }
 const kind="case when body->>'kind' in ('Memory','Experience','Milestone','Conversation','Travel','Collection') then 'Memories' when body->>'kind' in ('Calendar event','Date','Birthday','Anniversary') then 'Dates' when body->>'kind'='Song' then 'Songs' when body->>'kind'='Photo' then 'Photos' when body->>'kind'='Favorite' then 'Favorites' when exists(select 1 from json_each(body,'$.modules') where value='Archive') and body->>'kind'<>'Note' then 'Memories' else 'Notes' end";
 if(action==="constellation"){
  const counts = db.prepare("select "+kind+" as category, count(*) as total from entities where archived=0 group by category").all();
  const totals = db.prepare("select count(*) as entries, count(*) filter(where body->>'kind'='Favorite' or body->>'$.details.Loved'='yes') as favorites, count(distinct event_date) as days from entities where archived=0").get();
  const months = db.prepare("select substr(event_date,1,7) as month,count(*) as total from entities where archived=0 group by month order by month desc limit 12").all();
  return {counts,months,...totals};
 }
 if(action!=="collection")return previous(db,action,p);
 const f=z.object({filter:z.enum(["All","Notes","Memories","Dates","Favorites","Songs","Photos","Archived"]),q:z.string().max(300),offset:z.int().min(0).max(10000000),month:z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),sort:z.enum(["Newest","Oldest","Event date"])}).parse(p);
 const where=["archived=?"];
 const args:(string|number)[]=[Number(f.filter==="Archived")];
 
 if(f.month){where.push("event_date>=? and event_date<=?");args.push(f.month+"-01",f.month+"-31")}
 if(f.filter==="Photos")where.push("("+kind+"='Photos' or length(body->>'$.details.Pictures')>0)");
 else if(f.filter==="Favorites")where.push("("+kind+"='Favorites' or body->>'$.details.Loved'='yes')");
 else if(f.filter!=="All"&&f.filter!=="Archived"){where.push("("+kind+")=?");args.push(f.filter)}
 // Treat searches as text, including fragments and Unicode, with month names for dates.
 if(f.q.trim()){
 const words=f.q.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0,25)??[];
 const months="january february march april may june july august september october november december".split(" ");
 db.function("in_collection",{deterministic:true},(body)=>{
   const r=JSON.parse(String(body));
   const fields=Object.entries(r.details).filter(([key])=>!["Pictures","Loved"].includes(key)).map(([,value])=>value);
   const month=months[Number(r.event_date.slice(5,7))-1];
   const txt=[r.title,r.kind,r.content,r.original,r.event_date,month,r.source,...r.tags,...fields].join(" ").toLocaleLowerCase();
   return Number(words.length?words.every(w=>txt.includes(w)):txt.includes(f.q.toLowerCase().trim()))
 });
 where.push("in_collection(body)=1");
 }
 const order=f.sort==="Oldest"?"body->>'created_at' asc":f.sort==="Event date"?"event_date desc":"body->>'created_at' desc";
 return db.prepare("select body from entities where "+where.join(" and ")+" order by "+order+", id desc limit 25 offset ?").all(...args,f.offset).map(row=>JSON.parse(String(row.body)));
}
