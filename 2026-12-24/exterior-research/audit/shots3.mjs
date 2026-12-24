import fs from "node:fs";
const {stage}=await import(process.env.A320_WORK+"/film/stage.mjs");
const S=process.env.A320_WORK+"/step7/";
const kit=await import(S+"tests/aircraft-kit.mjs"),sim=await import(S+"src/sim.mjs");
const live=()=>{const s=kit.withBothEngines();kit.press(s,"BeaconLtSwtch");return s;};
const parked=()=>kit.onGroundPower();
const night=(o={})=>{const s=live();sim.selectPosition(s,"NavLogoLtSwtch",1);kit.press(s,"WingLtSwtch");sim.selectPosition(s,"StrobeLtSwtch",2);
  s.exteriorLights.landing[0]=s.exteriorLights.landing[1]=o.dark?0:2;s.exteriorLights.nose=o.dark?0:2;s.exteriorLights.turnoff=!o.dark;return s;};
const DAY=9.0,LOW=17.6,DUSK=18.45,NIGHT=20.5;
const list={
 navgreenday:{time:DAY,from:live,p:[16.6,.7,-18.6],t:[18.4,.55,-16.9],fov:24},
 navgreen:{time:NIGHT,from:()=>night({dark:1}),p:[16.6,.7,-18.6],t:[18.4,.55,-16.9],fov:24},
 navpair:{time:NIGHT,from:()=>night({dark:1}),p:[-6,-2,-30],t:[14,-.5,-12],fov:40},
 tailnight:{time:NIGHT,from:()=>night({dark:1}),p:[40,.4,2.5],t:[34.5,1.2,0],fov:30},
 wingscan:{time:NIGHT,from:()=>night({dark:1}),p:[2,1.2,7.5],t:[12,-.6,5],fov:45},
 darkside:{time:NIGHT,from:()=>night(),p:[34,-2,22],t:[14,-1,2],fov:42},
 ldglens:{time:DAY,from:()=>{const s=night();return s;},p:[10.5,-2.9,5.2],t:[14.3,-1.9,2.4],fov:32}
};
const names=process.argv.slice(2).length?process.argv.slice(2):Object.keys(list),q0=list[names[0]];
const st=await stage({width:960,height:540,state:q0.from(),time:q0.time,weather:q0.weather||"scattered",crew:false,settle:15});
let before=q0;
for(const n of names){const q=list[n];
  if(q!==q0){await st.set({time:q.time,weather:q.weather||"scattered",state:q.from(),crew:false});await st.wait(q.weather!==before.weather||q.time!==before.time?6:1);}before=q;
  // flash: step through a period and keep two pictures
  const pose={p:q.p,t:q.t,fov:q.fov};
  await st.frame({...pose,dt:.1},n+".jpg");
  if(q.flash)for(let i=0;i<24;i++)await st.frame({...pose,dt:.05},`${n}-f${i}.jpg`);
  console.log(n,Date.now());}
await st.close();
