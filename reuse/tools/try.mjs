// SPDX-License-Identifier: GPL-2.0-only
// node tools/try.mjs case[,case] portrait|landscape : drives the page in a software-rendered Chrome with touch. Says nothing about speed on a phone.
import {createRequire} from 'node:module';import path from 'node:path';import {fileURLToPath} from 'node:url';
const {chromium}=createRequire('/opt/node-tools/node_modules/x.js')('playwright'),H=path.dirname(path.dirname(fileURLToPath(import.meta.url))),PAGE='file://'+path.join(H,'reuse-test.html'),[,,names,shape='landscape',dsf='1']=process.argv;
const T0=Date.now(),say=(...x)=>console.log(((Date.now()-T0)/1000).toFixed(0)+'s',...x.map(v=>typeof v==='string'?v:JSON.stringify(v))),b=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']});
const viewport=shape==='portrait'?{width:411,height:799}:{width:799,height:411},cases=(await import('./cases.mjs')).default;
for(const name of names.split(',')){const bad=[];let c;
  try{
    c=await b.newContext({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:Number(dsf),permissions:['clipboard-read','clipboard-write']});const p=await c.newPage();p.setDefaultTimeout(150000);
    p.on('console',m=>{const t=m.text();if(m.type()==='error'||/GL_INVALID|WebGL: |feedback|THREE\./i.test(t)&&!/GPU stall/.test(t))bad.push(t.slice(0,600));});p.on('pageerror',e=>bad.push('page: '+e.message+(e.stack||'').slice(0,300)));p.on('request',r=>{if(!/^(blob|data):/.test(r.url())&&!r.url().startsWith(PAGE))bad.push('outside request '+r.url());});
    const shot=n=>p.screenshot({path:`${H}/shots/${shape}-${n}.png`});
    const small=()=>p.evaluate(()=>{const out=[];for(const e of document.querySelectorAll('button,summary')){const r=e.getBoundingClientRect();if(!r.width||e.closest('[hidden]'))continue;if(r.height<44||r.width<44)out.push([e.id||e.textContent,r.width|0,r.height|0].join(' '));if(r.right>innerWidth+1||r.left<-1)out.push('sticks out: '+(e.id||e.textContent));}return out;});
    say('==',name,shape,dsf);await cases[name]({p,c,say,shot,small,bad,PAGE});
  }catch(e){bad.push('try: '+e.message.slice(0,600));}
  await c?.close();say(name,bad.length?'PROBLEMS\n'+[...new Set(bad)].slice(0,12).join('\n'):'OK');}
await b.close();process.exit(0);
