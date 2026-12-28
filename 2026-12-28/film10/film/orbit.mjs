// node film/night.mjs [test] [names]: the night before. One camera creeps in on the sleeping aircraft while the sky over it goes from day to dusk, rain and stars (the same path in every clip, so that they dissolve into one another); then the wet ground and the drops on the windscreen.
import fs from "node:fs";import {reel} from "./reel.mjs";
const arg=process.argv.slice(2),test=arg[0]==="test";if(test)arg.shift();const FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u));
// one full circle round the sleeping aircraft; t = seconds of the film: the sun goes down behind it at 13.5 s, its nose is ahead in the rain at 20 s, and under the stars it closes where it began
const C=[13.5,0],ORBIT=t=>{const q=t<=30?t:t-10,f=(-37+10.55*q)*Math.PI/180,side=Math.abs(Math.sin(f)),R=35+(1-side)*(Math.cos(f)>0?15:5),y=n(-1.2,-1.9,side)+1.1*Math.cos(2*f+.6);return {frame:"scene",p:[C[0]+R*Math.cos(f),y,C[1]+R*Math.sin(f)],t:[C[0],n(Math.cos(f)>0?3.6:2.6,3.0,side),C[1]],fov:n(44,49,side)};};
// name: hour, weather, first second in the film, seconds, own pose
const L={dayO:[17.7,"broken",0,9.4],duskO:[18.6,"scattered",6.8,14],rainO:[18.98,"rain",18.4,10],
 wetO:[19.3,"rain",0,6.2,u=>({frame:"scene",p:mix([7.6,-3.35,-3.4],[4.6,-3.2,-1.5],u),t:mix([-12,-2.5,1.2],[-12,-2.3,-.6],u),fov:40})],
 dropO:[19.3,"rain",0,7,u=>({inside:true,p:mix([.62,.60,.50],[.50,.615,.44],u),t:mix([-.62,.53,.44],[-.62,.57,.28],u),fov:n(48,43,u)})],
 starO:[3.1,"clear",37.4,8.4]};
const r=await reel({still:true,width:W,height:H,cold:true,time:17.75,weather:"broken",view:"outFront"});
await r.p.evaluate(()=>{for(const n of ["ground:crew","ground:equipment","ground:boarding","ground:cables","env:movers","lamp-stars"]){const o=film.stage.scene.getObjectByName(n);Object.defineProperty(o,"visible",{get:()=>false,set(){},configurable:true});}film.stage.setState();});
for(const [name,[time,weather,from,S,own]] of Object.entries(L)){if(arg.length?!arg.includes(name):false)continue;
 await r.set({time,weather});await r.p.waitForTimeout(8000);const N=Math.round(S*FPS)+1,dir=test?"plan/test":`${process.env.OUT||"clips"}/${name}`;if(!test)fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
 const at=i=>own?own(i/(N-1)):ORBIT(from+i/FPS);await r.hold();if(at(0).inside)await r.p.evaluate(()=>{const b=document.querySelector('[data-view="captain"]');b&&b.click();});for(let i=0;i<14;i++)await r.frame(at(0),null,33);
 for(let i=0;i<40;i++){await r.frame(at(0),null,400);await new Promise(q=>setTimeout(q,250));}
 if(test)for(const [k,u] of [0,.33,.66,1].entries()){const i=Math.round((N-1)*u);await r.frame(at(i),null,33);await r.frame(at(i),`${dir}/${name}-${k}.jpg`,33);}
 else for(let i=0;i<N;i++)await r.frame(at(i),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);
 await r.free();if(at(0).inside)await r.see("outFront");console.log(name,N);}
await r.close();
