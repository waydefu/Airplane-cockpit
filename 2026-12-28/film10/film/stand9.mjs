// node stand8.mjs [test] [SHOT...]: outside on the stand, the real page, the same switches in the same order as inside8.mjs.
import fs from "node:fs";import {reel} from "./reel.mjs";
const args=process.argv.slice(2),test=args[0]==="test",only=test?args.slice(1):args,FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const ease=u=>u*u*(3-2*u),soft=u=>ease(u)*.5+u*.5,n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u));
const n_=(a,b,u)=>a+(b-a)*u;
const FACE=only.includes('face')||only.includes('faceB');const r=await reel({still:FACE,width:W,height:H,cold:true,time:FACE?4.8:4.46,view:"outFront"});
async function take(name,s,at,{time,adv=0,events=[],pace=1}={}){
  if(only.length&&!only.includes(name)){for(const [,...e] of events)await r.push(...e);return;}
  const N=Math.round(s*FPS)+1,dir=test?"plan/test":`${process.env.OUT||"clips"}/${name}`;if(!test)fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
  if(time!==undefined){await r.set({time});await r.p.waitForTimeout(2500);}
  const t0=Date.now(),wait=[...events],pose=u=>({frame:"scene",...at(u)});await r.hold();for(let i=0;i<14;i++)await r.frame(pose(0),null,20);
  for(let i=0;i<N;i++){while(wait.length&&i/FPS>=wait[0][0]-1e-6){const [,...e]=wait.shift();await r.push(...e);}
    if(adv&&i)await r.adv(adv/FPS);const keep=!test||i===0||i===N>>1||i===N-1;if(test&&!keep&&i%5)continue;
    await r.frame(pose(i/(N-1)),keep?(test?`${dir}/${name}-${i===0?0:i===N-1?2:1}.jpg`:`${dir}/${String(i).padStart(4,"0")}.jpg`):null,1000/FPS*pace*(test?5:1));}
  console.log(name,N,((Date.now()-t0)/N/1000).toFixed(2),JSON.stringify(await r.where()));await r.free();
}
await take("sleep",11,u=>({p:mix([-17.5,3.0,-30],[-11.2,1.7,-15.2],u*.75+soft(u)*.25),t:mix([9,.4,0],[1.5,1.15,0],u*.75+soft(u)*.25),fov:n(34,31,u)}),{pace:2});
for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.skip(1);await r.push("ExtPwrBtn");await r.push("WingLtSwtch");await r.skip(4);for(const e of ["IR1ModeKnb","IR2ModeKnb","IR3ModeKnb"])await r.push(e,1);
// dark, then both wing tips at once: red on its left, green on its right, and the fin
for(const [n,z]  of [["navR",1],["navG",-1]])if(!only.length||only.includes(n)){await take(n,5.2,u=>({p:mix([15.2,.42,18.9*z],[15.9,.50,18.3*z],u),t:[18.2,.78,16.2*z],fov:n_(29,26,u)}),{time:4.70,events:[[1.3,"NavLogoLtSwtch",1]]});await r.push("NavLogoLtSwtch",0);await r.skip(1);}
await take("nav",2.2,u=>({p:mix([13.6,-.35,21.5],[14.4,-.15,20.7],u),t:mix([24.5,1.2,8.2],[24.7,1.4,7.8],u),fov:38}),{time:4.48,events:[[.2,"NavLogoLtSwtch",1]]});
await take("navW",7.4,u=>({p:mix([15.9,.42,19.1],[15.5,4.2,31],soft(u)),t:mix([18.6,.85,15.6],[23.5,1.2,6],soft(u)),fov:n(33,39,u)}),{time:4.70,events:[[.69,"NavLogoLtSwtch",1]]});
await r.push("WingLtSwtch");await r.push("APUMasterBtn");await r.skip(3);await r.push("APUStartBtn");
if(only.includes("apuL"))await take("apuL",6.4,u=>({p:mix([45.5,-1.2,13],[39.2,.7,5.2],soft(u)),t:mix([31.5,1.2,0],[35.4,1.5,0],u),fov:n(36,28,u)}),{time:4.78,adv:3,pace:2});
await take("apuA",3.7,u=>({p:mix([44.5,-.6,10.5],[42.6,-.2,8.2],soft(u)),t:mix([33.6,1.5,0],[34.4,1.6,0],u),fov:33}),{time:4.56,adv:2,pace:2});
await r.adv(8);
await take("apuB",4.4,u=>({p:mix([38.6,1.15,4.4],[38.0,1.1,3.6],soft(u)),t:mix([35.6,1.5,0],[35.5,1.5,0],u),fov:n(24,22,u)}),{adv:10,pace:2});
await r.skip(60);
await take("apuC",2.9,u=>({p:mix([50,2.2,-8],[47.5,2.7,-6.2],u),t:mix([14,.8,0],[14,1.0,0],u),fov:34}),{time:4.57,pace:2});
await r.push("DomeLtSwtch",2);await r.push("APUBleedBtn");for(const e of ["LFuelTank1Btn","LFuelTank2Btn","CFuelTank1Btn","CFuelTank2Btn","RFuelTank1Btn","RFuelTank2Btn"])await r.push(e);
await r.push("ExtPwrBtn");await r.p.evaluate(()=>document.querySelector('[data-service="power"]').click());
if(only.includes("cableprobe"))for(let k=0;k<14;k++){await r.hold();for(let i=0;i<6;i++)await r.frame({frame:"scene",p:[-9.5,-2.9,6.5],t:[-1.2,-2.0,-1.2],fov:34},null,20);await r.frame({frame:"scene",p:[-9.5,-2.9,6.5],t:[-1.2,-2.0,-1.2],fov:34},`plan/test/cableprobe-${String(k*4).padStart(2,"0")}.jpg`,33);await r.free();await r.skip(3.2);}
await r.skip(Number(process.env.CABLE||0));
await take("cable",3,u=>({p:mix([-9.5,-2.9,6.5],[-8.9,-2.85,6.2],u),t:[-1.2,-2.0,-1.2],fov:34}),{time:4.59});
if(FACE)for(const e of ["BeaconLtSwtch"])await r.push(e);
const m=[-17.2,-2.335,3.25],about=(deg,q,up)=>[m[0]+Math.cos(deg*Math.PI/180)*q,m[1]+up,m[2]+Math.sin(deg*Math.PI/180)*q];
if(only.includes("faceB"))await take("faceB",9.1,u=>{const v=Math.min(1,u/.62),e=soft(v)*(1-v)+ease(v)*v,q=Math.max(0,(u-.62)/.38);return {p:about(n(104,6,e),n(2.7,1.02,e)-q*.14,n(-.22,0,e)),t:[m[0],m[1]+n(.22,.03,e)*(1-e),m[2]],fov:36,near:.2};},{time:Number(process.env.HOUR||5.7),pace:3});
if(FACE)await take("face",9.2,u=>{const v=Math.min(1,u/.8),e=soft(v)*(1-v)+ease(v)*v,q=Math.max(0,(u-.8)/.2);return {p:about(n(205,6,e),n(3.0,1.02,e)-q*.14,n(-.28,0,e)),t:[m[0],m[1]+n(.28,.03,e)*(1-e),m[2]],fov:36,near:.2};},{time:Number(process.env.HOUR||18.12),pace:3});
await r.close();
