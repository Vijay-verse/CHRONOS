import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {randomBytes,randomUUID} from "node:crypto";
import {readFileSync} from "node:fs";
import sharp from "sharp";
if(process.env.CHRONOS_TEST_WRITES!=="1")throw Error("Enable disposable tests explicitly.");
const url=process.env.CHRONOS_TEST_URL||"http://localhost:3102";
const server=!process.env.CHRONOS_TEST_URL&&spawn(process.execPath,["node_modules/next/dist/bin/next","start","-p","3102"],{stdio:["ignore","ignore","inherit"]});
const jpeg=await sharp(readFileSync("public/album/lake.webp")).resize({width:450}).jpeg().toBuffer();
function testUser(){
 const credentials={username:"album_"+randomBytes(10).toString("hex"),password:randomBytes(20).toString("hex")};
 let owner="",cookie="";
 const headers=(type="application/json")=>({origin:url,"Content-Type":type,cookie,"X-Chronos-Account":owner});
 async function call(action,args={},expected=200){
 const r=await fetch(url+"/api/universe",{method:"POST",headers:headers(),body:JSON.stringify({...args,action})});
 const result=await r.json();
 if(r.status!==expected)throw Error(action+" returned "+r.status+" "+(result?.error||"Unexpected response"));
 if(r.headers.has("Set-Cookie"))cookie=r.headers.get("Set-Cookie").split(";")[0];
 if(result?.user)owner=result.user.id;
 return result
 }
 return {call,signup:()=>call("signup",credentials),relogin:async()=>{await call("logout");await call("login",credentials)},dispose:async()=>{if(owner){if(!cookie.split("=")[1])await call("login",credentials);await call("deleteAccount",{password:credentials.password,confirmation:"DELETE MY UNIVERSE"})}},
 photo:(key,method="GET")=>fetch(url+"/api/pictures"+(key?"?id="+key:""),{method,headers:headers("image/jpeg"),...(method==="POST"?{body:jpeg}:{})}),
 find:(filter="All",q="")=>call("collection",{filter,q,sort:"Newest",offset:0})}
}
const a=testUser(),b=testUser();
try{
 if(server)for(let i=0;i<40;i++){try{if((await fetch(url)).ok)break}catch{}await new Promise(r=>setTimeout(r,250))}
 await a.signup();await b.signup();
 console.log("ALBUM TEST account creation");
 const row={id:randomUUID(),title:"Lake break",content:"Hiking with Priya",original:"Hiking with Priya",event_date:"2026-06-01",kind:"Memory",modules:[],tags:["trail"],details:{Location:"Orta"},source:"",archived:false,ai_allowed:false,revision:0};
 assert.equal((await a.find()).length,0);
 const uploaded=await a.photo(null,"POST");assert.equal(uploaded.status,200);const {id}=await uploaded.json();assert.ok(id);
 row.details.Pictures=id;
 const memory=await a.call("save",{record:row});
 const song=await a.call("save",{record:{...row,id:randomUUID(),title:"Space Song",content:"",original:"",kind:"Song",source:"https://example.com/track",details:{Artist:"Beach House",Loved:"yes"}}});
 const note=await a.call("save",{record:{...row,id:randomUUID(),title:"Something written",kind:"Reflection",modules:["Mirror"],details:{}}});
 const constellation=await a.call("constellation");
 assert.equal(constellation.entries,3);assert.equal(constellation.days,1);
 assert.equal(constellation.favorites,1);assert.equal(constellation.months[0].month,"2026-06");
 assert.equal(constellation.counts.find(x=>x.category==="Songs").total,1);
 assert.equal((await b.call("constellation")).entries,0);
 const getMonth=month=>a.call("collection",{filter:"All",sort:"Event date",q:"",offset:0,month});
 assert.equal((await getMonth("2026-06")).length,3);assert.equal((await getMonth("2026-07")).length,0);
 await a.call("palette",{palette:"eclipse"});
 console.log("VERIFIED constellation counts, isolation and calendar month query");
 await a.call("palette",{palette:"forest"});
 await a.relogin();
 assert.equal((await a.call("profile")).palette,"forest");
 assert.equal((await a.find("All","June Priya orta"))[0].id,memory.id);
 assert.equal((await a.find("Memories","trail"))[0].id,memory.id);
 assert.equal((await a.find("Songs","beach house"))[0].id,song.id);
 assert.equal((await a.find("Photos"))[0].details.Pictures,id);
 assert.equal((await a.find("Notes"))[0].id,note.id);
 assert.equal((await a.find("Favorites"))[0].id,song.id);
 assert.equal((await b.find()).length,0);
 const image=await a.photo(id);assert.equal(image.status,200);
 assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).width,450);
 assert.equal((await b.photo(id)).status,404);
 assert.equal((await a.photo(id,"DELETE")).status,409);
 console.log("ALBUM TEST photo, account isolation, saved theme, artist, favorite, month, tag and prior record retrieval");
 const archived=await a.call("save",{record:{...memory,archived:true}});
 assert.equal((await a.find("Archived"))[0].id,memory.id);
 await a.call("remove",{id:archived.id,revision:archived.revision});
 assert.equal((await a.photo(id,"DELETE")).status,200);
 assert.equal((await a.photo(id)).status,404);
 console.log("ALBUM TEST archive and photo removal");
}finally{
 try{await Promise.all([a.dispose(),b.dispose()]);console.log("ALBUM TEST disposable accounts cleaned")}finally{if(server)server.kill("SIGTERM")}
}
