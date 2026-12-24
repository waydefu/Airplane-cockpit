// the app's own outside views, zoomed as the user would: PREFIX PORT
import fs from "node:fs";const [,,pre,port]=process.argv;fs.writeFileSync(`stage-${port}.mjs`,fs.readFileSync("stage.mjs","utf8").replace("8128",port));
const {stage}=await import(`./stage-${port}.mjs`),kit=await import("../glass/tests/aircraft-kit.mjs");const s=kit.withBothEngines();s.dome=1;
const st=await stage({width:1120,height:630,state:s,time:13,weather:"clear",settle:15});
const V={fl:{p:[-14,-1.2,13],t:[6,-1.2,0],fov:50},fr:{p:[-23.5,-1.6,1.2],t:[8,-.6,0],fov:48},near:{p:[-8.5,1.2,6.5],t:[.5,.2,0],fov:40}};
for(const [t,w,n] of [[13,"clear","day"],[18.45,"clear","dusk"],[21,"clear","night"]]){await st.set({time:t,weather:w});await st.wait(5);for(const c in V)await st.frame(V[c],`${pre}-${n}-${c}.jpg`);}
await st.close();
