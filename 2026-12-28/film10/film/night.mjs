// node film/night.mjs [test] [names]: the night before. One camera creeps in on the sleeping aircraft while the sky over it goes from day to dusk, rain and stars (the same path in every clip, so that they dissolve into one another); then the wet ground and the drops on the windscreen.
import fs from "node:fs";import {reel} from "./reel.mjs";
const arg=process.argv.slice(2),test=arg[0]==="test";if(test)arg.shift();const FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u));
// name: hour, weather, first second on the common path, seconds, own pose
const PATH=t=>({frame:"scene",p:mix([-18.6,-2.75,-15.6],[-14.6,-2.55,-12.2],t/30),t:[1.4,.15,-.4],fov:42});
const L={dayN:[17.7,"broken",0,6.4],duskN:[18.6,"broken",4,6.4],rainN:[19.2,"rain",8,6.8],
 wetN:[19.05,"rain",0,6.4,u=>({frame:"scene",p:mix([6.4,-3.35,-2.6],[5.2,-3.3,-1.7],u),t:[-12,-2.7,.5],fov:38})],
 dropN:[19.3,"rain",0,6.4,u=>({inside:true,p:mix([.58,.60,.50],[.46,.605,.47],u),t:mix([-.62,.53,.42],[-.62,.56,.40],u),fov:44})],
 starN:[3.1,"clear",24,7.6]};
const r=await reel({still:true,width:W,height:H,cold:true,time:17.75,weather:"broken",view:"outFront"});
await r.p.evaluate(()=>{for(const n of ["ground:crew","env:movers"]){const o=film.stage.scene.getObjectByName(n);Object.defineProperty(o,"visible",{get:()=>false,set(){},configurable:true});}film.stage.setState();});
for(const [name,[time,weather,from,S,own]] of Object.entries(L)){if(arg.length?!arg.includes(name):/rain[XY]/.test(name))continue;
 await r.set({time,weather});await r.p.waitForTimeout(8000);const N=Math.round(S*FPS)+1,dir=test?"plan/test":`${process.env.OUT||"clips"}/${name}`;if(!test)fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
 const at=i=>own?own(i/(N-1)):PATH(from+i/FPS);await r.hold();if(at(0).inside)await r.p.evaluate(()=>{const b=document.querySelector('[data-view="captain"]');b&&b.click();});for(let i=0;i<14;i++)await r.frame(at(0),null,33);
 for(let i=0;i<12;i++){await r.frame(at(0),null,400);await new Promise(q=>setTimeout(q,250));}
 if(test)for(const [k,u] of [0,.5,1].entries()){const i=Math.round((N-1)*u);await r.frame(at(i),null,33);await r.frame(at(i),`${dir}/${name}-${k}.jpg`,33);}
 else for(let i=0;i<N;i++)await r.frame(at(i),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);
 await r.free();if(at(0).inside)await r.see("outFront");console.log(name,N);}
await r.close();
