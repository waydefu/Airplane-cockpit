// SPDX-License-Identifier: GPL-2.0-only
// The page measuring by itself, nothing made up but the clock of the display: a picture is shown when the refresh comes after its work is done.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {fake} from './fake-gl.mjs';
const html=fs.readFileSync(new URL('../src/index.html',import.meta.url),'utf8'),F=fake(),els={},events={},store={};
class El{constructor(id){this.id=id;this.hidden=false;this.textContent='';this.value='';this.children=[];this.style={};this.dataset={};this.attr={};this.firstChild={style:{}};}setAttribute(k,v){this.attr[k]=v;}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}addEventListener(k,f){(this.on||={})[k]=f;}focus(){}blur(){}select(){}setPointerCapture(){}getContext(){return F.gl;}}
for(const m of html.matchAll(/id="(\w+)"/g))els[m[1]]=new El(m[1]);
Object.assign(els.view,{width:320,height:144});els.weather.value='2';els.hours.value='12';
const set=(k,value)=>Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
set('document',{getElementById:i=>els[i]||assert.fail('no element '+i),createElement:()=>new El(),addEventListener:(k,f)=>{events[k]=f;},removeEventListener(){},documentElement:{},hidden:false,execCommand:()=>true});
set('window',globalThis);set('addEventListener',(k,f)=>{events[k]=f;});set('removeEventListener',k=>{delete events[k];});set('innerWidth',844);set('innerHeight',390);set('devicePixelRatio',3);set('matchMedia',()=>({matches:false}));set('location',{search:'?quick=.3&shrink=.05',reload(){}});set('localStorage',{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}});
let turn=0,before=0;const refresh=1000/60;globalThis.PER_DRAW=.08; // ms of work a draw call is said to take
let waiting=new Map(),next=0,armed=false; // as a real display: everybody waiting is called once, with the same time
const tick=()=>{armed=false;const work=(F.draws-before)*PER_DRAW;before=F.draws;turn+=Math.max(1,Math.ceil(work/refresh-1e-6))*refresh;const now=waiting;waiting=new Map();for(const f of now.values())f(turn);};
set('requestAnimationFrame',f=>{waiting.set(++next,f);if(!armed){armed=true;setTimeout(tick,0);}return next;});
set('cancelAnimationFrame',id=>waiting.delete(id));
await import('../src/app.mjs');const O=globalThis.outside;
test('a strong phone holds everything, measured from the refreshes themselves',{timeout:100000},async()=>{
  PER_DRAW=.0005;const r=await O.test();assert.equal(r.stopped,'');assert.ok(Math.abs(r.refresh-refresh)<.01);assert.ok(r.rows.filter(x=>x.one).every(x=>x.one.kind==='holds'),JSON.stringify(r.rows.map(x=>x.one)));assert.match(els.headline.textContent,/達到目標/);assert.ok(r.high?.one);assert.ok(r.soak.n>250);assert.equal(r.left,0);
});
test('a phone that is too slow for the old and the new: ends, says so',{timeout:100000},async()=>{PER_DRAW=6;const r=await O.test();if(process.env.SHOW)console.log(els.text.value);assert.equal(r.stopped,'');assert.ok(r.rows.filter(x=>x.one).every(x=>x.one.kind!=='holds'));assert.match(els.lines.children.map(l=>l.textContent).join(),/守不住/);});
