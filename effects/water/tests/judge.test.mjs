// SPDX-License-Identifier: GPL-2.0-only
import test from 'node:test';import assert from 'node:assert/strict';
import {judge,limiter,slowLimit,runTest,heat,words,report,rowOf,pairOf,orderOf,LOADS,worst,apart} from '../src/judge.mjs';
import {OLD,NEW,CHANGES,FURTHER} from '../src/lib/tune.mjs';
const R60=1000/60,fill=(n,f)=>Array.from({length:n},(_,i)=>typeof f==='function'?f(i):f);
/** Times at which a display of `refresh` ms shows pictures that each need `work` ms, drawn on the refreshes the limiter accepts. */
function shown(work,refresh,n=120){const accept=limiter(),out=[];let t=0,busy=0,before=null;for(let i=0;out.length<n&&i<1e5;i++){t+=refresh;if(t<busy-1e-6)continue;if(!accept(t))continue;busy=t+work;if(before!==null)out.push(t-before);before=t;}return out;}
test('steady 60',()=>{const j=judge([fill(90,R60)]);assert.equal(j.kind,'holds');assert.equal(j.fps,60);assert.equal(j.slow,60);});
test('60 with the usual jitter of a phone',()=>{const j=judge([fill(120,i=>R60+(i%2?.9:-.9))]);assert.equal(j.kind,'holds');});
test('one hiccup is set aside but reported',()=>{const j=judge([fill(90,i=>i===40?180:R60)]);assert.equal(j.kind,'holds');assert.equal(j.longest,180);});
test('stuttering: enough on average, uneven',()=>{const j=judge([fill(180,i=>i%60===5?R60*2:R60)]);assert.equal(j.kind,'stutters');assert.ok(j.fps>=58&&j.slow<50);});
test('dropping: every fifth, every second, 30, slow',()=>{for(const a of [fill(90,i=>i%5?R60:R60*2),fill(90,i=>i%2?R60:R60*2),fill(45,R60*2),fill(12,140)])assert.equal(judge([a]).kind,'drops');});
test('too few pictures: no verdict',()=>assert.equal(judge([[16,17]]).kind,'none'));
test('120 Hz: every second refresh, 60 pictures; the limit is the same work as at 60 Hz',()=>{
  for(const refresh of [1000/60,1000/120]){assert.equal(judge([shown(6,refresh)],refresh).kind,'holds');assert.equal(judge([shown(16,refresh)],refresh).kind,'holds');assert.notEqual(judge([shown(17.5,refresh)],refresh).kind,'holds');}
  assert.ok(Math.abs(judge([shown(3,1000/120)],1000/120).fps-60)<.2);
  assert.equal(judge([shown(18,1000/120)],1000/120).fps,40);
});
test('90 and 144 Hz: some pictures stay a refresh longer, that is not a fault',()=>{
  for(const hz of [90,144]){const r=1000/hz,j=judge([shown(5,r,240)],r);assert.equal(j.kind,'holds',hz+' '+JSON.stringify(j));assert.notEqual(judge([shown(24,r)],r).kind,'holds');}
  assert.equal(slowLimit(1000/60),50);assert.equal(slowLimit(1000/120),50);assert.ok(Math.abs(slowLimit(1000/90)-42.75)<.01);
  assert.equal(slowLimit(16.9),50,'a display that is a little slow counts as 60');
});

const SIZES=[{id:'normal',title:'一般解析度',width:1828,height:822},{id:'fine',title:'精細解析度',width:2285,height:1027}],SCENES={dry:{id:'dry',title:'晴天'},more:[{id:'stand',title:'停機位的雨夜'},{id:'cloud',title:'雲裡'}]};
const PAIRS=[...['old','new'].map(from=>({id:'tiny-'+from,title:'幾乎不上色',from,set:{tiny:true},fixed:true,once:true})),...CHANGES.map(c=>({...c,from:'old'})),...FURTHER.map(c=>({...c,from:'new'}))];
const SAVE={clouds:1.8,layer:.6,out:3,cull:1.2,mirror:.9,veil:.05,glass:.8,pour:-.4}; // ms of the made-up phone
/** Needs base ms for the stand-in and `outside` ms for the old picture; every change takes its share off. jitter: ms, drift: share per 200 s. */
function phone({base=3.5,outside=12.1,refresh=R60,drift=0,jitter=0,stopAt=Infinity,reason='hidden',fail=[],scene={dry:-3},save=SAVE}={}){
  let t=0,ids=[],size=SIZES[0],tune={...OLD},where='main',q=1,level='low';const log=[],rnd=()=>(q=q*16807%2147483647)/2147483647;
  const work=()=>{if(!ids.length)return base*(size.id==='fine'?1.25:1)*(1+drift*t/200000);let w=outside*(level==='high'?2.4:1)+(scene[where]||0);if(tune.tiny)w=4.3;else for(const c of CHANGES)if(Object.entries(c.set).every(([k,v])=>k==='out'?tune.out>0:k==='samples'||tune[k]===v))w-=save[c.id];return (base+w)*(size.id==='fine'?1.36:1)*(1+drift*t/200000);};
  return {log,now:()=>t,refresh:async()=>{t+=1000;return refresh;},load:async(i,l)=>{const failed=i.filter(x=>fail.includes(x));ids=i;level=l;t+=i.length*2000;return {failed};},make:o=>{tune={...OLD,...o};},size:s=>{size=s;},scene:s=>{where=s;},memory:()=>60,free:async()=>{ids=[];return 0;},stop:()=>t>stopAt?reason:'',
    timed:async ms=>{const w=work()+(rnd()-.5)*2*jitter;t+=ms+8*w+40;log.push([where,size.id,{...tune},w]);return w;},play:async({times,warm,ms})=>{t+=warm+ms;const w=work()*times;return {gaps:shown(w,refresh,Math.max(6,Math.round(ms/Math.max(R60,w)))),cpu:2};}};
}
const run=async(o,p=phone(o))=>({p,r:await runTest(p,{sizes:SIZES,ways:{old:OLD,new:NEW},pairs:PAIRS,scenes:SCENES})}),show=r=>report(r,{gpu:'Test GPU',browser:'Chrome 1',screen:'411×799',sizes:SIZES,scenes:SCENES}),pair=(r,id,size='normal')=>r.pairs.find(p=>p.id===id&&p.size===size);
test('a phone like the baseline one: old and new, every change alone, and the words',async()=>{
  const {r}=await run({});assert.equal(r.stopped,'');assert.equal(rowOf(r,'old','main','normal').ms,15.6);assert.equal(rowOf(r,'new','main','normal').ms,7.7);for(const c of CHANGES){const x=pair(r,c.id);assert.ok(Math.abs(x.saves-SAVE[c.id])<=.11,c.id+' '+x.saves);assert.equal(x.clear,Math.abs(SAVE[c.id])>=.2,c.id);}
  assert.equal(rowOf(r,'old','main','normal').times,1);assert.equal(rowOf(r,'new','main','normal').times,2);assert.equal(r.fixed.length,4);const w=words(r,SIZES,SCENES);assert.ok(w.good,w.headline);assert.match(w.headline,/原本 15.6 毫秒，新版 7.7 毫秒.*都達到目標/);assert.ok(w.lines.some(l=>/反而變慢的：水痕/.test(l)));
  const t=show(r);assert.match(t,/雨夜 1,000 呎：原 15.6×1｜新 7.7×2/);assert.match(t,/雨幕算簡單≈0/);assert.match(t,/水痕隔張更新\+0.4/);assert.ok(!/undefined|null|NaN|holds/.test(t+w.headline+w.lines.join('')),t);assert.ok(t.split('\n').length<=23,t);assert.ok(r.seconds<=245,String(r.seconds));if(process.env.SHOW)console.log(t,'\n',w,r.seconds);
});
test('a phone that gets 25 % slower during the test and jitters: the gains stay right within their own size',async()=>{
  const {r}=await run({drift:.25,jitter:.25});for(const c of CHANGES){const x=pair(r,c.id);assert.ok(Math.abs(x.saves-SAVE[c.id])<.55,c.id+' '+JSON.stringify(x));}assert.ok(pair(r,'out').clear&&pair(r,'clouds').clear);assert.ok(heat(r)>=15);assert.ok(words(r,SIZES,SCENES).lines.some(l=>/發熱/.test(l)));
});
test('noise is not called a gain',()=>{assert.equal(pairOf([[10,10.4],[10,9.5],[10,10.3],[10,9.8]]).clear,false);assert.equal(pairOf([[10,9],[10,9.2],[10,8.9],[10,9.1]]).saves,1);assert.equal(pairOf([[10,9]]).clear,false);assert.equal(pairOf([]),null);});
test('mixed order: every pair comes once a round, not always at the same place, and each goes first as often as second',async()=>{
  for(let k=0;k<4;k++)assert.deepEqual(orderOf(13,k).sort((a,b)=>a-b),Array.from({length:13},(_,i)=>i));assert.notDeepEqual(orderOf(13,0),orderOf(13,2));
  const {p}=await run({}),m=p.log.filter(x=>x[0]==='main'&&x[1]==='normal'),i=m.map((x,i)=>[x,i]).filter(([x])=>x[2].clouds===.5&&!x[2].cull);assert.equal(i.length,6);
});
test('a weak phone is told so and still ends in time; a strong one tries the next amount',async()=>{
  const {r}=await run({base:8,outside:30});const w=words(r,SIZES,SCENES);assert.equal(w.good,false);assert.match(w.headline,/還沒達到目標/);assert.ok(r.seconds<290,String(r.seconds));assert.match(show(r),/慢/);
  const {r:f}=await run({base:1.5,outside:4,refresh:1000/120,save:{clouds:.5,layer:.2,out:1,cull:.4,mirror:.2,veil:.1,glass:.2,pour:.1}});assert.ok(f.high?.one,'the next amount');assert.equal(rowOf(f,'new','main','normal').times>=4,true);assert.match(show(f),/「高」新版/);assert.ok(f.seconds<290,String(f.seconds));
});
test('hidden page and lost context stop the test, keep what was measured and say where',async()=>{
  for(const reason of ['hidden','lost','user']){const {r}=await run({stopAt:60000,reason});assert.equal(r.stopped,reason);assert.ok(r.rows.length>1);const w=words(r,SIZES,SCENES);assert.ok(w.lines[0].includes('停在'),w.lines[0]);assert.match(show(r),/中斷/);}
  const {r}=await run({stopAt:1500});assert.equal(r.rows.length,0);assert.match(words(r,SIZES,SCENES).headline,/還不能下結論/);show(r);
});
test('battery saver, a part that cannot start, pictures not whole',async()=>{
  const {r}=await run({refresh:1000/30});assert.equal(r.stopped,'slow-display');assert.match(words(r,SIZES,SCENES).lines[0],/省電模式/);
  const {r:f}=await run({fail:['sky']});assert.match(words(f,SIZES,SCENES).headline,/沒有準備好：sky/);show(f);
  const p=phone({});let n=0;p.fault=()=>++n>4?'繪圖記憶體不夠':'';const {r:b}=await run({},p);assert.equal(words(b,SIZES,SCENES).good,false);assert.match(show(b),/缺/);
});
test('clocks rounded to whole ms: 120 Hz looks like 8 ms, 60 Hz like 16 or 17; the limits stay the same',()=>{for(const ms of [8,8.33,16,16.67,17])assert.equal(slowLimit(ms),50,String(ms));assert.equal(judge([fill(130,i=>i%3?17:16)],16.7).kind,'holds');});

test('the target is meant for the worst scene, not for the one that happened to be named so',async()=>{
  const {r}=await run({scene:{dry:-3,stand:3}}),w=words(r,SIZES,SCENES);assert.equal(worst(r,'normal',SCENES).id,'stand');assert.equal(w.good,false);assert.match(w.headline,/停機位的雨夜.*還沒達到目標/);
  const free={...SCENES,more:SCENES.more.map(c=>({...c,free:c.id==='stand'}))};assert.equal(worst(r,'normal',free).id==='stand',false,'a view without the flight deck does not count');
});
test('a new picture that does not look like the old one does not count as fast',async()=>{
  const p=phone({}),tune={};let now=null;const make=p.make;p.make=o=>{now=o;make(o);};p.glance=()=>new Float32Array(64).fill(now?.out?20:60);const {r}=await run({},p);assert.match(rowOf(r,'new','main','normal').broken,/差太多/);assert.equal(words(r,SIZES,SCENES).good,false);assert.match(show(r),/缺/);
  assert.equal(apart([1,2],[1,4]),1);assert.equal(apart(null,[1]),0);
});
test('a gain smaller than twice what the scatter leaves open is not called one',()=>{assert.equal(pairOf([[10,9.9],[10,9.1],[10,9.95],[10,8.7],[10,9.9],[10,10.1]]).clear,false);assert.equal(pairOf([[10,9.7],[10,9.68],[10,9.72],[10,9.7],[10,9.75],[10,9.69]]).clear,true);});
test('nothing could be timed: the reason is in the words',async()=>{const p=phone({});const real=p.timed;let k=0;p.timed=async ms=>++k>4?0:real(ms);let n=0;p.fault=()=>k>4?'城市出錯，沒有畫':'';const {r}=await run({},p);assert.match(words(r,SIZES,SCENES).headline,/城市出錯/);assert.match(show(r),/沒有量成/);});
