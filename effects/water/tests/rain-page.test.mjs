// SPDX-License-Identifier: GPL-2.0-only
// The BUILT page (rain-test.html) with a WebGL that only pretends: everything starts, every picture draws, nothing is reported as missing.
import test,{after} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {fake} from './fake-gl.mjs';
const html=fs.readFileSync(process.env.PAGE||new URL('../rain-test.html',import.meta.url),'utf8'),F=fake(),els={},events={},store={};
class El{constructor(id){this.id=id;this.hidden=false;this.textContent='';this.value='';this.children=[];this.style={};this.dataset={};this.attr={};this.firstChild={style:{}};}setAttribute(k,v){this.attr[k]=v;}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}addEventListener(){}focus(){}blur(){}select(){}setPointerCapture(){}getContext(){return F.gl;}}
for(const m of html.matchAll(/ id="?(\w+)"?/g))els[m[1]]=new El(m[1]);Object.assign(els.view,{width:320,height:144});
const set=(k,value)=>Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
set('document',{getElementById:i=>els[i]||assert.fail('no element '+i),createElement:()=>new El(),addEventListener:(k,f)=>{events[k]=f;},removeEventListener(){},documentElement:{},hidden:false,execCommand:()=>true});
set('window',globalThis);set('addEventListener',(k,f)=>{events[k]=f;});set('removeEventListener',()=>{});set('innerWidth',844);set('innerHeight',390);set('devicePixelRatio',3);set('matchMedia',()=>({matches:false}));set('location',{search:'?shrink=.05&quick=1',reload(){}});set('localStorage',{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}});
let over=false;after(()=>{over=true;}); // the page asks for pictures for ever
let turn=0,next=0,armed=false,waiting=new Map();globalThis.PER_DRAW=.0005;let before=0;
const tick=()=>{armed=false;if(over)return;const work=(F.draws-before)*PER_DRAW;before=F.draws;turn+=Math.max(1,Math.ceil(work/(1000/60)-1e-6))*1000/60;const now=waiting;waiting=new Map();for(const f of now.values())f(turn);};
set('requestAnimationFrame',f=>{waiting.set(++next,f);if(!armed){armed=true;setTimeout(tick,0);}return next;});set('cancelAnimationFrame',i=>waiting.delete(i));
const js=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');(0,eval)(js);const R=globalThis.rainTest;
test('the built page starts with nothing missing and draws every state of the rain',{timeout:60000},async()=>{
  R.hold=true;await R.look();assert.deepEqual(R.problems,[]);const f=R.frame;
  for(const water of [R.NEW_WATER,R.OLD_WATER])for(const [v,rain,knob] of [[0,.4,0],[0,1,2],[45,.4,1],[70,1,2],[140,.4,0],[140,1,2],[0,0,0]]){f.shared.wipers=[knob,knob];R.ride.v=v;f.world.set({rain,settle:true});f.set(water);for(let i=0;i<20;i++){R.advance(1/60);f.render(1/60);}}
  assert.deepEqual(R.problems,[]);
});
test('the short measurement: runs to its end, says what it found, and a phone that is slow ends too',{timeout:60000},async()=>{
  R.hold=true;PER_DRAW=.0005;await R.test();const t=els.text.value;if(process.env.SHOW)console.log(t);assert.match(t,/停機位的雨夜：原本 [\d.]+｜新版 [\d.]+/);assert.match(t,/雨刷快/);assert.match(t,/1,000 呎/);assert.doesNotMatch(t,/錯誤|問題|NaN|undefined/);assert.equal(els.result.hidden,false);assert.ok(R.speeds.fly>120&&R.speeds.stand<40,'measured at '+JSON.stringify(R.speeds));assert.match(els.headline.textContent,/每秒 60 幀/);
  PER_DRAW=2;await R.test();assert.match(els.headline.textContent,/不夠 60/);
});
export {R,els,F};
