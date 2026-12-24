// node shots.mjs PREFIX JOB...: JOB = name of a light below
const {stage}=await import("./stage-"+(process.env.PORT||8128)+".mjs");const kit=await import("../glass/tests/aircraft-kit.mjs"),sim=await import("../glass/src/sim.mjs");
export const cams={close:{p:[-5.2,.9,-3.2],t:[-.2,.85,-.2],fov:34},front:{p:[-7.5,.4,0],t:[0,.75,0],fov:26},side:{p:[-.9,.9,-5.2],t:[-.1,.85,-.3],fov:34},view:{p:[-17,-1.2,-11],t:[4,-.6,0],fov:36},left:{p:[-6,2.4,4.4],t:[-.1,.7,.3],fov:32}};
const names={fair:"few",scattered:"scattered",overcast:"cloudy",rain:"rain",clear:"clear",broken:"broken",fog:"fog"},lights=new Proxy({},{get:(_,j)=>{const [w,t]=j.split("-");return [+t,names[w]];}});
const [,,prefix,...jobs]=process.argv,on=()=>{const s=kit.withBothEngines();s.dome=1;return s;},off=()=>sim.initialState();
const L=lights[jobs[0]],st=await stage({width:+(process.env.W||1120),height:+(process.env.W||1120)*9/16,state:jobs[0]==="dark"?off():on(),time:L[0],weather:L[1],settle:15});
const only=process.env.CAMS?.split(",")||Object.keys(cams);
for(const [i,j] of jobs.entries()){const [time,weather]=lights[j];if(i){await st.set({time,weather,state:j==="dark"?off():on()});await st.wait(7);}
  for(const c of only)await st.frame(cams[c],`${prefix}-${j}-${c}.jpg`);}
await st.close();
