// the ground power goes: node film/cable.mjs probe | film SECOND
import fs from "node:fs";import {reel} from "./reel.mjs";const [how,from]=process.argv.slice(2);
const r=await reel({width:Number(process.env.W||640),height:Math.round(Number(process.env.W||640)*.41875/2)*2,cold:true,time:4.80,view:"outFront"});
for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.skip(1);await r.push("ExtPwrBtn");await r.skip(3);await r.push("NavLogoLtSwtch",1);await r.push("APUMasterBtn");await r.skip(9);await r.push("APUStartBtn");await r.skip(60);
await r.push("ExtPwrBtn");await r.p.evaluate(()=>document.querySelector('[data-service="power"]').click());await r.see("outFront");await r.p.waitForTimeout(2500);
const say=()=>r.p.evaluate(()=>JSON.stringify([film.getState().externalConnected,film.getState().ground.services.power,film.getState().ground.power]).slice(0,200));
const mix=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u),A=u=>({frame:"scene",p:mix([-10.5,-2.75,7.6],[-8.6,-2.7,6.4],u),t:mix([-1.6,-1.0,0],[-1.6,-1.2,0],u),fov:38}),B=u=>({frame:"scene",p:mix([-11.5,-2.7,-8],[-9.6,-2.6,-7],u),t:[-1.5,-1.1,.2],fov:38});
if(how==="probe"){for(let k=0;k<9;k++){await r.hold();for(const [n,c] of [["A",A],["B",B]]){for(let i=0;i<8;i++)await r.frame(c(k/8),null,40);await r.frame(c(k/8),`plan/cand/cab${n}-${k}.jpg`,33);}console.log(k*4,await say());await r.free();await r.skip(4);}}
else{await r.skip(Number(from));const d=`${process.env.OUT||"clips13"}/unplug`;fs.rmSync(d,{recursive:true,force:true});fs.mkdirSync(d,{recursive:true});await r.hold();const N=145,c=process.env.CAM==="B"?B:A;for(let i=0;i<16;i++)await r.frame(c(0),null,i<8?33:200);for(let i=0;i<N;i++){if(i)await r.adv(Number(process.env.ADV||1)/30);await r.frame(c(i/(N-1)),`${d}/${String(i).padStart(4,"0")}.jpg`,1000/30);}console.log(N,await say());}
await r.close();
