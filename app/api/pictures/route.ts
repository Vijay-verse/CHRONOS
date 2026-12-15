import { get, put, list, del } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import sharp from "sharp";
import { accountAction, rateLimit } from "@/lib/private-store";
import { RequestError } from "@/lib/ledger";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff"};
const problem=(error:string,status=400)=>Response.json({error},{status,headers});
const fail=(e:unknown)=>e instanceof RequestError?problem(e.message,e.status):problem("Photo service unavailable. Please try again.",503);
async function owner(req:Request){
 if(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)throw new RequestError("Photo service unavailable.",404);
 const account=await accountAction("session",{},null) as {id:string}|null;
 if(!account)throw new RequestError("Please sign in again.",401);
 if(req.method!=="GET" && (req.headers.get("origin")!==new URL(req.url).origin||req.headers.get("x-chronos-account")!==account.id))throw new RequestError("Your account changed. Refresh this page.",403);
 rateLimit("picture:"+account.id,req.method==="GET"?300:180);
 return {id:account.id,prefix:"chronos/v1/files/"+account.id+"/pictures/"};
}
function key(req:Request){return z.uuid().parse(new URL(req.url).searchParams.get("id"))}
export async function GET(req:Request){
 try{
 const {prefix}=await owner(req);
 const data=await get(prefix+key(req),{access:"private",useCache:false});
 if(!data?.stream)return problem("Photo unavailable.",404);
 return new Response(data.stream,{headers:{...headers,"Content-Type":"image/jpeg","Content-Disposition":"inline; filename=photo.jpg"}});
 }catch(e){return e instanceof z.ZodError?problem("Unknown photo.",404):fail(e)}
}
export async function POST(req:Request){
 try{
 const {id,prefix}=await owner(req);
 rateLimit("photo-write:"+id,30);
 if(req.headers.get("content-type")!=="image/jpeg")return problem("Choose an image.");
 const bytes=Buffer.from(await req.arrayBuffer());
 if(bytes.length>2200000||bytes[0]!==255||bytes[1]!==216)return problem("Choose a smaller photo.");
 const normalized=await sharp(bytes,{limitInputPixels:8000000}).rotate().resize({width:1800,height:1800,fit:"inside",withoutEnlargement:true}).jpeg({quality:89,mozjpeg:true}).toBuffer().catch(()=>null);
 if(!normalized)return problem("Unable to read this picture.");
 const entries=await list({prefix,limit:500});
 if(entries.hasMore||entries.blobs.length>=500||entries.blobs.reduce((n,x)=>n+x.size,normalized.length)>150*1024*1024)return problem("Your photo collection is full. Download and remove photos to make space.",413);
 const photo=randomUUID();
 await put(prefix+photo,normalized,{access:"private",contentType:"image/jpeg",addRandomSuffix:false,allowOverwrite:false});
 return Response.json({id:photo},{headers});
 }catch(e){return fail(e)}
}
export async function DELETE(req:Request){
 try{
 const {prefix,id}=await owner(req);
 const value=key(req);
 if(!await accountAction("photoUnused",{id:value},id))return problem("This image is still attached.",409);
 await del(prefix+value);
 return Response.json({deleted:true},{headers})
 }catch(e){return fail(e)}
}
