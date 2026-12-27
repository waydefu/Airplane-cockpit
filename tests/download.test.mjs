// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {addRange,gaps,split,heldBytes,parseContentRange,partSize,isFinalStatus,createMeter,createEstimate,PART_MIN,PART_MAX,PIECE} from "../src/download-logic.mjs";
import {createDownloads,download,readList,STALL_MS} from "../src/download.mjs";
import {createStore} from "../src/store.mjs";
import {startServer} from "./net-server.mjs";

const root=fs.mkdtempSync(path.join(os.tmpdir(),"a320-net-")),size=700000;
const good=Buffer.from(Uint8Array.from({length:size},(_,i)=>(i*7+(i>>8))&255)),sha256=createHash("sha256").update(good).digest("hex");
fs.mkdirSync(path.join(root,"a"));fs.writeFileSync(path.join(root,"a/file.bin"),good);fs.writeFileSync(path.join(root,"a/list.json"),'{"x":1}');
test.after(()=>fs.rmSync(root,{recursive:true}));

/** A stand-in for the browser's cache storage. */
function memoryCaches(){
  const all=new Map();
  return {all,keys:async()=>[...all.keys()],delete:async n=>all.delete(n),
    async open(n){
      if(!all.has(n))all.set(n,new Map());const c=all.get(n);
      return {keys:async()=>[...c.keys()].map(url=>({url})),match:async k=>new Response(c.get(k.url)),put:async(url,r)=>{c.set(url,new Uint8Array(await r.arrayBuffer()));}};
    }};
}
const heldAfter=caches=>[...caches.all.get("a320/a/file.bin/"+sha256).values()].reduce((s,b)=>s+b.length,0);
const none=()=>createStore(null);
async function withServer(options,run){const server=await startServer({root,...options});try{await run(server,new URL("a/file.bin",server.url).href);}finally{await server.close();}}
const quick={pauses:[5,5,5],stallMs:150,quietMs:40};
const same=data=>assert.ok(Buffer.from(data).equals(good),"the bytes are the audited ones");
const sent=server=>server.log.reduce((s,e)=>s+e.sent,0);

test("byte ranges are merged, and only what is missing is asked for",()=>{
  let held=[];for(const r of [[10,20],[40,50],[20,30],[0,5]])held=addRange(held,...r);
  assert.deepEqual(held,[[0,5],[10,30],[40,50]]);
  assert.deepEqual(gaps(held,0,60),[[5,10],[30,40],[50,60]]);assert.deepEqual(gaps(held,12,28),[]);assert.equal(heldBytes(held,3,45),2+20+5);
  assert.deepEqual(split(0,1100,300),[[0,300],[300,600],[600,900],[900,1100]]);assert.deepEqual(split(0,440,300),[[0,440]]);assert.deepEqual(split(5,5,300),[]);
  assert.deepEqual(parseContentRange("bytes 5-9/100"),{from:5,to:10,total:100});assert.equal(parseContentRange("bytes */100"),null);
});
test("parts last a few seconds, within bounds",()=>{
  assert.equal(partSize(null),PART_MIN);assert.equal(partSize(120e3),300000);assert.equal(partSize(1e9),PART_MAX);
  assert.equal(isFinalStatus(404),true);for(const s of [408,429,500,503])assert.equal(isFinalStatus(s),false);
});
test("speed ignores pauses and says nothing before there is enough to judge by",()=>{
  const m=createMeter();m.begin(0);m.add(1000,100);assert.equal(m.speed(100),null);
  for(let t=200;t<=5000;t+=100)m.add(12000,t);
  assert.ok(Math.abs(m.speed(5000)-117600)<3000);m.end(5000);assert.ok(Math.abs(m.speed(60000)-117600)<3000);
  m.begin(60000);assert.ok(m.speed(75000)===0,"a dead connection shows");
});
test("the remaining time is rounded and does not jump with every gust",()=>{
  const e=createEstimate();let left=8e6,shown=[];
  for(let t=0;left>0;t+=500){const gust=t%4000<2000?160e3:80e3;left-=60e3;shown.push(e.update(left,gust,t).seconds);}
  let ups=0;for(let i=1;i<shown.length;i++)if(shown[i]>shown[i-1])ups++;
  assert.equal(ups,0);assert.ok(new Set(shown).size<16);assert.equal(createEstimate().update(1e6,100,0).seconds,null);
});
test("a good connection needs one request, reports progress and checks the content",()=>withServer({},async(server,url)=>{
  const d=createDownloads({store:none()}),seen=[];
  same(await d.download(url,{bytes:size,sha256,onProgress:n=>seen.push(n)}));
  assert.equal(seen.at(-1),size);assert.ok(seen.every((n,i)=>!i||n>seen[i-1]));assert.ok(server.log.length<=3);assert.equal(sent(server),size);
}));
test("a dropped download goes on where it stopped",()=>withServer({fault:({count})=>count<4?{drop:60000}:null},async(server,url)=>{
  same(await createDownloads({store:none(),...quick}).download(url,{bytes:size,sha256}));
  assert.ok(sent(server)<=size+1,"nothing came twice: "+sent(server));assert.ok(server.log.some(e=>e.from%60000===0&&e.from>0));
}));
test("a refused and a stalled request are tried again",()=>withServer({fault:({count})=>["refuse","stall"][count]},async(server,url)=>{
  same(await createDownloads({store:none(),...quick}).download(url,{bytes:size,sha256}));
}));
test("a lasting failure ends with a reason, and the next try goes on",()=>withServer({fault:({from})=>from?"stall":{drop:100000}},async(server,url)=>{
  const d=createDownloads({store:none(),...quick,pauses:[5]}),options={bytes:size,sha256};
  await assert.rejects(d.download(url,options),e=>/沒有收到資料（file\.bin）/.test(e.message));
  server.fault=()=>null;const before=sent(server);same(await d.download(url,options));assert.ok(sent(server)-before<=size-100000);
}));
test("404 is not repeated",()=>withServer({fault:()=>404},async(server,url)=>{
  await assert.rejects(createDownloads({store:none(),...quick}).download(url,{bytes:size}),/伺服器回應 404/);assert.ok(server.log.length<=3);
}));
test("a server without ranges sends one plain stream",()=>withServer({ranges:false,fault:({count})=>count===0?{drop:50000}:null},async(server,url)=>{
  const file=createDownloads({store:none(),...quick}).openFile(url,{bytes:size,sha256});
  await Promise.all([file.need(1000,2000),file.need(400000,410000)]);same(await file.whole());
}));
test("a damaged file is fetched once more past the caches, then refused",()=>withServer({},async(server,url)=>{
  const bad=Buffer.from(good);bad[5]^=1;const caches=memoryCaches();
  server.fault=({count})=>count<3?{bytes:bad}:null;
  const file=createDownloads({store:createStore(caches),...quick}).openFile(url,{bytes:size,sha256});same(await file.whole());assert.equal(file.copy,1);
  server.fault=()=>({bytes:bad});const empty=memoryCaches();
  await assert.rejects(createDownloads({store:createStore(empty),...quick}).download(url,{bytes:size,sha256}),/與已審核版本不符/);
  assert.equal([...empty.all.values()].reduce((s,c)=>s+c.size,0),0,"nothing damaged is kept");
  server.fault=()=>({bytes:good.subarray(0,1000)});
  await assert.rejects(createDownloads({store:none(),...quick}).download(url,{bytes:size,sha256}),/大小與已審核版本不符/);
}));
test("without a store the browser's own cache is used, but never for the copy that replaces a damaged one",()=>withServer({},async(server,url)=>{
  const bad=Buffer.from(good);bad[5]^=1;server.fault=({count})=>count?null:{bytes:bad};
  same(await createDownloads({store:none(),...quick}).download(url,{bytes:size,sha256}));
  const seen=server.log.map(e=>e.cache);assert.equal(seen[0],"");assert.equal(seen.at(-1),"no-cache");
}));
test("starting over is not disturbed by what the refused copy still had under way or was still storing",()=>withServer({},async(server,url)=>{
  const bad=Buffer.from(good);bad[5]^=1;const caches=memoryCaches(),slow={...caches,open:async n=>{const c=await caches.open(n);return {...c,put:async(...a)=>{await new Promise(r=>setTimeout(r,40));return c.put(...a);}};}};
  server.fault=({from,count})=>from===0&&count===0?{bytes:bad}:null;
  const file=createDownloads({store:createStore(slow),...quick}).openFile(url,{bytes:size,sha256});same(await file.whole());
  await new Promise(r=>setTimeout(r,120));
  for(const [n,c] of caches.all)for(const [key,part] of c){const [from,to]=key.split("/").at(-1).split("-").map(Number);assert.ok(good.subarray(from,to).equals(Buffer.from(part)),n+" "+key);}
  // One part has the wrong total size while the next is still on its way.
  server.fault=({from,count})=>count===0?from===0?{bytes:good.subarray(0,1000)}:"stall":null;
  const again=createDownloads({store:none(),...quick}).openFile(url,{bytes:size,sha256});same(await again.whole());assert.equal(again.copy,1);
}));
test("a slow but living download is never cut",()=>withServer({fault:()=>({slow:[20000,20]})},async(server,url)=>{
  const began=Date.now();same(await createDownloads({store:none(),...quick,pauses:[]}).download(url,{bytes:size,sha256}));
  assert.ok(Date.now()-began>quick.stallMs*2,"the case is slow enough to mean something");
}));
test("a pause ends when the connection returns, and being offline uses up no tries",()=>withServer({fault:()=>"refuse"},async(server,url)=>{
  let online=false;const real=Object.getOwnPropertyDescriptor(globalThis,"navigator"),events=new EventTarget();
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{get onLine(){return online;}}});
  globalThis.addEventListener=(...a)=>events.addEventListener(...a);globalThis.removeEventListener=(...a)=>events.removeEventListener(...a);
  try{
    const wait=ms=>new Promise(r=>setTimeout(r,ms)),tries=async more=>{for(let i=0;i<2000&&server.log.length<=more;i++)await wait(5);assert.ok(server.log.length>more,"tried more often than there are pauses");};
    let result=createDownloads({store:none(),stallMs:150,pauses:[10,10]}).download(url,{bytes:size,sha256});result.catch(()=>{});
    await tries(6);online=true;server.fault=({count})=>count?null:"refuse";same(await result);
    const before=server.log.length;server.fault=()=>"refuse";result=createDownloads({store:none(),stallMs:150,pauses:[60000]}).download(url,{bytes:size,sha256});result.catch(()=>{});
    await tries(before);await wait(80);server.fault=()=>null;events.dispatchEvent(new Event("online"));
    same(await Promise.race([result,wait(3000).then(()=>{throw new Error("slept on");})]));
  }finally{Object.defineProperty(globalThis,"navigator",real);delete globalThis.addEventListener;delete globalThis.removeEventListener;}
}));
test("whatever arrives starts the count of tries again",()=>withServer({fault:()=>({drop:40000})},async(server,url)=>{
  same(await createDownloads({store:none(),stallMs:150,pauses:[5,5]}).download(url,{bytes:size,sha256}));assert.ok(server.log.length>10);
}));
test("a file that stalls neither holds up the others nor is waited for as long as failures would be",()=>withServer({fault:({path})=>path.endsWith("list.json")?"stall":null},async(server,url)=>{
  const d=createDownloads({store:none(),stallMs:1500,idleMs:40,pauses:[5,5,5,5,5]}),lists=[];
  for(let i=0;i<6;i++)lists.push(d.fetchBytes(new URL("a/list.json?"+i,server.url),{priority:0}).catch(e=>e));
  const began=Date.now();same(await d.download(url,{bytes:size,sha256}));assert.ok(Date.now()-began<1400,"waited "+(Date.now()-began));
  assert.ok((await Promise.all(lists)).every(e=>/沒有收到資料/.test(e.message)));assert.equal(server.log.filter(e=>e.path.endsWith("json")).length,6*3);
}));
test("a long part is stored piece by piece, so that a reload in the middle loses little",()=>withServer({ranges:false,fault:()=>({slow:[20000,5]})},async(server,url)=>{
  const caches=memoryCaches(),abort=new AbortController(),file=createDownloads({store:createStore(caches),...quick}).openFile(url,{bytes:size,sha256});
  const result=file.whole({signal:abort.signal});result.catch(()=>{});
  while(file.received()<PIECE+40000)await new Promise(r=>setTimeout(r,5));
  assert.equal(heldAfter(caches)>=PIECE,true,"before the end");
  const had=file.received();abort.abort();await assert.rejects(result,{name:"AbortError"});await new Promise(r=>setTimeout(r,20));
  assert.ok(heldAfter(caches)>=had,"kept "+heldAfter(caches)+" of "+had);
}));
test("bytes are handed out as soon as they are there, not when the whole stream ends",()=>withServer({ranges:false,fault:()=>({slow:[20000,20]})},async(server,url)=>{
  const file=createDownloads({store:none(),...quick}).openFile(url,{bytes:size,sha256});
  await file.need(0,1000);assert.ok(file.left>size/2);assert.equal(file.plain,true);same(await file.whole());
}));
test("a released file can still be used: it comes back from the store",()=>withServer({},async(server,url)=>{
  const file=createDownloads({store:createStore(memoryCaches())}).openFile(url,{bytes:size,sha256});
  same(await file.whole());file.release();assert.equal(file.data,null);assert.equal(file.received(),size);
  const before=sent(server);same(await file.whole());assert.equal(sent(server),before);
}));
test("after a file of another version the lists are read past the browser's cache",()=>withServer({},async(server,url)=>{
  const d=createDownloads({store:none(),...quick}),list=new URL("a/list.json",server.url);
  await d.readList(list);await assert.rejects(d.download(url,{bytes:size-5,sha256}),e=>e.damaged);await d.readList(list);
  assert.deepEqual(server.log.filter(e=>e.path.endsWith("json")).map(e=>e.cache),["","no-cache"]);
}));
test("lists are asked for once, as long as the files agree with them",()=>withServer({},async(server,url)=>{
  const d=createDownloads({store:none(),...quick}),list=new URL("a/list.json",server.url),asked=()=>server.log.filter(e=>e.path.endsWith("json")).length;
  const first=await d.readList(list);first.x=2;assert.deepEqual(await d.readList(list),{x:1});assert.equal(asked(),1);
  d.distrustLists();await d.readList(list);await d.readList(list);assert.equal(asked(),2);
  // Doubts that arise while a list is on its way count for that one too.
  const e=createDownloads({store:none(),...quick}),early=e.readList(list);e.distrustLists();await early;await e.readList(list);assert.equal(asked(),4);
}));
test("a small file that is kept needs no connection the second time, and is never trusted blindly",()=>withServer({},async(server,url)=>{
  const caches=memoryCaches(),make=()=>createDownloads({store:createStore(caches),...quick});
  same(await make().fetchKept(url,{sha256}));await new Promise(r=>setTimeout(r,20));
  const before=server.log.length;same(await make().fetchKept(url,{sha256}));assert.equal(server.log.length,before);
  for(const cache of caches.all.values())for(const [key,bytes] of cache)cache.set(key,bytes.map((x,i)=>i===5?x^1:x));
  same(await make().fetchKept(url,{sha256}));assert.equal(server.log.length,before+1);
}));
test("cancelling leaves nothing running",()=>withServer({fault:()=>"stall"},async(server,url)=>{
  const d=createDownloads({store:none()}),abort=new AbortController(),runs=[1,2,3].map(()=>d.download(url,{bytes:size,sha256,signal:abort.signal}));
  setTimeout(()=>abort.abort(),30);
  for(const r of runs)await assert.rejects(r,{name:"AbortError"});
  await assert.rejects(d.download(url,{bytes:size,signal:abort.signal}),{name:"AbortError"});
}));
test("finished parts survive a reload, older versions and files that are gone do not",()=>withServer({fault:({from})=>from>=PART_MIN?404:null},async(server,url)=>{
  const caches=memoryCaches();caches.all.set("a320/a/file.bin/old",new Map());caches.all.set("a320/a320/cockpit.surface.bin/old",new Map());caches.all.set("other site",new Map());
  await assert.rejects(createDownloads({store:createStore(caches),...quick}).download(url,{bytes:size,sha256}));
  while(!caches.all.get("a320/a/file.bin/"+sha256)?.size||server.log.length<3)await new Promise(r=>setTimeout(r,5));
  assert.deepEqual([...caches.all.keys()].sort(),["a320/a/file.bin/"+sha256,"other site"]);
  server.fault=()=>null;const before=sent(server);
  const left=size-heldAfter(caches);same(await createDownloads({store:createStore(caches)}).download(url,{bytes:size,sha256}));assert.equal(sent(server)-before,left);
  const after=server.log.length;same(await createDownloads({store:createStore(caches)}).download(url,{bytes:size,sha256}));assert.equal(server.log.length,after,"the second visit asks for nothing");
  [...caches.all.get("a320/a/file.bin/"+sha256).values()][0][9]^=1;
  same(await createDownloads({store:createStore(caches)}).download(url,{bytes:size,sha256}));
}));
test("a store that refuses is no obstacle",()=>withServer({},async(server,url)=>{
  const refusing={keys:async()=>[],delete:async()=>true,open:async()=>{throw Object.assign(new Error("full"),{name:"QuotaExceededError"});}},store=createStore(refusing);
  same(await createDownloads({store}).download(url,{bytes:size,sha256}));assert.equal(store.problem,"空間不足");
}));
test("nothing less important begins beside what the user has asked for",()=>withServer({},async(server,url)=>{
  server.fault=({path:p,from,count})=>p==="a/file.bin"&&from===1000&&!count?{slow:[20000,20]}:null;
  const d=createDownloads({store:none(),...quick}),file=d.openFile(url,{bytes:size,sha256}),order=[],need=(from,to,priority)=>file.need(from,to,{priority}).then(()=>order.push(from));
  const asked=need(1000,201000,2),scenery=need(300000,301000,4),code=d.fetchBytes(new URL("a/list.json",server.url)).then(()=>order.push("list"));
  await Promise.all([asked,scenery,code]);assert.deepEqual(order,["list",1000,300000]);
}));
test("a silent request for what was asked does not hold up the others",()=>withServer({},async(server,url)=>{
  server.fault=({from,count})=>from===1000&&!count?"stall":null;
  const d=createDownloads({store:none(),...quick,stallMs:600,idleMs:60}),file=d.openFile(url,{bytes:size,sha256}),order=[],need=(from,to,priority)=>file.need(from,to,{priority}).then(()=>order.push(from));
  await Promise.all([need(1000,2000,2),need(300000,301000,4)]);assert.deepEqual(order,[300000,1000]);
}));
test("the line keeps its order: what is needed first comes first",()=>withServer({},async(server,url)=>{
  const d=createDownloads({store:none()}),file=d.openFile(url,{bytes:size,sha256}),wait=[];
  for(const [from,priority] of [[0,4],[100000,4],[200000,4],[300000,4],[400000,4],[500000,4],[600000,1]])wait.push(file.need(from,from+100000,{priority}));
  await Promise.all(wait);const order=server.log.map(e=>e.from);assert.ok(order.indexOf(600000)<order.indexOf(500000),order.join());
}));
test("lists: read, repeated when damaged, and the exports other modules rely on",()=>withServer({fault:({count,path})=>path.endsWith("json")&&count===0?{bytes:Buffer.from("<html>")}:null},async server=>{
  assert.deepEqual(await createDownloads({store:none()}).readList(new URL("a/list.json",server.url)),{x:1});
  assert.equal(typeof download,"function");assert.equal(typeof readList,"function");assert.equal(STALL_MS,30000);
}));
test("a store that answers late once leaves out that part only; one that never answers is left alone",async()=>{
  const all=memoryCaches(),wait=ms=>new Promise(r=>setTimeout(r,ms)),bytes=new Uint8Array(8),hold=[];let slow=true,asked=0;
  const caches={...all,keys:()=>{asked++;return slow?new Promise(r=>hold.push(()=>r(all.keys()))):all.keys();}},store=createStore(caches,{stepMs:10});
  // Ten files are opened at once, as at the start of the page, while the browser is busy.
  assert.deepEqual(await Promise.all(Array.from({length:10},(_,i)=>store.parts("f"+i,"h"))),Array(10).fill([]));
  assert.equal(store.problem,null,"one late answer is no reason to do without it");assert.equal(asked,1,"asked once for all of them");
  hold.forEach(go=>go());slow=false;await store.put("f1","h",0,bytes);assert.equal((await store.parts("f1","h")).length,1,"used again");
  slow=true;for(let i=0;i<3;i++)await store.put("g"+i,"h",0,bytes);
  assert.equal(store.problem,"沒有回應");await wait(0);
});
test("a page that is busy for long does not mistake its own delay for a slow store",async()=>{
  const all=memoryCaches(),store=createStore({...all,keys:()=>new Promise(r=>setTimeout(()=>r(all.keys()),400))},{stepMs:100}),got=store.put("f","h",0,new Uint8Array(8));
  await new Promise(r=>setTimeout(r,5));for(const end=Date.now()+700;Date.now()<end;); // building the cockpit; the answer comes meanwhile, behind the timer
  await got;assert.equal(store.problem,null);assert.equal((await store.parts("f","h")).length,1);
});
test("a small file with a second address is asked for there at once when the first refuses it, sends something else or is silent",async()=>{
  const list=new TextEncoder().encode('{"x":1}'),sum=createHash("sha256").update(list).digest("hex");fs.writeFileSync(path.join(root,"a/other.json"),list);
  for(const fault of [403,503,"stall",{bytes:Buffer.from("<html>login</html>")}])await withServer({fault:({path:p})=>p.endsWith("list.json")?fault:null},async server=>{
    const d=createDownloads({store:none(),...quick}),from=[],first=new URL("a/list.json",server.url).href,second=new URL("a/other.json",server.url).href;
    const get=()=>d.fetchBytes(first,{others:[second],sha256:sum,cameFrom:url=>from.push(url)});
    assert.equal(Buffer.from(await get()).toString(),'{"x":1}');assert.deepEqual(from,[second]);
    assert.ok(server.log.filter(e=>e.path.endsWith("list.json")).length<=2,"no pauses for an address that has a stand-in");
  });
});
test("both addresses are tried again while one of them may still come back",async()=>{
  // One says no for good, the other only for now.
  await withServer({fault:({path:p,count})=>p.endsWith("list.json")?404:count<2?503:null},async server=>{
    const d=createDownloads({store:none(),...quick}),from=[],second=new URL("a/other.json",server.url).href;
    assert.equal((await d.fetchBytes(new URL("a/list.json",server.url).href,{others:[second],cameFrom:url=>from.push(url)})).length,7);assert.deepEqual(from,[second]);
  });
  await withServer({fault:()=>403},async server=>{
    const d=createDownloads({store:none(),...quick});
    await assert.rejects(d.fetchBytes(new URL("a/list.json",server.url).href,{others:[new URL("a/other.json",server.url).href]}),/伺服器回應 403/);
    assert.equal(server.log.length,2,"refused by both: nothing to wait for");
  });
});
test("a silent address gets company, a slow but living one keeps its chance, and who is right first wins",async()=>{
  const list=Buffer.from('{"x":1}'),sum=createHash("sha256").update(list).digest("hex");for(const name of ["list.bin","other.bin"])fs.writeFileSync(path.join(root,"a",name),list); // .bin: sent as it is, not packed
  async function run(fault,more={}){
    let out;await withServer({fault:({path:p,count})=>fault[p.endsWith("other.bin")?1:0]?.(count)},async server=>{
      const d=createDownloads({store:none(),...quick,stallMs:4000,...more}),from=[],began=performance.now();
      const bytes=await d.fetchBytes(new URL("a/list.bin",server.url).href,{others:[new URL("a/other.bin",server.url).href],sha256:sum,cameFrom:url=>from.push(url.split("/").pop())});
      assert.ok(Buffer.from(bytes).equals(list));out={from,ms:performance.now()-began,asked:server.log.map(e=>e.path.split("/").pop())};
    });return out;
  }
  const silent=await run([()=>"stall"]);assert.deepEqual(silent.from,["other.bin"]);assert.ok(silent.ms<2000,"it waits for the silent one: "+silent.ms);
  // Longer under way than an address may be silent, but never silent itself: the other one is not even asked.
  const slow=await run([()=>({slow:[1,60]})],{quietMs:400});assert.deepEqual([slow.from,slow.asked],[["list.bin"],["list.bin"]]);
  // The second refuses, or sends something else: the first is not given up for that.
  for(const second of [403,{bytes:Buffer.from("<html>login</html>")}]){
    const late=await run([()=>({slow:[4,300]}),()=>second],{quietMs:100});assert.deepEqual(late.from,["list.bin"]);assert.ok(late.asked.includes("other.bin"));
    assert.equal(late.asked.filter(n=>n==="list.bin").length,1);
  }
});
test("a page that somebody puts in the place of a file elsewhere is not taken for a new version of this site",async()=>{
  const list=Buffer.from('{"x":1}'),sum=createHash("sha256").update(list).digest("hex");
  await withServer({fault:()=>({bytes:Buffer.from("<html>blocked</html>")})},async server=>{
    const d=createDownloads({store:none(),...quick}),get=more=>d.fetchBytes(new URL("a/list.json",server.url).href,{sha256:sum,...more}).catch(e=>e);
    const own=await get(),elsewhere=await get({others:[new URL("a/other.json",server.url).href]});
    assert.equal(own.damaged,true);assert.equal(elsewhere.damaged,false);assert.equal(elsewhere.final,true);assert.match(elsewhere.message,/別的網頁/);
  });
});
