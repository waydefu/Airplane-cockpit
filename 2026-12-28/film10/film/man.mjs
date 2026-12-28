// node film/man.mjs [test]: the end: from behind the marshaller, slowly round him, to his face. The aircraft has flown away, so it is not drawn; the page knows him only while it is parked.
import fs from "node:fs";import {reel} from "./reel.mjs";
const test=process.argv[2]==="test",S=13.4,WAIT=2.2,TURN=8.6,FPS=30,W=test?480:Number(process.env.W||640),H=Math.round(W*.41875/2)*2,N=Math.round(S*FPS)+1,dir=test?"plan/test":`${process.env.OUT||"clips"}/man`;
const n=(a,b,u)=>a+(b-a)*u,ease=u=>u*u*(3-2*u);
const r=await reel({still:true,width:W,height:H,cold:true,time:Number(process.env.HOUR||5.7),view:"outFront"});
await r.p.evaluate(()=>{for(const n of ["aircraft","lamp-stars","ground:cables","outside:contacts"]){const o=film.stage.scene.getObjectByName(n);if(o)Object.defineProperty(o,"visible",{get:()=>false,set(){},configurable:true});}film.stage.setState();});
const m=[-17.2,-2.335,3.25],about=(deg,q,up)=>[m[0]+Math.cos(deg*Math.PI/180)*q,m[1]+up,m[2]+Math.sin(deg*Math.PI/180)*q];
const at=t=>{const u=Math.min(1,Math.max(0,(t-WAIT)/TURN)),e=ease(u)*.6+u*.4,k=ease(Math.max(0,(e-.42)/.58)),q=Math.min(1,t/WAIT);return {frame:"scene",centre:true,p:about(n(198,6,e),n(3.9-q*.18,1.0,k),n(-.72,0,ease(e))),t:[m[0],m[1]+n(.42,.03,ease(e))*(1-k),m[2]],fov:36,near:.2};};
if(!test){fs.rmSync(dir,{recursive:true,force:true});}fs.mkdirSync(dir,{recursive:true});await r.hold();for(let i=0;i<14;i++)await r.frame(at(0),null,20);
const T=[0,3,6,7.5,9,10.5,12,15];if(test)for(const [i,t] of T.entries()){await r.frame(at(t),null,33);await r.frame(at(t),`${dir}/man-${i}.jpg`,33);}
else for(let i=0;i<N;i++)await r.frame(at(i/FPS),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);
console.log("man",N);await r.close();
