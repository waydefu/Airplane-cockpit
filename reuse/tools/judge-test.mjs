import {CASES} from '../src/pose.mjs';import * as J from '../src/judge.mjs';import {createKeeper} from '../src/keeper.mjs';
const S={base:[1828,822],sharp:[2796,1257]};
async function go(name,ms,o={}){let t=0,mem=0,runs=0,part=1;const seen=[];
 const bench={thin:f=>{part=f},now:()=>t,stop:()=>o.stop&&t>o.stop?o.why||'user':'',fault:()=>'',memory:()=>++mem,refresh:async()=>16.7,weigh:async()=>{t+=4000;return {work:17,outsideMs:6.1}},
  run:async(w,c,s)=>{const a=[];seen.push(w+':'+c.id);for(let k=0;k<c.frames*part;k++){const x=ms(w,c,k,s,runs)*(o.heat?1+t/200000:1)*(1+(Math.random()-.5)*.06);a.push(x);t+=x+.4;}runs++;t+=150;return a;},
  play:async()=>{t+=3900;return Array(200).fill(16.7)}};
 const r=await J.runTest(bench,{sizes:S,cases:CASES,weight:{title:'中'}});const w=J.words(r);console.log('=====',name,(t/1000).toFixed(0)+' s, runs',runs);console.log(w.kind,w.headline);if(o.full)console.log(w.lines.join('\n')+'\n---\n'+J.report(r,{gpu:'Adreno 740',browser:'Chrome 140',screen:'螢幕 799×411，每點 3.5'}));return r;}
const strips=(c,k)=>c.id==='slow'||c.id==='night'?(k%14<4?1:0):c.id==='swipe'?1.2:c.id==='live'?.1:0;
const cost=(deck,world,keep,s=1)=>(w,c,k,size)=>{const q=size[0]/1828;return w==='plain'?deck+world:w==='reuse'?keep+strips(c,k)*deck*.4+world*.95:keep*q*q+strips(c,k)*deck*.4*q*q+world*.55+.5;};
await go('good',cost(4,8,1.2),{full:true,heat:true});
await go('same',(w)=>12);
await go('bad',cost(1,3,3));
await go('weak phone',cost(16,40,5),{full:true});
await go('spiky',(w,c,k)=>w==='plain'?12:c.id==='slow'&&k%20===0?17:8,{full:true});
await go('stopped early',cost(4,8,1.2),{stop:9000,full:true});
await go('stopped late',cost(4,8,1.2),{stop:40000,why:'hidden',full:true});
