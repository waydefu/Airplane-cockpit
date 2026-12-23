// SPDX-License-Identifier: GPL-2.0-only
// node tools/try.mjs <case> : drives the one-file page in a software-rendered Chrome with touch. Says nothing about speed on a phone.
import {createRequire} from 'node:module';import {spawn} from 'node:child_process';import path from 'node:path';import {fileURLToPath} from 'node:url';
const {chromium}=createRequire('/opt/node-tools/node_modules/x.js')('playwright'),H=path.dirname(path.dirname(fileURLToPath(import.meta.url))),PAGE='file://'+path.join(H,'../world-test-3.html'),[,,name,shape='portrait',extra='']=process.argv;
const lock=process.env.LOCKED?null:spawn('flock',['WORK/lanes/browser.lock','sh','-c','echo got; cat >/dev/null'],{stdio:['pipe','pipe','inherit']});if(lock)await new Promise(r=>lock.stdout.once('data',r));
const T0=Date.now(),bad=[],say=(...x)=>console.log(((Date.now()-T0)/1000).toFixed(0)+'s',...x),b=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']});
const viewport=shape==='portrait'?{width:390,height:844}:{width:844,height:390},shot=(p,n)=>p.screenshot({path:`${H}/shots/${shape}-${n}.png`});
try{
  const c=await b.newContext({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:Number(process.env.DSF)||1,permissions:['clipboard-read','clipboard-write']}),p=await c.newPage();p.setDefaultTimeout(100000);
  p.on('console',m=>{const t=m.text();if(m.type()==='error'||/GL_INVALID|WebGL: |feedback/i.test(t)&&!/GPU stall/.test(t))bad.push(t.slice(0,500));});p.on('pageerror',e=>bad.push('page: '+e.message+(e.stack||'').slice(0,300)));p.on('request',r=>{if(!/^(blob|data):/.test(r.url())&&!r.url().startsWith(PAGE))bad.push('outside request '+r.url());});
  const small=()=>p.evaluate(()=>{const out=[];for(const e of document.querySelectorAll('button,input[type=range],summary')){const r=e.getBoundingClientRect();if(!r.width||e.closest('[hidden]'))continue;if(r.height<44||r.width<44)out.push([e.id||e.textContent,r.width|0,r.height|0].join(' '));if(r.right>innerWidth+1||r.left<-1)out.push('sticks out: '+(e.id||e.textContent));}return out;});
  const still=()=>p.waitForFunction(()=>outside.ready&&document.querySelector('#wait').hidden,null,{timeout:100000});
  await p.goto(PAGE+(extra?'?'+extra:''));
  await (await import('./cases.mjs')).default[name]({p,c,say,shot,small,still,bad,PAGE,shape});
}catch(e){bad.push('try: '+e.message.slice(0,600));}
await b.close();lock?.stdin.end();console.log(bad.length?'PROBLEMS\n'+[...new Set(bad)].slice(0,12).join('\n'):'OK',((Date.now()-T0)/1000).toFixed(0)+' s');process.exit(0);
