import {chromium as browser} from "playwright-core";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
import sharp from "sharp";
const url="http://127.0.0.1:3100";
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","-p","3100"],{stdio:["ignore","ignore","inherit"]});
let app;
try{
 const linux=process.env.CHROMIUM_PATH?null:(await import("@sparticuz/chromium")).default;
 app=await browser.launch({executablePath:linux?await linux.executablePath():process.env.CHROMIUM_PATH,args:linux?linux.args:[],headless:true});
 for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break}catch{} await new Promise(r=>setTimeout(r,250))}
 const page=await app.newPage();
 for(const width of [1380,390]){
 await page.setViewportSize({width,height:width===390?920:1030});
 page.setDefaultTimeout(30000);
 const errors=[];page.on("pageerror",e=>errors.push(e.message.slice(0,140)));
 await page.route("**/api/universe",s=>s.fulfill({json:null}));
 await page.goto(url+"?screen="+width+"#timeline",{waitUntil:"networkidle"});await page.locator(".hero.passage .mist-frame").waitFor();await page.evaluate(async()=>{const src=getComputedStyle(document.querySelector(".mist-frame")).backgroundImage.split('"')[1];const photo=new Image();photo.src=src;await photo.decode();if(!photo.naturalWidth)throw Error("Missing Timeline image")});await page.evaluate(()=>document.fonts.ready);
 const shot=await sharp(await page.screenshot()).resize({width:width>400?845:380}).webp({quality:63}).toBuffer();
 if(process.env.ALBUM_SCREEN==="1"){
 const b=shot.toString("base64");console.log("SIZE"+width+" "+b.length);
 for(let i=0;i<b.length;i+=1560){console.log("FRAME"+width+"-"+i+" "+b.slice(i,i+1560));await new Promise(r=>setTimeout(r,25))}
 }
 console.log("UI CHECK",width,await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.querySelectorAll("article").length]),errors);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const btn=(name)=>page.getByRole("button",{name,exact:true});
 await btn("Home").click();await page.locator(".hero .artwork").waitFor();await page.getByLabel("Search collection").fill("beach house");
 await btn("Open Space Song").click();await page.getByRole("dialog").getByText("Space Song",{exact:true}).waitFor();
 await btn("Close dialog").click();await btn("Clear search").click();
 await btn("Photos").click();await btn("Open Summer in Greece").click();await btn("Next photo").click();
 await btn("Close dialog").click();await btn("List view").click();
 await btn("Timeline").click();await page.locator(".stream-group").first().waitFor();
 await btn("Calendar").click();await page.locator(".daily").getByText("Summer in Greece").waitFor();await btn("Next month").click();await page.getByRole("heading",{name:"July 2025",exact:true}).waitFor();
 await btn("Insights").click();await page.getByRole("heading",{name:"Your constellation"}).waitFor();
 await page.locator(".figures button").last().click();await page.locator(".home-page").waitFor();
 await btn("Themes").click();await btn("Midnight").click();
 await page.locator(".album.night").waitFor();
 await btn("Sign in").click();await page.getByLabel("Username").waitFor();await btn("Close dialog").click();
 await page.locator(".right-nav .primary").click();await btn("Create account").waitFor();assert.deepEqual(errors,[]);
 console.log("UI SUCCESS",width)
 }
}finally{await app?.close();server.kill("SIGTERM")}
