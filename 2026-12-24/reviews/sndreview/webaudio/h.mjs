import {readFileSync} from "node:fs";
const S=process.env.A320_WORK+"/snd/";
const {createAudio}=await import(S+"src/audio.mjs");
const {initialState,operate,advance}=await import(S+"src/sim.mjs");
const {writeOutsidePose}=await import(S+"src/views-outside.mjs");
const {giveApu}=await import(S+"tests/aircraft-kit.mjs");
let seq=0;
export const nodes=[];
class Param{constructor(v){this.v0=v;this.ev=[];}set value(v){this.v0=v;}get value(){return this.v0;}
 setValueAtTime(v,t){this.ev.push(["set",v,t,0,++seq]);}linearRampToValueAtTime(v,t){this.ev.push(["ramp",v,t,0,++seq]);}exponentialRampToValueAtTime(v,t){this.ev.push(["ramp",v,t,0,++seq]);}
 setTargetAtTime(v,t,c){this.ev.push(["target",v,t,c,++seq]);}cancelScheduledValues(){this.ev.length=0;}
 at(T){let v=this.v0,t=-1,target=null;
  for(const [k,to,when,c] of this.ev){
   if(k==="ramp"){if(when<=T){v=to;t=when;target=null;}else{const f=(T-t)/(when-t);return v+(to-v)*Math.max(0,f);}}
   else{if(when>T)break;if(target)v=target[0]+(v-target[0])*Math.exp(-(when-t)/target[1]);t=when;if(k==="set"){v=to;target=null;}else target=[to,c];}
  }
  return target?target[0]+(v-target[0])*Math.exp(-(T-t)/target[1]):v;}}
class Node{constructor(k){this.kind=k;this.outputs=[];nodes.push(this);}connect(n){this.outputs.push(n);this.cs=++seq;}disconnect(){}start(...a){this.started=a;this.ss=++seq;}stop(t){this.stopped=t??0;}}
const buf=(c,l,r)=>{const d=Array.from({length:c},()=>new Float32Array(l));return {duration:l/r,length:l,sampleRate:r,numberOfChannels:c,getChannelData:i=>d[i]};};
const real={};for(const f of ["apu","engine-outside"]){const b=readFileSync(new URL(f+".raw",import.meta.url));const a=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));real[f+".mp3"]=a;}
const dec=n=>{const a=real[n];if(!a)return buf(1,22050*6,22050);const x=buf(1,a.length,22050);x.getChannelData(0).set(a);return x;};
class Base{createGain(){return Object.assign(new Node("gain"),{gain:new Param(1)});}createBufferSource(){return Object.assign(new Node("source"),{playbackRate:new Param(1),live:!this.args});}
 createBiquadFilter(){return Object.assign(new Node("filter"),{frequency:new Param(350),Q:new Param(1),gain:new Param(0)});}createOscillator(){return Object.assign(new Node("osc"),{frequency:new Param(440)});}
 createChannelMerger(){return new Node("m");}createDynamicsCompressor(){return Object.assign(new Node("c"),Object.fromEntries(["threshold","knee","ratio","attack","release"].map(n=>[n,new Param(0)])));}
 createWaveShaper(){return new Node("s");}createStereoPanner(){return Object.assign(new Node("p"),{pan:new Param(0)});}createBuffer(c,l,r){return buf(c,l,r);}}
export function make({gate={}}={}){nodes.length=0;let ctx;
 const env={AudioContext:class extends Base{constructor(){super();this.state="suspended";this.currentTime=0;this.destination=new Node("d");ctx=this;}async resume(){this.state="running";}async suspend(){this.state="suspended";}async close(){}async decodeAudioData(n){return dec(n);}},
 OfflineAudioContext:class extends Base{constructor(c,l,r){super();this.args=[c,l,r];this.destination=new Node("d");}async decodeAudioData(n){return dec(n);}async startRendering(){return buf(...this.args);}},
 document:{hidden:false,baseURI:"http://x/",addEventListener(){},removeEventListener(){}},addEventListener(){},removeEventListener(){}};
 const audio=createAudio({env,fetchBytes:async u=>{const n=u.split("/").pop();if(gate[n])await gate[n];const b=n;return {buffer:Object.assign(Object(n),{slice:()=>n})};}});
 // the raw decoding wants the name
 return {audio,get ctx(){return ctx;}};}
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
export {initialState,operate,advance,writeOutsidePose,giveApu};
export const pose=(id,a=.46)=>{const e=[];writeOutsidePose(e,id,a);return e.slice(0,6);};
