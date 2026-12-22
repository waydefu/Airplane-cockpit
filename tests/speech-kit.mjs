// SPDX-License-Identifier: GPL-2.0-only
// Shared by the tests of everything that speaks: a page without a page, on a clock of its own.
import assert from "node:assert/strict";

// Virtual clock: timers and the audio context share it, so a whole scenario runs in microseconds.
// start(options) makes what is tested from the options of createPlayer(), with "x/" as the folder of the sounds.
export function speechBench({start,manifest,manifestFile,busName,fail=()=>false,state="running",unlock,manifestOk=true,decode,random=()=>.5,seconds=()=>0}={}){
let now=0,seq=0;const timers=new Map(),log={nodes:[],waiting:[],subtitles:[],ends:[],fetched:[],sources:[],decoded:0,unlocks:0};
const ctx={state,get currentTime(){return ctx.state==="running"?now:ctx.frozen??now;},
async decodeAudioData(data){log.decoded++;if(decode)return decode(data);return {duration:manifest.clips[data.id].duration};},
createBufferSource(){const s={connected:null,stopped:false,connect(n){s.connected=n;},disconnect(){s.connected=null;},
start(t){s.at=t;timers.set("s"+(++seq),{t:t+s.buffer.duration,f:()=>{if(!s.stopped)s.onended?.();}});},stop(){s.stopped=true;}};log.sources.push(s);return s;}};
const node=(kind,extra)=>{const n={kind,to:null,connect(t){n.to=t;},disconnect(){n.to=null;},...extra};log.nodes.push(n);return n;};
ctx.createBiquadFilter=()=>node("filter",{type:"",frequency:{value:0}});ctx.createGain=()=>node("gain",{gain:{value:1}});
const bus={};
const audio={ctx,bus:name=>{assert.equal(name,busName);return bus;},unlock:()=>{log.unlocks++;return unlock?unlock(ctx):Promise.resolve();}};
const atc=start({audio,random,onWaiting:text=>log.waiting.push({text,at:now}),onSubtitle:s=>log.subtitles.push({...s,at:now}),onEnd:e=>log.ends.push(e),
fetch:async url=>{const name=url.slice(2);log.fetched.push(name);if(seconds(name))await new Promise(f=>timers.set("f"+(++seq),{t:now+seconds(name),f}));if(fail(name))return {ok:false,status:404};
return name===manifestFile?{ok:manifestOk,status:200,json:async()=>manifest}:{ok:true,arrayBuffer:async()=>({id:name.replace(".mp3","")})};},
setTimer:(f,ms)=>{const id=++seq;timers.set(id,{t:now+ms/1000,f});return id;},clearTimer:id=>timers.delete(id)});
const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
async function advance(limit=300){
const end=now+limit;await settle();
while(timers.size){
const [id,next]=[...timers].reduce((a,b)=>b[1].t<a[1].t?b:a);
if(next.t>end)break;
timers.delete(id);now=Math.max(now,next.t);next.f();await settle();
}
if(limit<300)now=end;
}
return {atc,ctx,bus,log,timers,advance,audio};
}
