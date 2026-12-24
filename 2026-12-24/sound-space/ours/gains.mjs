import {writeFileSync} from "node:fs";
const S=process.env.A320_WORK+"/step7/src/";
const {initialState,operate,advance,selectPosition,operateDoor,requestService}=await import(S+"sim.mjs");
const {LOOPS,ambientLevels,readAudioState,apuLevel,apuRate}=await import(S+"audio-samples.mjs");
const {wayTo,openness,SOURCES}=await import(S+"mix-logic.mjs");
const {views}=await import(S+"views.mjs"),{outsideViews,writeOutsidePose}=await import(S+"views-outside.mjs");
const run=(s,t)=>{for(let i=0;i<t;i+=.25)advance(s,.25);};
const VOL={master:.8,cockpit:.9,ambient:.6,atc:.9,chatter:.6};
const cold=()=>initialState();
const ext=()=>{const s=cold();for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])operate(s,id);run(s,3);return s;};
const apu=()=>{const s=ext();operate(s,"APUMasterBtn");operate(s,"APUStartBtn");run(s,72);operate(s,"ExtPwrBtn");console.log(requestService(s,"power"));run(s,120);return s;};
const packs=()=>{const s=apu();operate(s,"APUBleedBtn");run(s,20);return s;};
const start1=(n2,door)=>{const s=packs();if(door)operateDoor(s,door);run(s,40);selectPosition(s,"eng_mode",2);operate(s,"Lcutoff");while(s.engines[0].n2<n2)advance(s,.25);return s;};
const both=(...doors)=>{const s=packs();for(const d of doors){operateDoor(s,d);}run(s,60);selectPosition(s,"eng_mode",2);operate(s,"Rcutoff");run(s,80);operate(s,"Lcutoff");run(s,80);selectPosition(s,"eng_mode",1);operate(s,"APUBleedBtn");operate(s,"APUMasterBtn");run(s,220);return s;};
const pump=()=>{const s=ext();operate(s,"YellowElecPumpBtn");s.hydraulics.yellowElecPump=true;return s;};
const ptu=()=>{const s=both();s.hydraulics.ptuRunning=true;return s;};
const flap=()=>{const s=both();run(s,5);s.flapLever=2;run(s,2);return s;};
const states={cold:[cold()],ext:[ext()],apu:[apu()],packs:[packs()],start1_motor:[start1(15)],start1_lit:[start1(35)],idle2:[both()],idle2_L1:[both("L1")],idle2_R1:[both("R1")],idle2_cargo:[both("cargoFwd","cargoAft","cargoBulk")],
  cold_rain:[cold(),"rain"],ext_rain:[ext(),"rain"],idle2_rain:[both(),"rain"],ptu_idle2:[ptu()],flap_idle2:[flap()],ypump_ext:[pump()]};
const ears={inside:null};
for(const [shape,a] of [["land",16/9],["port",.46]])for(const id of Object.keys(outsideViews)){const e=[];writeOutsidePose(e,id,a);ears[id+"/"+shape]=e.slice(0,6);}
export function components(s,weather,ear){
  const open=openness(s),place=ear?1:0,list=[],amb=ambientLevels(weather||"clear",17.5,place);
  const add=(name,row,level,rate)=>{if(!(level>0))return;const w=row.from in SOURCES?wayTo(row.from,ear,open):null;list.push({name,sample:row.sample,amp:level*row.gain*VOL[row.bus||"cockpit"]*VOL.master,rate,way:w});};
  for(const [name,row] of Object.entries(LOOPS)){
    if(!row.hear){add(name,row,amb[name],1);continue;}
    const {level,rate}=row.hear(s);add(name,row,level*(row.leak&&!place?open:row.place[place]),rate);
  }
  const h=readAudioState(s);if(h.apu!=="off")add("apu",{sample:"apu",gain:1,from:"apu"},apuLevel(h.apuN),apuRate(h.apuN));
  return list;
}
const out={ears,views:Object.fromEntries(Object.entries(views).map(([k,v])=>[k,[...v.p,...v.t]])),states:{},extra:{},SOURCES};
for(const [n,[s,w]] of Object.entries(states)){
  console.log(n,s.apu.phase,s.engines.map(e=>e.phase+" "+e.n2.toFixed(0)).join(),"ext",s.externalConnected,"packs",s.bleedPsi,JSON.stringify(s.doors),"open",openness(s));
  out.states[n]={};for(const [e,p] of Object.entries(ears))out.states[n][e]=components(s,w,p);
}
// orbit: camera carried round its target by ±90 degrees, idle2
const s=states.idle2[0];
for(const [e,p] of Object.entries(ears))if(p)for(const deg of [-90,-45,45,90,180]){const a=deg*Math.PI/180,dx=p[0]-p[3],dz=p[2]-p[5];
  out.extra[e+"@"+deg]=components(s,"clear",[p[3]+dx*Math.cos(a)-dz*Math.sin(a),p[1],p[5]+dx*Math.sin(a)+dz*Math.cos(a),p[3],p[4],p[5]]);}
writeFileSync("gains.json",JSON.stringify(out));
