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
 r_skin:{time:LOW,from:parked,p:[8.5,.6,-6.9],t:[5.5,.3,-1.9],fov:45},
 r_graze:{time:LOW,from:parked,p:[24.5,-.4,-5.2],t:[14,.2,-1.9],fov:40},
 r_door:{time:LOW,from:parked,p:[1.6,-.1,-5.4],t:[2.8,-.2,-1.9],fov:36},
 r_nose:{time:LOW,from:parked,p:[-6.2,-1.2,-4.2],t:[-1.2,-.6,-.6],fov:40},
 r_inlet:{time:LOW,from:parked,p:[5.4,-1.7,-7.6],t:[8.8,-2.1,-5.7],fov:36},
 r_wing:{time:LOW,from:parked,p:[24,3.4,-14],t:[15.5,-.6,-8.5],fov:45},
 r_shark:{time:LOW,from:parked,p:[17.4,.4,-20],t:[18.9,.7,-17.0],fov:36},
 r_rear:{time:LOW,from:parked,p:[30,-2,-10],t:[27,-.3,-1],fov:45},
 pit:{time:DAY,from:live,p:[-6.5,-3.3,2.2],t:[-.0,-2.7,0],fov:26},
 taillamp:{time:DAY,from:live,p:[37.2,1.5,1.6],t:[34.5,1.2,0],fov:36},
 beaconlens:{time:DUSK,from:live,p:[9.8,2.9,-2.2],t:[13,2.1,0],fov:36,flash:1},
 beaconfar:{time:DUSK,from:live,p:[-14,-2.6,-16],t:[8,-.4,0],fov:40,flash:1},
 sharkclose:{time:NIGHT,from:()=>night(),p:[16.6,.7,18.6],t:[18.4,.55,16.9],fov:36},
 nosegear:{time:NIGHT,from:()=>night(),p:[-8,-2.7,1.6],t:[1.8,-2.6,0],fov:24},
 headon:{time:NIGHT,from:()=>night(),p:[-34,-2.2,0],t:[0,-1.2,0],fov:38},
 taxionly:{time:NIGHT,from:()=>{const s=night({dark:1});s.exteriorLights.nose=1;s.exteriorLights.turnoff=true;return s;},p:[-22,-2.2,9],t:[2,-1.6,0],fov:40},
 rootnight:{time:NIGHT,from:()=>night(),p:[4,-2.6,6.5],t:[14,-1.6,1.5],fov:45},
 rearrain:{time:NIGHT,weather:"rain",from:()=>night(),p:[43,-2.6,13],t:[22,-.8,1],fov:42,flash:1},
 siderain:{time:NIGHT,weather:"rain",from:()=>night(),p:[-14,-1.8,17],t:[4,-2,1],fov:45}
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
