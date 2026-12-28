// node shots2.mjs port tag [names] [times: day,overcast,dusk,night]
import {open,shot} from "./h.mjs";const [port,tag,only="",when="day",tier="high"]=process.argv.slice(2);
export const views={near:{from:[1420,172,1.7],to:[1405,150,0]},near5:{from:[1420,176,5],to:[1395,140,0]},runway:{from:[1000,27,1.7],to:[1015,50,0]},runway5:{from:[1000,24,5],to:[1060,60,0]},cockpit:{from:[1300,184,5.3],to:[1240,170,1.5]},far:{from:[1420,230,40],to:[1350,80,0]}};
views.street={from:[1300,900,30],to:[1300,1050,0]};views.trees={from:[1300,-1500,200],to:[1300,-1900,60]};views.city={from:[1300,900,120],to:[1300,2500,0]};views.hills={from:[1300,-1500,500],to:[1300,-6000,150]};views.dep={from:[3500,300,300],to:[5000,300,0]};
views.top={from:[1300,260,1500],to:[1300,250,0],fov:55};views.top2={from:[600,260,1500],to:[600,250,0],fov:55};views.low={from:[1000,31,.9],to:[1003,38,0]};
const W={day:{time:11,weather:"clear"},overcast:{time:11,weather:"cloudy"},dusk:{time:18.1,weather:"few"},night:{time:20.5,weather:"clear"},rain:{time:11,weather:"rain"}};
const {b,p}=await open(+port,{aa:true,w:1440,h:810,tier});
await shot(p,views.near,'out/warm.png');await p.evaluate(()=>{for(let i=0;i<12;i++)T.step(1);});
for(const t of when.split(",")){await shot(p,{...views.runway5,...W[t]},'out/warm.png');await shot(p,{...views.near,...W[t]},'out/warm.png');for(const [n,v] of Object.entries(views))if(only?only.split(",").includes(n):!/top|low/.test(n)){await shot(p,{...v,...W[t]},`out/${n}-${t}-${tag}.png`);}}
await b.close();
