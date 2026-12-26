// SPDX-License-Identifier: GPL-2.0-only
// The fan of a large bypass engine, not a propeller. A user heard one: the bed swelled once with every turn of the fan, and its multiples
// were stronger than the tone itself. Two cabin recordings that fit the LEAP-1A have neither (REFERENCES, section 5).
import test from "node:test";
import assert from "node:assert/strict";
import {BEDS,FAN_IDLE_HZ,LEAP,WHINE_HZ,renderBed} from "../src/audio-beds.mjs";
import {ITEMS} from "../src/audio-items.mjs";

/** Renders nothing: it writes down which oscillator leads where. */
function drawing(){
  const oscillators=[],into=(from,to)=>{(from.to||=[]).push(to);return to;};
  const param=(kind,value=0)=>({kind,value}),node=(kind,more={})=>{const n={kind,connect:to=>into(n,to),start(){},...more};return n;};
  class Offline{
    constructor(channels,length,rate){Object.assign(this,{destination:node("end"),rate});}
    createBuffer(channels,length,rate){const data=Array.from({length:channels},()=>new Float32Array(length));return {sampleRate:rate,getChannelData:c=>data[c]};}
    createBufferSource(){return node("noise",{playbackRate:param("rate",1)});}
    createBiquadFilter(){return node("filter",{frequency:param("cutoff"),Q:param("q"),gain:param("boost")});}
    createGain(){return node("gain",{gain:param("level",1)});}
    createOscillator(){const o=node("tone",{frequency:param("pitch")});oscillators.push(o);return o;}
    async startRendering(){return this.createBuffer(1,1<<18,this.rate);}
  }
  return {Offline,oscillators};
}
const TURN=LEAP.n1Hz*LEAP.idleN1/100;

test("the sound of the fan does not swell with its turns",async()=>{
  const {Offline,oscillators}=drawing();await renderBed("fan",Offline);
  const swells=oscillators.flatMap(o=>o.to.flatMap(g=>(g.to||[]).filter(to=>to.kind==="level").map(()=>({hz:o.frequency.value,depth:g.gain.value}))));
  assert.ok(swells.length>3,"it drifts a little");
  for(const {hz} of swells)assert.ok(hz<TURN/4,"swells "+hz.toFixed(1)+" times a second; the fan turns "+TURN.toFixed(1)+" times");
  assert.ok(BEDS.fan.sway<=.12&&BEDS.fan.wander<=.006,"and only a little");
});
test("one tone, the passing of the blades; each multiple of it is much weaker than the one before",async()=>{
  const {Offline,oscillators}=drawing();await renderBed("fan",Offline);
  const tones=oscillators.filter(o=>o.to.some(g=>g.to?.some(to=>to.kind==="gain"))).map(o=>({hz:o.frequency.value,level:o.to.find(g=>g.to.some(to=>to.kind==="gain")).gain.value}));
  assert.ok(Math.abs(tones[0].hz-FAN_IDLE_HZ)<.2);assert.equal(tones.length,BEDS.fan.partials.length);
  for(let i=1;i<tones.length;i++){assert.ok(tones[i].hz>tones[i-1].hz);assert.ok(tones[i].level<=tones[i-1].level/4,"multiple "+(i+1)+": "+tones[i].level);}
  for(const {hz,level} of tones)if(hz>2.5*FAN_IDLE_HZ)assert.ok(level<=tones[0].level/25,"next to nothing from the third on");
  assert.ok(BEDS.fan.air.reduce((sum,[,level])=>sum+level,0)>5*tones[0].level,"most of it is a smooth stream of air");
});
test("no clear tones side by side in the deep: that is a propeller, and it was one until the user sent four references",()=>{
  for(const name of ["body","deep","wash","roar"])assert.ok(!BEDS[name].partials&&BEDS[name].lows,name+" is noise");
});
test("under power the fan whistles: the passing of the blades and its multiples, the second the strongest",()=>{
  const levels=BEDS.whine.partials.map(([,level])=>level);assert.deepEqual(BEDS.whine.partials.map(([multiple])=>multiple),[1,2,3,4]);
  assert.equal(Math.max(...levels),levels[1]);assert.ok(levels[1]>=2*levels[0]&&WHINE_HZ>900&&WHINE_HZ<1050);
  for(const place of ["","Outside"])assert.ok(ITEMS.moving.now.loops["engine1Whine"+place].gain>=2*ITEMS.moving.now.loops.engine1Buzz.gain,"it leads, not the saw");
});
test("the buzz-saw stays far behind: neither the recordings nor the references have it at take-off power",()=>{
  for(const [name,{gain,place}] of Object.entries(ITEMS.moving.now.loops))if(/Buzz/.test(name))assert.ok(gain*Math.max(...place)<=.05,name+": "+gain);
});
