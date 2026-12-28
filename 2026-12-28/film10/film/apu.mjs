// node film/apu.mjs test|NAME: the APU close: intake flap opening, the exhaust with its hot air. The page's own aircraft; hour and power as in the film.
import fs from "node:fs";import {reel} from "./reel.mjs";
const args=process.argv.slice(2),test=args[0]==="test",only=test?args.slice(1):args,FPS=30,W=640,H=268;
const ease=u=>u*u*(3-2*u),soft=u=>ease(u)*.6+u*.4,n=(a,b,u)=>a+(b-a)*u,mix=(a,b,u)=>a.map((v,i)=>n(v,b[i],u));
const g=(p0,p1,t0,t1,f0,f1)=>u=>({frame:"scene",p:mix(p0,p1,soft(u)),t:mix(t0,t1,soft(u)),fov:n(f0,f1,u)});
const L={ // name: seconds, camera, seconds of the machine per second of film, what is pushed, skipped before
 flapV:[4.4,g([29.2,-2.6,-4.6],[30.2,-2.2,-3.6],[32.2,.9,0],[32.3,.9,0],34,26),2.5,"master",0],
 flapW:[4.4,g([34.6,-1.2,5.6],[34.0,-.9,4.6],[32.0,.75,0],[32.0,.8,0],26,20),2.5,"master",0],
 flapX:[4.4,g([36.4,-1.6,3.6],[35.6,-1.3,3.0],[32.2,.8,0],[32.2,.8,0],28,23),2.5,"master",0],
 flapU:[4.4,g([30.4,-1.9,2.6],[30.9,-1.5,2.0],[32.2,.9,0],[32.3,.9,0],36,30),2.5,"master",0],
 exhV:[6,g([39.6,.2,3.2],[38.6,.9,2.3],[35.2,1.7,0],[35.0,1.75,0],34,26),6,"start",20],
 exhC:[6,g([41.8,2.1,1.1],[39.4,2.05,.7],[34.5,1.95,0],[34.5,1.9,0],27,25),6,"start",20],
 exhB:[6,g([43,1.5,1.3],[40,1.5,.75],[34.5,1.75,0],[34.5,1.4,0],28,25),6,"start",20],
 exhS:[6,g([36.6,1.0,-7.5],[37.6,1.3,-6.2],[36.2,1.9,0],[36.6,2.0,0],34,32),6,"start",50]};
const r=await reel({width:W,height:H,cold:true,time:4.78,view:"outFront"});
for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.skip(1);await r.push("ExtPwrBtn");await r.skip(3);await r.push("NavLogoLtSwtch",1);
let phase="";await r.p.waitForTimeout(3000);
for(const [name,[s,at,adv,what,skip]] of Object.entries(L)){if(only.length&&!only.includes(name))continue;
 if(what==="start"&&phase!=="start"){if(!phase){await r.push("APUMasterBtn");await r.skip(9);}await r.push("APUStartBtn");phase="start";}
 if(what==="start")await r.skip(skip);
 const N=Math.round(s*FPS)+1,dir=test?"plan/cand":"clips13/"+name;if(!test){fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});}
 await r.see("outFront");await r.p.waitForTimeout(2000);await r.hold();for(let i=0;i<16;i++)await r.frame(at(0),null,i<8?33:200);
 if(test&&what==="master"&&phase)console.log("flap already moves");if(what==="master"&&!phase){await r.push("APUMasterBtn");phase="master";}
 if(test){for(const [k,u] of [0,.5,1].entries()){await r.adv(adv*s/3);for(let i=0;i<4;i++)await r.frame(at(u),null,60);await r.frame(at(u),`${dir}/${name}-${k}.jpg`,33);}}
 else for(let i=0;i<N;i++){if(i)await r.adv(adv/FPS);await r.frame(at(i/(N-1)),`${dir}/${String(i).padStart(4,"0")}.jpg`,1000/FPS*2);}
 console.log(name,N,await r.p.evaluate(()=>JSON.stringify(film.getState().apu).slice(0,160)));await r.free();}
await r.close();
