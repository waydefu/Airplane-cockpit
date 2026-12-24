// Records the copy in the browser and compares with levels.mjs.
import {createRequire} from "node:module";import {createServer} from "node:http";import {readFileSync} from "node:fs";
const {chromium}=createRequire(process.env.A320_WORK+"/")("playwright"),{states,lufs}=await import("./levels.mjs"),root=process.argv[2].replace(/\/src$/,"");
const server=createServer((q,r)=>{try{const f=q.url.split("?")[0],b=f==="/"?"<!doctype html>":readFileSync(root+f);r.setHeader("content-type",f.endsWith("mjs")?"text/javascript":f==="/"?"text/html":"application/octet-stream");r.end(b);}catch{r.statusCode=404;r.end();}}).listen(0,"127.0.0.1");
await new Promise(d=>server.once("listening",d));
const browser=await chromium.launch({channel:"chromium",headless:true}),page=await browser.newPage();page.on("pageerror",e=>console.log("ERR",e.message));await page.goto("http://127.0.0.1:"+server.address().port+"/");
for(const [k,v] of [["cold","inside"],["ext","inside"],["start35","inside"],["idle","inside"],["cold","outWing"],["apu","outWing"],["idle","outEngine"]]){
  const got=await page.evaluate(async([s,v])=>{
    const [b,{createAudio},vo,l,{LOOPS}]=await Promise.all(["/tests/sound-bench.mjs","/src/audio.mjs","/src/views-outside.mjs","/src/loudness-logic.mjs","/src/audio-samples.mjs"].map(f=>import(f)));
    const e=[];if(v!=="inside")vo.writeOutsidePose(e,v,16/9);
    const r=await b.record({createAudio,baseUrl:location.origin+"/public/audio/",seconds:16,begin:a=>{for(const [n,x] of Object.entries({master:.8,cockpit:.9,ambient:.6}))a.setVolume(n,x);a.setWeather("clear");a.setTime(17.5);if(v!=="inside")a.setPlace("outside",e.slice(0,6));a.sync(s);},step:(t,a)=>a.sync(s)});
    const from=48000*7,size=32768,p=[];for(let i=from;i+size<=48000*16;i+=size)p.push(l.loudness([{weight:l.weigh(r.channels.map(c=>c.subarray(i,i+size)),48000),gain:1}]));
    return [10*Math.log10(p.reduce((q,x)=>q+10**(x/10),0)/p.length),r.failures.length];
  },[states[k],v]);console.log(k,v,"recorded",got[0].toFixed(1),"calculated",lufs(states[k],v).toFixed(1),got[1]?"failures "+got[1]:"");
}
await browser.close();server.close();
