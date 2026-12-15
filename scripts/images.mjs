import {mkdir,writeFile,access} from "node:fs/promises";
import sharp from "sharp";
const photos={
 coast:["1533105079780-92b9be482077","1507525428034-b723cf961d3e"],
 lake:["1470770841072-f978cf4d019e","1464822759023-fed622ff2c3b"],
 sky:["1472120435266-53107fd0c44a","1473116763249-2faaef81ccda"],
 flowers:["1490750967868-88aa4486c946","1497250681960-ef046c08a56e"],
 coffee:["1495474472287-4d71bcdd2085","1510591509098-f4fdc6d0ff04"],
 forest:["1441974231531-c6227db76b6e","1470071459604-3b5ec3a7fe05"],
 city:["1493976040374-85c8e12f0c0e","1490806843957-31f4c9a91c65"],
 beach:["1507525428034-b723cf961d3e","1500530855697-b586d89ba3ee"]
};
await mkdir("public/album",{recursive:true});
await Promise.all(Object.entries(photos).map(async ([name,ids])=>{
 const path="public/album/"+name+".webp";
 try{await access(path);return}catch{}
 for(const id of ids)try{
 const response=await fetch("https://images.unsplash.com/photo-"+id+"?w=1000&q=84&fit=crop&fm=jpg",{signal:AbortSignal.timeout(9000)});
 if(!response.ok)continue;
 const img=await sharp(Buffer.from(await response.arrayBuffer())).resize({width:980,withoutEnlargement:true}).webp({quality:84}).toBuffer();
 await writeFile(path,img);console.log("Photo asset",name,id);return
 }catch{}
 throw Error("Photo unavailable "+name);
}));

const noise=Buffer.alloc(144*144);
let seed=57;
for(let i=0;i<noise.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;noise[i]=seed>>>24}
await sharp(noise,{raw:{width:144,height:144,channels:1}}).greyscale().png().toFile("public/album/paper.png");
for (const size of [192,512])await sharp("public/icon.svg",{density:size*2}).resize(size,size).png().toFile("public/icon-"+size+".png");

const original="art/eclipse.png";
await sharp(original).webp({quality:89,effort:5}).toFile("public/album/eclipse.webp");
await sharp(original).resize({width:1050}).webp({quality:86,effort:5}).toFile("public/album/dusk.webp");

await sharp("art/timeline.png").resize({width:1440,withoutEnlargement:true}).webp({quality:90}).toFile("public/album/timeline.webp");
await sharp("art/timeline.png").resize({width:900,withoutEnlargement:true}).webp({quality:88}).toFile("public/album/haze.webp");
