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
  const N=Math.round(s*FPS)+1,dir=test?"plan/test":`${process.env.OUT||"clips15"}/${name}`;if(!test)fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  if(time!==undefined){await r.set({time});await r.p.waitForTimeout(test?900:2500);}
  const t0=Date.now(),wait=[...events],pose=u=>({frame:"scene",...at(u)});await r.hold();for(let i=0;i<14;i++)await r.frame(pose(0),null,20);
  for(let i=0;i<N;i++){while(wait.length&&i/FPS>=wait[0][0]-1e-6){const [,...e]=wait.shift();await r.push(...e);}
    if(adv&&i)await r.adv(adv/FPS);const KEEP=[0,1,2,3,4].map(k=>Math.round(k*(N-1)/4)),keep=!test||KEEP.includes(i);if(test&&!keep&&i%5)continue;
    await r.frame(pose(i/(N-1)),keep?(test?`${dir}/${name}-${KEEP.indexOf(i)}.jpg`:`${dir}/${String(i).padStart(4,"0")}.jpg`):null,1000/FPS*pace*(test?5:1));}
  console.log(name,N,((Date.now()-t0)/N/1000).toFixed(2),JSON.stringify(await visits()));await r.free();
}

const S=u=>{const e=u*u*(3-2*u);return e*.5+u*.5;};
for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.skip(1);await r.push("ExtPwrBtn");await r.skip(3);await r.push("NavLogoLtSwtch",1);await r.push("DomeLtSwtch",2);
if(only.includes("n_apu")){await r.push("APUMasterBtn");await r.skip(9);await r.push("APUStartBtn");await r.skip(24);
 await take("n_apu",8,u=>{const a=n(80,12,S(u))*Math.PI/180,q=n(8.2,6.2,u);return {p:[35.4+q*Math.cos(a),n(-.3,1.75,S(u)),q*Math.sin(a)],t:[n(33.6,34.6,S(u)),n(1.9,1.55,u),0],fov:n(38,30,S(u))};},{time:4.8,adv:5});}
if(only.includes("n_walk")){for(const id of ["stairs","catering"])await call(id);await r.adv(.2);await call("loadAft");await until("catering","active",.25);await until("loadAft","active",.15);console.log(JSON.stringify(await visits()));
 await take("n_walk",15,u=>({p:mix([43,-2.5,-19],[-15,-2.3,-15.5],S(u)),t:mix([24,.4,-4],[2.5,.9,-1.5],S(u)),fov:n(44,42,u)}),{time:4.72,adv:2.5});}
await r.close();
