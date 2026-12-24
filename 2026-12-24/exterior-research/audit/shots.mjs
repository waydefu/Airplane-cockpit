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
 // low sun side
 nose:{time:LOW,from:parked,p:[-6.2,-1.2,4.2],t:[-1.2,-.6,.6],fov:40},
 probes:{time:LOW,from:parked,p:[-2.6,-1.3,4.2],t:[-.4,-.7,1.6],fov:30},
 skin:{time:LOW,from:parked,p:[8.5,.6,6.9],t:[5.5,.3,1.9],fov:45},
 door:{time:LOW,from:parked,p:[1.2,-.1,6],t:[2.6,-.2,1.9],fov:36},
 inlet:{time:LOW,from:parked,p:[5.4,-1.7,7.6],t:[8.8,-2.1,5.7],fov:36},
 exhaust:{time:LOW,from:parked,p:[17,-2.3,8],t:[12.6,-2.0,5.7],fov:36},
 wingtop:{time:LOW,from:parked,p:[22,3.2,9],t:[14.5,-.9,8],fov:45},
 wingunder:{time:DAY,from:parked,p:[21,-3.1,12],t:[15.5,-1,7.5],fov:45},
 belly:{time:DAY,from:parked,p:[6,-3.2,4],t:[13,-2.2,0],fov:45},
 gear:{time:DAY,from:parked,p:[12.6,-3.1,7.2],t:[15,-2.7,3.8],fov:36},
 sharkday:{time:LOW,from:parked,p:[16.5,-.2,21.5],t:[20.3,.8,17.2],fov:36},
 tailcone:{time:LOW,from:parked,p:[38,-.6,7],t:[32.5,1.3,0],fov:45},
 beacon:{time:DUSK,from:live,p:[3,2.6,7],t:[9,.6,0],fov:50,flash:1},
 shark:{time:NIGHT,from:()=>night(),p:[16.5,-.2,21.5],t:[20.3,.8,17.2],fov:36,flash:1},
 logo:{time:NIGHT,from:()=>night({dark:1}),p:[44,-1.5,14],t:[31,3,0],fov:42},
 frontdry:{time:NIGHT,from:()=>night(),p:[-24,-2.4,5],t:[4,-1,0],fov:40},
 sidedry:{time:NIGHT,from:()=>night(),p:[-14,2.5,16],t:[4,-2,1],fov:45},
 frontrain:{time:NIGHT,weather:"rain",from:()=>night(),p:[-24,-2.4,5],t:[4,-1,0],fov:40}
};
const names=process.argv.slice(2).length?process.argv.slice(2):Object.keys(list),q0=list[names[0]];
const st=await stage({width:960,height:540,state:q0.from(),time:q0.time,weather:q0.weather||"scattered",crew:false,settle:15});
let before=q0;
for(const n of names){const q=list[n];
  if(q!==q0){await st.set({time:q.time,weather:q.weather||"scattered",state:q.from(),crew:false});await st.wait(q.weather!==before.weather||q.time!==before.time?6:1);}before=q;
  // flash: step through a period and keep two pictures
  const pose={p:q.p,t:q.t,fov:q.fov};
  await st.frame({...pose,dt:.1},n+".jpg");
  if(q.flash)for(let i=0;i<14;i++)await st.frame({...pose,dt:.04},`${n}-f${i}.jpg`);
  console.log(n,Date.now());}
await st.close();
