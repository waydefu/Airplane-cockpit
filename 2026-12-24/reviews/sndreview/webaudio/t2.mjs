import {make,wait,nodes,pose,initialState} from "./h.mjs";
const S=process.env.A320_WORK+"/snd/";
const kit=await import(S+"tests/aircraft-kit.mjs");
const {wayTo}=await import(S+"src/mix-logic.mjs");const {views}=await import(S+"src/views.mjs");
// a: pan right after coming in, with the outside pose as head
const head=[...views.captain.p,...views.captain.t];
for(const id of ["outFrontLeft","outFront","outEngine","outWing","outTail","outTerminal"])console.log(id,["engine1","engine2","apu"].map(n=>n+" "+wayTo(n,null,0,pose(id,2.1)).pan.toFixed(2)+" -> "+wayTo(n,null,0,head).pan.toFixed(2)).join("  "));
// d: order of start and of the scene's gain
const s=kit.withApuBleed();const x=make();await x.audio.unlock();x.audio.sync(s,initialState());for(let i=0;i<200&&(i<20||x.audio.pending.length);i++)await wait(50);
const c=x.ctx;c.currentTime=50;x.audio.sync(s);c.currentTime=60;const n0=nodes.length;
x.audio.setPlace("outside",pose("outTail"));
for(const n of nodes.slice(n0))if(n.kind==="source"&&n.started){let o=n,ch=[];while(o=o.outputs[0]){if(o.kind==="gain")ch.push(o);if(ch.length===3)break;}
 console.log("start#"+n.ss,"dur",n.buffer.duration.toFixed(1),"own gain at 60:",ch[0].gain.at(60).toFixed(3),"gain nodes",ch.map(g=>g.gain.v0.toFixed(2)+"/"+(g.gain.ev[0]?.[4]??"-")).join(" "));}
process.exit(0);
