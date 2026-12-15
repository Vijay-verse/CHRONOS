/* eslint-disable @next/next/no-img-element */
import {Heart,Music2,Camera,CalendarDays,StickyNote,Images,ArrowUpRight,Star,MapPin,Link2} from "lucide-react";
import {type Entity} from "@/lib/model";
import {kindOf,loved,photos,when,safeHref} from "@/lib/collection";
import {Vinyl} from "./AlbumArt";
export const kindIcons={Note:StickyNote,Memory:Camera,Date:CalendarDays,Favorite:Heart,Song:Music2,Photo:Images};
type Props={entry:Entity;example:boolean;open:()=>void;toggle:()=>void;disabled:boolean;list:boolean};
export default function EntryCard({entry:r,example,open,toggle,disabled,list}:Props){
 const kind=kindOf(r),Icon=kindIcons[kind],pics=photos(r,example),d=r.details,src=pics[0];
 const date=new Date(r.event_date+"T12:00:00");
 const style=src&&kind!=="Song"?"image-card":kind==="Date"?"date-card":kind==="Song"?"song-card":"note-card";
 const paper=d.Paper||(["butter","sage","rose","blue"][r.id.charCodeAt(0)%4]);
 const label=r.kind==="Favorite"?"Favorite":kind;
 const title=<h2>{r.title}</h2>;
 const icon=<span className="kindline"><Icon size={15} strokeWidth={2}/>{label}</span>;
 const heart=<button className={"love"+(loved(r)?" loved":"")} disabled={disabled} onClick={toggle} aria-label={(loved(r)?"Remove from favorites · ":"Add to favorites · ")+r.title} aria-pressed={loved(r)}><Heart size={18} fill={loved(r)?"currentColor":"none"}/></button>;
 if(list)return <article className="list-row"><button onClick={open} className="line-hit"><span className={"line-pic "+kind}>{src?<img alt="" src={src} loading="lazy"/>:<Icon size={21}/>}</span><span className="line-text"><b>{r.title}</b><small>{[label,d.Artist,d.Location,r.content].filter(Boolean).join(" · ")}</small></span><time>{when(r.event_date)}</time></button>{heart}</article>;
 return <article className={"card "+style+" "+paper}>
 <button type="button" className="read-card" onClick={open} aria-label={"Open "+r.title}/>
 {src&&kind!=="Song"?<><div className="print">
 <img alt="" src={src} loading="lazy"/>{pics.length>1&&<span className="multiple"><Images size={13}/>{pics.length}</span>}
 </div><div className="print-info">{title}<div className="mini">{d.Location?<span><MapPin size={13}/>{d.Location}</span>:icon}<time>{when(r.event_date)}</time></div></div></>
 :kind==="Date"?<>{icon}<div className="cal"><b>{date.getDate()}<svg viewBox="0 0 104 77" fill="none"><path d="M73 9C11 -1 -12 52 22 67C56 82 101 60 99 34C97 7 41 0 20 19" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg></b><div>{date.toLocaleDateString("en-US",{month:"long"})}<small>{date.toLocaleDateString("en-US",{weekday:"long"})} · {date.getFullYear()}</small></div></div>{title}{r.content&&<p>{r.content}</p>}</>
 :kind==="Song"?<>{icon}<Vinyl sky cover={src}/>{title}<p>{d.Artist||"Saved track"}</p>{safeHref(r.source)&&<a className="listen" href={safeHref(r.source)} target="_blank" rel="noopener noreferrer" aria-label={"Listen to "+r.title}><ArrowUpRight size={18}/></a>}</>
 :<>{icon}{title}{r.content&&<p>{r.content}</p>}<div className="mini"><time>{when(r.event_date)}</time>{r.source?<Link2 size={17}/>:<Star size={23} strokeWidth={1.5}/>}</div></>}
 {heart}
 </article>
}
