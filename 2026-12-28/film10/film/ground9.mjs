// node ground9.mjs [test] [SHOT...]: the work around the aircraft before the push-back, in its real order, on the real page.
import fs from "node:fs";import {reel} from "./reel.mjs";
const args=process.argv.slice(2),test=args[0]==="test",only=test?args.slice(1):args,FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const ease=u=>u*u*(3-2*u),soft=u=>ease(u)*.5+u*.5,n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u));
const move=(p0,p1,t0,t1,f0,f1=f0)=>u=>({p:mix(p0,p1,soft(u)),t:mix(t0,t1,u),fov:n(f0,f1,u)});
const r=await reel({width:W,height:H,cold:true,time:4.46,view:"outFront"});
const call=id=>r.p.evaluate(id=>document.querySelector(`[data-service="${id}"]`).click(),id);
const visits=()=>r.p.evaluate(()=>{const g=film.getState().ground.services;return Object.fromEntries(Object.entries(g).map(([k,v])=>[k,v.phase+" "+v.progress.toFixed(2)+(v.next?" >"+v.next:"")]));});
const until=(id,phase,p=0)=>r.p.evaluate(async([id,phase,p])=>{const sim=await import(new URL('./src/sim.mjs',document.baseURI).href),st=film.getState();
  for(let i=0;i<8000;i++){const v=st.ground.services[id];if(!v||(v.phase===phase&&v.progress>=p))break;sim.advance(st,.25);}film.stage.setState();},[id,phase,p]);
async function take(name,s,at,{time,adv=0,events=[],pace=1}={}){
  if(only.length&&!only.includes(name)){for(const [,...e] of events)await r.push(...e);return;}
  const N=Math.round(s*FPS)+1,dir=test?"plan/test":`${process.env.OUT||"clips"}/${name}`;if(!test)fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  if(time!==undefined){await r.set({time});await r.p.waitForTimeout(test?900:2500);}
  const t0=Date.now(),wait=[...events],pose=u=>({frame:"scene",...at(u)});await r.hold();for(let i=0;i<14;i++)await r.frame(pose(0),null,20);
  for(let i=0;i<N;i++){while(wait.length&&i/FPS>=wait[0][0]-1e-6){const [,...e]=wait.shift();await r.push(...e);}
    if(adv&&i)await r.adv(adv/FPS);const keep=!test||i===0||i===N>>1||i===N-1;if(test&&!keep&&i%5)continue;
    await r.frame(pose(i/(N-1)),keep?(test?`${dir}/${name}-${i===0?0:i===N-1?2:1}.jpg`:`${dir}/${String(i).padStart(4,"0")}.jpg`):null,1000/FPS*pace*(test?5:1));}
  console.log(name,N,((Date.now()-t0)/N/1000).toFixed(2),JSON.stringify(await visits()));await r.free();
}
for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.push("DomeLtSwtch",2);await r.skip(1);
await take("cabin",2.6,move([-4.5,-1.6,15.5],[-4.0,-1.5,14.8],[4.5,.2,1.9],[5,.2,1.9],36),{time:4.47,events:[[.3,"ExtPwrBtn"]]});
await r.push("NavLogoLtSwtch",1);await r.skip(3);
const pick=n=>!only.length||only.includes(n);
for(const id of ["stairs","catering"])await call(id);await r.adv(.2);await call("loadAft");
await until("catering","arriving",.35);
await take("arrive",6.8,move([-21,11,-33],[-14,6.2,-29.5],[8,-1.5,-3],[7,-.8,-3],39),{time:4.72,adv:4});
await until("catering","active",.2);
await take("cater",2.6,move([-6.5,-2.3,-15.5],[-5.4,-1.6,-14.6],[3.4,.4,-3.4],[3.4,.7,-3.4],38),{adv:2});
await until("loadAft","active",.2);
await take("bags",5,move([17.4,-2.55,-13.8],[18.7,-2.35,-12.7],[22.2,-2.25,-9.9],[22.2,-2.15,-9.6],40),{adv:3});
await take("belt",2.6,move([15.5,-3.0,-9.5],[16.2,-2.7,-9.0],[21.8,-1.4,-3.2],[21.8,-1.3,-3.2],36),{adv:2.6});
await until("stairs","active",.5);
await take("stairs",3,move([-7,-2.8,16],[-6,-2.3,15],[4,.0,3.5],[4,.3,3.0],38),{adv:2});
await until("catering","leaving",.05);await call("fuelling");await until("fuelling","active",.1);
await take("fuel",2.6,move([19.5,-3.0,-8.2],[18.9,-2.9,-8.0],[14.2,-1.9,-10.6],[14.2,-1.8,-10.6],42),{time:4.52,adv:2});
await until("fuelling","leaving",.3);await r.set({time:4.54});await r.p.waitForTimeout(test?900:2500);await call("stairs");
// the door is shut while the stairs still stand there; only then do they drive away
await take("door",2.6,move([-6.4,2.0,8.6],[-6.0,1.9,8.2],[2.0,.35,2.0],[2.1,.35,2.0],27),{adv:Number(process.env.DOOR||1.4)});
await until("stairs","leaving",.86);
await take("away",3,move([-13,1.2,15],[-12,1.4,14],[5,-1.6,5],[5,-1.6,6],42),{adv:4});
await call("clearance").catch(()=>{});await until("clearance","arriving",.12);
await take("walk",3,move([-5.2,-2.5,9.6],[-4.2,-2.45,9.8],[2.4,-2.2,6.2],[2.8,-2.1,6.2],36),{time:4.60,adv:3.4});
await r.close();
