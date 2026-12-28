// SPDX-License-Identifier: GPL-2.0-only
// The worker that unpacks the real ground: one for the page, whichever ground asks. A stand-in answers here at once.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {registerHooks} from "node:module";

// Any ten bytes do for the transcoder, since nothing is unpacked.
const DECODER="data:text/javascript,export const fetchDecoder=async()=>[new Uint8Array(10),new Uint8Array(10)]";
registerHooks({resolve:(name,context,next)=>name==="./library-hosts.mjs"?{url:DECODER,shortCircuit:true}:next(name,context)});
const folder=new URL("../public/scenery/taiwan/",import.meta.url),index=JSON.parse(fs.readFileSync(new URL("index.json",folder)));
const packs=new Map(index.packs.map(p=>[p.bytes,p])),wait=ms=>new Promise(r=>setTimeout(r,ms));
globalThis.document={baseURI:"http://x/",addEventListener(){},removeEventListener(){}};
globalThis.fetch=async url=>new Response(String(url).startsWith("file:")?fs.readFileSync(new URL(url)):new Uint8Array(10));
URL.createObjectURL=()=>"blob:x";URL.revokeObjectURL=()=>{};
const workers=[];
/** One that is `dead` starts, takes its work and never answers. */
let dead=false,held=null; // held: the starts of new workers, while they have to wait
globalThis.Worker=class{
  constructor(){this.dead=dead;this.asked=0;workers.push(this);const start=()=>this.onmessage({data:{}});if(held)held.push(start);else setTimeout(start,1);}
  terminate(){this.gone=true;}
  postMessage({id,bytes}){
    assert.ok(!this.gone,"asked after its end");if(!bytes)return;this.asked++;if(this.dead)return;
    const result=packs.get(bytes.length).tiles.map(([key])=>({key,bytes:1}));setTimeout(()=>{if(!this.gone)this.onmessage({data:{id,result}});},1);
  }
};
const {openLand,FORMATS,renewWorker,ANSWER_MS}=await import("../src/land-store.mjs");
const open=()=>openLand({format:FORMATS[0],base:folder});
const settled=async land=>{for(let i=0;i<200&&land.status.busy;i++)await wait(10);assert.equal(land.status.busy,false);};
/** Counts the listeners on every signal made from now on. */
function countListeners(t){
  let count=0;const p=EventTarget.prototype,{addEventListener:add,removeEventListener:remove}=p;
  p.addEventListener=function(type,...a){if(this instanceof AbortSignal&&type==="abort")count++;return add.call(this,type,...a);};
  p.removeEventListener=function(type,...a){if(this instanceof AbortSignal&&type==="abort")count--;return remove.call(this,type,...a);};
  t.after(()=>Object.assign(p,{addEventListener:add,removeEventListener:remove}));return ()=>count;
}

test("nothing holds on to tiles that were handed over, however long the ground stays",async t=>{
  const land=await open(),{roots}=land.catalogue;land.want(roots);await settled(land);
  const listeners=countListeners(t),worker=workers.at(-1);
  for(let i=0;i<20;i++){const before=worker.asked;for(const key of roots)land.release(key);land.want(roots);await settled(land);assert.ok(worker.asked>before);}
  assert.equal(listeners(),0,"each finished job leaves its listener, and with it all it unpacked");land.close();
});

test("the next ground takes over the worker, which knows its program without the network",async()=>{
  const count=workers.length,land=await open();land.want(land.catalogue.roots);await settled(land);
  assert.equal(workers.length,count);assert.equal(land.status.problem,null);assert.ok(land.status.unpacked>0);land.close();
});

test("a worker that stopped answering is replaced, also when the ground was built anew meanwhile",async t=>{
  t.mock.method(console,"error",()=>{});renewWorker();dead=true;
  const old=workers.length,first=await open();first.want(first.catalogue.roots);
  for(let i=0;i<200&&!workers[old]?.asked;i++)await wait(10);
  const count=workers.length;assert.equal(count,old+1);dead=false;
  const real=setTimeout;let late=null;globalThis.setTimeout=(run,ms,...a)=>ms===ANSWER_MS?(late=run,0):real(run,ms,...a);t.after(()=>{globalThis.setTimeout=real;});
  first.close();const next=await open();next.want(next.catalogue.roots);await wait(100);
  assert.equal(next.status.unpacked,0);assert.ok(late,"nobody watches the worker");late();
  await settled(next);assert.equal(workers.length,count+1);assert.equal(next.status.problem,null);assert.ok(next.status.unpacked>0);next.close();
});

test("a closed ground gives the worker nothing more to do",async()=>{
  renewWorker();held=[];const count=workers.length,land=await open();land.want(land.catalogue.roots);
  for(let i=0;i<400&&!(held.length&&land.status.received===land.status.total);i++)await wait(5);
  assert.equal(held.length,1);await wait(20);land.close();held[0]();held=null;await wait(50); // the file was there, the worker still starting
  assert.equal(workers[count].asked,0);
});
