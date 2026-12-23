// node count.mjs out.json old,new,old+out [size] [scenes]: counters for TWO pictures (some work is done every second picture). Software drawing; says nothing about speed.
import {createRequire} from 'node:module';import fs from 'node:fs';const {chromium}=createRequire('/opt/node-tools/node_modules/x.js')('playwright');
const [,,out,ways='old,new',size='1828x822',scenes='main',page_='../rain-test.html']=process.argv,[W,H]=size.split('x').map(Number);
const T=Date.now(),log=(...a)=>console.log(((Date.now()-T)/1000).toFixed(1),...a),b=await chromium.launch({channel:'chrome',headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']});
const SC={stand:{mode:'stand',v:0,rain:.4,hour:20.5},standwipe:{mode:'stand',v:0,rain:1,hour:20.5,knob:2},main:{mode:'air',v:140,rain:.4,hour:20.5},storm:{mode:'air',v:140,rain:1,hour:20.5},k65:{mode:'ground',v:65,rain:1,hour:20.5},dusk:{mode:'stand',v:0,rain:0,hour:18.2}};
const res={};
try{const p=await(await b.newContext({viewport:{width:844,height:390}})).newPage();p.setDefaultTimeout(110000);p.on('console',m=>{const t=m.text();if(m.type()==='error'||/GL_INVALID|WebGL: /.test(t)&&!/GPU stall/.test(t))log('CONSOLE',t.slice(0,900));});p.on('pageerror',e=>log('PAGE',e.message));
await p.addInitScript({path:new URL('./hook.js',import.meta.url).pathname});
await p.goto(new URL(page_,import.meta.url).href+'?shrink=.06');
await p.evaluate(()=>{rainTest.hold=true;document.querySelector('#goLook').click();});await p.waitForFunction(()=>rainTest.frame&&document.querySelector('#wait').hidden);log('ready',JSON.stringify(await p.evaluate(()=>rainTest.problems)));
for(const l of ways.split(',')){
 for(const sc of scenes.split(',')){if((Date.now()-T)/1000>115){log('time is up');break;}
 const r=await p.evaluate(([s,W,H,l])=>{const R=rainTest,f=R.frame,c=document.querySelector('#view');Object.assign(R.ride,{mode:s.mode,v:s.v,a:-1000,far:5200,turn:.35});f.set({...(l.split('+')[0]==='old'?R.OLD_WATER:R.NEW_WATER),...Object.fromEntries(l.split('+').slice(1).map(k=>[k,true]))});f.shared.wipers=[s.knob||0,s.knob||0];Object.assign(f.head,{yaw:-3,pitch:2,fov:50});
  f.world.set({hours:s.hour,rain:s.rain,clockRate:1,weatherRate:1,t:0,settle:true});f.world.cloudX=f.world.cloudZ=0;c.width=W;c.height=H;for(let i=0;i<5;i++){R.advance(1/60);f.render(1/60);}CNT.start();R.advance(1/60);f.render(1/60);R.advance(1/60);f.render(1/60);const o=CNT.stop();o.gl=[];const Q=f.samples.find(i=>i.kind.id==='weather').made;o.said=[Q.state.v,Q.glass.count,Q.glass.lying,f.shared.curtain,R.ride.mode,R.ride.v,f.tune.water].join(' ');return o;},[SC[sc],W,H,l]);
 res[l+' '+sc]=r;log(l,sc,r.rows.length,r.said);}
}

}catch(e){log('FAIL',e.message.slice(0,1500));}fs.writeFileSync(out,JSON.stringify(res));await b.close();
