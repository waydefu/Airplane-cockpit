// node clock9.mjs: the same stand and the same line-up at several hours, to choose the light of the film
import {reel} from "./reel.mjs";const FPS=30,out="plan/test";
const which=process.argv[2];let r;
const stand={p:[-20,-2.4,15],t:[6,-.6,1],fov:42},line={p:[-41,-3.0,-3.6],t:[6,-.4,0],fov:27};
r=await reel({width:480,height:202,at:which==="stand"?"stand":"lineUp",time:4.4});await r.see("outFront");await r.p.waitForTimeout(3000);await r.hold();
for(const h of which==="stand"?[4.3,4.6,4.8,4.95,5.05]:[4.6,4.9,5.05,5.15,5.25]){await r.set({time:h});for(let i=0;i<16;i++)await r.frame(which==="stand"?stand:line,null,50);await r.frame(which==="stand"?stand:line,`${out}/clock-${which}-${h}.jpg`,33);}
await r.close();
