// SPDX-License-Identifier: GPL-2.0-only
// The tablets: they run without the aircraft, tick only what is so, and any page can be missing.
import test from "node:test";
import assert from "node:assert/strict";
import {advance,initialState,operate,operateTablet,requestService,selectPosition} from "../src/sim.mjs";
import {controlById} from "../src/controls.mjs";
import {views,writePose,POSE_SIZE} from "../src/views.mjs";
import {DAY,NIGHT,NOTE,NOTE_ROOM,ROWS,tabPlaces} from "../src/tablet-kit-logic.mjs";
import {TABLETS_ON} from "../src/tablet-rules-logic.mjs";
import {PAGES,TABLET,TABLETS,paintTabletView,tabletView,touchTabletView} from "../src/tablet-logic.mjs";
import {paneNormal} from "../src/glass-logic.mjs";
import {boardAll} from "../src/load-logic.mjs";
import {plannedTakeoff} from "../src/departure-logic.mjs";
import {press,run,onGroundPower,withBothEngines} from "./aircraft-kit.mjs";

const scene={timeText:"06:30",localText:"14:30"};
const awake=(s=initialState())=>{s.scene=scene;operateTablet(s,{wake:true});return s;};
const stub=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:()=>{},set:(t,k,v)=>{t[k]=v;return true;}});
const words=view=>{const trace=[];paintTabletView(stub(),view,1024,trace);return trace.map(t=>t.text);};
const at=(view,x,y)=>touchTabletView(view,x/TABLET[0],y/TABLET[1]);
/** The middle of a tab. */
const tab=(view,id)=>{const i=view.tabs.findIndex(t=>t.id===id),{x,w}=tabPlaces(view.tabs)[i];return [x+w/2,55];};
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
  assert.deepEqual(view.tabs.map(t=>t.title),["航班","檢查單","地勤","離場","天氣","關於"]);
  for(const [i,{id,title}] of view.tabs.entries()){
    const touch=at(tabletView(s),...tab(view,id));assert.equal(touch.page,id);assert.match(operateTablet(s,touch),new RegExp(title));
    assert.equal(tabletView(s).tabs[i].current,true);
  }
  operateTablet(s,at(tabletView(s),...tab(view,"checklist")));
  for(let part=1;part<5;part++){operateTablet(s,at(tabletView(s),980,160));assert.equal(tabletView(s).part,part);}
  assert.equal(at(tabletView(s),980,160),null,"no sixth part");
  operateTablet(s,at(tabletView(s),50,160));assert.equal(tabletView(s).part,3);
  operateTablet(s,at(tabletView(s),980,50));assert.equal(tabletView(s).on,false);
});
test("the row of tabs has room for every page, a finger and the time",()=>{
  const places=tabPlaces(PAGES),end=places.at(-1).x+places.at(-1).w;
  places.forEach(({x,w},i)=>{
    assert.ok(w>=110,"as wide as the rows are high");assert.ok(w>=[...PAGES[i].title].length*42+30,"air around "+PAGES[i].title);
    if(i)assert.ok(Math.abs(x-places[i-1].x-places[i-1].w)<1e-6,"no gap");
  });
  assert.ok(end+5*.56*38+12<=1024-122,"the time stands between the last tab and 關閉");
  assert.ok(tabPlaces(PAGES.slice(0,3))[0].w>places[0].w,"fewer pages, wider tabs");
  assert.throws(()=>tabPlaces([...PAGES,...PAGES]),/放不下/,"too many pages are no silent loss");
});
test("rows are large enough for a finger and lead to controls that exist",()=>{
  for(const s of [awake(),awake(onGroundPower()),awake(withBothEngines()),awake({...withBothEngines(),flapLever:1})])for(const page of PAGES)for(let part=0;part<page.parts.length;part++){
    const view=show(s,page.id,part),wide=t=>[...t].reduce((n,ch)=>n+(ch.charCodeAt(0)>0x2e80?1:.56),0);
    assert.ok(wide(view.note)*NOTE<=NOTE_ROOM&&wide(view.title)*40<=NOTE_ROOM,"between the arrows: "+view.note);
    assert.ok(view.rows.length>0&&view.rows.length<=ROWS,page.id+" "+part);
    view.rows.forEach((row,i)=>{
      const touch=at(view,500,218+i*110+55);assert.deepEqual(touch,row.go?{go:row.go,title:row.label}:row.touch?{title:row.label,...row.touch}:null);
      if(row.touch?.part!==undefined)assert.ok(PAGES.find(({id})=>id===row.touch.of).parts[row.touch.part],"leads to a part that is there");
      if(row.go?.id)assert.ok(controlById(row.go.id),row.label);if(row.go?.view)assert.ok(views[row.go.view]);
      assert.ok(row.label&&row.value&&!/undefined|NaN/.test(row.value),row.label+" "+row.value);
      if(page.id!=="departure"||part!==1)assert.equal(typeof row.done,page.id==="checklist"?"boolean":"undefined");else assert.equal(row.touch,undefined,"the load sheet, see loadsheet.test.mjs");
      // 24 characters of 36 to 40 pixels would run into each other.
      assert.ok(wide(row.label)*40+wide(row.value)*36<1024-26-74-72,row.label+" "+row.value);
    });
  }
});
test("the checklist ticks what is so, and takes a tick back",()=>{
  const s=awake();
  assert.deepEqual(ticks(s,0),{"電池 1、2":false,"備用儀表":false,"交流電":false,"慣性系統":false,"停留煞車":true});
  press(s,"IR1ModeKnb","IR2ModeKnb","IR3ModeKnb");assert.equal(ticks(s,0)["慣性系統"],false,"selectors without power are not a working system");
  press(s,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");run(s,330);assert.equal(ticks(s,0)["慣性系統"],false,"still aligning");run(s,1);
  assert.deepEqual(Object.values(ticks(s,0)),[true,true,true,true,true]);
  press(s,"ExtPwrBtn","BatteryBtn2");
  assert.deepEqual(ticks(s,0),{"電池 1、2":false,"備用儀表":true,"交流電":false,"慣性系統":true,"停留煞車":true},"one battery keeps the units aligned");
  press(s,"BatteryBtn1");assert.equal(ticks(s,0)["慣性系統"],false);press(s,"BatteryBtn1");assert.equal(ticks(s,0)["慣性系統"],false,"they begin again");
});
test("the inertial row counts NAV only and leads to the selector that is missing",()=>{
  const s=awake(),row=()=>show(s,"checklist",0).rows.find(r=>r.label==="慣性系統"),state=()=>[row().value,row().done,row().go.id];
  press(s,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");assert.deepEqual(state(),["0／3 在 NAV",false,"IR1ModeKnb"]);
  selectPosition(s,"IR1ModeKnb",1);selectPosition(s,"IR2ModeKnb",2);selectPosition(s,"IR3ModeKnb",1);
  assert.deepEqual(state(),["2／3 在 NAV",false,"IR2ModeKnb"],"ATT gives no navigation");
  selectPosition(s,"IR2ModeKnb",1);const texts=[];
  for(let t=0;t<331;t+=.25){assert.deepEqual([row().done,row().go.id],[false,"IR1ModeKnb"]);if(texts.at(-1)!==row().value)texts.push(row().value);advance(s,.25);}
  assert.deepEqual(texts,[...[6,5,4,3,2].map(n=>"校準中，約 "+n+" 分鐘"),...[60,50,40,30,20,10].map(n=>"校準中，約 "+n+" 秒")],"the tablet is painted eleven times, not 331");
  assert.deepEqual(state(),["3／3 已校準",true,"IR1ModeKnb"]);
  press(s,"BatteryBtn1","BatteryBtn2","ExtPwrBtn");assert.deepEqual(state(),["等待供電",false,"IR1ModeKnb"]);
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
  requestService(s,"fuelling");run(s,155);assert.match(value(3,"加油"),/油管已接妥/);
  run(s,450);assert.equal(value(0,"燃油"),"11.0 公噸（示意）");
  requestService(s,"stairs");run(s,130);assert.equal(value(1,"左前登機門"),"已開啟");assert.equal(value(0,"艙門"),"1 個未關");
});
test("the departure page shows the plan that is flown, says 示意, and does not invent one",()=>{
  const s=awake(boardAll(withBothEngines())),rows=()=>Object.fromEntries(show(s,"departure",0).rows.map(r=>[r.label,r.value]));
  assert.match(tabletView(s).note,/檢查單/);assert.deepEqual([rows()["V1／VR／V2"],rows()["計畫"]],["XX",plannedTakeoff(s).refusal]);
  assert.match(tabletView(s).note,/後推到爬升為示範。計畫值示意，非性能計算/);assert.equal(tabletView(s).rows[0].go.id,"FlapsLever");
  selectPosition(s,"FlapsLever",1);const {plan}=plannedTakeoff(s);
  assert.equal(rows()["V1／VR／V2"],[plan.v1,plan.vr,plan.v2].join("／")+" 節");assert.match(rows()["目前重量"],/^6\d\.\d 公噸（示意）$/);assert.match(rows()["襟翼、推力"],/1\+F，FLX/);
  const {kg}=s.fuel;s.fuel.kg=[400,0,400];assert.match(rows()["計畫"],/燃油/);assert.equal(tabletView(s).rows[0].go,undefined,"the flap lever is right already");s.fuel.kg=kg;
  // The weather alone changes the plan as well.
  s.departure.conditions={wet:true,ceiling:450};const wet=plannedTakeoff(s).plan;assert.ok(wet.v1<plan.v1);assert.equal(rows()["V1／VR／V2"],[wet.v1,wet.vr,wet.v2].join("／")+" 節");assert.match(rows()["跑道 10"],/^濕/);
  s.departure.conditions={wet:false,ceiling:null};assert.match(rows()["跑道 10"],/^乾/);
  s.departure.conditions={wet:true,ceiling:null};assert.match(rows()["跑道 10"],/^濕/,"also when only the runway gets wet");s.departure.conditions={wet:false,ceiling:null};
  s.motion.plan=plan;selectPosition(s,"FlapsLever",3);assert.match(rows()["計畫"],/已固定/);assert.equal(rows()["V1／VR／V2"],[plan.v1,plan.vr,plan.v2].join("／")+" 節");
});
test("after dark the app has its night colours, darker but as easy to read",()=>{
  const s=awake(),darkAt=localText=>{s.scene={...scene,localText};return tabletView(s).dark;};
  assert.deepEqual(["05:14","05:15","14:30","18:59","19:00","23:59"].map(darkAt),[true,false,false,false,true,true]);s.scene={};assert.equal(tabletView(s).dark,false);
  const light=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  for(const [name,ink] of Object.entries({DAY,NIGHT}))for(const ground of ["body","bar","raised","now"])for(const text of ["text","name","soft","green","amber","accent"])
    assert.ok((light(ink[text])+.05)/(light(ink[ground])+.05)>=4.5,name+": "+text+" on "+ground);
  assert.ok(light(NIGHT.body)<light(DAY.body)&&light(NIGHT.text)<light(DAY.text));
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
test("a page that fails says so, and every other touch goes on working",()=>{
  for(const rows of [()=>{throw new Error("broken");},()=>null]){
    const s=awake(),told=[],pages=PAGES.map(p=>p.id==="ground"?{...p,rows}:p),look=()=>tabletView(s,pages,(what,error)=>told.push([what,error instanceof Error]));
    const go=id=>operateTablet(s,at(look(),...tab(look(),id)));go("ground");
    const view=look();assert.equal(view.tabs.find(t=>t.current).id,"ground");assert.deepEqual(told[0],["tablet ground",true]);
    assert.ok(words(view).includes("這一頁無法顯示"));assert.equal(at(view,500,270),null);
    operateTablet(s,at(view,960,160));assert.equal(look().part,1,"its parts can still be turned");
    told.length=0;
    go("about");assert.ok(words(look()).some(w=>w.includes("不是 Airbus")));
    go("checklist");told.length=0;assert.equal(look().rows.length,ROWS);assert.deepEqual(told,[],"the checklist is well");
    go("ground");operateTablet(s,at(look(),960,58));assert.equal(look().on,false);
  }
});
test("the switch for both tablets goes with the pages, and with it their views",()=>{
  assert.equal(TABLETS_ON,PAGES.length>0,"tablets without a page: set TABLETS_ON to false");
  assert.equal(TABLETS.length,TABLETS_ON?2:0);assert.equal("tablet" in views&&"tabletRight" in views,TABLETS_ON);
});
test("it says that it is a demonstration",()=>{
  const s=awake();
  assert.ok(words(show(s,"checklist",0)).some(w=>/非真實檢查單/.test(w)));
  const about=words(show(s,"about",0)).join(" ");for(const w of ["不是 Airbus","不可用於飛行","尚未實作"])assert.ok(about.includes(w),w);
});
// Pictures in CSS pixels with what the interface takes away: the dock on the right or at the bottom; the coach needs 104 px above
// the lower edge (its own 48, the message below it 38, margins 18). On a low picture nothing else is left free but a strip.
const PICTURES=[[914,411],[851,393],[1280,800],[1024,768],[411,914],[393,851],[360,740]],DOCK={side:76,bottom:64},COACH=104;
function onPicture(id,w,h){
  const [ex,ey,ez,tx,ty,tz,fov]=writePose(new Float64Array(POSE_SIZE),id,w/h),sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>a.map(v=>v/Math.hypot(...a));
  const eye=[ex,ey,ez],f=unit(sub([tx,ty,tz],eye)),r=unit([-f[2],0,f[0]]),u=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]],k=h/2/Math.tan(fov*Math.PI/360),broad=w>=h;
  return p=>{const q=sub(p,eye),z=dot(q,f);return [w/2-(broad?DOCK.side/2:0)+dot(q,r)/z*k,h/2-(broad?0:DOCK.bottom/2)-dot(q,u)/z*k];};
}
test("both glasses face their seats and lie whole, level and large in the free part of every picture",()=>{
  for(const [{corners},id] of [[TABLETS[0],"tablet"],[TABLETS[1],"tabletRight"]]){
    const n=paneNormal(corners),to=views[id].p.map((x,i)=>x-corners.reduce((sum,p)=>sum+p[i],0)/4);
    assert.ok((to[0]*n[0]+to[1]*n[1]+to[2]*n[2])/Math.hypot(...to)>.9,"seen from the front");
    for(const [w,h] of PICTURES){
      const what=id+" at "+w+"x"+h,broad=w>=h,[a,b,c,d]=corners.map(onPicture(id,w,h)),size=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
      for(const [x,y] of [a,b,c,d]){
        assert.ok(x>=0&&x<=w-(broad?DOCK.side:0),what+": x "+x.toFixed());
        assert.ok(y>=0&&y<=h-(broad?0:DOCK.bottom)-COACH,what+": under the coach, y "+y.toFixed());
        if(!broad)assert.ok(y>112,what+": under the buttons at the top");
      }
      for(const [p,q] of [[a,b],[d,c]])assert.ok(Math.abs((q[1]-p[1])/(q[0]-p[0]))<Math.tan(5*Math.PI/180),what+" is slanted");
      const finger=Math.min(size(a,d),size(b,c))*108/TABLET[1];assert.ok(finger>=(broad?Math.min(.09*h,50):.085*w),what+": touch areas of "+finger.toFixed(1));
    }
  }
});
