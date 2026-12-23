// SPDX-License-Identifier: GPL-2.0-only
// The small instrument windows: every glass of the model is accounted for, shows the simulated state or says that it
// does not, and any one of them can be missing.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {initialState,operate,advance,needsTick} from "../src/sim.mjs";
import {CONTROLS} from "../src/controls.mjs";
import {batteryVolts,hasAc,hasDc} from "../src/electrical-logic.mjs";
import {displayKind} from "../src/interaction.mjs";
import {COLORS,canWrite} from "../src/displays-pen-logic.mjs";
import {flightData} from "../src/flight-data-logic.mjs";
import {takeoffPlan} from "../src/takeoff-speeds-logic.mjs";
import {ISIS_INIT_SECONDS,isisReady} from "../src/standby-logic.mjs";
import {LIFT,SCREENS,SHEET,createWindows,paintScreen,screenChanged,screenText} from "../src/screens-logic.mjs";
import {TABLETS} from "../src/tablet-logic.mjs";
import {liftPane,packCells,paneArrays,paneHit,paneNormal} from "../src/glass-logic.mjs";
import {partText} from "../src/panel-names-logic.mjs";
import {press,run,withBothEngines} from "./aircraft-kit.mjs";

const scene={timeText:"06:30",localText:"14:30"};
const cold=()=>({...initialState(),scene});
const with_=(...ids)=>{const s=cold();press(s,...ids);return s;};
const BATTERIES=["BatteryBtn1","BatteryBtn2"];
const row=id=>SCREENS.find(r=>r.id===id);
// A canvas context that accepts every call.
const stub=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
function paint(id,s){const trace=[];paintScreen(stub(),row(id),s,{x:0,y:0,w:1,h:1},trace);return trace.map(t=>t.text);}

const MODEL=JSON.parse(fs.readFileSync(new URL("../public/assets/a320/cockpit-manifest.json",import.meta.url),"utf8")).parts;
test("panes lie exactly on their glass of the model",()=>{
  const box=part=>MODEL.find(p=>p.name===part);
  for(const {part,corners} of SCREENS.flatMap(r=>r.places))if(part)for(let i=0;i<3;i++){
    const {min,max}=box(part),values=corners.map(p=>p[i]);
    assert.ok(Math.abs(Math.max(...values)-max[i])<.0006&&Math.abs(Math.min(...values)-min[i])<.0006,part+" axis "+i);
  }
  // A tablet is one node with its holder, so only the difference between the two sides can be compared.
  const [left,right]=TABLETS.map(t=>t.corners),shift=box("EFB_fo").min[2]+box("EFB_cpt").max[2];
  for(const [i,k] of [[0,1],[1,0],[2,3],[3,2]])for(const [axis,want] of [[0,0],[1,0],[2,shift]])
    assert.ok(Math.abs(right[k][axis]-(axis===2?-1:1)*left[i][axis]-want)<.0006,"right tablet, corner "+k+" axis "+axis);
});
test("every glass of the cockpit model belongs to exactly one register",()=>{
  const parts=MODEL.map(p=>p.name);
  const glass=parts.filter(n=>/screen|display|canvas|^EFB|voltage|lcd/i.test(n));
  // Not a picture of its own: a lit copy of the clock's glass, reflections, the frame of the EFIS window (its opening is
  // listed as painted), the sun visor's head-up unit that is stowed, and the back of two main displays.
  const other=["clock_display_illuminated","EFB_cpt_glare","EFB_fo_glare","efis_display_foil","hud_screen","main_panel_screen","uecam.screen2"];
  const listed=[...Object.keys(displayKind),...SCREENS.flatMap(r=>r.places.map(p=>p.part)).filter(Boolean),...TABLETS.map(t=>t.part),...other];
  assert.deepEqual([...listed].sort(),[...glass].sort());
});
test("each window has all its data, a name of its own and room on the sheet",()=>{
  assert.equal(new Set(SCREENS.map(r=>r.id)).size,SCREENS.length);
  const cells=packCells(SCREENS,...SHEET),all=[...cells.values()];
  for(const [i,a] of all.entries()){
    assert.ok(a.x>=0&&a.y>=0&&a.x+a.w<=SHEET[0]&&a.y+a.h<=SHEET[1]);
    for(const b of all.slice(i+1))assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,"cells overlap");
  }
  for(const r of SCREENS){
    assert.ok(r.name&&r.places.length&&typeof r.lit==="function"&&typeof r.paint==="function",r.id);
    for(const p of r.places){
      assert.ok(p.part||p.painted,r.id);
      const [a,b,,d]=p.corners,w=Math.hypot(...a.map((v,i)=>v-b[i])),h=Math.hypot(...a.map((v,i)=>v-d[i]));
      assert.ok(Math.abs(w/h/(r.size[0]/r.size[1])-1)<.09,r.id+" would be stretched: "+(w/h).toFixed(2)+" "+(r.size[0]/r.size[1]).toFixed(2));
      assert.ok(paneNormal(p.corners).every(Number.isFinite));
      // Read from a seat: the glass faces aft or, overhead, down and aft; its top left is on the captain's side.
      assert.ok(a[2]>b[2],r.id+" is mirrored");assert.ok(p.corners[0][1]>.9?paneNormal(p.corners)[1]<0:paneNormal(p.corners)[1]>0,r.id+" faces the wrong way");
      assert.ok((p.lift??LIFT)<=.002,r.id+" floats in front of its frame");
    }
  }
});
test("cold aircraft: only the battery voltage can be read",()=>{
  const s=cold();
  for(const r of SCREENS)assert.equal(paint(r.id,s).length>0,/^battery/.test(r.id),r.id);
  assert.deepEqual(paint("battery1",s),["25.9","V"]);assert.equal(needsTick(s),false);
});
test("battery power brings the standby instrument and the clock, the rest waits for AC",()=>{
  const s=with_(...BATTERIES);assert.ok(hasDc(s)&&!hasAc(s));
  assert.deepEqual(SCREENS.filter(r=>paint(r.id,s).length).map(r=>r.id),["isis","clock","battery1","battery2"]);
  operate(s,"ExtPwrBtn");
  for(const r of SCREENS)assert.ok(paint(r.id,s).length,r.id);
});
test("windows without a system say so, and never show a number",()=>{
  const s=with_(...BATTERIES,"ExtPwrBtn");
  for(const r of SCREENS.filter(r=>r.unbuilt)){
    const words=paint(r.id,s);
    assert.ok(words.includes("未實作"),r.id);assert.ok(!words.some(w=>/\d/.test(w)),r.id);
    assert.match(screenText(r,s),/尚未實作/,r.id);assert.match(screenText(r,cold()),/沒有電力；.*尚未實作/,r.id);
  }
});
test("voltage follows charging, not the button alone",()=>{
  const s=cold();assert.equal(batteryVolts(s,0),25.9);
  press(s,"BatteryBtn1");assert.equal(batteryVolts(s,0),25.4);assert.equal(batteryVolts(s,1),25.9);
  press(s,"ExtPwrBtn");assert.equal(batteryVolts(s,0),28);assert.equal(batteryVolts(s,1),25.9,"a battery that is OFF is not charged");
  assert.match(screenText(row("battery1"),s),/28\.0 V（示意/);
});
test("the standby instrument needs 90 seconds from the first battery on, and starts again after a power loss",()=>{
  const s=with_("BatteryBtn1");
  assert.deepEqual(paint("isis",s),["SPD","ATT","ALT","INIT 90 S"]);
  run(s,30);press(s,"BatteryBtn2");run(s,59);assert.equal(isisReady(s),false);assert.match(screenText(row("isis"),s),/還要 1 秒/);
  run(s,1);assert.ok(isisReady(s));assert.equal(needsTick(s),false,"nothing left to wait for");
  assert.ok(paint("isis",s).includes("20"),"altitude 13 ft on a scale of 20 ft");
  press(s,"ExtPwrBtn",...BATTERIES);assert.ok(isisReady(s),"AC power feeds DC as well");
  press(s,"ExtPwrBtn");assert.equal(s.standby.isisSeconds,0);assert.deepEqual(paint("isis",s),[]);
  press(s,"BatteryBtn1");advance(s,ISIS_INIT_SECONDS/2);assert.equal(isisReady(s),false);
});
test("the standby instrument shows no selected target and no invented setting",()=>{
  const s=with_(...BATTERIES);run(s,95);Object.assign(s,{speed:211,heading:123,altitude:7000});
  const words=paint("isis",s);
  for(const v of ["211","123","7000","070"])assert.ok(!words.includes(v),v);
  assert.ok(words.includes("XX"));
  assert.deepEqual(paint("isis",{...s,scene:undefined}),words,"the scene has no say");
  for(const [name,flag] of [["height","ALT"],["airspeed","SPD"],["pitch","ATT"]])assert.ok(paint("isis",{...s,motion:{...s.motion,[name]:NaN}}).includes(flag),flag);
  Object.assign(s.motion,{phase:"climb",height:600,airspeed:90,groundSpeed:88,pitch:.2,seconds:60,plan:takeoffPlan(64000)});
  const now=flightData(s);assert.ok(paint("isis",s).includes(String(Math.round(now.alt/20)*20)));
  assert.match(screenText(row("isis"),s),new RegExp("機頭向上 11.5 度，速度 "+Math.round(now.ias)+" 節，高度 "+Math.round(now.alt/10)*10+" 呎"));
});
test("the clock shows UTC as printed on its glass, the time of the system display",()=>{
  const s=with_(...BATTERIES);
  assert.deepEqual(paint("clock",s),["06","30","00",":"]);assert.match(screenText(row("clock"),s),/UTC）06:30/);
  assert.deepEqual(paint("clock",{...s,scene:undefined}),[]);
});
test("a window is painted again exactly when something it shows has changed",()=>{
  let seed=11;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n;
  const s=cold(),seen=new Map(SCREENS.map(r=>[r,[]])),before=new Map();
  for(let step=0;step<3000;step++){
    if(rnd(3))operate(s,CONTROLS[rnd(CONTROLS.length)].id);else advance(s,rnd(60)/4);
    if(rnd(20)===0)Object.assign(s.motion,{height:rnd(9000)/10,airspeed:rnd(1000)/10,pitch:rnd(30)/100,roll:rnd(9)/100});
    for(const r of SCREENS){
      const now=JSON.stringify(paint(r.id,s)),changed=screenChanged(r,s,seen.get(r));
      if(now!==before.get(r))assert.ok(changed,r.id+" missed a change at step "+step);
      assert.equal(screenChanged(r,s,seen.get(r)),false);before.set(r,now);
    }
  }
  const all=withBothEngines();all.scene=scene;for(const r of SCREENS)screenChanged(r,all,seen.get(r));
  all.beacon=!all.beacon;all.speed++;for(const r of SCREENS)assert.equal(screenChanged(r,all,seen.get(r)),false,r.id);
});
test("only characters that the stroke letters know, or Chinese",()=>{
  for(const s of [cold(),with_(...BATTERIES),with_(...BATTERIES,"ExtPwrBtn"),(()=>{const s=withBothEngines();s.motion.height=-16;return s;})()])
    for(const r of SCREENS)for(const w of paint(r.id,s))assert.ok(canWrite(w)||/[\u4e00-\u9fff]/.test(w),r.id+": "+w);
  assert.ok(COLORS.dim);
});
test("any window can be left out without the others noticing",()=>{
  for(const without of SCREENS){
    const rest=SCREENS.filter(r=>r!==without),cells=packCells(rest,...SHEET);
    const a=paneArrays(rest.flatMap(r=>r.places.map(p=>({corners:p.corners,cell:cells.get(r.id)}))),...SHEET);
    assert.equal(a.index.length,rest.flatMap(r=>r.places).length*6);assert.ok(Math.max(...a.uv)<=1&&Math.min(...a.uv)>=0);
  }
});
/** A canvas context that knows where the next stroke would land: shifts, clips and open saves. */
function sheetStub(){
  let now={x:0,y:0,clips:0};const open=[],own={
    save(){open.push({...now});},restore(){now=open.pop()??now;},translate(x,y){now.x+=x;now.y+=y;},clip(){now.clips++;},
    setTransform(a,b,c,d,x,y){now.x=x;now.y=y;},fills:[],fillRect(x,y,w,h){own.fills.push([now.x+x,now.y+y,w,h,now.clips,own.fillStyle]);},get place(){return {...now,open:open.length};}
  };
  return new Proxy(own,{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
}
test("a window that fails goes dark alone: the others are painted in their own cells",()=>{
  const boom=()=>{throw new Error("broken");},faults={
    paint:{paint(p){p.clip(0,0,9,9,()=>{p.c.save();p.c.translate(70,70);p.c.setTransform(3,0,0,3,5,5);boom();});}},
    field:{fields:[["x",boom]]},lit:{lit:boom}
  };
  for(const [kind,fault] of Object.entries(faults))for(const victim of ["isis","clock","battery2"]){
    const c=sheetStub(),painted=new Map(),told=[];
    const rows=SCREENS.map(r=>r.id===victim?{...r,...fault}:{...r,paint(p,m){painted.set(r.id,c.place);r.paint(p,m);}});
    const windows=createWindows(rows,SHEET,(id,error)=>told.push(id+" "+error.message)),bad=rows.find(r=>r.id===victim),cell=windows.cells.get(victim);
    const s=with_(...BATTERIES,"ExtPwrBtn");
    assert.equal(windows.update(c,s),true);
    assert.deepEqual(told,[victim+" broken"],kind);
    assert.ok(c.fills.some(f=>f.join()===[cell.x,cell.y,cell.w,cell.h,0,COLORS.off].join()),kind+": "+victim+" is not dark");
    const inPlace=ids=>{for(const id of ids){const at=windows.cells.get(id),now=painted.get(id);assert.deepEqual(now,{x:at.x,y:at.y,clips:1,open:1},kind+" of "+victim+": "+id);}};
    const rest=SCREENS.map(r=>r.id).filter(id=>id!==victim);assert.deepEqual([...painted.keys()],rest);inPlace(rest);
    assert.deepEqual(c.place,{x:0,y:0,clips:0,open:0});
    // Later changes still arrive, and the broken one is neither tried nor reported again.
    painted.clear();run(s,95);press(s,"ExtPwrBtn");windows.update(c,s);assert.deepEqual(told,[victim+" broken"]);
    const again=["isis","battery1","battery2"].filter(id=>id!==victim);assert.ok(again.every(id=>painted.has(id)));inPlace(again);
    assert.match(windows.text(bad,s),/無法顯示/);assert.match(windows.text(rows.find(r=>r.id===again[0]),s),/：(?!無法顯示)/);
  }
});
test("a window whose explanation fails can still be seen",()=>{
  const told=[],rows=[{...row("clock"),tell(){throw new Error("broken");}}],windows=createWindows(rows,SHEET,id=>told.push(id)),c=sheetStub(),s=with_(...BATTERIES);
  assert.equal(windows.update(c,s),true);assert.match(windows.text(rows[0],s),/無法顯示/);assert.deepEqual(told,["clock"]);
  s.scene={...scene,timeText:"06:31"};assert.equal(windows.update(c,s),true);assert.equal(windows.update(c,s),false);
});
test("panes: hit from the front, in the right place, with triangles that face the crew",()=>{
  const corners=row("isis").places[0].corners,n=paneNormal(corners),[a,b,c,d]=liftPane(corners,.01);
  assert.ok(Math.abs((a[0]-corners[0][0])*n[0]+(a[1]-corners[0][1])*n[1]+(a[2]-corners[0][2])*n[2]-.01)<1e-9);
  for(const [u,v] of [[.1,.2],[.9,.8],[.5,.5]]){
    const at=corners[0].map((p,i)=>p+(corners[1][i]-p)*u+(corners[3][i]-p)*v),eye=at.map((p,i)=>p+n[i]*.4+(i===2?.05:0));
    const hit=paneHit(eye,at.map((p,i)=>p-eye[i]),corners);assert.ok(Math.abs(hit.u-u)<1e-6&&Math.abs(hit.v-v)<1e-6);
    assert.equal(paneHit(at.map((p,i)=>p-n[i]),n,corners),null,"from behind");
  }
  assert.equal(paneHit([0,0,0],[1,0,0],corners),null);
  const {position:p,index:[i,j,k]}=paneArrays([{corners:[a,b,c,d],cell:{x:0,y:0,w:1,h:1}}],1,1),P=q=>[...p.slice(q*3,q*3+3)],e1=P(j).map((v,x)=>v-P(i)[x]),e2=P(k).map((v,x)=>v-P(i)[x]);
  assert.ok((e1[1]*e2[2]-e1[2]*e2[1])*n[0]+(e1[2]*e2[0]-e1[0]*e2[2])*n[1]>0);
  assert.throws(()=>packCells([{id:"big",size:[900,10]}],512,512),/no room/);
});
test("the viewer hands taps on everything that is no control to the windows and tablets",()=>{
  const viewer=fs.readFileSync(new URL("../src/viewer.mjs",import.meta.url),"utf8");
  assert.match(viewer,/function touchPart\(name,x,y\)/);
  assert.ok(viewer.match(/touchPart\b/g).length>1,"nobody calls touchPart(): the tablets would not answer any more");
});
test("parts that look like keys answer a tap",()=>{
  assert.match(partText("駕駛艙結構",[-.08,.30,.185],[-.22,-.375,0]),/MCDU 按鍵尚未實作/);
  assert.match(partText("駕駛艙結構",[-.08,.30,-.185],[-.22,-.375,0]),/MCDU/);
  assert.equal(partText("駕駛艙結構",[0,.5,0],[0,1,0]),"");
  for(const name of Object.keys(displayKind))assert.match(partText(name,[0,0,0],[1,0,0]),/顯示/,name);
});
