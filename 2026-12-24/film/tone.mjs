import {stage} from "./stage.mjs";
const kit=await import("../step7/tests/aircraft-kit.mjs"),state=kit.withBothEngines();
const [,,w,tag,...times]=process.argv,s=await stage({width:1280,height:540,state,time:+times[0],weather:w,settle:14});
for(const t of times){await s.set({time:+t});await s.wait(10);await s.frame({p:[-19,-2.4,-13],t:[8,3.4,0],fov:44},`tone/${tag}-${w}-${t}.jpg`);}
await s.close();
