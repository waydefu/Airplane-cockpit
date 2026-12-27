// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync,readdirSync} from "node:fs";
import {initialState,operate,advance,selectPosition,CONTROL_LABELS} from "../src/sim.mjs";
import {createAudio} from "../src/audio.mjs";
import {CLICKS,LOOPS,SAMPLES,apuLater,apuRate,apuSpeed,apuSpeedSettles,ambientLevels,audioEvents,clickFor,readAudioState,tablesWith} from "../src/audio-samples.mjs";
import {ITEMS,PUT_BACK,apuStartLayers,engineLayers} from "../src/audio-items.mjs";
import {BEDS,CRANK_HZ,GROWL_HZ,PUMP_TONE} from "../src/audio-beds.mjs";
import {SYNTHESISED,foldLoop,fillNoise} from "../src/audio-synth.mjs";
import {CEILING,SOURCES,TONE,makeUp} from "../src/mix-logic.mjs";
import {random} from "../src/audio-texture.mjs";
import {APU_STARTS,giveApu,startedApu} from "./aircraft-kit.mjs";

const dir=new URL("../public/audio/a320/",import.meta.url);
const sources=JSON.parse(readFileSync(new URL("sources.json",dir)));

// ---- a small stand-in for WebAudio: records nodes and automation, time is set by hand ----
class Param{
  constructor(v){this.value=v;this.events=[];}
  setValueAtTime(v,t){this.events.push(["set",v,t]);}
  linearRampToValueAtTime(v,t){this.events.push(["ramp",v,t]);}
  exponentialRampToValueAtTime(v,t){assert.ok(v>0);this.events.push(["ramp",v,t]);}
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
  return {duration:length/rate,length,sampleRate:rate,numberOfChannels:channels,getChannelData:i=>data[i]};
};
// Each recording is one value all the way through, so that a loop made from it can still be told: it has the same value.
const FILES=[],valueOf=name=>{if(!FILES.includes(name))FILES.push(name);return (FILES.indexOf(name)+1)/100;};
function decoded(name,rate){
  if(name==="<html>")throw new Error("Unable to decode audio data"); // the stand-in for bytes is the file name
  const buffer=Object.assign(fakeBuffer(1,rate*6,rate),{name});buffer.getChannelData(0).fill(valueOf(name));return buffer;
}
const isMadeFrom=(buffer,name)=>name==="synthesised"?buffer.sampleRate===24000:buffer.name===name||!buffer.name&&Math.abs(buffer.getChannelData(0)[1000]-valueOf(name))<1e-6;
class Base{
  createGain(){return Object.assign(new Node("gain"),{gain:new Param(1)});}
  createBufferSource(){return Object.assign(new Node("source"),{playbackRate:new Param(1),live:!this.args});} // live: not one that renders a bed
  createBiquadFilter(){return Object.assign(new Node("filter"),{frequency:new Param(350),Q:new Param(1),gain:new Param(0)});}
  createOscillator(){return Object.assign(new Node("osc"),{frequency:new Param(440)});}
  createChannelMerger(){return new Node("merger");}
  createDynamicsCompressor(){return Object.assign(new Node("compressor"),Object.fromEntries(["threshold","knee","ratio","attack","release"].map(n=>[n,new Param(0)])));}
  createWaveShaper(){return new Node("shaper");}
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
      async decodeAudioData(name){return decoded(name,48000);}
    },
    OfflineAudioContext:class extends Base{
      constructor(c,l,r){super();this.args=[c,l,r];this.destination=new Node("destination");}
      async decodeAudioData(name){return decoded(name,this.args[2]);}
      async startRendering(){return fakeBuffer(...this.args);}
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
  const voices=name=>nodes.filter(n=>n.live&&n.started&&n.stopped===undefined&&n.buffer&&isMadeFrom(n.buffer,name));
  const beds=name=>voices("synthesised").filter(n=>Math.abs(n.buffer.duration-BEDS[name].seconds)<1e-6);
  return {audio,env,fetched,contexts,listeners,errors,voices,beds};
}
/**
 * Waits until nothing new has been built for five turns in which this process mostly slept, each longer than the pause
 * between two beds. However slow a busy machine is, a bed that is being made keeps the process awake.
 */
async function settle(){
  for(let quiet=0,seen=-1;quiet<5;){
    const before=performance.eventLoopUtilization();await new Promise(r=>setTimeout(r,40));
    if(nodes.length===seen&&performance.eventLoopUtilization(before).utilization<.5)quiet++;else{quiet=0;seen=nodes.length;}
  }
}

test("distributed samples match sources.json, the player table and the size target",()=>{
  let total=0;
  for(const [file,entry] of Object.entries(sources.files)){
    const data=readFileSync(new URL(file,dir));total+=data.length;
    assert.equal(createHash("sha256").update(data).digest("hex"),entry.sha256,file);
    assert.match(entry.source,entry.synthesised?/^scripts\/[\w-]+\.mjs$/:/^Sounds\//);
    if(entry.synthesised)assert.equal(createHash("sha256").update(readFileSync(new URL("../"+entry.source,import.meta.url))).digest("hex"),entry.sourceSha256,"run scripts/build-audio.sh again");
  }
  assert.equal(total,sources.totalBytes);
  assert.ok(total<1.5e6);
  assert.deepEqual(Object.values(SAMPLES).map(s=>s.file).sort(),Object.keys(sources.files).sort());
  assert.deepEqual(readdirSync(dir).filter(f=>/\.(wav|mp3)$/.test(f)).sort(),Object.keys(sources.files).sort());
  for(const s of Object.values(SAMPLES)){
    assert.equal(s.loopStart,sources.files[s.file].loopStart);
    assert.equal(s.loopEnd,sources.files[s.file].loopEnd);
    assert.deepEqual(s.slots,sources.files[s.file].slots);
  }
  assert.equal(sources.licence,"GPL-2.0-only");
  assert.match(readFileSync(new URL("NOTICE.txt",dir),"utf8"),new RegExp(sources.revision));
  assert.match(readFileSync(new URL("LICENSE.txt",dir),"utf8"),/GNU GENERAL PUBLIC LICENSE/);
});
test("recordings of another engine are named as such, and no warning tone is distributed",()=>{
  const files=Object.values(sources.files),notice=readFileSync(new URL("NOTICE.txt",dir),"utf8");
  assert.ok(files.some(e=>/CFM56B/.test(e.source)));assert.match(notice,/CFM56/);assert.match(notice,/LEAP-1A/);
  for(const e of files)assert.doesNotMatch(e.source,/crc/i);
  assert.match(notice,/ground power unit[^]*synthesise/);assert.match(notice,/tones of the LEAP-1A are SYNTHESISED, not recorded/);
  assert.match(notice,/one recording used for both the yellow and the blue electric pump/);
});
test("the second archive holds the unmodified source of what the first one lacks",()=>{
  const names=[sources.correspondingSource,sources.moreCorrespondingSource];
  const lists=names.map(f=>execFileSync("tar",["-tzf",new URL("../"+f,import.meta.url).pathname],{encoding:"utf8",maxBuffer:1e8}).split("\n"));
  const wanted=Object.values(sources.files).filter(e=>!e.synthesised).flatMap(e=>[[e.source,e.sourceSha256],...Object.entries(e.otherSources||{})]);let second=0;
  for(const [source,sha] of wanted){
    const path="vendor/flightgear-a320/"+source,i=lists.findIndex(l=>l.includes(path));assert.ok(i>=0,source);second+=i;
    const data=execFileSync("tar",["-xzOf",new URL("../"+names[i],import.meta.url).pathname,path],{maxBuffer:1e8});
    assert.equal(createHash("sha256").update(data).digest("hex"),sha,source);
  }
  assert.equal(second,5);for(const f of ["LICENSE","REVISION","README.copyright.md"])assert.ok(lists[1].includes("vendor/flightgear-a320/"+f),f);
});
const oneShot=n=>SAMPLES[n]?!SAMPLES[n].loopEnd&&!SAMPLES[n].strokes:!!BEDS[n]?.shot;
/** Everything that is played exists, and every control says what it sounds like. */
function complete({samples,loops,clicks},what){
  const exists=n=>assert.ok(samples[n]||BEDS[n]||SYNTHESISED[n],what+": "+n);
  for(const [name,loop] of Object.entries(loops)){
    exists(loop.sample);assert.ok(loop.gain>0&&loop.gain<1&&(!loop.from||loop.from in SOURCES),what+": "+name);
    if(!loop.hear){assert.ok(name in ambientLevels("clear"),name);continue;}
    assert.ok(Math.max(...loop.place)>0,name);const {level,rate}=loop.hear(initialState());assert.ok(level>=0&&level<=1&&rate>0,name);
  }
  for(const make of Object.values(clicks))for(const [sample] of [...make(()=>.5,0),...make(()=>.5,1)])exists(sample);
  for(const name of ["relay","relayGen","relayBattery","chime","call","ready"])assert.ok(clicks[name],what+": "+name);
  // A brightness knob turns without a sound, but its ends are heard, unless it is put back.
  assert.ok(clicks.dimmer||clicks.dimmerEnd,what);
  for(const id of Object.keys(CONTROL_LABELS)){const kind=clickFor(id);assert.ok(kind==="dimmer"||clicks[kind],what+": "+id+" "+kind);}
}
test("every loop and every press has a sound that exists, and is heard somewhere",()=>complete({samples:SAMPLES,loops:LOOPS,clicks:CLICKS},"now"));
test("each improved sound can be put back alone, and all of them together",()=>{
  assert.deepEqual(PUT_BACK,[],"a changed list needs the recordings that belong to it: scripts/build-audio.sh");
  for(const id of Object.keys(ITEMS))complete(tablesWith([id]),id);
  const all=tablesWith(Object.keys(ITEMS));complete(all,"all");
  assert.deepEqual(Object.keys(all.loops).filter(n=>!/^engine/.test(n)).sort(),
    ["aircond","apron","avionics","bluePump","flaps","gpu","gust","ptu","rain","starter","wind","yellowPump"],"the loops of the version before");
  assert.equal(Object.keys(all.samples).length,15,"and its recordings");
  const script=readFileSync(new URL("../scripts/build-audio.sh",import.meta.url),"utf8");
  for(const [,id] of script.matchAll(/\bbefore ([\w-]+); then/g))assert.ok(id in ITEMS,id+" in scripts/build-audio.sh");
  // An item whose recording is cut in another way, or not at all, must be known to the script.
  for(const [id,{now,before}] of Object.entries(ITEMS)){
    const files=row=>Object.values(row.samples||{}).map(s=>s.file+(s.slots?" in parts":"")).join();
    if(files(now)!==files(before))assert.match(script,new RegExp("before "+id+";"),id);
  }
});
test("what a control sounds like follows its mechanism, and two presses are never quite alike",()=>{
  assert.deepEqual(["BatteryBtn1","SeatBeltSwtch","eng_mode","hdg_sel","flood_lt_main","thr_l_body","Lcutoff","FlapsLever","SpdBrk","ParkBrk","fd1"].map(clickFor),
    ["button","switch","rotary","knob","dimmer","thrust","master","flapLever","speedBrake","parkBrake","fcu"]);
  assert.equal(clickFor("no such control"),"button");
  const rnd=random(8);
  for(const [name,make] of Object.entries(CLICKS)){
    const a=make(rnd,0),b=make(rnd,1);
    for(const [sample,gain,rate,delay] of a){assert.ok(oneShot(sample),sample);assert.ok(gain>0&&gain<1&&rate>.4&&rate<1.4&&delay>=0&&(delay<.3||name==="call"),name);} // the call is no control: its second tone comes a second later
    if(!["chime","call","ready"].includes(name))assert.notDeepEqual(a,b,name);
  }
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
  assert.deepEqual(step("BatteryBtn1"),["relayBattery"]);
  s.lights.flood=.8;assert.deepEqual(step(null),[]);
  const before=readAudioState(s),ends=[];selectPosition(s,"flood_lt_main",5);audioEvents(before,readAudioState(s),n=>ends.push(n));
  assert.deepEqual(ends,["dimmerEnd"],"a brightness knob is heard at its end stop only");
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
  const at=(n2,phase="lit")=>engineLayers({n1:n2*.286,n2,phase}).core;
  assert.equal(at(0,"off").level,0);assert.ok(at(1).level===0);
  for(let n=5;n<70;n+=5){assert.ok(at(n+5).level>at(n).level);assert.ok(at(n+5).rate>at(n).rate);}
  assert.ok(Math.abs(at(70.2,"idle").level-1)<1e-9);assert.ok(Math.abs(at(70.2,"idle").rate-1)<1e-9);
  assert.ok(at(40,"stopping").level<at(40,"lit").level,"without flame it only turns");
});
test("a start only ever rises: shaft with N2, fan with N1, no tone jumps back",()=>{
  const s=initialState();for(const id of ["BatteryBtn1","APUMasterBtn","APUStartBtn"])operate(s,id);advance(s,APU_STARTS+1);operate(s,"APUBleedBtn");advance(s,3);
  selectPosition(s,"eng_mode",2);operate(s,"Rcutoff");
  let last=engineLayers(s.engines[1]),burned=false,air=false;
  for(let t=0;t<70;t+=.25){
    advance(s,.25);const now=engineLayers(s.engines[1]);
    for(const l of ["shaft","fan"])if(last[l].level)assert.ok(now[l].rate>=last[l].rate-1e-9,l);
    burned||=now.burner.level>.5;air||=now.startAir.level>.5;last=now;
    for(const l of Object.values(now))assert.ok(l.level>=0&&l.level<=1.4&&l.rate>0);
  }
  assert.ok(burned&&air);assert.equal(last.burner.level,0);assert.equal(last.startAir.level,0);
  assert.ok(Math.abs(last.shaft.rate-1)<.01&&Math.abs(last.fan.rate-1)<.01);
  assert.ok(Object.values(engineLayers({n1:0,n2:0,phase:"off",starterTurning:false})).every(l=>l.level===0));
});
test("an engine start hums, growls for some 24 seconds after light-off, and ends in two tones",()=>{
  const at=(n2,phase="lit")=>engineLayers({n1:n2*.286,n2,phase,starterTurning:n2<50}),shaftHz=n2=>n2*16645/60/100;
  for(const n2 of [15,20,25])assert.ok(Math.abs(at(n2,"motoring").crank.rate*CRANK_HZ-shaftHz(n2))<.1,"the hum is the turn of the shaft");
  assert.ok(at(22,"motoring").crank.level>=1&&at(28.4).crank.level<.2,"strongest at 20 to 25 %");
  assert.equal(at(28.5).growl.level,0);assert.equal(at(60).growl.level,0);assert.equal(at(40,"stopping").growl.level,0);assert.equal(at(40,"idle").growl.level,0);
  const heard=[];for(let n2=20;n2<=70;n2+=.25){const {level,rate}=at(n2).growl;if(level>.05)heard.push([n2,rate*GROWL_HZ]);}
  assert.ok(heard[0][0]<33&&heard.at(-1)[0]>54);assert.ok(Math.abs(heard[0][1]-138)<4&&Math.abs(heard.at(-1)[1]-197)<4);
  for(let i=1;i<heard.length;i++)assert.ok(heard[i][1]>=heard[i-1][1]&&heard[i][1]/heard[i-1][1]<1.03,"it climbs without a jump, and not with the shaft");
  let deep=0;for(let n2=4;n2<=70;n2+=1){const {level,rate}=at(n2).deep;assert.ok(level>0&&rate>deep,"the deep tones climb from the first turn on");deep=rate;}
  assert.ok(at(35).startAir.level<at(28.4,"motoring").startAir.level*.7,"the starter steps back");
  for(const {partials:[first,second]} of [BEDS.shaft])assert.deepEqual([first[0],second[0],first[1]===second[1]],[1,PUMP_TONE,true]);
});
test("a motor climbs to its pitch, sinks a little on the way and is stopped from where it is",async()=>{
  const {audio,contexts,beds}=setup(),s=initialState();for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn","YellowElecPump"])operate(s,id);
  advance(s,15);audio.sync(s);await audio.unlock();await settle();
  const ctx=contexts[0];ctx.currentTime=10;s.flapLever=2;audio.sync(s);await settle();ctx.currentTime=10;
  const [motor]=beds("flapMotor"),{events}=motor.playbackRate,started=events[0][2];
  assert.ok(events[0][1]<.5);assert.deepEqual(events.slice(1).map(e=>[e[1],Math.round((e[2]-started)*100)/100]),[[1,.4],[.96,8.4]]);
  ctx.currentTime=started+4.4;s.flapLever=0;s.slats=s.flaps=0;audio.sync(s);
  assert.ok(Math.abs(motor.playbackRate.events[0][1]-.98)<.001,"no jump of the pitch");assert.ok(motor.playbackRate.events.at(-1)[1]<.5);audio.dispose();
});
test("APU start: motor, then light-off, then neither",()=>{
  assert.ok(apuStartLayers(true,.1).motor.level>.5);assert.equal(apuStartLayers(true,.1).light.level,0);
  assert.ok(apuStartLayers(true,.3).light.level>.8);assert.ok(apuStartLayers(true,.9).motor.level===0);assert.equal(apuStartLayers(false,1).motor.level,0);
  // In the aircraft: nothing turns while the intake flap opens.
  const s=initialState();for(const id of ["BatteryBtn1","APUMasterBtn","APUStartBtn"])operate(s,id);
  const motor=()=>LOOPS.apuMotor.hear(s).level,flap=()=>LOOPS.apuFlap.hear(s).level;advance(s,19);assert.equal(motor(),0);assert.equal(flap(),1,"the flap is heard instead");advance(s,4);assert.ok(motor()>.5);assert.equal(flap(),0);advance(s,44);assert.equal(motor(),0);
});
test("the motor of the APU intake flap is heard whenever the flap moves, and only then",()=>{
  const s=initialState(),flap=()=>LOOPS.apuFlap.hear(s).level;let closed=0;operate(s,"BatteryBtn1");assert.equal(flap(),0);
  const follow=seconds=>{for(let t=0;t<seconds;t+=.25){const before=s.apu.flap,heard=flap();advance(s,.25);assert.equal(heard,before===s.apu.flap?0:1,s.apu.phase+" "+before);closed+=s.apu.flap<before;}};
  operate(s,"APUMasterBtn");follow(5);assert.ok(s.apu.flap>0,"it opens with MASTER, before START");operate(s,"APUStartBtn");follow(90);assert.ok(s.apuAvailable);
  operate(s,"APUMasterBtn");follow(30);operate(s,"BatteryBtn1");follow(3);assert.equal(flap(),0,"without power it holds");operate(s,"BatteryBtn1");follow(90);
  assert.equal(s.apu.flap,0);assert.equal(closed,80,"20 s of closing");
});
test("every machine is heard while it works: start, pumps, PTU, flaps, shutdown",()=>{
  const s=initialState(),level=name=>LOOPS[name].hear(s).level,run=seconds=>{for(let t=0;t<seconds;t+=.25)advance(s,.25);};
  const press=id=>operate(s,id);
  assert.equal(level("gpu"),1,"the power unit runs on the apron from the start");
  press("BatteryBtn1");press("BatteryBtn2");press("ExtPwrBtn");run(1);assert.equal(level("avionics"),1);
  s.hydraulics.yellowElecPump=true;assert.equal(level("yellowPump"),1);
  let ptu=0;for(let i=0;i<40;i++){advance(s,.25);ptu=Math.max(ptu,level("ptu"));}assert.equal(ptu,1);assert.equal(level("ptu"),0,"nothing uses the pressure any more");
  s.flapLever=1;run(.5);assert.equal(level("flaps"),1);run(60);assert.equal(level("flaps"),0);
  s.engines[1].phase="motoring";s.engines[1].starterTurning=true;s.engines[1].n2=20;
  assert.ok(level("engine2StartAir")>.5&&level("engine2Crank")>.5&&level("engine2Shaft")>.3);assert.equal(level("engine2Burner"),0);assert.equal(level("engine2Growl"),0);
  Object.assign(s.engines[1],{phase:"idle",starterTurning:false,n1:20.1,n2:70.2});
  assert.equal(level("engine2StartAir"),0);assert.equal(level("engine2CoreOutside"),1);assert.equal(level("engine1CoreOutside"),0);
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
  assert.equal(voices("synthesised").length,4,"wind, gust, apron, ground power unit; no rain in clear weather");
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
test("in fast time the APU is heard to run up as fast as it does, and real time comes back in the middle",async()=>{
  const {audio,contexts,voices}=setup();
  const s=initialState();audio.sync(s);await audio.unlock();await settle();
  const ctx=contexts[0];let factor=1;
  const tick=()=>{ctx.currentTime+=.25;for(let i=0;i<factor;i++)advance(s,.25);audio.setSpeed(factor);audio.sync(s);};
  operate(s,"BatteryBtn1");operate(s,"APUMasterBtn");operate(s,"APUStartBtn");audio.sync(s);await settle();
  for(let i=0;i<100;i++)tick();
  const v=voices("apu.mp3")[0],{events}=v.playbackRate,ends=()=>events.at(-1)[2]-ctx.currentTime;
  const pitch=()=>{const i=events.findIndex(x=>x[2]>=ctx.currentTime);if(i<1)return events.at(i)[1];const [,a,from]=events[i-1],[,b,to]=events[i];return a+(b-a)*(ctx.currentTime-from)/(to-from);};
  const agrees=()=>assert.ok(Math.abs(pitch()-apuRate(s.apuN/100))<.02,factor+": "+pitch()+" "+s.apuN);
  const left=ends();factor=8;tick();assert.ok(Math.abs(ends()-(left-2)/8)<.05,ends()+" of "+left);
  for(let i=0;i<8;i++){tick();agrees();}
  assert.ok(!s.apuAvailable);factor=1;tick();for(let i=0;i<20;i++){tick();agrees();}
  assert.equal(voices("apu.mp3").length,1,"one voice all the time");audio.dispose();
});
test("mute stops loops and one-shots, and unmute brings the loops back",async()=>{
  const {audio,voices}=setup();
  const s=initialState();operate(s,"ExtPwrBtn");audio.sync(s);await audio.unlock();await settle();
  assert.equal(audio.press("BatteryBtn1"),true);
  audio.setMuted(true);
  assert.equal(voices("avionics.mp3").length+voices("synthesised").length,0);
  assert.equal(audio.play("chime"),false);
  assert.ok(audio.bus("atc"),"the ATC bus survives so its timing still works");
  audio.setMuted(false);assert.equal(voices("avionics.mp3").length,1);
  audio.setVolume("ambient",0);assert.equal(voices("synthesised").length,0);
  assert.equal(audio.setVolume("nope",1),false);
  audio.dispose();
});
test("a one-shot can go to another volume than that of the cockpit",async()=>{
  const {audio,beds}=setup();await audio.unlock();await settle();
  const way=audio.ctx.createGain();audio.setVolume("cockpit",0);
  assert.equal(audio.play("chime"),false);assert.equal(audio.play("chime",{to:way,rate:.84}),true);
  const [voice]=beds("ding");assert.deepEqual(voice.outputs[0].outputs,[way]);assert.equal(voice.playbackRate.value,.84);
  assert.equal(audio.play("call",{to:way}),true);const [,high,low]=beds("ding"); // 587, then 494 Hz, a second later
  assert.ok(Math.abs(494*high.playbackRate.value-587)<1&&low.playbackRate.value===1&&Math.abs(low.started[0]-high.started[0]-1.03)<1e-9);
  audio.dispose();
});
test("the chime of the countdown rises, is softer than those of the cabin, and is as loud outside as inside",async()=>{
  const [low,high]=CLICKS.ready(),[belts]=CLICKS.chime();assert.ok(high[2]>low[2]&&high[3]>low[3],"the call of the cabin falls");
  assert.ok(low[1]+high[1]<belts[1],"even both together");
  const {audio,beds}=setup();assert.equal(audio.announce(),false,"nothing before the first gesture");await audio.unlock();await settle();
  const levels=[];for(const place of ["inside","outside"]){
    audio.setPlace(place);const before=beds("ding").length;audio.ctx.currentTime+=5;assert.equal(audio.announce(),true);
    const [voice]=beds("ding").slice(before);assert.deepEqual(voice.outputs[0].outputs,[audio.bus("cockpit")]);levels.push(voice.outputs[0].gain.value);
  }
  assert.equal(levels[0],levels[1]);audio.setVolume("cockpit",0);assert.equal(audio.announce(),false,"the volume of the cockpit counts");audio.dispose();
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
  assert.equal(audio.failures.get("switch").message,"HTTP 404");assert.ok(audio.failures.size>5,"each one is known, not only the last");
  assert.equal(audio.play("button"),true);assert.equal(audio.play("relay"),false);
  assert.equal(voices("avionics.mp3").length,0);audio.dispose();
  const bare=createAudio({env:{}});
  assert.equal(await bare.unlock(),false);bare.sync(s);assert.equal(bare.play("button"),false);bare.dispose();
});
test("recordings that failed are fetched again on request, and a loop that is wanted then starts by itself",async()=>{
  let broken=true;const {audio,fetched,voices,errors}=setup({failing:name=>broken&&["avionics.mp3","apu.mp3","relay.wav"].includes(name)});
  const s=initialState();operate(s,"ExtPwrBtn");giveApu(s,startedApu(67));audio.sync(s);await audio.unlock();await settle();
  const names=Object.keys(SAMPLES).filter(n=>["avionics.mp3","apu.mp3","relay.wav"].includes(SAMPLES[n].file)).sort();
  assert.deepEqual([...audio.failures.keys()].sort(),names);assert.equal(voices("avionics.mp3").length+voices("apu.mp3").length,0);
  await audio.retry();assert.deepEqual([...audio.failures.keys()].sort(),names,"still missing, still told");
  const before=fetched.length;broken=false;await audio.retry();await settle();
  assert.equal(audio.failures.size,0);assert.deepEqual(errors.at(-1),{});assert.equal(fetched.length-before,names.length,"nothing else is fetched again");
  assert.equal(audio.ready,true);assert.equal(voices("avionics.mp3").length,1);assert.equal(voices("apu.mp3").length,1);audio.dispose();
});
test("a recording that the browser kept damaged is fetched past its cache, once",async()=>{
  const {audio,fetched}=setup({damaged:(name,cache)=>name==="button.wav"&&cache!=="reload"||name==="relay.wav"});
  await audio.unlock();await settle();
  assert.deepEqual([...audio.failures].map(([n,e])=>[n,e.message]),[["relay","聲音檔內容損壞（relay.wav）"]]);
  assert.equal(audio.play("button"),true);for(const name of ["button.wav","relay.wav"])assert.equal(fetched.filter(n=>n===name).length,2);
  audio.dispose();
});
test("loop API rejects unknown names",()=>{
  const {audio}=setup();
  assert.equal(audio.setLoop("engine",true),false);assert.equal(audio.setLoop("button",true),false);
  assert.equal(audio.setLoop("rain",true,{gain:.5,fade:1}),true);
  assert.equal(audio.setLoop("apu",true),false,"the APU follows the state only");audio.dispose();
});
test("inside and outside: the same machines, another sound",async()=>{
  const {audio,voices,beds,contexts}=setup();
  const s=initialState();operate(s,"ExtPwrBtn");Object.assign(s.engines[0],{phase:"idle",n1:20.1,n2:70.2});
  audio.sync(s);await audio.unlock();await settle();
  assert.equal(beds("rumble").length,1);assert.equal(voices("engine-outside.mp3").length,0);assert.equal(voices("avionics.mp3").length,1);
  audio.setPlace("outside");await settle();
  assert.equal(beds("rumble").length,0);assert.equal(voices("engine-outside.mp3").length,1);assert.equal(voices("avionics.mp3").length,0);
  audio.setPlace("outside");assert.equal(voices("engine-outside.mp3").length,1,"asking again changes nothing");
  audio.setPlace("inside");await settle();assert.equal(beds("rumble").length,1);
  // The engine runs down: the same voice falls in pitch, it is not started again.
  const [voice]=beds("rumble"),ctx=contexts[0];
  Object.assign(s.engines[0],{phase:"stopping",n2:40});ctx.currentTime+=.25;audio.sync(s);
  assert.equal(beds("rumble")[0],voice);const [kind,rate]=voice.playbackRate.events.at(-1);assert.equal(kind,"ramp");assert.ok(rate<.75&&rate>.6);
  Object.assign(s.engines[0],{phase:"off",n1:0,n2:0});audio.sync(s);assert.equal(beds("rumble").length,0);
  audio.dispose();
});
test("the background steps back for speech and returns; presses go past it",async()=>{
  const {audio,contexts,voices,beds}=setup(),s=initialState();operate(s,"ExtPwrBtn");audio.sync(s);await audio.unlock();await settle();
  const ctx=contexts[0],scene=voices("avionics.mp3")[0].outputs[0].outputs[0],[loop]=scene.outputs,cockpit=audio.bus("cockpit");
  assert.equal(loop.kind,"gain");
  let node=loop;for(const [kind,hz,,db] of TONE){[node]=node.outputs;assert.deepEqual([node.kind,node.type,node.frequency.value,node.gain.value],["filter",kind,hz,db]);}
  assert.deepEqual(node.outputs,[cockpit],"the tone is only that of the background");assert.deepEqual(loop.gain.events,[],"untouched while nobody speaks");
  audio.press("SeatBeltSwtch");assert.deepEqual(voices("switch.wav").at(-1).outputs[0].outputs,[cockpit]);
  assert.equal(audio.play("chime"),true);assert.deepEqual(beds("ding").at(-1).outputs[0].outputs,[cockpit],"a chime is not lowered");
  ctx.currentTime=10;audio.speech(3);
  const lowest=Math.min(...loop.gain.events.map(e=>e[1])),[kind,level,end]=loop.gain.events.at(-1);
  assert.equal(lowest,.5);assert.equal(kind,"ramp");assert.equal(level,1);assert.ok(end>13&&end<16);
  assert.deepEqual(cockpit.gain.events.filter(e=>e[2]>=10),[],"the volume of the user is not touched");
  ctx.currentTime=11;audio.speech(0);assert.ok(loop.gain.events.at(-1)[2]<end,"after a stop it returns sooner");
  ctx.currentTime=20;audio.setVolume("chatter",0);const count=loop.gain.events.length;audio.speech(3,"chatter");
  assert.equal(loop.gain.events.length,count,"a voice that is turned off lowers nothing");
  audio.dispose();assert.doesNotThrow(()=>audio.speech(1));
});
test("everything passes the limiter, whose own gain is taken away again",async()=>{
  const {audio}=setup();await audio.unlock();
  const [press]=audio.bus("master").outputs,[level]=press.outputs,[shape]=level.outputs;
  assert.deepEqual([press.kind,level.kind,shape.kind,shape.outputs[0].kind],["compressor","gain","shaper","destination"]);
  assert.equal(press.knee.value,0);assert.ok(Math.abs(level.gain.value*CEILING.range*makeUp()-1)<1e-9);
  assert.ok(Math.max(...shape.curve)<=CEILING.to&&shape.curve[2048]===0);audio.dispose();
});
test("the way of a machine follows the listener, and an open door lets the outside in",async()=>{
  const {beds,audio,voices,contexts}=setup(),s=initialState();audio.sync(s);await audio.unlock();await settle();
  const [gpu]=nodes.filter(n=>n.live&&n.started&&!n.stopped&&Math.abs(n.loopEnd-BEDS.gpu.seconds)<1e-6),way=gpu.outputs[0].outputs[0];
  assert.equal(way.kind,"filter");assert.equal(way.frequency.value,900);
  contexts[0].currentTime=5;s.doors.L1=.5;audio.sync(s);const half=way.frequency.events.at(-1);assert.equal(half[0],"target");assert.ok(half[1]>1500&&half[1]<2500);
  const count=way.frequency.events.length;audio.sync(s);assert.equal(way.frequency.events.length,count,"nothing moves, nothing is scheduled");
  // An engine that turns while a door is open: its outside sound comes in, through the same way.
  Object.assign(s.engines[0],{phase:"idle",n1:20.1,n2:70.2});audio.sync(s);await settle();assert.equal(voices("engine-outside.mp3").length,1);
  s.doors.L1=0;audio.sync(s);assert.equal(voices("engine-outside.mp3").length,0);assert.equal(beds("rumble").length,1);
  audio.setPlace("outside",[-19,-1.6,0,8,-.6,0]);assert.ok(gpu.stopped>5.5&&gpu.stopped<5.7,"the old place fades with everything as it was");
  const [again]=nodes.filter(n=>n.live&&n.started&&n.stopped===undefined&&Math.abs(n.loopEnd-BEDS.gpu.seconds)<1e-6),there=again.outputs[0].outputs[0];assert.notEqual(there,way);
  const front=there.outputs[0].gain.value;assert.ok(there.frequency.value>15000);
  audio.setEar([48,-1,11,27,1.9,0]);assert.ok(there.outputs[0].gain.events.at(-1)[1]<front/2,"the unit at the nose is far from the tail");
  audio.dispose();
});
test("another view outside is heard at once, a camera that is dragged is followed gently",async()=>{
  const {audio,contexts}=setup(),s=initialState();audio.sync(s);audio.setPlace("outside",[-19,-1.6,0,8,-.6,0]);await audio.unlock();await settle();
  const unit=()=>nodes.filter(n=>n.live&&n.started&&n.stopped===undefined&&Math.abs(n.loopEnd-BEDS.gpu.seconds)<1e-6),[gpu]=unit(),level=gpu.outputs[0].outputs[0].outputs[0],targets=[];
  level.gain.setTargetAtTime=(value,t,constant)=>targets.push(constant);contexts[0].currentTime=9;
  audio.setEar([-20,-1.6,0,8,-.6,0]);assert.equal(targets.length,1);assert.ok(targets[0]>.19);
  audio.setEar([48,-1,11,27,1.9,0],true);assert.ok(gpu.stopped>9.1&&gpu.stopped<9.25,"the old view goes at once");
  const [there,...more]=unit(),count=nodes.length;assert.ok(there!==gpu&&!more.length);assert.ok(there.outputs[0].outputs[0].outputs[0].gain.value<level.gain.value,"and the new one is there with its own levels");
  audio.setEar([48,-1,11,27,1.9,0]);audio.setEar([48,-1,11,27,1.9,0],true);assert.equal(nodes.length,count,"nothing moves, nothing is scheduled");audio.dispose();
});
test("outside, what the flight deck does by itself is heard through an open door only; a press stays a small sign",async()=>{
  const {audio,voices}=setup(),s=initialState();audio.sync(s);await audio.unlock();await settle();
  audio.setPlace("outside",[-14,-1.2,13,6,-1.2,0]);audio.press("SeatBeltSwtch");
  const [click]=voices("switch.wav"),inside=.4;assert.ok(click.outputs[0].gain.value<inside*.4);assert.deepEqual(click.outputs[0].outputs,[audio.bus("cockpit")]);
  operate(s,"ExtPwrBtn");audio.sync(s);assert.equal(voices("relay.wav").length,0,"all doors are shut");
  s.doors.R1=1;audio.sync(s);operate(s,"ExtPwrBtn");audio.sync(s);
  const [relay]=voices("relay.wav"),door=relay.outputs[0].outputs[0];assert.equal(door.kind,"filter");assert.ok(door.frequency.value<4000,"muffled");
  audio.dispose();
});
test("machines run up and down in pitch, and the power transfer unit begins with its start",async()=>{
  const {audio,contexts}=setup(),s=initialState();audio.sync(s);await audio.unlock();await settle();
  const find=(from,to)=>nodes.filter(n=>n.live&&n.started&&n.stopped===undefined&&n.loopEnd>from&&n.loopEnd<to);
  audio.setLoop("yellowPump",true);await settle();const [pump]=find(16.8,17.2);assert.ok(pump);
  assert.ok(pump.playbackRate.events[0][1]<.5);assert.equal(pump.playbackRate.events.at(-1)[1],1);
  audio.setLoop("yellowPump",false);assert.ok(pump.playbackRate.events.at(-1)[1]<.5&&pump.stopped>0);
  audio.setLoop("ptu",true);await settle();const [ptu]=find(11.5,12.5).filter(n=>n.buffer.sampleRate===22050);assert.ok(ptu);assert.deepEqual(ptu.started,[0,0]);assert.ok(ptu.loopStart>.9&&ptu.loopEnd-ptu.loopStart>10.9);
  assert.equal(contexts.length,1);audio.dispose();
});
test("a click file that stalls does not keep the machines silent",async()=>{
  let give;const stalled=new Promise(r=>give=r),{env,contexts,voices}=setup(),names=[];
  const audio=createAudio({env,fetchBytes:async url=>{const name=url.split("/").pop();names.push(name);if(name==="knob.wav")await stalled;return {buffer:name};}});
  const s=initialState();operate(s,"ExtPwrBtn");audio.sync(s);await audio.unlock();await settle();
  assert.equal(contexts.length,1);assert.equal(voices("avionics.mp3").length,0,"at first the clicks have the time to themselves");
  await new Promise(r=>setTimeout(r,1000));await settle();
  assert.equal(voices("avionics.mp3").length,1);assert.equal(audio.ready,false);assert.ok(names.includes("engine-outside.mp3"),"the rest is fetched ahead too");
  assert.equal(audio.play("button"),true);assert.equal(audio.play("knob"),false);
  give();await settle();assert.equal(audio.ready,true);assert.equal(audio.play("knob"),true);audio.dispose();
});
test("loops are prepared one after another, after the clicks, and their cost is known",async()=>{
  const {audio,fetched}=setup(),s=initialState();operate(s,"ExtPwrBtn");audio.sync(s);await audio.unlock();await settle();
  const names=[...audio.costs.keys()],clicks=Object.keys(SAMPLES).filter(oneShot);
  assert.ok(clicks.every(n=>names.includes(n)&&names.indexOf(n)<names.indexOf("avionics")));
  assert.ok(names.indexOf("engineOutside")>names.indexOf("engineInside"),"what is heard only outside comes last");
  assert.ok(names.indexOf("pump")<names.indexOf("engineOutside")&&names.includes("ptu")&&names.includes("flapMotor"),"a machine that starts must not wait for its recording");
  assert.deepEqual(audio.pending,[]);
  const {bytes}=audio.costs.get("avionics");assert.ok(Math.abs(bytes-19*22050*4)<22050*4*.05,"kept at the rate of the file");audio.dispose();
});
