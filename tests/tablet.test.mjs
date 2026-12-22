// SPDX-License-Identifier: GPL-2.0-only
// The tablets: they run without the aircraft, tick only what is so, and any page can be missing.
import test from "node:test";
import assert from "node:assert/strict";
import {initialState,operate,operateTablet,requestService,selectPosition} from "../src/sim.mjs";
import {controlById} from "../src/controls.mjs";
import {views,writePose,POSE_SIZE} from "../src/views.mjs";
import {ROWS} from "../src/tablet-kit-logic.mjs";
import {PAGES,TABLET,TABLETS,paintTabletView,tabletView,touchTabletView} from "../src/tablet-logic.mjs";
import {paneNormal} from "../src/glass-logic.mjs";
import {press,run,onGroundPower,withBothEngines} from "./aircraft-kit.mjs";

const scene={timeText:"06:30",localText:"14:30"};
const awake=(s=initialState())=>{s.scene=scene;operateTablet(s,{wake:true});return s;};
const stub=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
const words=view=>{const trace=[];paintTabletView(stub(),view,1024,trace);return trace.map(t=>t.text);};
const at=(view,x,y)=>touchTabletView(view,x/TABLET[0],y/TABLET[1]);
const show=(s,page,part)=>{operateTablet(s,{page,title:page});operateTablet(s,{part,title:"part"});return tabletView(s);};
const ticks=(s,part)=>Object.fromEntries(show(s,"checklist",part).rows.map(r=>[r.label,r.done]));

test("asleep it shows the time and how to wake it, whatever the aircraft does",()=>{
  const s={...initialState(),scene};
  assert.deepEqual(words(tabletView(s)),["14:30","點一下開啟"]);assert.deepEqual(at(tabletView(s),500,300),{wake:true});
  assert.match(operateTablet(s,{wake:true}),/示意/);assert.ok(tabletView(s).on,"it needs no power from the aircraft");
  assert.ok(words(tabletView({...initialState()})).includes("--:--"));
});
test("every place that can be touched leads where it says",()=>{
  const s=awake();let view=tabletView(s);
  assert.deepEqual(view.tabs.map(t=>t.title),["檢查單","地勤","關於"]);
  for(const [i,tab] of view.tabs.entries()){
    const touch=at(tabletView(s),i*216+100,50);assert.equal(touch.page,tab.id);assert.match(operateTablet(s,touch),new RegExp(tab.title));
    assert.equal(tabletView(s).tabs[i].current,true);
  }
  operateTablet(s,at(tabletView(s),100,50));
  for(let part=1;part<4;part++){operateTablet(s,at(tabletView(s),980,160));assert.equal(tabletView(s).part,part);}
  assert.equal(at(tabletView(s),980,160),null,"no fifth part");
  operateTablet(s,at(tabletView(s),50,160));assert.equal(tabletView(s).part,2);
  operateTablet(s,at(tabletView(s),980,50));assert.equal(tabletView(s).on,false);
});
test("rows are large enough for a finger and lead to controls that exist",()=>{
  for(const s of [awake(),awake(onGroundPower()),awake(withBothEngines())])for(const page of PAGES)for(let part=0;part<page.parts.length;part++){
    const view=show(s,page.id,part);assert.ok(view.rows.length>0&&view.rows.length<=ROWS,page.id+" "+part);
    view.rows.forEach((row,i)=>{
      const touch=at(view,500,116+100+i*108+54);assert.deepEqual(touch,row.go?{go:row.go,title:row.label}:null);
      if(row.go?.id)assert.ok(controlById(row.go.id),row.label);if(row.go?.view)assert.ok(views[row.go.view]);
      assert.ok(row.label&&row.value&&!/undefined|NaN/.test(row.value),row.label+" "+row.value);
      assert.equal(typeof row.done,page.id==="checklist"?"boolean":"undefined");
      // 24 characters of 36 to 40 pixels would run into each other.
      const wide=t=>[...t].reduce((n,ch)=>n+(ch.charCodeAt(0)>0x2e80?1:.56),0);
      assert.ok(wide(row.label)*40+wide(row.value)*36<1024-26-74-72,row.label+" "+row.value);
    });
  }
});
test("the checklist ticks what is so, and takes a tick back",()=>{
  const s=awake();
  assert.deepEqual(ticks(s,0),{"電池 1、2":false,"備用儀表":false,"交流電":false,"慣性系統":false,"停留煞車":true});
  press(s,"IR1ModeKnb","IR2ModeKnb","IR3ModeKnb");assert.equal(ticks(s,0)["慣性系統"],false,"selectors without power are not a working system");
  press(s,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");run(s,91);
  assert.deepEqual(Object.values(ticks(s,0)),[true,true,true,true,true]);
  press(s,"ExtPwrBtn","BatteryBtn2");
  assert.deepEqual(ticks(s,0),{"電池 1、2":false,"備用儀表":true,"交流電":false,"慣性系統":false,"停留煞車":true});
});
test("nothing after the start is ticked before the engines run",()=>{
  const s=awake(onGroundPower());assert.ok(!Object.values(ticks(s,2)).some(Boolean));
  const running=awake(withBothEngines());assert.deepEqual(Object.values(ticks(running,2)),[true,true,true,true,true]);
  assert.equal(ticks(running,3)["引擎 1、2"],false);
  selectPosition(running,"FlapsLever",1);run(running,10);assert.equal(ticks(running,3)["襟翼"],false);
  selectPosition(running,"FlapsLever",0);assert.equal(ticks(running,3)["襟翼"],false,"the lever is not the wing");
  run(running,30);assert.equal(ticks(running,3)["襟翼"],true);
});
test("a row leads to what is still open",()=>{
  const s=awake(),first=()=>show(s,"checklist",0).rows[0].go.id;
  assert.equal(first(),"BatteryBtn1");operate(s,"BatteryBtn1");assert.equal(first(),"BatteryBtn2");
  const pumps=()=>show(s,"checklist",1).rows[0].go.id;
  assert.equal(pumps(),"LFuelTank1Btn");operate(s,"LFuelTank1Btn");assert.equal(pumps(),"LFuelTank2Btn");
});
test("the ground page tells what the crew is doing now",()=>{
  const s=awake(onGroundPower()),value=(part,label)=>show(s,"ground",part).rows.find(r=>r.label===label).value;
  assert.equal(value(0,"外部電源"),"使用中");assert.equal(value(3,"加油"),"尚未呼叫");assert.equal(value(0,"燃油"),"6.0 公噸（示意）");
  requestService(s,"fuelling");run(s,20);assert.match(value(3,"加油"),/油管已接妥/);
  run(s,60);assert.equal(value(0,"燃油"),"11.0 公噸（示意）");
  requestService(s,"stairs");run(s,25);assert.equal(value(1,"左前登機門"),"已開啟");assert.equal(value(0,"艙門"),"1 個未關");
});
test("a page can be left out, and the tablet still works without any",()=>{
  const s=awake();
  for(const page of PAGES){
    operateTablet(s,{page:page.id,title:page.title});
    const view=tabletView(s,PAGES.filter(p=>p!==page));
    assert.equal(view.tabs.length,PAGES.length-1);assert.ok(view.rows.length&&view.tabs[0].current);words(view);
  }
  assert.equal(tabletView(s,[]).on,false);
});
test("it says that it is a demonstration",()=>{
  const s=awake();
  assert.ok(words(show(s,"checklist",0)).some(w=>/非真實檢查單/.test(w)));
  const about=words(show(s,"about",0)).join(" ");for(const w of ["不是 Airbus","不可用於飛行","尚未實作"])assert.ok(about.includes(w),w);
});
test("both glasses face their seats, and the views fit them on every shape of screen",()=>{
  for(const [{corners},id] of [[TABLETS[0],"tablet"],[TABLETS[1],"tabletRight"]]){
    const n=paneNormal(corners),centre=[0,1,2].map(i=>corners.reduce((sum,p)=>sum+p[i],0)/4),v=views[id];
    const to=v.p.map((x,i)=>x-centre[i]),distance=Math.hypot(...to);
    assert.ok((to[0]*n[0]+to[1]*n[1]+to[2]*n[2])/distance>.99,"seen squarely");
    for(const [w,h] of [[915,412],[412,915],[1024,768],[768,1024]]){
      const pose=writePose(new Float64Array(POSE_SIZE),id,w/h),half=Math.tan(pose[6]*Math.PI/360)*distance;
      assert.ok(half*w/h>.12,"width at "+w+"x"+h);assert.ok(half>.09,"height at "+w+"x"+h);
    }
  }
});
