// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync} from "node:fs";
import {initialState,operate,advance,CONTROL_LABELS} from "../src/sim.mjs";
import {createAudio} from "../src/audio.mjs";
import {LOOPS,SAMPLES,SYNTHESISED,soundForControl,apuLater,apuRate,apuSpeed,apuSpeedSettles,ambientLevels,engineSound,readAudioState,audioEvents} from "../src/audio-samples.mjs";
import {foldLoop,fillNoise} from "../src/audio-synth.mjs";
import {giveApu,startedApu} from "./aircraft-kit.mjs";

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
function setup({failing=()=>false,damaged=()=>false}={}){
  nodes.length=0;
  const fetched=[],listeners=new Map(),contexts=[];
  const env={
    AudioContext:class extends Base{
      constructor(){super();this.state="suspended";this.currentTime=0;this.destination=new Node("destination");contexts.push(this);}
      async resume(){this.state="running";}async suspend(){this.state="suspended";}async close(){this.state="closed";}
      async decodeAudioData(name){if(name==="<html>")throw new Error("Unable to decode audio data");return Object.assign(fakeBuffer(1,48000*5,48000),{name});} // the stand-in for bytes is the file name
    },
    OfflineAudioContext:class extends Base{
      constructor(c,l,r){super();this.args=[c,l,r];this.destination=new Node("destination");}
      async startRendering(){return Object.assign(fakeBuffer(...this.args),{name:"ambient"});}
    },
    document:{hidden:false,baseURI:"http://localhost/",listeners:new Map(),
      addEventListener(t,f){this.listeners.set(t,f);},removeEventListener(t){this.listeners.delete(t);}},
    addEventListener(t,f){listeners.set(t,f);},removeEventListener(t){listeners.delete(t);}
  };
  const fetchBytes=async(url,{cache})=>{
    const name=url.split("/").pop();fetched.push(name);
    if(failing(name))throw new Error("HTTP 404");
    return {buffer:damaged(name,cache)?"<html>":name};
  };
  const errors=[]; // the failures each time they have changed
  const audio=createAudio({env,fetchBytes,onFailures:()=>errors.push(Object.fromEntries(audio.failures))});
  const voices=name=>nodes.filter(n=>n.kind==="source"&&n.started&&n.stopped===undefined&&n.buffer?.name===name);
  return {audio,env,fetched,contexts,listeners,errors,voices};
}
/** Waits until nothing new has been built for five turns, each longer than the pause between two beds: a busy machine may take its time. */
async function settle(){
  for(let quiet=0,seen=-1;quiet<5;){
    await new Promise(r=>setTimeout(r,40));
    if(nodes.length===seen)quiet++;else{quiet=0;seen=nodes.length;}
  }
}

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
test("recordings of another engine are named as such, and no warning tone is distributed",()=>{
  const files=Object.values(sources.files),notice=readFileSync(new URL("NOTICE.txt",dir),"utf8");
  assert.ok(files.some(e=>/CFM56B/.test(e.source)));assert.match(notice,/CFM56/);assert.match(notice,/LEAP-1A/);
  for(const e of files)assert.doesNotMatch(e.source,/crc/i);
  assert.match(notice,/hydraulic pumps[^]*synthesises/);
});
test("every loop has a recording or a synthesised bed and is heard somewhere",()=>{
  for(const [name,loop] of Object.entries(LOOPS)){
    assert.ok(SAMPLES[loop.sample]?.loopEnd||SYNTHESISED[loop.sample],name);
    assert.ok(Math.max(...loop.place)>0,name);assert.ok(!(name in SYNTHESISED)||name===loop.sample,name);
    const {level,rate}=loop.hear(initialState());assert.ok(level>=0&&level<=1&&rate>0,name);
  }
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
  assert.deepEqual(step("Lcutoff"),[],"an engine is a loop, not a one-shot");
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
test("the APU is heard in the phases of the simulator, and its sound knows how the speed goes on",()=>{
  const s=initialState(),heard=[];operate(s,"ExtPwrBtn");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");
  const listen=(from,to)=>{for(let t=from;t<to;t+=.25){const {apu,apuN,unit}=readAudioState(s);
    if(heard.at(-1)?.[1]!==apu)heard.push([t,apu]);
    const ahead=Math.min(7.25,to-t),later=structuredClone(s);advance(later,ahead);assert.ok(Math.abs(apuLater(unit,ahead)-later.apuN/100)<1e-9,"after "+t+" s");
    if(apu==="start"||apu==="stop")assert.ok(apuSpeedSettles(unit)>0);assert.equal(apuN,s.apuN/100);advance(s,.25);}};
  listen(0,70);operate(s,"APUBleedBtn");listen(70,80);operate(s,"APUMasterBtn");listen(80,260);
  assert.deepEqual(heard,[[0,"off"],[21.75,"start"],[66,"run"],[200,"stop"],[250,"off"]]);
});
test("an engine gets louder and higher with N2 and is silent at rest",()=>{
  const at=(n2,phase="lit")=>engineSound({n2,phase});
  assert.equal(at(0,"off").level,0);assert.ok(at(1).level===0);
  for(let n=5;n<70;n+=5){assert.ok(at(n+5).level>at(n).level);assert.ok(at(n+5).rate>at(n).rate);}
  assert.ok(Math.abs(at(70.2,"idle").level-1)<1e-9);assert.ok(Math.abs(at(70.2,"idle").rate-1)<1e-9);
  assert.ok(at(40,"stopping").level<at(40,"lit").level,"without flame it only turns");
});
test("every machine is heard while it works: start, pumps, PTU, flaps, shutdown",()=>{
  const s=initialState(),level=name=>LOOPS[name].hear(s).level,run=seconds=>{for(let t=0;t<seconds;t+=.25)advance(s,.25);};
  const press=id=>operate(s,id);
  assert.equal(level("gpu"),1,"the power unit runs on the apron from the start");
  press("BatteryBtn1");press("BatteryBtn2");press("ExtPwrBtn");run(1);assert.equal(level("avionics"),1);
  s.hydraulics.yellowElecPump=true;assert.equal(level("yellowPump"),1);
  let ptu=0;for(let i=0;i<40;i++){advance(s,.25);ptu=Math.max(ptu,level("ptu"));}assert.equal(ptu,s.hydraulics.ptuRunning||ptu?1:0);
  s.flapLever=1;run(.5);assert.equal(level("flaps"),1);run(60);assert.equal(level("flaps"),0);
  s.engines[1].phase="motoring";s.engines[1].starterTurning=true;assert.equal(level("starter"),1);
  Object.assign(s.engines[1],{phase:"idle",starterTurning:false,n1:20.1,n2:70.2});
  assert.equal(level("starter"),0);assert.equal(level("engine2Outside"),1);assert.equal(level("engine1Outside"),0);
});
test("folded ambient loop is continuous where it wraps",()=>{
  const start=100,length=2000,fade=300,data=new Float32Array(start+length+fade);
  for(let i=0;i<data.length;i++)data[i]=Math.sin(i*.01);
  const last=data[start+length-1];
  foldLoop(data,start,length,fade);
  assert.ok(Math.abs(data[start]-last)<.03);
  const wave=2*Math.PI/200,steady=Float32Array.from({length:start+length+fade},(_,i)=>Math.sin(i*wave));
  foldLoop(steady,start,length,fade,true);
  for(let i=start;i<start+fade;i++)assert.ok(Math.abs(steady[i]-Math.sin(i*wave))<1e-5,"a tone keeps its level across the seam");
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
  assert.equal(voices("ambient").length,4,"wind, gust, apron, ground power unit; no rain in clear weather");
  assert.equal(listeners.size,0,"gesture listeners are gone once running");
  assert.equal(await audio.unlock(),true);assert.equal(contexts.length,1);
  audio.sync(s);audio.sync(s);
  assert.equal(voices("avionics.mp3").length,1);
  operate(s,"ExtPwrBtn");audio.sync(s);
  assert.equal(voices("avionics.mp3").length,0);
  audio.dispose();assert.equal(contexts[0].state,"closed");
});
test("APU runs up with the simulated speed, resynchronises, and runs down",async()=>{
  const {audio,contexts,voices}=setup();
  const s=initialState();audio.sync(s);await audio.unlock();await settle();
  const ctx=contexts[0],tick=dt=>{ctx.currentTime+=dt;advance(s,dt);audio.sync(s);};
  operate(s,"BatteryBtn1");operate(s,"APUMasterBtn");audio.sync(s);
  assert.equal(voices("apu.mp3").length,0,"master alone is silent");
  operate(s,"APUStartBtn");audio.sync(s);await settle();
  for(let i=0;i<86;i++)tick(.25);assert.equal(voices("apu.mp3").length,0,"silent as long as the flap opens and nothing is lit");
  tick(.25);const [v]=voices("apu.mp3");assert.ok(v);
  // The pitch between the points of the schedule, compared with the simulator at every moment.
  const pitch=t=>{const e=v.playbackRate.events,i=e.findIndex(x=>x[2]>=t);if(i<0)return e.at(-1)[1];if(i===0)return e[0][1];const [,a,from]=e[i-1],[,b,to]=e[i];return a+(b-a)*(t-from)/(to-from);};
  const agrees=()=>assert.ok(Math.abs(pitch(ctx.currentTime)-apuRate(s.apuN/100))<.02,s.apu.phase+" "+s.apuN+" "+pitch(ctx.currentTime));
  const schedule=v.playbackRate.events,end=schedule.at(-1);
  assert.equal(end[0],"ramp");assert.ok(Math.abs(end[1]-1)<1e-9);assert.ok(Math.abs(end[2]-ctx.currentTime-44.75)<1e-6,"46.5 s after the starter engaged");
  const count=schedule.length;
  for(let i=0;i<40;i++){tick(.25);agrees();}
  assert.equal(v.playbackRate.events.length,count,"steady progress is not rescheduled");
  advance(s,10);audio.sync(s); // the clock jumped, as after a hidden tab
  assert.ok(Math.abs(v.playbackRate.events.at(-1)[2]-ctx.currentTime-24.75)<1e-6);
  for(let i=0;i<100;i++){tick(.25);agrees();}
  assert.equal(s.apuAvailable,true);assert.equal(voices("apu.mp3").length,1);
  operate(s,"APUBleedBtn");tick(.25);operate(s,"APUMasterBtn");audio.sync(s);
  for(let i=0;i<479;i++)tick(.25);
  assert.equal(voices("apu.mp3").length,1);assert.equal(pitch(ctx.currentTime),1,"it runs on to cool down");
  tick(.25);assert.equal(s.apu.phase,"stopping");
  assert.equal(voices("apu.mp3").length,0);
  const stopAt=v.stopped;
  assert.ok(Math.abs(stopAt-ctx.currentTime-50)<.1);
  assert.ok(Math.abs(v.playbackRate.events.at(-1)[2]-ctx.currentTime-50)<1e-6);
  for(let i=0;i<120;i++){tick(.25);agrees();}
  assert.equal(v.stopped,stopAt,"steady run-down is not rescheduled");
  for(let i=0;i<79;i++)tick(.25);
  assert.equal(readAudioState(s).apu,"stop");tick(.25);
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
test("a one-shot can go to another volume than that of the cockpit",async()=>{
  const {audio,voices}=setup();await audio.unlock();await settle();
  const way=audio.ctx.createGain();audio.setVolume("cockpit",0);
  assert.equal(audio.play("chime"),false);assert.equal(audio.play("chime",{to:way}),true);
  assert.deepEqual(voices("chime.mp3")[0].outputs[0].outputs,[way]);
  audio.dispose();
});
test("samples load from a320/ under the given audio root",async()=>{
  const urls=[],{env}=setup(),fetchBytes=async url=>{urls.push(url);throw new Error("HTTP 404");};
  const audio=createAudio({baseUrl:"public/audio",fetchBytes,env});await audio.unlock();await settle();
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
  assert.equal(audio.failures.get("relay").message,"HTTP 404");assert.ok(audio.failures.size>5,"each one is known, not only the last");
  assert.equal(audio.play("button"),true);assert.equal(audio.play("relay"),false);
  assert.equal(voices("avionics.mp3").length,0);audio.dispose();
  const bare=createAudio({env:{}});
  assert.equal(await bare.unlock(),false);bare.sync(s);assert.equal(bare.play("button"),false);bare.dispose();
});
test("recordings that failed are fetched again on request, and a loop that is wanted then starts by itself",async()=>{
  let broken=true;const {audio,fetched,voices,errors}=setup({failing:name=>broken&&["avionics.mp3","apu.mp3","chime.mp3"].includes(name)});
  const s=initialState();operate(s,"ExtPwrBtn");giveApu(s,startedApu(67));audio.sync(s);await audio.unlock();await settle();
  const names=Object.keys(SAMPLES).filter(n=>["avionics.mp3","apu.mp3","chime.mp3"].includes(SAMPLES[n].file)).sort();
  assert.deepEqual([...audio.failures.keys()].sort(),names);assert.equal(voices("avionics.mp3").length+voices("apu.mp3").length,0);
  await audio.retry();assert.deepEqual([...audio.failures.keys()].sort(),names,"still missing, still told");
  const before=fetched.length;broken=false;await audio.retry();await settle();
  assert.equal(audio.failures.size,0);assert.deepEqual(errors.at(-1),{});assert.equal(fetched.length-before,names.length,"nothing else is fetched again");
  assert.equal(audio.ready,true);assert.equal(voices("avionics.mp3").length,1);assert.equal(voices("apu.mp3").length,1);audio.dispose();
});
test("a recording that the browser kept damaged is fetched past its cache, once",async()=>{
  const {audio,fetched}=setup({damaged:(name,cache)=>name==="button.wav"&&cache!=="reload"||name==="chime.mp3"});
  await audio.unlock();await settle();
  assert.deepEqual([...audio.failures].map(([n,e])=>[n,e.message]),[["chime","聲音檔內容損壞（chime.mp3）"]]);
  assert.equal(audio.play("button"),true);for(const name of ["button.wav","chime.mp3"])assert.equal(fetched.filter(n=>n===name).length,2);
  audio.dispose();
});
test("loop API rejects unknown names",()=>{
  const {audio}=setup();
  assert.equal(audio.setLoop("engine",true),false);assert.equal(audio.setLoop("button",true),false);
  assert.equal(audio.setLoop("rain",true,{gain:.5,fade:1}),true);
  assert.equal(audio.setLoop("apu",true),false,"the APU follows the state only");audio.dispose();
});
test("inside and outside: the same machines, another sound",async()=>{
  const {audio,voices,contexts}=setup();
  const s=initialState();operate(s,"ExtPwrBtn");Object.assign(s.engines[0],{phase:"idle",n1:20.1,n2:70.2});
  audio.sync(s);await audio.unlock();await settle();
  assert.equal(voices("engine-inside.mp3").length,1);assert.equal(voices("engine-outside.mp3").length,0);assert.equal(voices("avionics.mp3").length,1);
  audio.setPlace("outside");await settle();
  assert.equal(voices("engine-inside.mp3").length,0);assert.equal(voices("engine-outside.mp3").length,1);assert.equal(voices("avionics.mp3").length,0);
  audio.setPlace("outside");assert.equal(voices("engine-outside.mp3").length,1,"asking again changes nothing");
  audio.setPlace("inside");await settle();assert.equal(voices("engine-inside.mp3").length,1);
  // The engine runs down: the same voice falls in pitch, it is not started again.
  const [voice]=voices("engine-inside.mp3"),ctx=contexts[0];
  Object.assign(s.engines[0],{phase:"stopping",n2:40});ctx.currentTime+=.25;audio.sync(s);
  assert.equal(voices("engine-inside.mp3")[0],voice);const [kind,rate]=voice.playbackRate.events.at(-1);assert.equal(kind,"ramp");assert.ok(rate<.75&&rate>.6);
  Object.assign(s.engines[0],{phase:"off",n1:0,n2:0});audio.sync(s);assert.equal(voices("engine-inside.mp3").length,0);
  audio.dispose();
});
