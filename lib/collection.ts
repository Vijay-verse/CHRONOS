import { type Entity, blank, today } from "./model";
import {accountHeaders} from "./account";
export const tabs=["All","Notes","Memories","Dates","Favorites","Songs","Photos","Archived"] as const;
export type Tab=typeof tabs[number];
export const types=["Note","Memory","Date","Favorite","Song","Photo"] as const;
export type Kind=typeof types[number];
export type Theme="eclipse"|"paper"|"night"|"forest"|"lilac";
export const themes:Record<Theme,string>={eclipse:"Eclipse",paper:"Sunlit paper",forest:"Moss",lilac:"Wisteria",night:"Midnight"};
export function kindOf(e:Entity):Kind{
 if(types.includes(e.kind as Kind))return e.kind as Kind;
 if(["Calendar event","Birthday","Anniversary"].includes(e.kind))return "Date";
 if(e.modules.includes("Archive")||["Experience","Milestone","Conversation","Travel","Collection"].includes(e.kind))return "Memory";
 return "Note";
}
export const loved=(e:Entity)=>e.kind==="Favorite"||e.details.Loved==="yes";
export function ids(e:Entity){return (e.details.Pictures||"").split(",").filter(x=>/^[a-f0-9-]{36}$/.test(x))}
export const photoURL=(id:string)=>"/api/pictures?id="+encodeURIComponent(id);
export const photos=(e:Entity,example=false)=>example&&e.details.Example?e.details.Example.split(",").map(x=>"/album/"+x+".webp"):ids(e).map(photoURL);
export function newEntry(kind:Kind="Note"){return {...blank(),kind}}
export function when(d:string,full=false){
 const date=new Date(d+"T12:00:00");
 return date.toLocaleDateString("en-US",{month:full?"long":"short",day:"numeric",year:"numeric"});
}
export function sample(){
 const data:[string,Kind,string,string,Record<string,string>,string?][]=[
 ["Summer in Greece","Memory","2025-06-18","Salt in my hair, a ferry at sunrise and a whole week with nowhere to be.",{Example:"coast,beach","Location":"Greece",Loved:"yes"}],
 ["Little things I love","Note","2025-06-14","1. Fresh sheets\n2. Coffee before sunrise\n3. Long train rides\n4. Songs on repeat",{Paper:"butter"}],
 ["Space Song","Song","2025-06-12","This one feels like driving home at dusk.",{Artist:"Beach House",Cover:"sky",Loved:"yes"},"https://open.spotify.com/track/7H0ya83CMmgFcOhw0UB6ow"],
 ["A weekend away","Date","2025-07-26","Cabin booked. Bring the film camera and our old deck of cards.",{Paper:"rose",Location:"Lake Como"}],
 ["Kyoto in spring","Photo","2025-04-03","The quiet walk back through the old streets.",{Example:"city"}],
 ["The perfect pour","Favorite","2025-03-30","A little café down a side street. Order the house blend.",{Example:"coffee"}],
 ["Wildflower season","Photo","2025-03-18","Color inspiration for the kitchen.",{Example:"flowers",Loved:"yes"}],
 ["A place to return to","Memory","2025-03-01","No signal. Just trees and a little mountain air.",{Example:"forest,lake"}],
 ["Sunday plans","Note","2025-02-23","Buy tulips, try a new recipe, finally finish that book.",{Paper:"sage"}],
 ["At the lake","Memory","2025-02-14","All the greens that summer.",{Example:"lake"}],
 ["Golden hour","Photo","2025-02-10","The sky on the way home.",{Example:"sky"}],
 ["By the sea","Memory","2025-02-04","One last swim before we left.",{Example:"beach"}]
 ];
 return data.map(([title,kind,event_date,content,details,source],i):Entity=>({id:"sample"+i,title,kind,event_date,content,details,source:source||"",tags:[],modules:[],archived:false,original:content,revision:1,created_at:event_date,updated_at:event_date,ai_allowed:false}))
}
export function sampleList(q:string,filter:Tab,sort:string){
 const data=sample().filter(r=>filter==="All"||filter==="Favorites"&&loved(r)||filter==="Photos"&&r.details.Example||filter==="Memories"&&r.kind==="Memory"||filter===r.kind+"s").filter(r=>{
 const text=[r.title,r.content,r.kind,r.source,r.event_date,when(r.event_date,true),...Object.values(r.details)].join(" ").toLowerCase();
 return q.trim().toLowerCase().split(/\s+/).every(w=>text.includes(w))});
 if(sort==="Oldest")return data.reverse();
 if(sort==="Event date")return data.sort((a,b)=>b.event_date.localeCompare(a.event_date));
 return data;
}
export async function compress(file:File){
 if(file.size>32*1024*1024)throw Error("Choose photos under 32 MB each.");
 const bmp=await createImageBitmap(file).catch(()=>{throw Error("Use a JPEG, PNG or WebP photo.")});
 try{
 const factor=Math.min(1,1800/Math.max(bmp.width,bmp.height));
 const canvas=document.createElement("canvas");
 canvas.width=Math.max(1,Math.round(bmp.width*factor));canvas.height=Math.max(1,Math.round(bmp.height*factor));
 const ctx=canvas.getContext("2d")!;ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
 for(const quality of [0.93,0.82,0.66]){
 const blob=await new Promise<Blob|null>(res=>canvas.toBlob(res,"image/jpeg",quality));
 if(blob&&blob.size<2200000)return blob;
 }throw Error("That image is too large. Choose a smaller one.");
 }finally{bmp.close()}
}
export async function sendPicture(blob:Blob){
 const r=await fetch("/api/pictures",{method:"POST",body:blob,headers:{...accountHeaders(),"Content-Type":"image/jpeg"}});
 const out=await r.json();if(!r.ok)throw Error(out.error);return out.id as string
}
export async function dropPictures(pics:string[]){
 const results=await Promise.allSettled(pics.map(id=>fetch(photoURL(id),{method:"DELETE",headers:accountHeaders()})));
 return results.every(x=>x.status==="fulfilled"&&x.value.ok)
}
export function safeHref(url:string){try{const u=new URL(url);if(["https:","http:"].includes(u.protocol))return u.href}catch{}return ""}
export {today};
