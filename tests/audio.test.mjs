// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {initialState,operate,advance,CONTROL_LABELS} from "../src/sim.mjs";
import {createAudio,APU_START_SECONDS,APU_STOP_SECONDS,SAMPLES,AMBIENT,soundForControl,apuSpeed,ambientLevels,readAudioState,audioEvents,foldLoop,fillNoise} from "../src/audio.mjs";

const dir=new URL("../public/audio/a320/",import.meta.url);
const sources=JSON.parse(readFileSync(new URL("sources.json",dir)));

// ---- a small stand-in for WebAudio: records nodes and automation, time is set by hand ----
class Param{
  constructor(v){this.value=v;this.events=[];}
  setValueAtTime(v,t){this.events.push(["set",v,t]);}
  linearRampToValueAtTime(v,t){this.events.push(["ramp",v,t]);}
  setTargetAtTime(v,t){this.events.push(["target",v,t]);}
  cancelScheduledValues(){this.events.length=0;}
}
const nodes=[];
class Node{
  constructor(kind){this.kind=kind;this.outputs=[];nodes.push(this);}
  connect(n){this.outputs.push(n);}disconnect(){this.outputs.length=0;}
  start(...a){this.started=a;}stop(t){this.stopped=t??0;}
}
const fakeBuffer=(channels,length,rate)=>{
  const data=Array.from({length:channels},()=>new Float32Array(length));
  return {duration:length/rate,length,getChannelData:i=>data[i]};
};
class Base{
  createGain(){return Object.assign(new Node("gain"),{gain:new Param(1)});}
  createBufferSource(){return Object.assign(new Node("source"),{playbackRate:new Param(1)});}
  createBiquadFilter(){return Object.assign(new Node("filter"),{frequency:new Param(350),Q:new Param(1)});}
  createOscillator(){return Object.assign(new Node("osc"),{frequency:new Param(440)});}
  createChannelMerger(){return new Node("merger");}
  createStereoPanner(){return Object.assign(new Node("panner"),{pan:new Param(0)});}
  createBuffer(c,l,r){return fakeBuffer(c,l,r);}
}
function setup({failing=()=>false}={}){
  nodes.length=0;
  const fetched=[],listeners=new Map(),contexts=[];
  const env={
    fetch:async url=>{
      const name=url.split("/").pop();fetched.push(name);
      return failing(name)?{ok:false,status:404}:{ok:true,arrayBuffer:async()=>name};
    },
    AudioContext:class extends Base{
      constructor(){super();this.state="suspended";this.currentTime=0;this.destination=new Node("destination");contexts.push(this);}
      async resume(){this.state="running";}async suspend(){this.state="suspended";}async close(){this.state="closed";}
      async decodeAudioData(name){return Object.assign(fakeBuffer(1,48000*5,48000),{name});}
    },
    OfflineAudioContext:class extends Base{
      constructor(c,l,r){super();this.args=[c,l,r];this.destination=new Node("destination");}
      async startRendering(){return Object.assign(fakeBuffer(...this.args),{name:"ambient"});}
    },
    document:{hidden:false,baseURI:"http://localhost/",listeners:new Map(),
      addEventListener(t,f){this.listeners.set(t,f);},removeEventListener(t){this.listeners.delete(t);}},
    addEventListener(t,f){listeners.set(t,f);},removeEventListener(t){listeners.delete(t);}
  };
  const errors=[];
  const audio=createAudio({env,onError:(...e)=>errors.push(e)});
  const voices=name=>nodes.filter(n=>n.kind==="source"&&n.started&&n.stopped===undefined&&n.buffer?.name===name);
  return {audio,env,fetched,contexts,listeners,errors,voices};
}
const settle=()=>new Promise(r=>setTimeout(r,220)); // longer than the paced ambient rendering

test("distributed samples match sources.json, the player table and the size target",()=>{
  let total=0;
  for(const [file,entry] of Object.entries(sources.files)){
    const data=readFileSync(new URL(file,dir));total+=data.length;
    assert.equal(createHash("sha256").update(data).digest("hex"),entry.sha256,file);
    assert.match(entry.source,/^Sounds\//);
  }
  assert.equal(total,sources.totalBytes);
  assert.ok(total<1.5e6);
  assert.deepEqual(Object.values(SAMPLES).map(s=>s.file).sort(),Object.keys(sources.files).sort());
  assert.deepEqual(readdirSync(dir).filter(f=>/\.(wav|mp3)$/.test(f)).sort(),Object.keys(sources.files).sort());
  for(const s of Object.values(SAMPLES)){
    assert.equal(s.loopStart,sources.files[s.file].loopStart);
    assert.equal(s.loopEnd,sources.files[s.file].loopEnd);
  }
  assert.equal(sources.licence,"GPL-2.0-only");
  assert.match(readFileSync(new URL("NOTICE.txt",dir),"utf8"),new RegExp(sources.revision));
  assert.match(readFileSync(new URL("LICENSE.txt",dir),"utf8"),/GNU GENERAL PUBLIC LICENSE/);
});
test("no engine, PTU, flap or warning recording is distributed",()=>{
  for(const e of Object.values(sources.files))assert.doesNotMatch(e.source,/CFM|starter|SASA\/A320\.wav|ptu|flap|crc/i);
});
test("every control has a mechanical one-shot",()=>{
  for(const id of Object.keys(CONTROL_LABELS)){
    const name=soundForControl(id);
    assert.ok(SAMPLES[name]&&!SAMPLES[name].loopEnd,id);
  }
  assert.deepEqual(["BatteryBtn1","SeatBeltSwtch","hdg_sel","flood_lt_main","ParkBrk","fd1"].map(soundForControl),
    ["button","switch","knob","knob","lever","fcu"]);
});
test("sounds follow state changes, not key presses",()=>{
  const s=initialState();
  const step=id=>{
    const before=readAudioState(s),heard=[];
    if(id)operate(s,id);
    audioEvents(before,readAudioState(s),name=>heard.push(name));return heard;
  };
  assert.deepEqual(step("SeatBeltSwtch"),[],"no chime without power");
  step("SeatBeltSwtch");
  assert.deepEqual(step("ExtPwrBtn"),["relay"]);
  assert.deepEqual(step("SeatBeltSwtch"),["chime"]);
  assert.deepEqual(step("Lcutoff"),[],"engines are not simulated");
  assert.deepEqual(step("APUStartBtn"),[],"start refused without master");
  assert.deepEqual(step(null),[]);
});
test("APU speed curve and ambience levels are bounded",()=>{
  assert.equal(apuSpeed(0),0);assert.equal(apuSpeed(1),1);
  for(let p=0;p<1;p+=.05)assert.ok(apuSpeed(p+.05)>apuSpeed(p));
  assert.ok(apuSpeed(.2)<.2);
  assert.equal(ambientLevels("clear").rain,0);assert.equal(ambientLevels("rain").rain,1);
  assert.ok(ambientLevels("clear",2).apron<ambientLevels("clear",12).apron);
  assert.deepEqual(ambientLevels("unknown"),ambientLevels("clear"));
});
test("APU phase lengths match the simulator",()=>{
  const s=initialState(),time=done=>{let t=0;while(!done()&&t<60){advance(s,.05);t+=.05;}return t;};
  operate(s,"ExtPwrBtn");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");
  assert.ok(Math.abs(time(()=>s.apuAvailable)-APU_START_SECONDS)<.11);
  operate(s,"APUMasterBtn");
  assert.ok(Math.abs(time(()=>readAudioState(s).apu==="off")-APU_STOP_SECONDS)<.11);
});
test("folded ambient loop is continuous where it wraps",()=>{
  const start=100,length=2000,fade=300,data=new Float32Array(start+length+fade);
  for(let i=0;i<data.length;i++)data[i]=Math.sin(i*.01);
  const last=data[start+length-1];
  foldLoop(data,start,length,fade);
  assert.ok(Math.abs(data[start]-last)<.03);
  const noise=fillNoise(new Float32Array(20000));
  assert.ok(Math.abs(noise.reduce((a,b)=>a+b,0)/noise.length)<.02);
  assert.ok(noise.every(v=>v>=-1&&v<=1));
});
test("nothing is created or downloaded before unlock",async()=>{
  const {audio,fetched,contexts}=setup();
  const s=initialState();operate(s,"ExtPwrBtn");
  audio.sync(s);audio.setWeather("rain");audio.setVolume("cockpit",.5);
  assert.equal(audio.play("button"),false);
  await settle();
  assert.equal(audio.ctx,null);assert.equal(audio.bus("atc"),null);
  assert.equal(audio.ready,false);assert.deepEqual(fetched,[]);assert.equal(contexts.length,0);
  audio.dispose();
});
test("unlock starts the loops the state already asks for",async()=>{
  const {audio,contexts,voices,listeners}=setup();
  const s=initialState();operate(s,"ExtPwrBtn");audio.sync(s);
  assert.equal(await audio.unlock(),true);await settle();
  assert.equal(contexts.length,1);assert.equal(audio.ready,true);
  assert.equal(voices("avionics.mp3").length,1);
  assert.equal(voices("aircond.mp3").length,0);
  assert.equal(voices("ambient").length,3,"wind, gust, apron; no rain in clear weather");
  assert.equal(listeners.size,0,"gesture listeners are gone once running");
  assert.equal(await audio.unlock(),true);assert.equal(contexts.length,1);
  audio.sync(s);audio.sync(s);
  assert.equal(voices("avionics.mp3").length,1);
  operate(s,"ExtPwrBtn");audio.sync(s);
  assert.equal(voices("avionics.mp3").length,0);
  audio.dispose();assert.equal(contexts[0].state,"closed");
});
test("APU runs up with the simulated 8 seconds, resynchronises, and runs down",async()=>{
  const {audio,contexts,voices}=setup();
  const s=initialState();audio.sync(s);await audio.unlock();await settle();
  const ctx=contexts[0],tick=dt=>{ctx.currentTime+=dt;advance(s,dt);audio.sync(s);};
  operate(s,"BatteryBtn1");operate(s,"APUMasterBtn");audio.sync(s);
  assert.equal(voices("apu.mp3").length,0,"master alone is silent");
  operate(s,"APUStartBtn");audio.sync(s);await settle();
  const [v]=voices("apu.mp3");assert.ok(v);
  const schedule=v.playbackRate.events,end=schedule.at(-1);
  assert.equal(end[0],"ramp");assert.ok(Math.abs(end[1]-1)<1e-9);assert.ok(Math.abs(end[2]-ctx.currentTime-8)<1e-9);
  const count=schedule.length;
  for(let i=0;i<8;i++)tick(.25);
  assert.equal(v.playbackRate.events.length,count,"steady progress is not rescheduled");
  advance(s,3);audio.sync(s); // the clock jumped, as after a hidden tab
  assert.ok(Math.abs(v.playbackRate.events.at(-1)[2]-ctx.currentTime-3)<1e-6);
  for(let i=0;i<13;i++)tick(.25);
  assert.equal(s.apuAvailable,true);assert.equal(voices("apu.mp3").length,1);
  operate(s,"APUMasterBtn");audio.sync(s);
  assert.equal(voices("apu.mp3").length,0);
  const stopAt=v.stopped;
  assert.ok(Math.abs(stopAt-ctx.currentTime-APU_STOP_SECONDS)<.1);
  assert.ok(Math.abs(v.playbackRate.events.at(-1)[2]-ctx.currentTime-APU_STOP_SECONDS)<1e-6);
  for(let i=0;i<20;i++)tick(.25);
  assert.equal(v.stopped,stopAt,"steady run-down is not rescheduled");
  for(let i=0;i<48;i++)tick(.25);
  assert.equal(readAudioState(s).apu,"off");
  audio.dispose();
});
test("mute stops loops and one-shots, and unmute brings the loops back",async()=>{
  const {audio,voices}=setup();
  const s=initialState();operate(s,"ExtPwrBtn");audio.sync(s);await audio.unlock();await settle();
  assert.equal(audio.press("BatteryBtn1"),true);
  audio.setMuted(true);
  assert.equal(voices("avionics.mp3").length+voices("ambient").length,0);
  assert.equal(audio.play("chime"),false);
  assert.ok(audio.bus("atc"),"the ATC bus survives so its timing still works");
  audio.setMuted(false);assert.equal(voices("avionics.mp3").length,1);
  audio.setVolume("ambient",0);assert.equal(voices("ambient").length,0);
  assert.equal(audio.setVolume("nope",1),false);
  audio.dispose();
});
test("samples load from a320/ under the given audio root",async()=>{
  const urls=[],{env}=setup();env.fetch=async url=>{urls.push(url);return {ok:false,status:404};};
  const audio=createAudio({baseUrl:"public/audio",env});await audio.unlock();await settle();
  assert.ok(urls.includes("http://localhost/public/audio/a320/button.wav"));audio.dispose();
});
test("a hidden tab suspends the context and drops one-shots",async()=>{
  const {audio,env,contexts}=setup();
  await audio.unlock();await settle();
  env.document.hidden=true;env.document.listeners.get("visibilitychange")();await settle();
  assert.equal(contexts[0].state,"suspended");assert.equal(audio.play("button"),false);
  env.document.hidden=false;env.document.listeners.get("visibilitychange")();await settle();
  assert.equal(contexts[0].state,"running");assert.equal(audio.play("button"),true);
  audio.dispose();audio.dispose();
  assert.equal(env.document.listeners.size,0);assert.equal(audio.play("button"),false);
});
test("missing files and missing WebAudio never throw",async()=>{
  const {audio,errors,voices}=setup({failing:name=>name!=="button.wav"});
  const s=initialState();operate(s,"ExtPwrBtn");audio.sync(s);await audio.unlock();await settle();
  assert.equal(audio.ready,false);assert.ok(errors.length>0);
  assert.equal(audio.play("button"),true);assert.equal(audio.play("relay"),false);
  assert.equal(voices("avionics.mp3").length,0);audio.dispose();
  const bare=createAudio({env:{}});
  assert.equal(await bare.unlock(),false);bare.sync(s);assert.equal(bare.play("button"),false);bare.dispose();
});
test("loop API rejects unknown names",()=>{
  const {audio}=setup();
  assert.equal(audio.setLoop("engine",true),false);assert.equal(audio.setLoop("button",true),false);
  assert.equal(audio.setLoop("rain",true,{gain:.5,fade:1}),true);
  assert.ok(Object.keys(AMBIENT).includes("rain"));audio.dispose();
});
