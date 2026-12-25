// SPDX-License-Identifier: GPL-2.0-only
import {WIND} from "../src/air-logic.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {initialState,operate,operateDoor,advance,hasAc,selectPosition} from "../src/sim.mjs";
import {CONTROLS} from "../src/controls.mjs";
import {DOOR_IDS} from "../src/doors-logic.mjs";
import {giveApu,press,run,startedApu,unitsAt,withApuBleed,withBothEngines} from "./aircraft-kit.mjs";
import {SD_PAGES} from "../src/displays-sd-logic.mjs";
import {flightData} from "../src/flight-data-logic.mjs";
import {plannedTakeoff} from "../src/departure-logic.mjs";
import {selectFlaps} from "../src/flight-controls-logic.mjs";
import {rejectTakeoff} from "../src/departure-logic.mjs";
import {advanceMotion} from "../src/motion-logic.mjs";
import {rolling,until} from "./motion-kit.mjs";
import {OTHERS_MS,REPAINT_MS,inMotion,nextRepaint,repaint,KINDS,DISPLAY_SIZE,FO_SPLIT_SIZE,COLORS,displayBytes,irFor,syncInputs,displayModel,paintDisplay,canWrite,sdPage,acSource,clockText,apuN} from "../src/displays-logic.mjs";
const scene={headingDeg:97.4,elevationFt:18,timeText:"14:32",icao:"RCSS"}; // heading and height of the scene are never shown
const PARKED={heading:187.25,altitude:10}; // stand 88, 187.22, and 13 ft, in the steps of the displays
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
  assert.deepEqual([m.airspeed,m.pitch,m.roll,m.altitude,m.heading,m.verticalSpeed],[30,0,0,PARKED.altitude,PARKED.heading,0]);assert.deepEqual([m.trend,m.radio,m.speeds],[0,0,null]);
  const p=paint("PFD",s);
  for(const v of ["211","7000","300"])assert.deepEqual(p.trace.filter(t=>t.text===v).map(t=>t.color),[COLORS.cyan],v);
  assert.ok(!p.has("ATT"));assert.ok(p.has("1 FD 2"));
  assert.ok(paint("PFD",nav({fd:[false,true]})).has("- FD 2"));
});
test("the scene has no say in heading and height, and a value that is no number gives a flag",()=>{
  const usual=k=>JSON.stringify(displayModel(k,nav()));
  for(const sc of [undefined,{},{headingDeg:NaN,elevationFt:null},{headingDeg:12,elevationFt:900}])for(const k of ["PFD","ND"])assert.equal(JSON.stringify(displayModel(k,nav({scene:sc}))),usual(k));
  const broken=(...names)=>{const s=nav();s.motion={...s.motion,...Object.fromEntries(names.map(n=>[n,NaN]))};return s;};
  assert.ok(paint("PFD",broken("heading")).has("HDG",COLORS.red));assert.ok(paint("ND",broken("heading")).has("HDG",COLORS.red));
  const p=paint("PFD",broken("height","pitch","airspeed","verticalSpeed"));for(const f of ["ALT","ATT","SPD","V","S"])assert.ok(p.has(f,COLORS.red),f);
  const buf=[],s=broken("height","pitch","airspeed","verticalSpeed","heading","groundSpeed");
  for(const k of ["PFD","ND"]){syncInputs(buf,k,s);assert.equal(syncInputs(buf,k,s),false,k+" is not painted for ever");}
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
    assert.deepEqual(m.flags,flags,what);assert.deepEqual([n.groundSpeed,n.flags.HDG,n.heading],[groundSpeed,flags.HDG,flags.HDG?null:PARKED.heading],what);
    for(const name of ["SPD","ATT","ALT","HDG"])assert.equal(p.has(name,COLORS.red),flags[name],what+" "+name);
    assert.equal(p.has("7000"),!flags.ALT,what);assert.equal(p.has("300"),!flags.HDG,what+": no target on a scale that is not there");
    assert.deepEqual([m.airspeed,m.altitude,m.heading],[flags.SPD?null:30,flags.ALT?null:PARKED.altitude,flags.HDG?null:PARKED.heading],what);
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
  assert.deepEqual([m.airspeed,m.pitch,m.altitude,m.heading,m.verticalSpeed],[30,0,PARKED.altitude,null,0]);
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
    ...[1,3].map(flapLever=>nav({flapLever})),airborne().s,(()=>{const f=airborne();until(f,s=>s.motion.height>900,300);f.s.motion.liftOff=50;return f.s;})(),
    ...[0,10,30,65.9,67].map(seconds=>giveApu(powered(),startedApu(seconds))),withApuBleed(),giveApu(powered({apuGenerator:false}),startedApu(67))];
  const engines=withBothEngines(),oneSide={...engines,busTie:false,generators:[false,true]};
  for(const page of SD_PAGES)states.push(powered({sdPage:page}),{...engines,sdPage:page},{...oneSide,sdPage:page});
  for(const s of states)for(const k of KINDS)for(const hold of [false,true]){
    const p=paint(k,s,"capt",hold);
    assert.ok(p.has("DEMO · NOT FOR FLIGHT"),k);
    for(const t of p.all)assert.ok(canWrite(t)||/[\u4e00-\u9fff]/.test(t),k+": "+t);
  }
});
/** Some moment of some take-off; it need not fit together. */
function fakeFlight(rnd){
  const phase=["parked","pushback","standing","roll","rotate","climb","accelerate","stopping","stopped","ended"][rnd(10)],flying=rnd(2)>0;
  return {phase,plan:rnd(3)?plannedTakeoff(make({flapLever:1+rnd(3)})).plan:rnd(2)&&phase!=="parked"?plannedTakeoff(make({flapLever:1})).plan:null,groundSpeed:rnd(900)/10,airspeed:rnd(1000)/10,accel:rnd(60)/10-3,
    height:flying?rnd(9000)/10:0,verticalSpeed:flying?rnd(200)/10:0,pitch:rnd(30)/100,roll:rnd(10)/100,gear:rnd(3)/2,seconds:rnd(200),liftOff:rnd(2)?rnd(150):null};
}
test("repaint is requested exactly when the model changes",()=>{
  // Walk through random operations; the input comparison must never miss a change of the model.
  const ids=CONTROLS.map(c=>c.id);
  let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
  const s=make(),seen={};
  for(let step=0;step<8000;step++){
    const op=rnd(25);
    if(op<14)operate(s,ids[rnd(ids.length)],rnd(2)?1:-1);
    else if(op<17)advance(s,rnd(80)/4);
    else if(op===17)operateDoor(s,DOOR_IDS[rnd(DOOR_IDS.length)]);
    else if(op===18){if(!hasAc(s)){s.externalConnected=true;if(!s.busTie)operate(s,"BusTieBtn");operate(s,"ExtPwrBtn");}}
    else if(op===19)s.sdPage=["",...SD_PAGES][rnd(SD_PAGES.length+1)];
    else if(op===20)s.motion={...s.motion,heading:rnd(700)/100,noseWheel:rnd(10)/10};
    else if(op===21){
      // Sometimes a whole new moment, mostly one single value of it, so that none can go unnoticed behind another.
      const moment=fakeFlight(rnd),names=Object.keys(moment);
      if(rnd(3)===0)Object.assign(s.motion,moment);
      else{const name=names[rnd(names.length)];if(name!=="phase"&&name!=="plan")s.motion[name]=moment[name];}
    }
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
// ---- in motion ----
/** Aligned units and everything on ground power's list that does not matter here; the flight goes on by itself. */
const airborne=(mass=64000)=>{const flight=rolling(mass),{s}=flight;Object.assign(s,{scene,ir:[1,1,1],inertial:unitsAt([1,1,1]),fd:[true,true],speed:211,heading:123,altitude:7000});return flight;};
const near=(value,exact,size,what)=>assert.ok(Math.abs(value-exact)<=size/2+1e-9,what+": "+value+" for "+exact);
test("all the way into the climb PFD, ND and standby data are those of flightData, and never a target",()=>{
  const flight=airborne();let seen=0;
  until(flight,s=>s.motion.phase==="ended",400,s=>{
    if(++seen%25)return;
    const d=flightData(s),m=displayModel("PFD",s),n=displayModel("ND",s),at=" at "+s.motion.seconds.toFixed(1)+" s";
    near(m.airspeed,Math.max(30,d.ias),.5,"speed"+at);near(m.altitude,d.alt,10,"altitude"+at);near(m.verticalSpeed,d.vs,50,"vertical speed"+at);near(m.pitch,d.pitch,.25,"pitch"+at);near(m.roll,d.roll,.25,"roll"+at);
    near((m.heading-d.headingMag+540)%360-180,0,.25,"heading"+at);near(n.groundSpeed,d.gs,1,"ground speed"+at);assert.equal(n.heading,m.heading);
    if(d.ralt<=2500)near(m.radio,d.ralt,10,"radio height"+at);else assert.equal(m.radio,null);
    if(d.tas<60)assert.equal(n.tas,null);else near(n.tas,d.tas,1,"true airspeed"+at);
    assert.deepEqual(n.wind,d.tas<100?null:{...WIND});
    if(m.trend)near(m.trend,d.accel*10,1,"trend"+at);else assert.ok(Math.abs(d.accel*10)<2.5||d.ias<30.3,"trend"+at);
    const {vertical}=d.modes,p=paint("PFD",s);assert.ok(["SRS","OP CLB"].includes(vertical),at);
    assert.deepEqual([m.selected.speed,m.selected.managed],[vertical==="SRS"?s.motion.plan.v2:null,true],at);
    assert.equal(p.has("示範不採用"),vertical==="OP CLB","in the climb it says that the FCU speed is not flown"+at);
    for(const v of ["123","7000"])for(const t of p.trace)if(t.text===v)assert.equal(t.color,COLORS.cyan,v);
    assert.ok(!p.has("211"),"an FCU speed that is not flown is no target"+at);
  });
  assert.ok(seen>5000);
});
test("the mode columns: only what the program really does, with its label, an unknown temperature as XX, and AP 1 last",()=>{
  const flight=airborne(),{s}=flight,modes=[];
  assert.ok(!paint("PFD",nav()).all.some(t=>/示範模式|SRS|RWY|FLX|A\/THR/.test(t)),"nothing on the stand");
  let last="";
  until(flight,s=>s.motion.phase==="ended",400,s=>{
    // As the departure will write it: the moment at which the wheels left the ground.
    if(s.motion.height>0)s.motion.liftOff??=s.motion.seconds;
    const p=paint("PFD",s),text=["MAN","FLX","THR CLB","SRS","OP CLB","RWY","RWY TRK","AP1","1 FD 2","A/THR"].filter(t=>p.has(t)).join(",");
    if(text===last)return;last=text;modes.push(text);
    assert.ok(p.has("示範模式，不是認證的自動飛行系統"));assert.equal(p.has("XX",COLORS.amber),p.has("FLX"));
    assert.equal(p.trace.find(t=>t.text==="A/THR").color,p.has("THR CLB")?COLORS.white:COLORS.cyan);
  });
  assert.deepEqual(modes,["MAN,FLX,SRS,RWY,1 FD 2,A/THR","MAN,FLX,SRS,RWY TRK,1 FD 2,A/THR","MAN,FLX,SRS,RWY TRK,AP1,1 FD 2,A/THR","THR CLB,OP CLB,RWY TRK,AP1,1 FD 2,A/THR"]);
  assert.ok(paint("PFD",airborne(76000).s).has("TOGA",COLORS.white));
  s.fd=[false,false];assert.ok(!paint("PFD",s).all.some(t=>/FD/.test(t)),"flight directors only when switched on");
  const given=airborne();until(given,s=>flightData(s).ias>90,60);rejectTakeoff(given.s);given.s.motion.phase="stopping";
  const p=paint("PFD",given.s);assert.ok(!p.has("SRS")&&!p.has("MAN")&&p.has("1 FD 2"));
});
test("planned speeds are those of the plan and say that they are no performance calculation",()=>{
  const s=nav();assert.equal(displayModel("PFD",s).speeds,null,"no take-off position of the flaps, no speeds");
  selectFlaps(s,1);const {plan}=plannedTakeoff(s),p=paint("PFD",s);
  assert.deepEqual(displayModel("PFD",s).speeds,{v1:plan.v1,vr:plan.vr,v2:plan.v2});
  for(const v of ["V1","VR","V2",String(plan.v1),"V 速度為示意","不是性能計算"])assert.ok(p.has(v),v);
  const e=paint("EWD",s);assert.ok(e.has("FLX",COLORS.cyan)&&e.has("XX",COLORS.amber)&&e.has("推力為示意"));
  // Once the roll has begun it is the plan that is flown, whatever the levers and the fuel say.
  const flown={...plan,v1:99};s.motion.plan=flown;assert.equal(displayModel("PFD",s).speeds.v1,99);s.motion.plan=null;assert.equal(displayModel("PFD",s).speeds.v1,plan.v1);
  s.fuel.kg=[400,0,400];assert.equal(displayModel("PFD",s).speeds,null);assert.ok(paint("EWD",s).has("燃油太少"));
  s.fuel.kg=[6000,0,6000];assert.ok(displayModel("PFD",s).speeds.v1>plan.v1,"more fuel, faster");
  assert.ok(paint("EWD",nav()).has("襟翼 1 到 3 後顯示"));
  const flight=airborne(),v1=flight.s.motion.plan.v1;until(flight,s=>flightData(s).ias>v1-20,60);
  assert.ok(paint("PFD",flight.s).has("1",COLORS.cyan),"V1 has come onto the scale");until(flight,s=>s.motion.height>0,60);
  assert.equal(displayModel("PFD",flight.s).speeds,null,"done with them in the air");
});
test("E/WD: memo before the take-off, inhibit during it, rating with the N1 the program sets",()=>{
  const s=withBothEngines();Object.assign(s,{scene});
  let p=paint("EWD",s);for(const [t,c] of [["T.O",COLORS.green],["SIGNS",COLORS.green],[".....ON",COLORS.cyan],[".....T.O",COLORS.cyan],["其他項目未模擬",COLORS.dim]])assert.ok(p.has(t,c),t);
  s.seatbelts=true;s.noSmoking=1;selectFlaps(s,1);p=paint("EWD",s);assert.ok(p.has("SIGNS ON",COLORS.green)&&p.has("FLAPS T.O",COLORS.green)&&!p.has("SEAT BELTS"));
  const flight=airborne();let checked=0;
  until(flight,s=>s.motion.phase==="ended",400,s=>{
    if(++checked%50)return;
    if(s.motion.phase==="accelerate"&&s.engines[0].n1<77&&s.motion.seconds>100)assert.ok(Math.abs(displayModel("EWD",s).limitN1-s.engines[0].n1)<.6);
    const m=displayModel("EWD",s),high=["accelerate","ended"].includes(s.motion.phase);
    assert.deepEqual([m.takeoffMemo.length,m.memo.includes("T.O INHIBIT"),m.limit],[0,!high,high?"CLB":"FLX"]);
    if(s.motion.seconds>20&&!high)assert.ok(Math.abs(m.limitN1-m.n11)<.6,"the engines do what the display says: "+m.n11+" "+m.limitN1);
    assert.equal(sdPage(s),"ENG");
  });
  assert.ok(checked>5000);
});
test("system display: wheels after giving up, the gear and the chocks as they are, surfaces that the program moves",()=>{
  const wheel=o=>{const s=nav({sdPage:"WHEEL",parkingBrake:false});Object.assign(s.motion,o.motion);Object.assign(s.departure,o.departure);return {s,m:displayModel("ECAM",s),p:paint("ECAM",s)};};
  assert.ok(wheel({}).p.has("停留煞車已放開（有輪擋）"));assert.ok(wheel({departure:{chocks:false}}).p.has("停留煞車已放開"));
  assert.deepEqual([1,.7,0].map(gear=>wheel({motion:{gear}}).m.gear),[1,.5,0]);
  const stopped=withBothEngines();stopped.motion.phase="stopped";assert.equal(sdPage(stopped),"WHEEL");stopped.motion.phase="roll";assert.equal(sdPage(stopped),"ENG");
  const s=nav({sdPage:"F/CTL"}),buf=[];syncInputs(buf,"ECAM",s);s.airframe={...s.airframe,elevator:[12,12],rudder:10};assert.ok(syncInputs(buf,"ECAM",s));
  assert.deepEqual([displayModel("ECAM",s).elevatorUp,displayModel("ECAM",s).rudder],[12,10]);
});
test("in motion: one picture a frame, each kind at its own pace, nobody starves on a slow device",()=>{
  const kinds=["PFD","ND","EWD","ECAM","MCDU","ISIS","TABLET"],moving={motion:{phase:"roll",groundSpeed:9}};
  const play=(hz,seconds=20,change=()=>true)=>{
    const count=Object.fromEntries(kinds.map(k=>[k,0]));let most=0;
    const rows=kinds.map(kind=>({kind,at:-Infinity,paint(){if(!change(kind))return false;count[kind]++;inFrame++;return true;}}));let inFrame=0;
    for(let n=0;n<hz*seconds;n++){inFrame=0;const some=repaint(rows,moving,n*1000/hz);assert.equal(some,inFrame>0);most=Math.max(most,inFrame);}
    assert.equal(most,1);return Object.fromEntries(kinds.map(k=>[k,count[k]/seconds]));
  };
  const LIMITS={PFD:15,ND:10,EWD:5,ECAM:2,MCDU:2,ISIS:5,TABLET:2};
  for(const hz of [60,50,30,15]){const rate=play(hz);for(const k of kinds)assert.ok(rate[k]<=LIMITS[k]+.1,k+" "+rate[k]+" at "+hz);}
  const good=play(60);assert.ok(good.PFD>=11&&good.ND>=8&&good.EWD>=4&&good.ISIS>=4,JSON.stringify(good));
  const slow=play(15);for(const k of kinds)assert.ok(slow[k]>LIMITS[k]*.25,k+" "+slow[k]);
  assert.ok(play(60,20,k=>k==="ND").ND>=8,"what does not change takes nobody's turn");
  // Standing, or when the picture has come to its end, everything that changed is painted at once.
  for(const motion of [{phase:"standing",groundSpeed:0},{phase:"ended",groundSpeed:100}]){let n=0;repaint(kinds.map(kind=>({kind,at:0,paint:()=>{n++;return true;}})),{motion},1);assert.equal(n,kinds.length);}
  assert.equal(inMotion(initialState()),false);assert.equal(inMotion(moving),true);
  assert.equal(nextRepaint([{kind:"PFD",at:0},{kind:"TABLET",at:0}],60),null);assert.equal(nextRepaint([{kind:"PFD",at:0},{kind:"TABLET",at:0}],OTHERS_MS).kind,"PFD");
  assert.ok(REPAINT_MS.PFD<=4000/60&&REPAINT_MS.ND<=6000/60);
  // One that fails is heard of, but does not hold up the others.
  const rows=[{kind:"PFD",at:-Infinity,paint(){throw new Error("broken");}},{kind:"ND",at:-Infinity,paint:()=>true}];
  assert.throws(()=>repaint(rows,moving,1000),/broken/);assert.equal(repaint(rows,moving,1016),true);
});
test("each value of the movement alone brings a new picture, and a step too small to see brings none",()=>{
  const fresh=()=>{const s=nav();Object.assign(s.motion,{phase:"climb",plan:plannedTakeoff(make({flapLever:1})).plan,groundSpeed:80,airspeed:82,height:200,verticalSpeed:12,pitch:.2,heading:6.3,accel:.1,seconds:60,liftOff:40});return s;};
  const CASES=[["PFD","airspeed",83,82.0001],["PFD","accel",1.5,.1001],["PFD","height",210,200.001],["PFD","verticalSpeed",9,12.001],["PFD","pitch",.15,.20001],["PFD","roll",.1,.0001],["PFD","heading",6.2,6.30001],
    ["PFD","height",212,200.001],["ND","groundSpeed",85,80.001],["ND","airspeed",86,82.0001],["ND","heading",6.2,6.30001],["ND","phase","pushback","climb"]];
  for(const [kind,name,seen,unseen] of CASES){
    const s=fresh(),buf=[],model=()=>JSON.stringify(displayModel(kind,s));syncInputs(buf,kind,s);
    const before=model();s.motion[name]=unseen;assert.equal(syncInputs(buf,kind,s),false,kind+" "+name);assert.equal(model(),before);
    s.motion[name]=seen;assert.notEqual(model(),before,kind+" "+name);assert.equal(syncInputs(buf,kind,s),true,kind+" misses "+name);
  }
});
test("a real take-off asks for no more pictures than its numbers have steps",()=>{
  const flight=airborne(),buf={PFD:[],ND:[],EWD:[]},asked={PFD:0,ND:0,EWD:0};let steps=0;
  until(flight,s=>s.motion.phase==="ended",400,s=>{steps++;for(const k in buf)if(syncInputs(buf[k],k,s))asked[k]++;});
  assert.ok(asked.ND<steps*.1&&asked.EWD<steps*.6&&asked.PFD<steps*.9,JSON.stringify({steps,...asked}));
  const before=JSON.stringify(flight.s);advanceMotion(flight.s,.02);assert.equal(JSON.stringify(flight.s),before,"at the end the picture stands still");
});
test("texture budget: at most 10 MB, also with separate first officer screens",()=>{
  const base=KINDS.reduce((n,k)=>n+displayBytes(DISPLAY_SIZE[k]),0);
  assert.ok(base+2*displayBytes(FO_SPLIT_SIZE)<=10e6);
});
test("clock text",()=>{
  assert.equal(clockText("9:05"),"09 H 05");assert.equal(clockText("2026-01-01 14:32:10"),"14 H 32");assert.equal(clockText(undefined),"");
});
