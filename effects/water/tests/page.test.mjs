// SPDX-License-Identifier: GPL-2.0-only
// The page's own script from the start button to the result, with a stand-in for the browser. The real page is tried by tools/try.mjs.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {fake} from './fake-gl.mjs';
const html=fs.readFileSync(new URL('../src/index.html',import.meta.url),'utf8'),F=fake(),els={},events={},store={};
class El{constructor(id){this.id=id;this.hidden=false;this.textContent='';this.value='';this.children=[];this.style={};this.dataset={};this.attr={};this.firstChild={style:{}};}setAttribute(k,v){this.attr[k]=v;}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}addEventListener(k,f){(this.on||={})[k]=f;}focus(){}blur(){}select(){}setPointerCapture(){}getContext(){return F.gl;}}
for(const m of html.matchAll(/id="(\w+)"/g))els[m[1]]=new El(m[1]);
Object.assign(els.view,{width:320,height:144});els.weather.value='2';els.hours.value='12';
const set=(k,value)=>Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
set('document',{getElementById:i=>els[i]||assert.fail('no element '+i),createElement:()=>new El(),addEventListener:(k,f)=>{events[k]=f;},removeEventListener(){},documentElement:{},hidden:false,execCommand:()=>true});
set('window',globalThis);set('addEventListener',(k,f)=>{events[k]=f;});set('removeEventListener',k=>{delete events[k];});set('innerWidth',844);set('innerHeight',390);set('devicePixelRatio',3);set('matchMedia',()=>({matches:false}));set('location',{search:'?quick=.004&shrink=.05',reload(){}});set('localStorage',{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;},removeItem:k=>{delete store[k];}});
let turn=0;set('requestAnimationFrame',f=>setTimeout(()=>f(turn+=1000/120),0));set('cancelAnimationFrame',clearTimeout);
const seen=[],MS=({ids,level,size,tune})=>(3.5+(ids.length?(level==='high'?24:12.1)-(tune.clouds<1)*2-(tune.out>0)*3-tune.cull*2-(tune.tiny?3:0):0))*(size==='fine'?1.36:1);
const hook={refresh:1000/120,ms:o=>MS(o),gaps:o=>{seen.push([o.ids.join('+')||'-',o.level,o.size,o.scene,o.tune.out?'new':'old',o.times].join(' '));const w=MS(o)*o.times,r=1000/120;return Array(130).fill(Math.max(1000/60,Math.ceil(w/r)*r));}};
await import('../src/app.mjs');const O=globalThis.outside;
test('looking: loads, shows parts, changes scenes, amount and clouds without an error',{timeout:60000},async()=>{
  await O.look();assert.equal(O.mode,'look');assert.equal(O.ready,'middlesky');assert.equal(O.frame.samples.length,3);assert.equal(els.sceneTitle.textContent,'傍晚的停機位');
  assert.deepEqual(els.way.children.map(b=>b.textContent),['原本','左右對照','新版']);for(const [i,[out,split,line]] of [[0,null,true],[.75,.5,false],[.75,null,true]].entries()){els.way.children[i].onclick();O.frame.render(1/60);O.frame.render(1/60);assert.equal(O.frame.tune.out,out);assert.equal(O.frame.split,split);assert.equal(els.cut.hidden,line);}
  for(const b of els.only.children){b.onclick();O.frame.render(1/60);}for(let i=0;i<8;i++){els.next.onclick();O.frame.render(1/60);}
  els.hours.oninput({target:{value:'19.5'}});assert.equal(els.hoursText.textContent,'19:30');for(let i=0;i<5;i++){els.weather.value=i;els.weather.oninput({target:els.weather});}assert.equal(els.weatherText.textContent,'雷雨');assert.equal(O.frame.world.weatherRate,20);
  els.clouds.children[1].onclick();els.amount.children[0].onclick();for(let i=0;i<200&&O.ready!=='lowsky-cheap';i++)await new Promise(r=>setTimeout(r,50));assert.equal(O.ready,'lowsky-cheap');assert.deepEqual(O.frame.samples.map(i=>i.kind.id),['city','sky-cheap','weather']);assert.deepEqual(O.problems,[]);
  const h=O.frame.head,y=h.yaw;els.view.onpointerdown({pointerId:1,clientX:100,clientY:100,timeStamp:0});els.view.onpointermove({pointerId:1,clientX:150,clientY:90});els.view.onpointerup({pointerId:1,type:'pointerup',timeStamp:900});assert.ok(h.yaw>y);
});
test('the automatic test: every step, everything freed, result shown, record removed',{timeout:120000},async()=>{
  globalThis.paceHook=hook;const r=await O.test();assert.equal(O.mode,'result');assert.equal(r.stopped,'');assert.equal(r.left,0);assert.match(els.headline.textContent,/原本 15.6 毫秒，新版 8.6 毫秒.*都達到目標/);assert.match(els.text.value,/雨夜 1,000 呎：原 15.6×1｜新 8.6×1/);assert.ok(!/undefined|NaN|繪圖錯誤|沒釋放/.test(els.text.value),els.text.value);
  assert.equal(O.frame.bytes().samples.length,0);assert.equal(O.frame.bytes().cockpit.texture,0);assert.equal(els.tables.children.length,4);assert.equal(store['a320-outside-test'],undefined);assert.equal(r.pairs.length,24);
  for(const s of ['- low normal mid old 1','city+sky+weather middle normal mid old 1','city+sky+weather middle normal mid new 2','city+sky+weather middle fine mid new 1'])assert.ok(seen.includes(s),s+' missing in '+seen.join(', '));if(process.env.SHOW)console.log(els.text.value+'\n'+els.lines.children.map(l=>l.textContent).join('\n'));
});
test('leaving the page in the middle ends the test and says so; so does losing the context',{timeout:120000},async()=>{
  const at=async(match,act)=>{const p=O.test();for(let i=0;i<4000&&!match.test(els.now.textContent);i++)await new Promise(r=>setTimeout(r,3));assert.match(store['a320-outside-test'],/停在/);act();return p;};
  let r=await at(/一項一項比/,()=>{document.hidden=true;events.visibilitychange();document.hidden=false;});assert.equal(r.stopped,'hidden');assert.match(els.lines.children[0].textContent,/離開了這一頁/);
  r=await at(/一項一項比/,()=>{els.stop.onclick();});assert.equal(r.stopped,'user');
  r=await at(/一項一項比/,()=>{els.view.on.webglcontextlost({preventDefault(){}});});assert.equal(r.stopped,'lost');assert.match(els.lines.children[0].textContent,/收走/);assert.equal(els.again.disabled,true);
});
test('the phone turned over during the test: it goes on and says so',{timeout:120000},async()=>{
  const p=O.test();for(let i=0;i<4000&&!/一項一項比/.test(els.now.textContent);i++)await new Promise(r=>setTimeout(r,3));set('innerWidth',390);set('innerHeight',844);events.resize();events.resize();const r=await p;assert.equal(r.stopped,'');assert.equal(r.turned,1);assert.ok(els.lines.children.some(l=>/轉了 1 次方向/.test(l.textContent)));set('innerWidth',844);set('innerHeight',390);
});
test('memory runs out while drawing: it does not count as good',{timeout:120000},async()=>{
  const real=F.gl.getError;let on=false,n=0;F.gl.getError=()=>on&&n++%2===0?'OUT_OF_MEMORY':0;const w=setInterval(()=>{on=/新版，守得住嗎/.test(els.now.textContent);},1),r=await O.test();clearInterval(w);F.gl.getError=real;
  assert.notEqual(els.headline.className,'');assert.match(els.headline.textContent+els.text.value,/缺|沒有畫完整/);assert.ok(r);
});

test('a part that fails while drawing is thrown out by the frame: what is left is faster, and must not count',{timeout:120000},async()=>{
  let on=false;const w=setInterval(()=>{const i=O.frame.samples.find(x=>x.kind.id==='city');if(!on&&i&&/一項一項比/.test(els.now.textContent)){on=true;i.made.draw=()=>{throw Error('made up');};}},1),r=await O.test();clearInterval(w);
  assert.ok(on);assert.notEqual(els.headline.className,'');assert.match(els.text.value,/缺/);assert.ok(r.rows.some(x=>/城市出錯/.test(x.broken||'')||/城市出錯/.test(x.one?.why||'')),JSON.stringify(r.rows.map(x=>x.broken)));
});
