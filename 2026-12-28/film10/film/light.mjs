import fs from "node:fs";import {reel} from "./reel.mjs";const [,,weather,...times]=process.argv;fs.mkdirSync("plan/light",{recursive:true});
const r=await reel({width:480,height:202,cold:true,time:4.3,weather,view:"outFront"});
for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.skip(1);await r.push("ExtPwrBtn");await r.push("NavLogoLtSwtch",1);await r.skip(2);
const P={west:{p:[-15.5,1.2,-20],t:[7,.4,0],fov:36},back:{p:[48,1.5,14],t:[14,.6,0],fov:36},high:{p:[-30,9,24],t:[8,0,0],fov:38}};
for(const t of times){await r.set({time:Number(t)});await r.p.waitForTimeout(1500);await r.hold();for(const [n,q] of Object.entries(P)){for(let i=0;i<4;i++)await r.frame({frame:"scene",...q},i===3?`plan/light/${weather}-${t}-${n}.jpg`:null,33);}await r.free();}
await r.close();console.log("ok",weather);
