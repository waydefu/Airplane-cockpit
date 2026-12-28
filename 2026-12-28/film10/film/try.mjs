// stills to choose from: node film/try.mjs ground|cockpit|air
import fs from "node:fs";import {reel} from "./reel.mjs";const what=process.argv[2];fs.mkdirSync("plan/try",{recursive:true});
const log=(...a)=>console.log(...a);
if(what==="ground"){
 const r=await reel({still:true,width:480,height:202,cold:true,time:18.0,weather:"broken",view:"outFront"});
 const poses={wide:{p:[-20,1.2,-24],t:[4,1.4,0],fov:38},low:{p:[-15.5,-2.9,-13],t:[2,-.2,-1],fov:42},nose:{p:[-15.2,-1.2,-8.2],t:[-3.5,.3,0],fov:36}};
 for(const [w,h] of [["broken",17.9],["scattered",18.4],["rain",19.2],["rain",22],["clear",2.5],["broken",3.2]]){await r.set({time:h,weather:w});await r.p.waitForTimeout(7000);
  await r.hold();for(const [k,q] of Object.entries(poses)){for(let i=0;i<5;i++)await r.frame({frame:"scene",...q},null,40);await r.frame({frame:"scene",...q},`plan/try/g-${w}-${h}-${k}.jpg`,40);}await r.free();log(w,h);}
 await r.close();}
if(what==="air"){
 const r=await reel({width:480,height:202,at:"ft2000",time:5.6,weather:"scattered",view:"outFront"});
 const poses={wing:{p:[4,2.6,-20],t:[-1,-.6,-3],fov:40},engine:{p:[-9.5,-1.4,-10.5],t:[1,-.6,-4],fov:34},side:{p:[-6,1.2,-16],t:[-1,.4,0],fov:36},above:{p:[24,14,-20],t:[-6,-2,2],fov:40}};
 for(const [w,h] of [["scattered",5.5],["scattered",5.8],["broken",5.7],["few",6.0]]){await r.set({time:h,weather:w});await r.p.waitForTimeout(6000);
  await r.hold();for(const [k,q] of Object.entries(poses)){for(let i=0;i<4;i++)await r.frame({frame:"level",...q},null,40);await r.frame({frame:"level",...q},`plan/try/a-${w}-${h}-${k}.jpg`,40);}await r.free();log(w,h,JSON.stringify(await r.where()));}
 await r.close();}
