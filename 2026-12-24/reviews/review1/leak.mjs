// Same shape as ask() in land-store.mjs: does an abort listener with reject keep the answer alive?
const jobs=new Map();let number=0;
const ask=signal=>new Promise((resolve,reject)=>{const id=++number;jobs.set(id,{resolve,reject});
  setTimeout(()=>{const j=jobs.get(id);jobs.delete(id);j?.resolve([new Uint8Array(4e6).fill(1)]);},0);
  signal.addEventListener("abort",()=>{jobs.delete(id);reject(new Error("x"));},{once:true});});
const a=new AbortController();
for(let i=0;i<50;i++)await ask(a.signal);
await new Promise(r=>setTimeout(r,50));gc();await new Promise(r=>setTimeout(r,50));gc();
console.log("held MB while signal lives:",Math.round(process.memoryUsage().arrayBuffers/1e6));
a.abort();await new Promise(r=>setTimeout(r,50));gc();await new Promise(r=>setTimeout(r,50));gc();
console.log("after abort:",Math.round(process.memoryUsage().arrayBuffers/1e6));
