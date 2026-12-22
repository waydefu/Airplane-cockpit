// SPDX-License-Identifier: GPL-2.0-only
// Keeps finished downloads and finished parts of them in the browser, so that a reload continues where it stopped.
// One cache per file version, named after the audited hash. It is a convenience only: without it (private mode, full
// disk, plain http) everything still works, and what comes out of it is checked by download.mjs like fresh data.
const PREFIX="a320/",OPEN_MS=3000;
const timeLimit=promise=>{let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("沒有回應")),OPEN_MS);})]).finally(()=>clearTimeout(timer));};
function browserCaches(){try{return globalThis.caches;}catch{return undefined;}} // some privacy settings make the mere access fail

export function createStore(caches=browserCaches()){
  const opened=new Map();let problem=caches?null:"這個瀏覽器或連線方式不提供";
  const giveUp=error=>{problem=error?.name==="QuotaExceededError"?"空間不足":error?.message||String(error);};
  // Opening a version also removes the older ones of the same file.
  function open(name,hash){
    const id=PREFIX+name+"/"+hash;
    if(!opened.has(id))opened.set(id,(async()=>{
      for(const other of await timeLimit(caches.keys()))if(other!==id&&other.startsWith(PREFIX+name+"/"))await caches.delete(other);
      return caches.open(id);
    })());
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
