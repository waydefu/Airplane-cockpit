import {reel} from "./reel.mjs";const r=await reel({still:true,width:960,height:402,cold:true,time:9,view:"outFront"});
for(const e of ["BatteryBtn1","BatteryBtn2"])await r.push(e);await r.skip(1);await r.push("ExtPwrBtn");await r.skip(3);
const hide=n=>r.p.evaluate(n=>{const s=film.stage?.scene||film.scene,o=s.getObjectByName(n);if(o)Object.defineProperty(o,"visible",{get:()=>false,set(){}});},n);for(const n of ["ground:crew","ground:equipment","ground:cables","env:movers"])await hide(n);
const V={front:{p:[-16,-1.6,0],t:[10,-1.3,0],fov:24},root:{p:[8.5,-2.3,6.5],t:[14.3,-1.6,2.3],fov:30},under:{p:[10.5,-3.1,4.2],t:[14.5,-1.5,2.4],fov:40}};
for(const on of [0,1]){if(on){for(const k of ["LandingLtSwtch","LandingLtRSwtch"])await r.push(k,2);await r.push("NoseLtSwtch",2);await r.skip(15);}
 await r.p.waitForTimeout(1500);await r.hold();for(const [n,c] of Object.entries(V)){for(let i=0;i<10;i++)await r.frame({frame:"scene",...c},null,60);await r.frame({frame:"scene",...c},`plan/cand/lamp-${n}-${on}.jpg`,33);}await r.free();}
console.log(await r.p.evaluate(()=>JSON.stringify(film.getState().exteriorLights)));await r.close();
