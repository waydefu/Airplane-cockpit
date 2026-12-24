// SPDX-License-Identifier: GPL-2.0-only
// picture-levels.mjs with the real download code, a stand-in for the browser store and no GPU.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {createHash} from "node:crypto";
import {setTimeout as pause} from "node:timers/promises";
import {startServer} from "./net-server.mjs";

const all=new Map();let full=false;
globalThis.caches={keys:async()=>[...all.keys()],delete:async n=>all.delete(n),async open(n){
  if(!all.has(n))all.set(n,new Map());const c=all.get(n);
  return {keys:async()=>[...c.keys()].map(url=>({url})),match:async k=>new Response(c.get(k.url)),
    put:async(url,r)=>{if(full)throw Object.assign(new Error("full"),{name:"QuotaExceededError"});c.set(url,new Uint8Array(await r.arrayBuffer()));}};
}};
// A minute passes at once: the only timer that long is the one under test.
const wait=globalThis.setTimeout,now=performance.now.bind(performance);let ahead=0;
performance.now=()=>now()+ahead;globalThis.setTimeout=(run,ms,...rest)=>wait(run,ms===KEEP_MS+100?5:ms,...rest);
const {KEEP_MS}=await import("../src/picture-levels-logic.mjs"),{createPictureLevels}=await import("../src/picture-levels.mjs");
const {download,downloads}=await import("../src/download.mjs");

const root=new URL("../public/assets/rcss/",import.meta.url),name="apron.ktx2",whole=fs.readFileSync(new URL(name,root));
const width=bytes=>new DataView(bytes.buffer,bytes.byteOffset).getUint32(20,true);
async function until(run,what){for(let i=0;i<300;i++){if(run())return;await pause(10);}assert.fail(what);}
const repaints=[]; // for each picture that changed its size: whether the screen must be drawn again
/** One picture outside, seen first from there. */
async function setUp(server,events){
  const file={url:new URL(name,server.url).href,bytes:whole.length,sha256:createHash("sha256").update(whole).digest("hex"),what:"圖片"},texture={image:{width:width(whole),height:width(whole)}};
  await download(file.url,file);
  const levels=createPictureLevels({parse:async bytes=>({image:{width:width(bytes),height:width(bytes)}}),replace:async(textures,picture,seen)=>{for(const t of textures)t.image=picture.image;repaints.push(!!seen?.());},
    onFail:(place,error,again)=>events.push({place,again}),onDone:place=>events.push({done:place})});
  levels.go("outside");levels.add("outside",file,[{textures:[texture]}]);
  return {levels,texture};
}
const options={root:new URL(".",root).pathname};

test("the picture of the place that was left shrinks after a minute and returns whole, without the network",async()=>{
  const server=await startServer(options),events=[];
  try{
    const {levels,texture}=await setUp(server,events),asked=server.log.length;
    levels.go("inside");await pause(80);assert.equal(texture.image.width,width(whole),"a short look inside changes nothing");
    levels.go("outside");levels.go("inside");ahead+=KEEP_MS+200;await until(()=>texture.image.width===1024,"it did not shrink");
    assert.deepEqual(repaints.splice(0),[false],"nobody sees it: a page at rest must not draw because of it");
    levels.go("outside");await until(()=>texture.image.width===width(whole),"it did not return");assert.deepEqual(repaints.splice(0),[true]);
    assert.equal(server.log.length,asked,"everything came from the store");assert.deepEqual(events,[]);levels.dispose();
  }finally{await server.close();}
});
test("a picture that cannot return is reported, and trying again brings it",async()=>{
  const server=await startServer(options),events=[];
  try{
    const {levels,texture}=await setUp(server,events);
    levels.go("inside");ahead+=KEEP_MS+200;await until(()=>texture.image.width===1024,"it did not shrink");
    for(const c of all.values())for(const [url,bytes] of c)c.set(url,bytes.slice(0,-1)); // the store lost it
    const real=globalThis.fetch;globalThis.fetch=async()=>new Response("",{status:404});
    levels.go("outside");await until(()=>events.length,"no word of it");assert.equal(events[0].place,"outside");assert.equal(texture.image.width,1024);
    await pause(50);globalThis.fetch=real;events[0].again();await until(()=>events.at(-1).done,"not brought back");
    assert.equal(events.at(-1).done,"outside");assert.equal(texture.image.width,width(whole));levels.dispose();
  }finally{await server.close();}
});
/** Every stored file fails its check, and the server has nothing better, while run() lasts. */
async function without(run){
  for(const c of all.values())for(const [url,bytes] of c)c.set(url,bytes.slice(0,-1));
  const real=globalThis.fetch;globalThis.fetch=async()=>new Response("",{status:404});
  try{await run();}finally{globalThis.fetch=real;}
}
test("the notice goes when the user has left for so long that the pictures may be small",async()=>{
  const server=await startServer(options),events=[];
  try{
    const {levels,texture}=await setUp(server,events);
    levels.go("inside");ahead+=KEEP_MS+200;await until(()=>texture.image.width===1024,"it did not shrink");
    await without(async()=>{
      levels.go("outside");await until(()=>events.length,"no word of it");await pause(50);
      levels.go("inside");ahead+=KEEP_MS+200;await until(()=>events.at(-1).done,"the notice stays for good");
    });
    assert.equal(events.at(-1).done,"outside");assert.equal(texture.image.width,1024);
    levels.go("outside");await until(()=>texture.image.width===width(whole),"it did not return");levels.dispose();
  }finally{await server.close();}
});
test("each place has its own notice, and a lost file does not hold up the others",async()=>{
  const server=await startServer(options),events=[],other="ground-color.ktx2",bytes=fs.readFileSync(new URL(other,root)),cabin={image:{width:width(bytes),height:width(bytes)}};
  assert.ok(width(bytes)>1024);const told=place=>events.some(e=>e.place===place),done=place=>events.some(e=>e.done===place);
  try{
    const {levels,texture}=await setUp(server,events),file={url:new URL(other,server.url).href,bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex"),what:"圖片"};await download(file.url,file);
    levels.add("inside",file,[{textures:[cabin]}]);
    levels.go("elsewhere");ahead+=KEEP_MS+200;await until(()=>cabin.image.width===1024&&texture.image.width===1024,"they did not shrink");
    await without(async()=>{
      levels.go("inside");await until(()=>told("inside"),"no word of the flight deck");await pause(50);
      levels.go("outside");await until(()=>told("outside"),"no word of the outside");await pause(50);assert.equal(done("inside"),false,"it may still be wanted");
      ahead+=KEEP_MS+200;await events.at(-1).again();assert.ok(done("inside"),"its notice stays");assert.equal(done("outside"),false);
    });
    // Only the outside is lost now: the flight deck returns all the same.
    await download(file.url,file);const apron=globalThis.fetch;globalThis.fetch=async(url,o)=>String(url).endsWith(name)?new Response("",{status:404}):apron(url,o);
    try{levels.go("inside");await until(()=>cabin.image.width===width(bytes),"it waits for the lost file");assert.equal(texture.image.width,1024);}finally{globalThis.fetch=apron;}
    await events.at(-1).again?.();levels.go("outside");await until(()=>texture.image.width===width(whole),"it did not return");assert.ok(done("outside"));
    levels.dispose();
  }finally{await server.close();}
});
test("without a store the large pictures stay",async()=>{
  const server=await startServer(options),events=[];
  try{
    for(const c of all.values())c.clear();full=true;const {levels,texture}=await setUp(server,events);await until(()=>downloads.store.problem,"the store still works");
    levels.go("inside");ahead+=KEEP_MS+200;await pause(100);assert.equal(texture.image.width,width(whole));levels.dispose();
  }finally{await server.close();}
});
