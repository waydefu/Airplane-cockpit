// SPDX-License-Identifier: GPL-2.0-only
// Keeps finished downloads and finished parts of them in the browser, so that a reload continues where it stopped.
// One cache per file version, named after the audited hash. It is a convenience only: without it (private mode, full
// disk, plain http) everything still works, and what comes out of it is checked by download.mjs like fresh data.
const PREFIX="a320/",STEP_MS=1000,STEPS=3,MISSES=3;
const RETIRED=["a320/cockpit.surface.bin"].map(name=>PREFIX+name+"/"); // files that no longer exist under this name
/** Counts three steps instead of one long wait: while the page builds the cockpit no timer runs, and an answer that came meanwhile must win. */
const answerOf=(promise,stepMs)=>{
  let timer=0,steps=0;const late=new Promise((_,reject)=>{timer=setInterval(()=>{if(++steps>=STEPS)reject(Object.assign(new Error("沒有回應"),{late:true}));},stepMs);});
  return Promise.race([promise,late]).finally(()=>clearInterval(timer));
};
function browserCaches(){try{return globalThis.caches;}catch{return undefined;}} // some privacy settings make the mere access fail

/** stepMs: a third of the time that the browser has to open a version; tests shorten it. */
export function createStore(caches=browserCaches(),{stepMs=STEP_MS}={}){
  const opened=new Map();let listing=null,missed=[],problem=caches?null:"這個瀏覽器或連線方式不提供";
  // A busy phone may answer late once in a while. Then this one part is not kept; only a browser that never answers is left alone.
  const giveUp=error=>{if(error?.late&&missed.length<MISSES)return;problem=error?.name==="QuotaExceededError"?"空間不足":error?.message||String(error);};
  // Opening a version also removes the older ones of the same file, and what nobody will ask for again.
  function open(name,hash){
    const id=PREFIX+name+"/"+hash;
    if(!opened.has(id)){
      listing||=Promise.resolve(caches.keys()).finally(()=>{listing=null;}); // many files are opened at the same moment
      const names=listing,made=answerOf((async()=>{
        for(const other of await names)if(other!==id&&[PREFIX+name+"/",...RETIRED].some(old=>other.startsWith(old)))await caches.delete(other);
        return caches.open(id);
      })(),stepMs).then(cache=>{missed=[];return cache;},error=>{
        opened.delete(id);if(listing===names)listing=null; // whoever comes next asks again
        if(error.late&&!missed.includes(names))missed.push(names); // what was asked together counts once
        throw error;
      });
      opened.set(id,made);
    }
    return opened.get(id);
  }
  return {
    /** null, or why nothing can be kept. */
    get problem(){return problem;},
    /** Stored parts as [{from, bytes}]; damaged entries are left out. */
    async parts(name,hash){
      if(problem||!hash)return [];
      try{
        const cache=await open(name,hash),out=[];
        for(const key of await cache.keys()){
          const [from,to]=new URL(key.url).pathname.slice(1).split("-").map(Number),bytes=new Uint8Array(await (await cache.match(key)).arrayBuffer());
          if(bytes.length===to-from)out.push({from,bytes});
        }
        return out;
      }catch(error){giveUp(error);return [];}
    },
    async put(name,hash,from,bytes){
      if(problem||!hash)return;
      try{await (await open(name,hash)).put("https://store.invalid/"+from+"-"+(from+bytes.length),new Response(bytes));}catch(error){giveUp(error);}
    },
    async drop(name,hash){
      if(!caches||!hash)return;
      opened.delete(PREFIX+name+"/"+hash);
      try{await caches.delete(PREFIX+name+"/"+hash);}catch(error){giveUp(error);}
    }
  };
}
