import {make,wait,nodes,pose,initialState} from "./h.mjs";import {readFileSync} from "node:fs";
const S=process.env.A320_WORK+"/snd/";
const kit=await import(S+"tests/aircraft-kit.mjs");const s=kit.withBothEngines();
const {LOOPS,ambientLevels}=await import(S+"src/audio-samples.mjs");const {weigh,loudness}=await import(S+"src/loudness-logic.mjs");
const {wayTo}=await import(S+"src/mix-logic.mjs");const {BEDS}=await import(S+"src/audio-beds.mjs");
const R=22050,b=readFileSync("engine-outside.raw"),raw=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
const W={engineOutside:weigh([raw.subarray(R*.15|0,R*6.05|0)],R)};
for(const n of ["fan","shaft"]){const d=BEDS[n],x=new Float32Array(R*4);for(let i=0;i<x.length;i++)for(const [m,l] of d.partials)x[i]+=l*Math.sin(2*Math.PI*d.base*m*i/R);W[n]=weigh([x],R);}
for(const v of ["outEngine","outFrontLeft","outWing"]){const all=[],rest=[];for(const l of Object.values(LOOPS))if(l.hear&&W[l.sample]){const {level}=l.hear(s),p={weight:W[l.sample],gain:level*l.gain*l.place[1],way:wayTo(l.from,pose(v))};all.push(p);if(l.sample!=="engineOutside")rest.push(p);}
 console.log(v,"all",loudness(all).toFixed(1),"without jet (tones as pure sines)",loudness(rest).toFixed(1));}
console.log("ambient",ambientLevels("clear",12,1));
const x=make();await x.audio.unlock();x.audio.sync(s,initialState());for(let i=0;i<200&&(i<20||x.audio.pending.length);i++)await wait(50);
x.ctx.currentTime=50;x.audio.sync(s);
for(let k=0;k<8;k++){x.ctx.currentTime+=5;const t=performance.now();x.audio.setPlace(k%2?"inside":"outside",pose("outTail"));console.log("setPlace ms",(performance.now()-t).toFixed(2));}
process.exit(0);
