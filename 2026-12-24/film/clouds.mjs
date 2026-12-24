import {stage} from "./stage.mjs";
const kit=await import("../step7/tests/aircraft-kit.mjs"),state=kit.withBothEngines();
const [,,...weathers]=process.argv,s=await stage({width:1280,height:720,state,time:14,weather:weathers[0],crew:false,settle:14});
for(const w of weathers){await s.set({weather:w});await s.wait(14);for(const [n,time] of [["day",14],["low",17.6],["dusk",18.6]]){await s.set({time,weather:w});await s.wait(2.5);
  await s.frame({p:[-19,-2.4,-13],t:[8,3.4,0],fov:52},`clouds/${w}-${n}.jpg`);if(n==="day")await s.frame({p:[-19,-2.4,-13],t:[-8,6,-2],fov:58},`clouds/${w}-up.jpg`);}}
await s.close();
