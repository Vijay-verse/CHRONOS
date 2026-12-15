import {chromium} from "playwright-core";
import {spawn} from "node:child_process";
import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
const local = "http://localhost:3106";
const proc=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-p","3106"],{stdio:"ignore"});
let browser;
try{
  let executablePath=process.env.CHROMIUM_PATH;
  let args=[];
  if(!executablePath){
    const mod=(await import("@sparticuz/chromium")).default;
    executablePath=await mod.executablePath();args=mod.args;
  }
  browser=await chromium.launch({executablePath,args});
  for(let attempt=0;attempt<40;attempt++){
    if(await fetch(local).then(r=>r.ok).catch(()=>false))break;
    await sleep(200);
  }
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  const entries=new Map();
  const user={id:"4db90839-7c89-4f3c-b110-950e2c81c5c5",username:"offlineTest"};
  page.setDefaultTimeout(5500);
  await context.route("**/api/universe",async route=>{
    const body=route.request().postDataJSON();
    const headers=route.request().headers();
    switch(body.action){
      case "session":return route.fulfill({json:user});
      case "profile":return route.fulfill({json:{}});
      case "search":return route.fulfill({json:[...entries.values()]});
      case "save":{
        assert.equal(headers["x-chronos-account"],user.id);
        const saved={...body.record,revision:1,created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
        entries.set(saved.id,saved);
        return route.fulfill({json:saved});
      }
      default:return route.fulfill({json:true});
    }
  });
  await page.goto(local+"/#notes");
  await page.getByRole("button",{name:/^Add/i}).first().waitFor();
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await sleep(650);
  await context.setOffline(true);
  await page.locator('.bar-right .action').first().click();
  if(!await page.locator('dialog textarea').count()){
    const option=page.getByRole('button',{name:"Note",exact:true});
    if(await option.count())await option.first().click();
  }
  const dialog=page.locator('dialog').last();
  console.log("Editor controls",JSON.stringify(await dialog.locator('input,textarea,button').evaluateAll(xs=>xs.map(x=>x.placeholder||x.innerText||x.type))).slice(0,460));
  await dialog.locator('input:not([type]),input[type="text"]').first().fill("My test note");
  await dialog.locator('textarea').first().fill("A disconnected browser test.");
  await dialog.getByRole('button',{name:/^Save/}).last().click();
  await page.getByText(/1 edit saved on this device/).first().waitFor();
  assert.equal(entries.size,0);
  await page.reload();
  await page.getByText("My test note",{exact:true}).first().waitFor();
  await context.setOffline(false);
  for(let i=0; i<100 && !entries.size;i++)await sleep(60);
  assert.equal(entries.size,1);
  assert.equal([...entries.values()][0].title,"My test note");
  await page.locator('aside[aria-label="Sync status"]').waitFor({state:"hidden"});
  console.log("PASS Offline save, reload, automatic reconnect, one confirmed write.");
}finally{await browser?.close();proc.kill();}
