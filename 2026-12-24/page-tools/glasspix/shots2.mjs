import {stage} from "./stage.mjs";const kit=await import("../glass/tests/aircraft-kit.mjs"),{outsideViews:V}=await import("../glass/src/views-outside.mjs");
const mk=(d,fl)=>{const s=kit.withBothEngines();s.dome=d;s.lights.flood=fl;return s;};
const st=await stage({width:1120,height:630,state:mk(0,0),time:21,weather:"clear",settle:14});
const aft={p:[4.2,1.6,-5.5],t:[-.2,.45,-.2],fov:26},front={p:[-7.5,1.6,-1],t:[0,.75,0],fov:22};
for(const [n,d,fl] of [["off",0,0],["flood",0,1],["brt",2,1]]){await st.set({state:mk(d,fl)});await st.wait(1);await st.frame(aft,`s-${n}-aft.jpg`);await st.frame(front,`s-${n}-front.jpg`);}
await st.close();
