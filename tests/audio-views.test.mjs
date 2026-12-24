// SPDX-License-Identifier: GPL-2.0-only
// Nothing gets suddenly loud, however quickly somebody taps from view to view and whenever a recording arrives. The whole player
// runs on a stand-in for Web Audio that knows the value of every parameter at every moment, and the loudness is added up from that.
import test from "node:test";
import assert from "node:assert/strict";
import {createAudio} from "../src/audio.mjs";
import {random} from "../src/audio-texture.mjs";
import {behind,weigh} from "../src/loudness-logic.mjs";
import {CROSSING,TONE} from "../src/mix-logic.mjs";
import {initialState} from "../src/sim.mjs";
import {outsideViews,writeOutsidePose} from "../src/views-outside.mjs";
import {views} from "../src/views.mjs";
import {withBothEngines,withEngine2} from "./aircraft-kit.mjs";

class Param{
  constructor(value){this.value=value;this.events=[];}
  setValueAtTime(v,t){this.events.push(["set",v,t]);}
  linearRampToValueAtTime(v,t){this.events.push(["ramp",v,t]);}
  exponentialRampToValueAtTime(v,t){this.events.push(["ramp",v,t]);}
  setTargetAtTime(v,t,c){this.events.push(["target",v,t,c]);}
  cancelScheduledValues(){this.value=this.at(clock.now);this.events=[];}
  at(when){
    let value=this.value,from=0,goal=null;
    const reached=t=>goal?goal[0]+(value-goal[0])*Math.exp(-(t-from)/goal[1]):value;
    for(const [kind,v,t,constant] of this.events){
      if(kind==="ramp"&&t>when)return value+(v-value)*Math.max(0,(when-from)/(t-from));
      if(t>when)break;
      value=kind==="target"?reached(t):v;from=t;goal=kind==="target"?[v,constant]:null;
    }
    return reached(when);
  }
}
const clock={now:0};
let playing=[];
class Node{connect(to){this.to=to;return to;}disconnect(){}}
class Source extends Node{
  playbackRate=new Param(1);
  start(){if(this.live)playing.push(this);}
  stop(t=0){this.stopped=t;}
}
const plain=(...names)=>Object.assign(new Node(),Object.fromEntries(names.map(n=>[n,new Param(0)])));
/** Noise, as loud everywhere as a recording. The same for all: how loud each is follows from the tables. */
const RATE=22050,noise=Float32Array.from({length:RATE*7},random(7)).map(v=>(v-.5)*.3);
const buffer=(channels,length,rate)=>({length,duration:length/rate,sampleRate:rate,numberOfChannels:channels,data:[],
  getChannelData(i){return this.data[i]||=Float32Array.from({length},(_,k)=>noise[k%noise.length]);}});
class Context{
  destination=new Node();
  createGain(){return Object.assign(new Node(),{gain:new Param(1)});}
  createBiquadFilter(){return plain("frequency","Q","gain");}
  createOscillator(){return Object.assign(plain("frequency"),{start(){},stop(){}});}
  createStereoPanner(){return plain("pan");}
  createChannelMerger(){return new Node();}
  createDynamicsCompressor(){return plain("threshold","knee","ratio","attack","release");}
  createWaveShaper(){return new Node();}
  createBufferSource(){return Object.assign(new Source(),{live:this.live});}
  createBuffer(c,l,r){return buffer(c,l,r);}
  async decodeAudioData(){return buffer(1,RATE*6,RATE);}
}
class Live extends Context{live=true;state="running";get currentTime(){return clock.now;}async resume(){}async suspend(){}async close(){}}
class Offline extends Context{constructor(c,l,r){super();this.args=[c,l,r];}async startRendering(){return buffer(...this.args);}}

const weights=new Map(),weightOf=b=>{if(!weights.has(b))weights.set(b,weigh(Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i)),b.sampleRate,TONE));return weights.get(b);};
/** LUFS of all that plays at time t. */
function loudAt(t){
  let sum=0;
  for(const source of playing){
    if(source.stopped<=t)continue;
    let gain=1,cutoff,pan=false;
    for(let node=source.to;node;node=node.to){if(node.gain&&!node.frequency)gain*=node.gain.at(t);if(node.type==="lowpass")cutoff=node.frequency.at(t);if(node.pan)pan=true;}
    const weight=weightOf(source.buffer);sum+=behind(weight,cutoff)*gain*gain/(pan&&!weight.wide?2:1);
  }
  return 10*Math.log10(sum+1e-12);
}
const until=async done=>{for(let i=0;i<4000&&!done();i++)await new Promise(r=>setTimeout(r,5));assert.ok(done(),"the sounds are not ready");};
async function player(state,{place="inside",at,held=()=>null}={}){
  playing=[];clock.now=0;here=place;
  const audio=createAudio({env:{AudioContext:Live,OfflineAudioContext:Offline},fetchBytes:async url=>{await held(url.split("/").pop());return {buffer:url};}});
  audio.setPlace(place,at);audio.sync(state,initialState());await audio.unlock();return audio;
}
const ready=audio=>until(()=>audio.costs.has("engineOutside")&&audio.pending.length===0);
const outside=Object.fromEntries(Object.keys(outsideViews).map(id=>{const pose=[];writeOutsidePose(pose,id,2);return [id,pose.slice(0,6)];}));
const seat=[...views.captain.p,...views.captain.t];
/** As placeChanged() in app.mjs. */
let here="inside";
function go(audio,id){
  const place=id==="inside"?id:"outside",at=id==="inside"?seat:outside[id];
  if(place===here)audio.setEar(at,true);else{here=place;audio.setPlace(place,at);}
}
const STEP=.05,HALF=10; // seconds; steps in half a second
/** What is heard until then, in steps; time passes. */
function listen(heard,until){for(;clock.now<until-1e-9;clock.now+=STEP)heard.push(loudAt(clock.now));return heard;}
/** The most it grows within half a second, dB. */
const growth=heard=>Math.max(...heard.map((v,i)=>v-Math.min(...heard.slice(Math.max(0,i-HALF),i+1))));
/** Taps from view to view, `pause` seconds apart, and gives back the most it grew within half a second. */
function chain(audio,ids,pause){
  playing=playing.filter(({stopped})=>!(stopped<clock.now));const heard=listen([],clock.now+.5);
  for(const id of ids){go(audio,id);listen(heard,clock.now+pause);}
  listen(heard,clock.now+1.2);clock.now+=8;return growth(heard);
}
const STATES={"both engines":()=>withBothEngines(),"engine 2 and APU":()=>withEngine2(),"cold":()=>initialState()};

test("quick taps from view to view, there and back, inside and outside, never get suddenly loud",async()=>{
  const places=["inside",...Object.keys(outside)],chance=random(3),pick=not=>{let id;do id=places[Math.floor(chance()*places.length)];while(id===not);return id;};
  for(const [name,make] of Object.entries(STATES)){
    const audio=await player(make());await ready(audio);clock.now=20;
    const chains=[["outFrontLeft","outWing","outEngine"],["outEngine","outFrontLeft","outEngine"],["inside","outEngine","inside","outEngine"]];
    for(let i=0;i<40;i++){const ids=[pick()];while(ids.length<2+i%4)ids.push(pick(ids.at(-1)));chains.push(ids);}
    let worst=0,where="";
    for(const ids of chains)for(const pause of [.1,.3,.55]){const rise=chain(audio,ids,pause);if(rise>worst){worst=rise;where=ids.join(" > ")+" every "+pause+" s";}}
    assert.ok(worst<CROSSING.most+.6,name+": "+worst.toFixed(1)+" dB in half a second, "+where);
    audio.dispose();
  }
});
test("a recording that arrives late comes in slowly, also when somebody taps meanwhile",async()=>{
  for(const [place,view,file,key] of [["outside","outEngine","engine-outside.mp3","engineOutside"],["outside","outTail","apu.mp3","apu"],["inside","inside","avionics.mp3","avionics"]])for(const taps of [[],["outWing","outEngine"]]){
    let give;const held=new Promise(r=>give=r),s=withEngine2();
    const audio=await player(s,{place,at:outside[view]||seat,held:name=>name===file&&held});
    await until(()=>audio.pending.join()===key&&playing.length>5);clock.now=20;audio.sync(s);
    const heard=listen([],20.5),before=playing.length;give();await until(()=>playing.length>before&&!audio.pending.includes(key));
    for(const id of taps){listen(heard,clock.now+.2);audio.sync(s);go(audio,id);}
    for(let i=0;i<16;i++){s.engines[1].n1+=i%2?.3:-.3;audio.sync(s);listen(heard,clock.now+.25);}
    assert.ok(growth(heard)<CROSSING.most+.6,file+" with "+taps.length+" taps: "+growth(heard).toFixed(1)+" dB in half a second");
    audio.dispose();
  }
});
test("the first place is heard without waiting, a new one is silent until its level is known",async()=>{
  const audio=await player(withBothEngines(),{place:"outside",at:outside.outWing});await ready(audio);clock.now=20;
  const old=new Set(playing);assert.ok(loudAt(20)>-45,"the first scene");
  let least=1;const stop=Source.prototype.start;
  Source.prototype.start=function(){stop.call(this);if(this.live)for(let node=this.to;node;node=node.to)if(node.gain&&!node.frequency)least=Math.min(least,node.gain.at(clock.now)||0);};
  try{go(audio,"outEngine");}finally{Source.prototype.start=stop;}
  assert.equal(least,0);assert.ok(playing.length>old.size);audio.dispose();
});
