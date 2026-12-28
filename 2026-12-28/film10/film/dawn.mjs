// node film/dawn.mjs test|NAME: the dawn from the captain's seat: the instruments at work and the sun over them
import fs from "node:fs";import {reel} from "./reel.mjs";
const arg=process.argv[2],test=arg==="test",FPS=30,W=test?640:Number(process.env.W||640),H=Math.round(W*.41875/2)*2,S=5.4;
const n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u)),soft=u=>{const e=u*u*(3-2*u);return e*.6+u*.4;};
const C={eye:[[.34,.68,.52],[.30,.68,.52],[-2,.18,.42],[-2,.30,.40],52,50],mid:[[.95,.80,.0],[.80,.78,.0],[-2,.18,0],[-2,.26,0],46,44],over:[[.82,.87,.20],[.50,.755,.34],[-2,.02,.30],[-2,.20,.36],50,50]};
const r=await reel({width:W,height:H,at:"ft2000",time:5.75,gpu:false});await r.see("captain");await r.p.waitForTimeout(3000);await r.hold();await r.run();
const at=(k,u)=>{const c=C[k],e=soft(u);return {p:mix(c[0],c[1],e),t:mix(c[2],c[3],e),fov:n(c[4],c[5],e),inside:true};};
if(test)for(const k in C)for(const u of [0,1]){for(let i=0;i<6;i++)await r.frame(at(k,u),null,33);await r.frame(at(k,u),`plan/test/dawn-${k}-${u}.jpg`,33);}
else{const dir=`${process.env.OUT||"clips15"}/n_dawn`,log=[],N=Math.round(S*FPS)+1;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});for(let i=0;i<14;i++)await r.frame(at(arg,0),null,20);
 for(let i=0;i<N;i++){await r.frame(at(arg,i/(N-1)),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS);const w=await r.where();log.push([w.n1[0],+w.gs.toFixed(2),+w.h.toFixed(2),+w.pitch.toFixed(2)]);}fs.writeFileSync("plan/log-n_dawn.json",JSON.stringify(log));}
console.log("DONE");await r.close();
