// node film/night.mjs [test] [names]: the night before. One camera creeps in on the sleeping aircraft while the sky over it goes from day to dusk, rain and stars (the same path in every clip, so that they dissolve into one another); then the wet ground and the drops on the windscreen.
import fs from "node:fs";import {reel} from "./reel.mjs";
const arg=process.argv.slice(2),test=arg[0]==="test";if(test)arg.shift();const FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u));

const soft=u=>{const e=u*u*(3-2*u);return e*.6+u*.4;},D=24;
// one take: a full circle round the sleeping aircraft while the evening and the night go by; the sky changes in the picture, not in the cut
const C=[13.5,0],orbit=t=>{const u=t/D,f=(-62+372*(u*.85+.15*u*u*(3-2*u)))*Math.PI/180,side=Math.abs(Math.sin(f)),R=33+(1-side)*(Math.cos(f)>0?14:4),y=n(-2.0,-2.5,side)+2.2*u*u;return {frame:"scene",p:[C[0]+R*Math.cos(f),y,C[1]+R*Math.sin(f)],t:[C[0],n(Math.cos(f)>0?3.4:2.4,2.7,side),C[1]],fov:n(43,49,side)};};
const SKY=[[1.0,{time:17.95}],[2.6,{time:18.2}],[4.4,{time:18.4}],[6.4,{time:18.55}],[8.6,{time:18.68}],[10.6,{time:18.85,weather:"rain"}],[15.0,{time:19.15,weather:"clear"}],[18.6,{time:3.1}]];
const r=await reel({still:true,width:W,height:H,cold:true,time:17.7,weather:"scattered",view:"outFront"});
await r.p.evaluate(()=>{for(const n of ["ground:crew","ground:equipment","ground:boarding","ground:cables","env:movers","lamp-stars"]){const o=film.stage.scene.getObjectByName(n);Object.defineProperty(o,"visible",{get:()=>false,set(){},configurable:true});}film.stage.setState();});
// every sky once before, so that it is loaded when the film asks for it
for(const w of ["rain","clear","scattered"]){await r.set({weather:w});await r.p.waitForTimeout(3500);}await r.set({time:17.7});await r.p.waitForTimeout(2500);
const S=Number(process.env.SECS||D),N=Math.round(S*FPS)+1,step=test?6:1,dir=test?"plan/test":"clips15/orbit";if(!test){fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});}
await r.hold();for(let i=0;i<40;i++){await r.frame(orbit(0),null,200);if(!(i%4))await new Promise(q=>setTimeout(q,300));}
const wait=[...SKY];let k=0;for(let i=0;i<N;i+=step){while(wait.length&&i/FPS>=wait[0][0])await r.set(wait.shift()[1]);const shot=!test||i%42===0;await r.frame(orbit(i/FPS),shot?(test?`${dir}/orbit-${String(k++).padStart(2,"0")}.jpg`:`${dir}/${String(i).padStart(4,"0")}.jpg`):null,1000/FPS*step);if(test)await new Promise(q=>setTimeout(q,120));}
console.log("orbit",N);await r.close();
