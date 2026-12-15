/* eslint-disable @next/next/no-img-element */
import {useState,useRef,useEffect} from "react";
import {X,Check,ImagePlus,Heart,Archive,Trash2,RotateCcw} from "lucide-react";
import {type Entity, clean} from "@/lib/model";
import {call} from "@/lib/account";
import {compress,dropPictures,ids,kindOf,loved,photoURL,safeHref,sendPicture,types,type Kind} from "@/lib/collection";
import Modal from "./Modal";
import {kindIcons} from "./EntryCard";
type Shot={url:string;blob?:Blob;id?:string;name?:string};
export default function AlbumEditor({initial,close,finish}:{initial:Entity;close:()=>void;finish:(s:string,date?:string)=>void}){
 const [item,setItem]=useState(initial),[busy,setBusy]=useState(""),[error,setError]=useState(""),[warn,setWarn]=useState(""),[tags,setTags]=useState(initial.tags.join(", ")),[shots,setShots]=useState<Shot[]>(()=>ids(initial).map(id=>({url:photoURL(id),id})));
 const urls=useRef<string[]>([]);
 useEffect(()=>{const current=urls.current;return ()=>current.forEach(url=>URL.revokeObjectURL(url))},[]);
 const kind=kindOf(item);
 const update=(values:Partial<Entity>)=>setItem(old=>({...old,...values}));
 const detail=(name:string,v:string)=>setItem(r=>({...r,details:{...r.details,[name]:v}}));
 function choose(k:Kind){setItem(e=>({...e,kind:k,details:{...e.details,Loved:k==="Favorite"?"yes":e.kind==="Favorite"?"":e.details.Loved||""}}))}
 async function pick(files:File[]){
 if(files.length+shots.length>8){setError("Choose up to eight photos per entry.");return}
 setBusy("Preparing photos…");setError("");
 try{for(const file of files){const blob=await compress(file),url=URL.createObjectURL(blob);urls.current.push(url);setShots(v=>[...v,{url,blob,name:file.name}])}}
 catch(e){setError((e as Error).message)}finally{setBusy("")}
 }
 const dirty=item!==initial||tags!==initial.tags.join(", ")||shots.some(x=>!!x.blob)||shots.length!==ids(initial).length;
 function dismiss(){if(busy)return;if(dirty)setWarn("discard");else close()}
 async function save(archive=item.archived){
 const inferred=item.content.trim().split("\n")[0]?.slice(0,100)||shots[0]?.name?.replace(/\.[^.]+$/,"");
 const title=item.title.trim()||inferred;
 if(!title){setError("Add a title, some words or a picture.");return}
 if(kind==="Photo"&&!shots.length){setError("Choose a picture to save a photo.");return}
 if(!item.event_date){setError("Choose a date.");return}
 if(item.source&&!safeHref(item.source)){setError("Use a complete link starting with https:// or http://.");return}
 const keywords=[...new Set(tags.split(",").map(x=>x.trim()).filter(Boolean))];
 if(keywords.length>32||keywords.some(w=>w.length>120)){setError("Use up to 32 tags, each under 121 characters.");return}
 setBusy("Saving…");setError("");setWarn("");
 const sent:string[]=[];const keep:string[]=[];
 try{
 for(const [i,x] of shots.entries()){
 if(x.id){keep.push(x.id);continue}
 setBusy("Uploading photo "+(i+1)+" of "+shots.length+"…");
 const id=await sendPicture(x.blob!);sent.push(id);keep.push(id);
 }
 setBusy("Saving…");
 const payload=clean({...item,title,archived:archive,tags:keywords,details:{...item.details,Pictures:keep.join(",")}});
 await call("save",{record:{...payload,revision:item.revision}});
 }catch(e){
 await dropPictures(sent);
 setError((e as Error).message);setBusy("");return
 }
 const removed=await dropPictures(ids(initial).filter(id=>!keep.includes(id)));
 finish(!removed?"Entry saved. Some detached images could not be removed.":archive?"Moved to archive":initial.archived?"Restored to your collection":"Saved to your collection",item.event_date);
 }
 async function remove(){
 setBusy("Deleting…");
 try{await call("remove",{id:item.id,revision:item.revision});const ok=await dropPictures(ids(initial));finish(ok?"Entry deleted":"Entry deleted. Some pictures could not be removed.")}
 catch(e){setError((e as Error).message);setBusy("")}
 }
 return <Modal title={initial.revision?"Edit entry":"Add to collection"} onClose={dismiss} wide>
 {warn&&<div className="warning" role="alert"><p>{warn==="discard"?"Discard your unsaved changes?":"Permanently delete this entry, its photos and revision history?"}</p><div className="buttons"><button className="plain" onClick={()=>setWarn("")}>Cancel</button><button className="remove" disabled={!!busy} onClick={warn==="discard"?close:remove}>{warn==="discard"?"Discard":"Delete forever"}</button></div></div>}
 <form className="entry-form" onSubmit={e=>{e.preventDefault();if(!busy&&!warn)save()}}>
 <fieldset disabled={!!busy||!!warn}>
 <div className="kind-picker">{types.map(k=>{const I=kindIcons[k];return <button type="button" key={k} aria-pressed={k===kind} onClick={()=>choose(k)}><I size={15}/>{k}</button>})}</div>
 <input aria-label="Title" className="write-title" autoFocus placeholder={kind==="Song"?"Song title":kind==="Date"?"What’s the occasion?":kind==="Memory"?"Name this memory…":"Give it a title…"} value={item.title} onChange={e=>update({title:e.target.value})} maxLength={240}/>
 {kind==="Song"&&<label>Artist<input placeholder="Who sings it?" value={item.details.Artist||""} onChange={e=>detail("Artist",e.target.value)} maxLength={250}/></label>}
 <textarea aria-label="Text" placeholder={kind==="Song"?"What does this song remind you of?":kind==="Memory"?"What happened? Who was there?":"Write whatever you want to remember…"} rows={3} maxLength={64000} value={item.content} onChange={e=>update({content:e.target.value})}/>
 <div className="pic-strip">{shots.map((s,i)=><div key={s.url}><img alt={"Picture "+(i+1)} src={s.url}/><button aria-label={"Remove photo "+(i+1)} type="button" onClick={()=>setShots(shots.filter((_,j)=>i!==j))}><X size={14}/></button></div>)}
 {shots.length<8&&<label className="pick-pic"><ImagePlus size={20}/> Add photos<input type="file" aria-label="Attach photos" accept="image/*" multiple onChange={e=>{const files=Array.from(e.currentTarget.files||[]);e.currentTarget.value="";if(files.length)pick(files)}}/></label>}</div>
 {!!shots.length&&<small>Private to your account. Photos are resized for your collection. Keep your originals separately.</small>}
 <div className="pair"><label>{kind==="Date"?"Important date":"Date"}<input type="date" required value={item.event_date} onChange={e=>update({event_date:e.target.value})}/></label>
 <label>{kind==="Memory"||kind==="Photo"||kind==="Date"?"Place":"Tags"}{kind==="Memory"||kind==="Photo"||kind==="Date"?<input placeholder="Where?" value={item.details.Location||""} maxLength={240} onChange={e=>detail("Location",e.target.value)}/>:<input placeholder="Separate with commas" value={tags} maxLength={1100} onChange={e=>setTags(e.target.value)}/>}</label></div>
 {(kind==="Memory"||kind==="Photo"||kind==="Date")&&<label>Tags<input value={tags} placeholder="People, places, little details…" onChange={e=>setTags(e.target.value)} maxLength={1100}/></label>}
 <label>{kind==="Song"?"Song link":"Link"}<input placeholder={kind==="Song"?"Spotify, Apple Music or YouTube link":"https://… (optional)"} type="url" value={item.source} maxLength={2000} onChange={e=>update({source:e.target.value})}/></label>
 <div className="form-controls">
 {kind!=="Favorite"&&<button type="button" className="plain" aria-label="Favorite" aria-pressed={loved(item)} onClick={()=>detail("Loved",loved(item)?"":"yes")}><Heart size={19} fill={loved(item)?"currentColor":"none"}/></button>}
 {!!initial.revision&&<><button type="button" className="plain" aria-label={item.archived?"Restore":"Archive"} title={item.archived?"Restore":"Archive"} onClick={()=>save(!item.archived)}>{item.archived?<RotateCcw size={18}/>:<Archive size={18}/>}</button><button type="button" className="plain" aria-label="Delete" title="Delete" onClick={()=>setWarn("delete")}><Trash2 size={18}/></button></>}
 <button className="primary"><Check size={17}/>{busy||"Save"}</button></div>
 </fieldset>
 {error&&<p className="notice" role="alert">{error}</p>}
 </form></Modal>
}
