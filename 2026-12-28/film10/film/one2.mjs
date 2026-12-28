// node film/night.mjs [test] [names]: the night before. One camera creeps in on the sleeping aircraft while the sky over it goes from day to dusk, rain and stars (the same path in every clip, so that they dissolve into one another); then the wet ground and the drops on the windscreen.
import fs from "node:fs";import {reel} from "./reel.mjs";
const arg=process.argv.slice(2),test=arg[0]==="test";if(test)arg.shift();const FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2;
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u));

const soft=u=>{const e=u*u*(3-2*u);return e*.6+u*.4;},D=24;
// one take: a full circle round the sleeping aircraft while the evening and the night go by; the sky changes in the picture, not in the cut
const C=[13.5,0],orbit=t=>{const u=t/D,f=(-62+372*(u*.85+.15*u*u*(3-2*u)))*Math.PI/180,side=Math.abs(Math.sin(f)),R=33+(1-side)*(Math.cos(f)>0?14:4),y=n(-2.0,-2.5,side)+2.2*u*u;return {frame:"scene",p:[C[0]+R*Math.cos(f),y,C[1]+R*Math.sin(f)],t:[C[0],n(Math.cos(f)>0?3.4:2.4,2.7,side),C[1]],fov:n(43,49,side)};};
// the clock of the evening runs on in every picture; the weather cannot, so each weather is filmed along the same path and film/orbit.py lets them melt into one another
const K=[[0,17.7],[2.6,18.12],[5,18.38],[7,18.54],[9,18.68],[11,18.82],[15,19.06],[18,19.35],[21,20.0],[24,21.0]],lin=t=>{t=Math.min(24,Math.max(0,t));const i=Math.max(1,K.findIndex(k=>k[0]>=t));return n(K[i-1][1],K[i][1],(t-K[i-1][0])/(K[i][0]-K[i-1][0]));};
const hour=t=>{let s=0;for(let k=-12;k<=12;k++)s+=lin(t+k/12);return s/25;};
const [PASS,WX,T0,T1]={A:["A","scattered",0,12.6],B:["B","rain",9.9,17.2],C:["C","clear",13.9,24]}[process.env.PASS];
const r=await reel({still:true,width:W,height:H,cold:true,time:17.75,weather:WX,view:"outFront"});
await r.p.evaluate(()=>{for(const n of ["ground:crew","ground:equipment","ground:boarding","ground:cables","env:movers","lamp-stars"]){const o=film.stage.scene.getObjectByName(n);Object.defineProperty(o,"visible",{get:()=>false,set(){},configurable:true});}film.stage.setState();});
await r.set({weather:WX,time:hour(T0),fine:true});await r.p.waitForTimeout(6000);
const dir=`${process.env.OUT||"clips15"}/orbit${PASS}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});await r.hold();for(let i=0;i<40;i++){await r.frame(orbit(T0),null,200);if(!(i%4))await new Promise(q=>setTimeout(q,300));}
for(let i=Math.round(T0*FPS);i<=Math.round(T1*FPS);i++){await r.set({time:hour(i/FPS),fine:true});await r.frame(orbit(i/FPS),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);}
console.log("orbit",PASS);await r.close();
