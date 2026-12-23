// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {initialState,operate,operateDoor,advance,hasAc,selectPosition} from "../src/sim.mjs";
import {CONTROLS} from "../src/controls.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import {giveApu,press,run,startedApu,unitsAt,withApuBleed,withBothEngines} from "./aircraft-kit.mjs";
import {SD_PAGES} from "../src/displays-sd-logic.mjs";
import {KINDS,DISPLAY_SIZE,FO_SPLIT_SIZE,COLORS,displayBytes,irFor,syncInputs,displayModel,paintDisplay,canWrite,sdPage,acSource,clockText,apuN} from "../src/displays-logic.mjs";
const scene={headingDeg:97.4,elevationFt:18,timeText:"14:32",icao:"RCSS"};
const make=(o={})=>({...initialState(),scene,...o});
const powered=(o={})=>make({externalPower:true,batteries:[true,true],...o});
/** With the units as they are `seconds` after their selectors were turned: by then everything is aligned. */
const nav=({seconds=331,...o}={})=>{const ir=o.ir||[1,1,1];return powered({fd:[true,true],...o,ir,inertial:unitsAt(ir,seconds)});};
// A canvas context that accepts every call.
const stub=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
function paint(kind,state,side="capt",hold=false){
  const trace=[];paintDisplay(stub(),displayModel(kind,state,side,hold),DISPLAY_SIZE[kind],trace);
  return {trace,all:trace.map(t=>t.text),has:(text,color)=>trace.some(t=>t.text===text&&(!color||t.color===color))};
}
test("without AC power every display is dark",()=>{
  for(const s of [make(),make({batteries:[true,true]}),giveApu(make({batteries:[true,true]}),startedApu(40))])
    for(const k of KINDS){assert.equal(displayModel(k,s).on,false);assert.equal(paint(k,s).trace.length,0);}
});
test("PFD and ND show red flags, no data and no targets while ADIRS is off",()=>{
  const p=paint("PFD",powered({speed:211,altitude:7000,heading:123}));
  for(const f of ["ATT","SPD","ALT","HDG"])assert.ok(p.has(f,COLORS.red),f);
  for(const v of ["211","7000","123"])assert.ok(!p.has(v),v);
  const n=paint("ND",powered());
  assert.ok(n.has("HDG",COLORS.red));assert.ok(n.has("MAP NOT AVAIL",COLORS.red));assert.ok(!n.has("0"));
});
test("with ADIRS NAV the PFD shows the parked state, and FCU values only as cyan targets",()=>{
  const s=nav({speed:211,altitude:7000,heading:300}),m=displayModel("PFD",s);
  assert.deepEqual([m.airspeed,m.pitch,m.roll,m.altitude,m.heading,m.verticalSpeed],[30,0,0,18,97,0]);
  const p=paint("PFD",s);
  for(const v of ["211","7000","300"])assert.deepEqual(p.trace.filter(t=>t.text===v).map(t=>t.color),[COLORS.cyan],v);
  assert.ok(!p.has("ATT"));assert.ok(p.has("1 FD 2"));
  assert.ok(paint("PFD",nav({fd:[false,true]})).has("- FD 2"));
});
test("missing scene data gives flags instead of invented heading or altitude",()=>{
  for(const sc of [undefined,{},{headingDeg:NaN,elevationFt:null}]){
    const p=paint("PFD",nav({scene:sc}));
    assert.ok(p.has("HDG",COLORS.red));assert.ok(p.has("ALT",COLORS.red));assert.ok(!p.has("ATT"));
    assert.ok(paint("ND",nav({scene:sc})).has("HDG",COLORS.red));
  }
});
test("captain and first officer sides follow their own ADIRS",()=>{
  const s=nav({ir:[1,0,1]});
  assert.equal(displayModel("PFD",s,"capt").flags.ATT,false);
  assert.equal(displayModel("PFD",s,"fo").flags.ATT,true);
});
test("while the units align, PFD and ND get their data one after the other",()=>{
  const flagged={SPD:true,ATT:true,ALT:true,"V/S":true,HDG:true},air={...flagged,SPD:false,ALT:false,"V/S":false},all={...air,ATT:false,HDG:false};
  const times=[[0,flagged,null],[2.99,flagged,null],[3,air,null],[29.99,air,null],[30,{...air,ATT:false},null],[299.99,{...air,ATT:false},null],[300,all,null],[330.99,all,null],[331,all,0]];
  for(const [seconds,flags,groundSpeed] of times){
    const s=nav({seconds,speed:211,altitude:7000,heading:300}),m=displayModel("PFD",s),n=displayModel("ND",s),p=paint("PFD",s),what=seconds+" s";
    assert.deepEqual(m.flags,flags,what);assert.deepEqual([n.groundSpeed,n.flags.HDG,n.heading],[groundSpeed,flags.HDG,flags.HDG?null:97],what);
    for(const name of ["SPD","ATT","ALT","HDG"])assert.equal(p.has(name,COLORS.red),flags[name],what+" "+name);
    assert.equal(p.has("7000"),!flags.ALT,what);assert.equal(p.has("300"),!flags.HDG,what+": no target on a scale that is not there");
    assert.deepEqual([m.airspeed,m.altitude,m.heading],[flags.SPD?null:30,flags.ALT?null:18,flags.HDG?null:97],what);
    assert.equal(paint("ND",s).has("慣性系統校準中"),flags.HDG,what+": the ND says why");
    assert.ok(paint("MCDU",s).has(seconds<331?"ALIGN":"NAV",seconds<331?COLORS.white:COLORS.green),what);
  }
});
test("PFD and ND are painted again exactly when something of the alignment shows, and each side by itself",()=>{
  const paints=kind=>{const buf=[],at=[];for(let t=0;t<=340;t+=.25)if(syncInputs(buf,kind,nav({seconds:t})))at.push(t);return at;};
  assert.deepEqual(paints("PFD"),[0,3,30,300]);assert.deepEqual(paints("ND"),[0,300,331]);assert.deepEqual(paints("MCDU"),[0,331]);
  // The co-pilot's unit was switched on 10 s later: the sides differ exactly while one is ahead of the other.
  const sides=t=>{const s=nav();s.inertial=[...unitsAt([1],t),...unitsAt([1],Math.max(0,t-10)),...unitsAt([1],t)];return s;},apart=[];
  for(let t=10;t<=345;t++)if(irFor(sides(t),"capt")!==irFor(sides(t),"fo"))apart.push(t);
  assert.deepEqual(apart,[...[10,11,12],...Array.from({length:10},(_,i)=>30+i),...Array.from({length:10},(_,i)=>300+i),...Array.from({length:10},(_,i)=>331+i)]);
  for(let t=10;t<=345;t++){
    const s=sides(t),look=side=>JSON.stringify([displayModel("PFD",s,side),displayModel("ND",s,side)]);
    if(irFor(s,"capt")===irFor(s,"fo"))assert.equal(look("capt"),look("fo"),"one picture for both sides at "+t+" s");
  }
});
test("ATT keeps attitude and air data, but no heading and no ground speed",()=>{
  const s=nav({ir:[2,1,0],heading:300}),m=displayModel("PFD",s),p=paint("PFD",s),n=paint("ND",s);
  assert.deepEqual(m.flags,{SPD:false,ATT:false,ALT:false,"V/S":false,HDG:true}); // the vertical speed is then barometric
  assert.deepEqual([m.airspeed,m.pitch,m.altitude,m.heading,m.verticalSpeed],[30,0,18,null,0]);
  assert.ok(p.has("HDG",COLORS.red)&&!p.has("ATT"));assert.ok(!p.has("300"),"no target on a scale that is not there");
  assert.ok(n.has("HDG",COLORS.red)&&n.has("MAP NOT AVAIL",COLORS.red)&&n.has("ATT 模式：航向輸入未實作",COLORS.amber));
  assert.equal(displayModel("ND",s).groundSpeed,null);
  assert.equal(displayModel("ND",s,"fo").groundSpeed,0,"the other side has its own unit");assert.ok(!paint("ND",s,"fo").has("HDG",COLORS.red));
  const list=paint("MCDU",s);assert.ok(list.has("ATT",COLORS.white)&&list.has("NAV",COLORS.green)&&list.has("ATT 的航向輸入未實作，只有姿態"));
  for(const k of ["PFD","ND","MCDU"]){
    const buf=[];
    for(const position of [0,1,2])assert.equal(syncInputs(buf,k,nav({ir:[position,1,1]})),true,k+" is painted again when the knob turns");
  }
});
test("E/WD shows engine values only while the engine computer has power, and lists only real memos",()=>{
  const p=paint("EWD",nav({parkingBrake:true,seatbelts:true}));
  assert.equal(p.trace.filter(t=>t.text==="XX"&&t.color===COLORS.amber).length,8,"N1, N2, EGT and FF of two engines");
  assert.deepEqual(p.all.filter(t=>/^\d/.test(t)),["6000"],"fuel on board is the only number");
  const ready=paint("EWD",nav({engineMode:1}));
  assert.ok(!ready.has("XX"));assert.equal(ready.all.filter(t=>t==="0.0").length,4);
  for(const m of ["PARK BRK","SEAT BELTS"])assert.ok(p.has(m,COLORS.green));
  assert.ok(!p.has("APU AVAIL"));assert.ok(!p.has("EXT PWR"),"not an E/WD memo");
  const apu=withApuBleed();press(apu,"APUBleedBtn");
  assert.ok(paint("EWD",apu).has("APU AVAIL",COLORS.green));
  press(apu,"APUBleedBtn");const bleed=paint("EWD",apu);
  assert.ok(bleed.has("APU BLEED",COLORS.green));assert.ok(!bleed.has("APU AVAIL"),"BLEED replaces AVAIL");
  assert.ok(!paint("EWD",nav({parkingBrake:false})).has("PARK BRK"));
});
test("SD: APU page from MASTER ON until AVAIL, and on it what the APU really does",()=>{
  const s=powered(),note=text=>assert.ok(paint("ECAM",{...s,sdPage:"APU"}).has(text),text+" at "+JSON.stringify(s.apu)),open=()=>paint("ECAM",{...s,sdPage:"APU"}).has("FLAP OPEN",COLORS.green);
  assert.equal(sdPage(s),"DOOR");note("APU 關閉");assert.equal(open(),false);
  press(s,"APUMasterBtn");assert.equal(sdPage(s),"APU");note("進氣門打開中，尚未按下 START");assert.equal(open(),false);
  const later=structuredClone(s);run(later,20);assert.ok(paint("ECAM",later).has("尚未按下 START"));assert.ok(paint("ECAM",later).has("FLAP OPEN"));
  press(s,"APUStartBtn");note("進氣門打開中，還沒轉動（簡化模擬）");run(s,20);note("啟動中（簡化模擬）");assert.equal(open(),true);
  run(s,47);press(s,"APUBleedBtn");run(s,1);note("運轉中（簡化模擬）");
  press(s,"APUMasterBtn");note("冷卻運轉中（簡化模擬）");assert.equal(open(),true);assert.equal(apuN(s),100);assert.ok(!paint("ECAM",{...s,sdPage:"APU"}).has("AVAIL"));
  assert.equal(sdPage(s),"DOOR","nobody has to watch the cool-down");
  run(s,121.25);note("停轉中（簡化模擬）");assert.equal(s.apuN,73.75);assert.equal(apuN(s),72);
  press(s,"APUMasterBtn");assert.equal(sdPage(s),"APU");
});
test("SD: DOOR after the start, ELEC by its key, source follows the simulation",()=>{
  const start=giveApu(powered(),startedApu(20+1.5+22.5));assert.equal(start.apuN,50.5);
  assert.equal(sdPage(start),"APU");
  assert.ok(paint("ECAM",start).has("50",COLORS.green));
  assert.ok(!paint("ECAM",start).has("AVAIL"));
  const done=giveApu(powered(),startedApu(67));
  assert.equal(sdPage(done),"DOOR");assert.equal(sdPage(done,true),"APU");
  assert.ok(paint("ECAM",done,"capt",true).has("AVAIL",COLORS.green));
  assert.equal(acSource(done),"EXT");
  assert.equal(acSource({...done,externalPower:false}),"APU");
  const elec=o=>({...done,sdPage:"ELEC",...o});
  assert.equal(displayModel("ECAM",elec({externalPower:false})).feeding,true);
  assert.ok(paint("ECAM",elec({batteries:[true,false]})).has("OFF",COLORS.white));
  assert.equal(displayModel("ECAM",elec({externalPower:false,externalConnected:false})).external,false);
});
test("MCDU says in Chinese that its functions are not implemented",()=>{
  const p=paint("MCDU",nav({ir:[1,0,0]}));
  assert.equal(p.all.filter(t=>t==="未實作").length,4);
  assert.ok(p.has("NAV",COLORS.green));assert.ok(p.has("EXT PWR",COLORS.green));
});
test("every powered page carries the demo mark and uses only drawable characters",()=>{
  const states=[powered(),nav(),nav({seconds:0}),nav({seconds:200}),nav({ir:[2,2,2]}),nav({scene:{headingDeg:359.7,elevationFt:-40,timeText:"9:05"},altitude:49000,heading:0}),
    ...[0,10,30,65.9,67].map(seconds=>giveApu(powered(),startedApu(seconds))),withApuBleed(),giveApu(powered({apuGenerator:false}),startedApu(67))];
  const engines=withBothEngines(),oneSide={...engines,busTie:false,generators:[false,true]};
  for(const page of SD_PAGES)states.push(powered({sdPage:page}),{...engines,sdPage:page},{...oneSide,sdPage:page});
  for(const s of states)for(const k of KINDS)for(const hold of [false,true]){
    const p=paint(k,s,"capt",hold);
    assert.ok(p.has("DEMO · NOT FOR FLIGHT"),k);
    for(const t of p.all)assert.ok(canWrite(t)||/[\u4e00-\u9fff]/.test(t),k+": "+t);
  }
});
test("repaint is requested exactly when the model changes",()=>{
  // Walk through random operations; the input comparison must never miss a change of the model.
  const ids=CONTROLS.map(c=>c.id);
  let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
  const s=make(),seen={};
  for(let step=0;step<4000;step++){
    const op=rnd(25);
    if(op<14)operate(s,ids[rnd(ids.length)],rnd(2)?1:-1);
    else if(op<17)advance(s,rnd(80)/4);
    else if(op===17)operateDoor(s,DOOR_IDS[rnd(DOOR_IDS.length)]);
    else if(op===18){if(!hasAc(s)){s.externalConnected=true;if(!s.busTie)operate(s,"BusTieBtn");operate(s,"ExtPwrBtn");}}
    else if(op===19)s.sdPage=["",...SD_PAGES][rnd(SD_PAGES.length+1)];
    else if(op===20)s.scene={...s.scene,headingDeg:rnd(3600)/10};
    else if(op===21)s.scene={...s.scene,elevationFt:rnd(300)};
    else if(op===22)s.scene={...s.scene,timeText:rnd(24)+":"+String(rnd(60)).padStart(2,"0")};
    else if(op===23)s.externalConnected=!!rnd(4);
    else{for(const id of ["IR1ModeKnb","IR2ModeKnb"])if(rnd(3))selectPosition(s,id,1);advance(s,[3,30,300,331][rnd(4)]);}
    for(const k of KINDS)for(const side of ["capt","fo"]){
      const key=k+side,e=seen[key]||={buf:[],json:""},json=JSON.stringify(displayModel(k,s,side));
      const changed=syncInputs(e.buf,k,s,side);
      if(json!==e.json)assert.ok(changed,key+" missed a change at step "+step);
      assert.equal(syncInputs(e.buf,k,s,side),false);
      e.json=json;
    }
  }
});
test("things that are not visible do not cause a repaint",()=>{
  const same=(kind,a,b)=>{const buf=[];syncInputs(buf,kind,a);return !syncInputs(buf,kind,b);};
  assert.ok(same("PFD",powered({heading:10}),powered({heading:20})),"flagged PFD ignores the FCU");
  assert.ok(same("PFD",nav(),nav({beacon:true,last:"x",scene:{...scene,timeText:"14:33",headingDeg:97.1}})));
  assert.ok(same("ECAM",make(),make({batteries:[true,true]})),"dark SD");
  const start=powered();press(start,"APUMasterBtn","APUStartBtn");let n=0;const buf=[];
  while(start.apuStarting){if(syncInputs(buf,"ECAM",start))n++;advance(start,1/60);}
  assert.equal(n,51,"flap closed, flap open, then the speed in steps of 2 %");
});
test("texture budget: at most 10 MB, also with separate first officer screens",()=>{
  const base=KINDS.reduce((n,k)=>n+displayBytes(DISPLAY_SIZE[k]),0);
  assert.ok(base+2*displayBytes(FO_SPLIT_SIZE)<=10e6);
});
test("clock text",()=>{
  assert.equal(clockText("9:05"),"09 H 05");assert.equal(clockText("2026-01-01 14:32:10"),"14 H 32");assert.equal(clockText(undefined),"");
});
