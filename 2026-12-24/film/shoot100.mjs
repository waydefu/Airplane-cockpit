// node shoot97.mjs test|full SHOT...
import fs from "node:fs";import {stage} from "./stage-g.mjs";import {shots,FPS} from "./shots100.mjs";
const kit=await import("../filmsrc/tests/aircraft-kit.mjs");
const [,,mode,...names]=process.argv,test=mode==="test",first=shots[names[0]],st=await stage({width:test?960:1920,height:test?402:804,state:first.from(),time:first.time,weather:first.weather,crew:!!first.crew,settle:Number(process.env.SETTLE||15)});
if(process.env.CALM)await st.page.evaluate(c=>{globalThis.calm=c;},Number(process.env.CALM));
let before=first;
for(const name of names){const q=shots[name];let s=q.from();await st.set({time:q.time,weather:q.weather,state:s,crew:!!q.crew});await st.wait(q.time!==before.time?12:1);before=q;
  const N=Math.round(q.s*FPS)+1,dir=test?"plan100":`film8/${name}`;fs.mkdirSync(dir,{recursive:true});const t0=Date.now(),list=test?(process.env.LAST?[N-1]:[0,N>>1,N-1]):Array.from({length:N},(_,i)=>i);let done=false;
  for(const i of list){const u=i/(N-1);if(q.mid&&!done&&u*q.s>=q.mid[0]){done=true;q.mid[1](s);await st.set({state:s});}
    if(q.hours){await st.set({time:q.hours(u)});await st.wait(2.5);}
    await st.frame({...q.at(u),dt:1/FPS,advance:(q.adv||0)*(i?test?(N>>1)/FPS:1/FPS:0),speed:q.speed||1},test?`${dir}/${name}-${i?i===N-1?2:1:0}.jpg`:`${dir}/${String(i).padStart(4,"0")}.jpg`);}
  console.log(name,list.length,((Date.now()-t0)/list.length/1000).toFixed(2)+" s");}
await st.close();
