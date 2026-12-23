import {createRequire} from 'node:module';
const {chromium}=createRequire('/opt/node-tools/node_modules/x.js')('playwright');
const seen=new Set();
export async function open(url,{viewport={width:844,height:390},dsf=1,touch=true}={}){
  const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']});
  const c=await b.newContext({viewport,hasTouch:touch,isMobile:touch,deviceScaleFactor:dsf,permissions:['clipboard-read','clipboard-write']}),p=await c.newPage(),bad=[];p.setDefaultTimeout(110000);
  p.on('console',m=>{const t=m.text();if(/GPU stall/.test(t))return;if(bad.includes(t.slice(0,300))||seen.has(t.slice(0,300)))return;seen.add(t.slice(0,300));if(process.env.LOUD)console.log('  ·',t.slice(0,600));if(m.type()==='error'||m.type()==='warning')bad.push(t.slice(0,300));});p.on('pageerror',e=>bad.push('page: '+(e.stack||e.message).slice(0,900)));
  p.on('request',r=>{if(!/^(blob|data):/.test(r.url())&&!r.url().startsWith('file:'))bad.push('outside request '+r.url());});
  await p.goto(url);return {b,c,p,bad};
}
