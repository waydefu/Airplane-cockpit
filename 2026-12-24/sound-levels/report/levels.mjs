// LUFS of every place and state with the project's own tables and mix. node levels.mjs <src folder> <weights.json>
import {readFileSync} from "node:fs";import {pathToFileURL} from "node:url";
const src=pathToFileURL(process.argv[2]+"/"),W=JSON.parse(readFileSync(process.argv[3])),from=f=>import(new URL(f,src).href);
const {LOOPS,ambientLevels,apuLevel}=await from("audio-samples.mjs"),{wayTo,openness,speechLevel,VOICE,FIRST_HEAD}=await from("mix-logic.mjs"),{loudness}=await from("loudness-logic.mjs");
const {operate,advance,initialState}=await from("sim.mjs"),{writeOutsidePose}=await from("views-outside.mjs"),{DEFAULTS}=await from("ui.mjs");
export const VOL=DEFAULTS.volume;
const op=(s,...ids)=>{for(const i of ids)operate(s,i);return s;},run=(s,t)=>{for(let i=0;i<t;i+=.25)advance(s,.25);return s;};
const S={cold:()=>initialState(),ext:()=>run(op(S.cold(),"BatteryBtn1","BatteryBtn2","ExtPwrBtn"),3),apuG:()=>run(op(S.ext(),"APUMasterBtn","APUStartBtn"),72),packsG:()=>run(op(S.apuG(),"APUBleedBtn"),12),
 eng:()=>{const s=S.packsG();op(s,"LFuelTank1Btn","LFuelTank2Btn","RFuelTank1Btn","RFuelTank2Btn","ExtPwrBtn");s.externalConnected=false;s.engineMode=1;s.ground.services={};s.ground.startClearance=true;return s;},
 one:()=>run(op(S.eng(),"Rcutoff"),70),idleApu:()=>run(op(S.one(),"Lcutoff"),75),idle:()=>run(op(S.idleApu(),"APUBleedBtn","APUMasterBtn"),220),
 start35:()=>{const s=op(S.eng(),"Lcutoff");while(s.engines[0].n2<35)advance(s,.25);return s;},
 apu:()=>{const s=S.apuG();s.externalConnected=false;return s;},packs:()=>{const s=S.packsG();s.externalConnected=false;return s;},
 idleL1:()=>{const s=S.idle();s.doors.L1=1;return s;},takeoff:()=>{const s=S.idle();for(const e of s.engines)Object.assign(e,{n1:84,n2:95});return s;}};
export const states=Object.fromEntries(["cold","ext","apu","packs","start35","idle","idleL1","takeoff"].map(k=>[k,S[k]()]));
export const views=["inside","outFrontLeft","outFront","outEngine","outWing","outTail","outTerminal"];
const ear=(v,a)=>{const e=[];writeOutsidePose(e,v,a);return e.slice(0,6);};
export function parts(s,v,{aspect=16/9,phone=false,vol=VOL,level={}}={}){
  const place=v==="inside"?0:1,at=place?ear(v,aspect):null,open=openness(s),amb=ambientLevels("clear",17.5,place),list=[],K=phone?"phone":"all";
  const add=(name,sample,gain,src,bus)=>{if(gain>0){const way=src?{...wayTo(src,at,open,FIRST_HEAD)}:undefined;if(way)way.gain*=place?level[src.replace(/\d$/,"")]??1:1;list.push({name,src,weight:W[sample][K],gain:gain*vol[bus],way});}};
  for(const [n,l] of Object.entries(LOOPS)){const bus=l.bus||"cockpit",g=l.hear?l.hear(s).level*(l.leak&&!place?open:l.place[place]):amb[n]||0;add(n,l.sample,g*l.gain,l.from,bus);}
  if(["available","cooling"].includes(s.apu.phase))add("apu","apu",apuLevel(s.apuN/100),"apu","cockpit");
  return list;
}
export const lufs=(s,v,o)=>loudness(parts(s,v,o))+20*Math.log10(VOL.master);
export {loudness,speechLevel,VOICE};
if(process.argv[4]==="now"){for(const phone of [false,true]){console.log(phone?"above 300 Hz":"all");for(const [k,s] of Object.entries(states))console.log(k.padEnd(8),views.map(v=>lufs(s,v,{phone}).toFixed(1).padStart(6)).join(" "));}
 for(const k of ["cold","ext","apu","packs","idle"])console.log(k,views.map(v=>v+": "+parts(states[k],v).map(p=>[p.name,loudness([p])-1.94]).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([n,l])=>n+" "+l.toFixed(1)).join(", ")).join("\n   "));}
