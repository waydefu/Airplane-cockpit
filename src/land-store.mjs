// SPDX-License-Identifier: GPL-2.0-only
// Brings the files of the ground: fetches them through download.mjs, unpacks them beside the page in a worker and hands out
// tiles. It does not decide what to fetch (land-tiles-logic.mjs does) and draws nothing.
import {download,readList,fetchBytes,PRIORITY} from "./download.mjs";
import {createCatalogue} from "./land-tiles-logic.mjs";

const HOME=new URL("../public/scenery/taiwan/",import.meta.url);
/** Files fetched at once. Few, so that a change of mind counts soon. */
const AT_ONCE=2;
/** Unpacked tiles that nobody needs yet, and those that may wait for the graphics card before more are unpacked. 0.14 MB each. */
const SPARE=32;
/** A worker that owes an answer this long after nobody waits for it any more has stopped working. */
export const ANSWER_MS=9000;
/**
 * Picture formats a graphics card may know, best first: name of the WebGL 2 extension, number of the format for the
 * texture (sRGB), number for the transcoder, bytes for a block of 4 × 4 pixels. The last one always works.
 */
export const FORMATS=Object.freeze([
  {id:"etc2",extension:"WEBGL_compressed_texture_etc",texture:0x9275,transcoder:0,block:8},
  {id:"bc1",extension:"WEBGL_compressed_texture_s3tc_srgb",texture:0x8c4c,transcoder:2,block:8},
  {id:"rgba",extension:null,texture:0x8c43,transcoder:13,block:64}
]);
/** What the store of the browser calls a file: without the checksum, so that a new version takes the place of the old one. */
export const storeName=(region,file)=>region+"/"+file.replace(/\.[0-9a-f]+\.land$/,".land");
/** has(name): whether the extension can be used. */
export const chooseFormat=has=>FORMATS.find(f=>!f.extension||has(f.extension));

class WorkerLost extends Error{}
// The worker imports the same rules as the page and tests; the transcoder is put in front of it as text.
const WORKER=`
import {readPack,PIXELS} from "PACK";
import {prepareSurface} from "SURFACE";
import {createDetail} from "DETAIL";
let basis=null;
const start=binary=>new Promise(done=>{const m={wasmBinary:binary,onRuntimeInitialized(){m.initializeBasis();done(m);}};BASIS(m);});
function pictures(bytes,count,format){
  const file=new basis.KTX2File(bytes);
  try{
    if(!file.isValid()||!file.isETC1S()||file.getWidth()!==PIXELS||file.getHeight()!==PIXELS||Math.max(1,file.getLayers())!==count||!file.startTranscoding())throw new Error("地形檔案損壞");
    return Array.from({length:count},(_,layer)=>Array.from({length:file.getLevels()},(_,mip)=>{
      const out=new Uint8Array(file.getImageTranscodedSizeInBytes(mip,layer,0,format));
      if(!file.transcodeImage(out,mip,layer,0,format,0,-1,-1))throw new Error("地形檔案損壞");
      return out;
    }));
  }finally{file.close();file.delete();}
}
onmessage=async({data:{id,binary,bytes,format,grid,detail}})=>{
  try{
    if(detail){const made=createDetail();postMessage({id,result:made},[made.relief.buffer,made.lamps.buffer]);return;}
    if(binary)basis=start(binary);
    basis=await basis;
    if(!bytes)return;
    const pack=readPack(bytes),images=pictures(pack.picture,pack.tiles.length,format),moved=[];
    const tiles=pack.tiles.map((t,i)=>{
      const surface=prepareSurface(t,grid/2**Number(t.key.split("/")[0]));
      // Only what is drawn goes to the page: heights, classes and water stay behind.
      const buffers=[surface.mesh,...surface.surface,...images[i]].map(m=>m.buffer);moved.push(...buffers);
      return {key:t.key,low:t.low,high:t.high,...surface,mips:images[i],bytes:buffers.reduce((s,b)=>s+b.byteLength,0)};
    });
    postMessage({id,result:tiles},moved);
  }catch(error){postMessage({id,problem:error?.message||String(error)});}
};
postMessage({});`;
const RULES={PACK:"./land-pack-logic.mjs",SURFACE:"./land-surface-logic.mjs",DETAIL:"./land-detail-logic.mjs"};

async function startWorker(){
  // code.mjs has fetched both and compared them with their checksums before anything was drawn: they come from the cache.
  const libs=import.meta.resolve("three/addons/")+"libs/basis/basis_transcoder",get=end=>fetchBytes(libs+end);
  const [text,binary]=await Promise.all([get(".js"),get(".wasm")]);
  const source=new TextDecoder().decode(text)+Object.entries(RULES).reduce((s,[name,file])=>s.replace(name,new URL(file,import.meta.url).href),WORKER);
  const address=URL.createObjectURL(new Blob([source],{type:"text/javascript"})),worker=new Worker(address,{type:"module"}),jobs=new Map();let number=0;
  try{
    await new Promise((resolve,reject)=>{worker.onmessage=resolve;worker.onerror=()=>reject(new Error("這個瀏覽器無法在背景解開地形"));});
  }catch(error){worker.terminate();throw error;}finally{URL.revokeObjectURL(address);}
  worker.onmessage=({data:{id,result,problem}})=>jobs.get(id)?.done(problem&&new Error(problem),result);
  let broken=null; // told once, to whoever keeps this worker
  const lost=error=>{worker.terminate();broken?.();for(const job of [...jobs.values()])job.done(error);};
  worker.onerror=worker.onmessageerror=()=>lost(new WorkerLost("解開地形的程式停止了"));
  worker.postMessage({binary:binary.buffer},[binary.buffer]);
  const ask=(job,signal)=>new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const id=++number;let timer=0;
    // Nobody waits for the answer any more. It has to come all the same: the next ground gets this worker, and one that hangs would hold it up for ever.
    const left=()=>{reject(new DOMException("ended","AbortError"));timer=setTimeout(()=>lost(new WorkerLost("解開地形的程式沒有回應")),ANSWER_MS);};
    // Whatever the answer: the signal lives as long as the ground and must not hold on to it.
    jobs.set(id,{done(error,result){jobs.delete(id);clearTimeout(timer);signal.removeEventListener("abort",left);if(error)reject(error);else resolve(result);}});
    signal.addEventListener("abort",left,{once:true});worker.postMessage({id,...job});
  });
  return {
    /** The bytes stay with the caller: they are the only copy after a loss of the graphics context. */
    unpack:(bytes,format,grid,signal)=>ask({bytes,format,grid},signal),
    detail:signal=>ask({detail:true},signal),
    end:()=>lost(new DOMException("ended","AbortError")),
    set onLost(run){broken=run;}
  };
}

/**
 * One worker for the whole page. After a loss of the graphics context the view is built again, perhaps without network,
 * and a new worker would have to fetch its program: so the next ground takes over the one that is there.
 */
let shared=null;
function landWorker(){
  if(!shared){
    const mine=shared=startWorker(),forget=()=>{if(shared===mine)shared=null;};
    mine.then(w=>{w.onLost=forget;},forget); // one that never started, or that is gone, is replaced
  }
  return shared;
}
/** run(worker), and once more with a new one if the worker was lost on the way. */
async function withWorker(run){
  try{return await run(await landWorker());}
  catch(error){if(!(error instanceof WorkerLost))throw error;return run(await landWorker());}
}
/** Ends the worker, which may hang; the next one who needs it gets a new one. */
export function renewWorker(){const old=shared;shared=null;old?.then(w=>w.end(),()=>{});}

/**
 * format: one of FORMATS. onChange(): something arrived, failed or went on.
 * Failures do not throw later on: they are in `status`, and retry() starts again.
 */
export async function openLand({format,base=HOME,signal,onChange=()=>{}}){
  const folder=new URL(base,globalThis.document?.baseURI),index=await readList(new URL("index.json",folder).href,signal);
  if(index.version!==1)throw new Error("地形清單的版本不符");
  const catalogue=createCatalogue(index),abort=new AbortController(),
    files=index.packs.map(pack=>({pack,name:storeName(index.region,pack.file),bytes:null,got:0,busy:false,problem:null,first:pack.tiles.some(([key])=>catalogue.roots.includes(key))})),tiles=new Map();
  const stop=()=>abort.abort();signal?.addEventListener("abort",stop,{once:true});
  const asked=new Set(),fileOf=key=>files[catalogue.land.get(key).pack];
  let wanted=[],toFetch=[],priority=PRIORITY.scenery,unpacking=false,paused=false;

  function failed(file,error){
    if(abort.signal.aborted)return;
    file.problem=error.message||String(error);console.error("[land] "+file.pack.file,error);
  }
  async function bring(file){
    const {pack}=file;file.busy=true;
    try{
      landWorker().catch(()=>{}); // it starts meanwhile and is waited for below
      file.bytes=await download(new URL(pack.file,folder).href,{bytes:pack.bytes,sha256:pack.sha256,name:file.name,what:"地形",priority:file.first?PRIORITY.hills:priority,signal:abort.signal,onProgress(n){file.got=n;}});
    }catch(error){failed(file,error);}
    finally{file.busy=false;if(!abort.signal.aborted){onChange();next();}}
  }
  async function unpack(file){
    unpacking=true;
    try{
      const made=await withWorker(w=>w.unpack(file.bytes,format.transcoder,index.grid.size,abort.signal));
      if(file.pack.tiles.some(([key],i)=>made[i]?.key!==key))throw new Error("地形檔案損壞"); // else it would be unpacked for ever
      for(const tile of made){tiles.delete(tile.key);tiles.set(tile.key,tile);}
      const need=new Set(wanted);let spare=0;for(const key of tiles.keys())if(!need.has(key))spare++;
      for(const key of tiles.keys()){if(spare<=SPARE)break;if(!need.has(key)){tiles.delete(key);spare--;}} // the oldest first
    }catch(error){failed(file,error);}
    finally{unpacking=false;if(!abort.signal.aborted){onChange();next();}}
  }
  function next(){
    if(paused||abort.signal.aborted)return;
    for(const key of toFetch){
      if(files.filter(f=>f.busy).length>=AT_ONCE)break;
      const file=fileOf(key);if(!file.bytes&&!file.busy&&!file.problem)bring(file);
    }
    if(unpacking)return;
    let waiting=0;
    for(const key of wanted){
      if(tiles.has(key)){if(++waiting>=SPARE)return;continue;} // the page fetches those first
      const file=fileOf(key);if(file.bytes&&!file.problem){unpack(file);return;}
    }
  }
  // The coarsest ground at once, before anything else of the scenery: with it there are hills in the window.
  for(const file of files)if(file.first){asked.add(file);bring(file);}
  return {
    index,catalogue,format,
    /**
     * The tiles that are needed, the most urgent first, as chooseTiles() lists them; replaces the earlier list. Each brings
     * its whole file. What is under way goes on. ahead: the same and more, whose files are only fetched.
     */
    want(keys,ahead=keys,importance=PRIORITY.scenery){wanted=[...keys];toFetch=[...ahead];priority=importance;for(const key of toFetch)asked.add(fileOf(key));next();},
    /** A tile: key, low, high, what src/land-surface-logic.mjs made of it and `mips`, its picture in the chosen format, largest first; or undefined. */
    tile:key=>tiles.get(key),
    /** Lets go of an unpacked tile, for instance after it went to the graphics card. want() brings it back from memory. */
    release(key){tiles.delete(key);wanted=wanted.filter(k=>k!==key);next();},
    /** The patterns of src/land-detail-logic.mjs. */
    detail:()=>withWorker(w=>w.detail(abort.signal)),
    /** While paused nothing new begins, for instance on a connection that the user pays for. */
    pause(on){paused=on;next();},
    retry(){for(const f of files)f.problem=null;onChange();next();},
    /**
     * Of all files wanted so far: bytes there and in all, whether something is under way, and the first problem.
     * lost: without this file there is no ground at all. unpacked: tiles in the memory of the page; memory: their bytes and those of the files.
     */
    get status(){
      const list=[...asked],failure=list.find(f=>f.problem);
      return {received:list.reduce((s,f)=>s+(f.bytes?f.pack.bytes:f.got),0),total:list.reduce((s,f)=>s+f.pack.bytes,0),busy:unpacking||files.some(f=>f.busy),
        problem:failure?.problem||null,lost:list.some(f=>f.first&&f.problem),unpacked:tiles.size,memory:files.reduce((s,f)=>s+(f.bytes?.length||0),0)+[...tiles.values()].reduce((s,t)=>s+t.bytes,0)};
    },
    close(){stop();tiles.clear();}
  };
}
