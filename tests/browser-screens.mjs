// SPDX-License-Identifier: GPL-2.0-only
// The small instrument windows and the tablets in the real 3D view: what a tap on the glass answers from cold to
// powered, the tablet's pages, the way from a row to its control, that neither the guide nor a subtitle covers a row,
// the number of draws and stillness; that the page turns with the phase of the flight, but not away from what the user has
// chosen, and that 天氣 follows the weather outside; then the same with a broken window and a broken page.
//   SMOKE_LAYOUT=desktop|phone (default: both)   SMOKE_PARTS=windows,pages,faults (default: all)
import assert from "node:assert/strict";
import {SCREENS} from "../src/screens-logic.mjs";
import {PAGES,TABLET,TABLETS} from "../src/tablet-logic.mjs";
import {initialRest} from "../src/tablet-phase-logic.mjs";
import {REPORTED} from "../src/air-logic.mjs";
import {PIECES,ROLES,heading,weakness} from "../src/chatter-scripts.mjs";
import {SCENARIOS,ROLES as SPEAKERS} from "../src/atc.mjs";
import {arrived,browser,deckPoint,errors,LAYOUTS,wantedLayouts,enter,expectReady,settled,sheet,skip,tabOf,tapTwice,text,view} from "./browser-kit.mjs";

const MAX_DRAWS={desktop:55,phone:45}; // all passes at the cheapest level; 52 and 42 when this was written
const countDraws=page=>page.addInitScript(()=>{
  globalThis.drawCalls=0;const p=WebGL2RenderingContext.prototype;
  for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){const real=p[name];p[name]=function(...a){globalThis.drawCalls++;return real.apply(this,a);};}
});
/**
 * Waits with reduced motion until nothing has been drawn for three seconds, half a minute at most. After a change of the
 * weather the sky fades, on a slow machine for longer than any fixed wait. Before that the airport must have arrived: each
 * part of it is drawn when it comes, on a slow machine many seconds after the one before. What keeps drawing fails the check that follows.
 * A second only counts when the page had its turn to draw twice: a busy computer can hold back a picture that is due for longer than three.
 */
async function comesToRest(page){
  await page.emulateMedia({reducedMotion:"reduce"});await settled(page);
  let before=-1;for(let i=0,quiet=0;i<30&&quiet<3;i++){const now=await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(drawCalls)))));quiet=now===before?quiet+1:0;before=now;await page.waitForTimeout(1000);}
}
const [LEFT,RIGHT]=TABLETS.map(t=>t.corners),SENTENCES=["把 1 號慣性系統轉到 NAV，開始校準","把 3 號慣性系統轉到 NAV，校準時先做別的","接通 APU 引氣，提供啟動引擎的壓縮空氣","兩具引擎都穩定了，把 ENG MODE 轉回 NORM"];
/** All that can be said, as the subtitle shows it. */
const SPOKEN=[...PIECES.map(p=>({tag:heading(p),lines:p.lines,who:l=>ROLES[l.role].label,weak:l=>weakness(p,l)})),...SCENARIOS.map(s=>({tag:"",lines:s.lines,who:l=>SPEAKERS[l.role].label,weak:()=>""}))]
  .flatMap(p=>p.lines.flatMap(l=>l.cues.map(cue=>[p.tag,p.who(l),p.weak(l),cue.zh,cue.en])));
/**
 * Every row, tab and arrow of a tablet that has just been chosen lies clear of the guide, of the readouts at their
 * longest, of the buttons at the top and of every subtitle, also while a reply is awaited and a message is on show.
 */
async function expectClear(page,id,corners){
  const places=[];
  for(let row=0;row<5;row++)for(const x of [50,280,512,740,985])places.push([x,218+row*110+55]);
  for(const p of PAGES)places.push(tabOf(p.id));places.push([960,55],[70,164],[512,164],[954,164]);
  const points=[];for(const [x,y] of places)points.push(await deckPoint(page,id,on(corners,x/TABLET[0],y/TABLET[1])));
  const covered=await page.evaluate(({points,sentences,spoken})=>{
    const $=id=>document.getElementById(id),found=[],put=(id,text)=>{$(id).textContent=text;$(id).hidden=!text;};
    const coach=$("coach"),dock=document.querySelector(".dock").getBoundingClientRect(),side=dock.height>dock.width;
    if(coach.hidden)return ["the guide is not shown"];
    const readouts={powerReadout:"AC POWER",apuReadout:"STOPPING 45%",irsReadout:"2 NAV 1 ATT",enginesReadout:"2/2 慢車"},before={};
    for(const [id,text] of Object.entries({...readouts,coachText:$("coachText").textContent,targetInfo:"平板已開啟（示意內容，不是航空公司的軟體）"})){before[id]=$(id).textContent;$(id).textContent=text;}
    const check=(els,what)=>{for(const el of els){
      const box=el.getBoundingClientRect(),name=el.id||el.className;if(!box.width)continue;
      if(box.left<0||box.top<0||box.right>(side?dock.left:innerWidth)||box.bottom>(side?innerHeight:dock.top))found.push(name+" leaves its place: "+what);
      for(const {x,y,hit} of points)if(hit!=="world"||x>=box.left&&x<=box.right&&y>=box.top&&y<=box.bottom)found.push(`${name} covers ${Math.round(x)},${Math.round(y)}: ${what}`);
    }};
    for(const sentence of [before.coachText,...sentences]){$("coachText").textContent=sentence;check([coach,...document.querySelectorAll(".topline > *, #placeButton")],sentence);}
    const box=$("subtitle"),stop=$("subtitleStop");box.hidden=false;
    for(const words of spoken)for(const wait of ["","等待回覆…"]){
      [...words,wait].forEach((text,i)=>put(["subtitleTag","subtitleWho","subtitleWeak","subtitleZh","subtitleEn","subtitleWait"][i],text));
      check([box,coach,$("targetInfo")],words[3]+wait);
      const at=stop.getBoundingClientRect();if(at.height<44||document.elementFromPoint(at.left+at.width/2,at.top+at.height/2)!==stop)found.push("the button that ends it cannot be pressed: "+words[3]);
    }
    box.hidden=true;for(const [id,text] of Object.entries(before))$(id).textContent=text;
    return found;
  },{points,sentences:SENTENCES,spoken:SPOKEN});
  assert.deepEqual(covered,[],id+" at "+JSON.stringify(page.viewportSize()));
}
/** The brightest spot in the middle of a glass, 0 to 255; the frame of the model around and between its windows does not count. */
async function brightest(page,id,corners){
  const a=await deckPoint(page,id,on(corners,.3,.44)),b=await deckPoint(page,id,on(corners,.7,.58)),x=Math.ceil(Math.min(a.x,b.x)),y=Math.ceil(Math.min(a.y,b.y));
  const shot=(await page.screenshot({clip:{x,y,width:Math.max(1,Math.floor(Math.abs(a.x-b.x))),height:Math.max(1,Math.floor(Math.abs(a.y-b.y)))}})).toString("base64");
  return page.evaluate(async shot=>{
    const image=await createImageBitmap(await (await fetch("data:image/png;base64,"+shot)).blob()),c=new OffscreenCanvas(image.width,image.height).getContext("2d");
    c.drawImage(image,0,0);return Math.max(...c.getImageData(0,0,image.width,image.height).data.filter((_,i)=>i%4!==3));
  },shot);
}
const on=([a,b,,d],u,v)=>a.map((x,i)=>x+(b[i]-x)*u+(d[i]-x)*v);

const glass=(name,place=0)=>on(SCREENS.find(r=>r.id===name).places[place].corners,.5,.5);
const at=(corners,px,py)=>on(corners,px/TABLET[0],py/TABLET[1]);
/** What a tester does on a page: {tap(view, point, twice) → what the page says, press(...controls), moved(): the view has been left}. */
function hands(page,touch){
  let seat="";
  return {
    moved(){seat="";},
    async press(...ids){for(const id of ids)await page.evaluate(id=>document.querySelector(`[data-control="${id}"]`).click(),id);await page.waitForTimeout(700);},
    async tap(id,point,twice=false){
      if(seat!==id){await view(page,id);seat=id;}
      await page.evaluate(()=>{document.querySelector("#targetInfo").textContent="";});
      const {x,y,hit}=await deckPoint(page,id,point);assert.equal(hit,"world","covered or outside the picture in "+id);
      if(twice)await tapTwice(page,touch,{x,y});else if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
      await page.waitForFunction(()=>document.querySelector("#targetInfo").textContent!=="",null,{timeout:8000});
      if(twice)await page.waitForTimeout(300);
      return text(page,"targetInfo");
    }
  };
}

const parts={
  async windows(layout,options,touch){
    const page=await enter(options,{coach:true,routes:countDraws});await expectReady(page);
    const {tap,press,moved}=hands(page,touch),left=LEFT,right=RIGHT;

    // Cold aircraft: the batteries can be read, everything else is dark and says why.
    assert.match(await tap("power",glass("battery1")),/BAT 1 電壓：25\.9 V（示意/);
    assert.match(await tap("main",glass("isis")),/ISIS）：沒有電力/);
    const {x,y}=await deckPoint(page,"main",glass("isis")),clip={x:x-9,y:y-9,width:18,height:18},dark=await page.screenshot({clip});
    await press("BatteryBtn1","BatteryBtn2");
    assert.match(await tap("main",glass("isis")),/初始化中，還要 (?:8|9)\d 秒/);
    assert.notDeepEqual(await page.screenshot({clip}),dark,"the standby instrument stays dark");
    await skip(page,95);assert.match(await tap("main",glass("isis")),/姿態水平/);
    assert.match(await tap("main",glass("clock")),/UTC）\d\d:\d\d/);
    assert.match(await tap("main",glass("dcdu")),/沒有電力；尚未實作/);
    await press("ExtPwrBtn");
    assert.match(await tap("main",glass("dcdu")),/尚未實作/);
    assert.match(await tap("power",glass("battery2")),/28\.0 V/);
    // Keys and displays that are no controls.
    assert.match(await tap("mcdu",[-.29,-.079,.17]),/MCDU 按鍵尚未實作/);
    console.log(" ",layout,"windows answer");

    // A tablet: asleep, pages, a row that leads to its control, both sides together.
    assert.match(await tap("tablet",at(left,512,400)),/平板已開啟/);
    assert.match(await tap("tablet",at(left,...tabOf("ground"))),/地勤/);
    await expectClear(page,"tablet",left);
    assert.match(await tap("tabletRight",at(right,...tabOf("about"))),/關於/);await expectClear(page,"tabletRight",right);
    assert.match(await tap("tabletRight",at(right,...tabOf("checklist"))),/檢查單/);
    assert.match(await tap("tabletRight",at(right,960,166)),/啟動引擎之前/);
    // Two quick taps are two pages on, not "back to the first picture"; beside its keys the tablet stays as it is.
    assert.match(await tap("tabletRight",at(right,960,166),true),/停妥之後/);assert.match(await tap("tabletRight",at(right,64,166),true),/啟動引擎之前/);
    await page.waitForTimeout(1500);
    await comesToRest(page);
    const before=await page.evaluate(()=>drawCalls);await page.waitForTimeout(2000);
    assert.equal(await page.evaluate(()=>drawCalls)-before,0,"draws while nothing changes");
    await page.emulateMedia({reducedMotion:"no-preference"});
    if(touch){ // a turned phone shows the whole tablet again; the tap finds it only there
      for(const size of [{width:851,height:393},{width:914,height:411}]){
        await page.setViewportSize(size);await page.waitForTimeout(900);await arrived(page);
        await expectClear(page,"tabletRight",right);await expectClear(page,"tablet",left);
      }
      assert.match(await tap("tabletRight",at(right,960,166)),/啟動引擎之後/);assert.match(await tap("tabletRight",at(right,64,166)),/啟動引擎之前/);
      await page.setViewportSize(options.viewport);await page.waitForTimeout(900);await arrived(page);
    }
    // First row of this part: fuel pumps.
    assert.match(await tap("tabletRight",at(right,400,270)),/平板：燃油泵/);moved();
    assert.equal(await page.locator('[data-tab="fuel"]').getAttribute("aria-selected"),"true","the panel of the pumps opens");
    await page.locator("#sheetClose").click();
    assert.match(await tap("tablet",at(left,400,270+330)),/平板：引擎周圍/);moved();
    assert.equal(await page.locator('.dock [data-sheet="ground"]').getAttribute("aria-expanded"),"true");
    await page.locator("#sheetClose").click();
    assert.match(await tap("tablet",at(left,960,58)),/平板已關閉/);

    // A drawing budget: all windows together and both tablets are one draw each.
    await view(page,"captain");await page.waitForTimeout(900);await sheet(page,"settings");await page.waitForTimeout(1200);
    await page.waitForFunction(()=>/\d/.test(document.querySelector("#diagnostics").textContent),null,{timeout:30000}); // a busy computer writes them later
    const [draws]=(await text(page,"diagnostics")).match(/\d+/g).map(Number);console.log(" ",layout,"captain's seat",draws,"draws");
    assert.ok(draws>10&&draws<=MAX_DRAWS[layout],"draws "+draws);
    await page.close();
  },
  /** What is written on the glass of the tablet, and which page it is, from cold to a truck at the stand. */
  async pages(layout,options,touch){
    const page=await enter(options,{coach:true,routes:async page=>{
      await countDraws(page);
      await page.addInitScript(()=>{
        globalThis.written=[];const p=CanvasRenderingContext2D.prototype,real=p.fillText;p.fillText=function(...a){globalThis.written.push(String(a[0]));return real.apply(this,a);};
      });
    }});await expectReady(page);
    const {tap,press}=hands(page,touch),tab=id=>tap("tablet",at(LEFT,...tabOf(id)));
    const state=()=>page.evaluate(()=>{dispatchEvent(new Event("pagehide"));return JSON.parse(localStorage.getItem("a320-save")).state.tablet;});
    const shows=async(phase,name,part,chosen)=>assert.deepEqual(await state(),{on:true,page:name,part,phase,chosen,rest:initialRest()});
    /** Does something, and waits until lines that begin with all of these stand on the glass that was painted because of it. */
    const paints=async(act,...words)=>{
      await page.evaluate(()=>{written.length=0;});await act();
      await page.waitForFunction(words=>words.every(w=>written.some(line=>line.startsWith(w))),words,{timeout:8000}).catch(async()=>assert.fail("not painted: "+words+" but "+(await page.evaluate(()=>written.join(" | ")))));
    };
    const click=selector=>page.evaluate(selector=>document.querySelector(selector).click(),selector),weather=id=>()=>click(`[data-weather="${id}"]`);

    // 航班, cold: the next thing leads to its switch, and what is done there turns the page by itself, once.
    await paints(()=>tap("tablet",at(LEFT,512,400)),"DEMOAIR 320（虛構）","松山 RCSS → 台東 RCFN","接通 1 號電池");await shows("cold","flight",0,false);
    await expectClear(page,"tablet",LEFT);
    await paints(()=>tap("tablet",at(LEFT,960,166)),"計畫燃油","6.0 公噸，足夠");
    await paints(()=>tab("flight"),"接通 1 號電池");
    await paints(()=>press("BatteryBtn1","BatteryBtn2"),"接上地面電源");await shows("cold","flight",0,false);
    await paints(()=>press("ExtPwrBtn"),"供電與慣性");await shows("power","checklist",0,false);

    // 天氣: the glass says what is set outside, changes with it, and is still while nothing changes.
    await paints(()=>tab("weather"),"090 度，4 節",REPORTED.qnh+" hPa");await expectClear(page,"tablet",LEFT);
    await paints(weather("fog"),"500 公尺，有霧","霧遮住天空");
    await paints(weather("rain"),"5 公里，中雨");await paints(()=>tap("tablet",at(LEFT,960,166)),"雲層與跑道","濕，逆風 4 節");
    await paints(weather("clear"),"乾，逆風 4 節");await shows("power","weather",1,true);
    await comesToRest(page);
    const before=await page.evaluate(()=>{written.length=0;return drawCalls;});await page.waitForTimeout(2000);
    assert.deepEqual(await page.evaluate(()=>[drawCalls,written.length]),[before,0],"painted while nothing changes");

    // A truck comes: the chosen page stays, and the tab with the dot leads back to the pages that turn by themselves.
    await click('[data-service="fuelling"]');await page.waitForTimeout(1500);await shows("service","weather",1,true);
    await paints(()=>tab("ground"),"車輛與人員");await shows("service","ground",3,false);
    await paints(async()=>{for(let i=0;i<7;i++)await skip(page,90);},"供電與慣性");await shows("power","checklist",0,false);
    await page.close();
  },
  /** One window and one tablet page are broken on purpose: only these two fail, once, and nothing else stops or shows a wrong place. */
  async faults(layout,options,touch){
    const breakUp=(page,file,from,to)=>page.route("**/src/"+file+"*",async route=>{
      const response=await route.fetch(),body=await response.text();assert.ok(body.includes(from),file+" has changed");
      await route.fulfill({response,body:body.replace(from,to)});
    });
    const page=await enter(options,{coach:true,routes:async page=>{
      await breakUp(page,"screen-clock-logic.mjs","paint(p, m) {","paint(p, m) { p.clip(0, 0, 9, 9, () => { throw new Error('broken on purpose'); });");
      await breakUp(page,"tablet-ground-logic.mjs","rows: (s, part) => PARTS[part].rows(s)","rows: () => { throw new Error('broken on purpose'); }");
    }});await expectReady(page);
    const {tap,press}=hands(page,touch),light=name=>brightest(page,"main",SCREENS.find(r=>r.id===name).places[0].corners);
    await press("BatteryBtn1","BatteryBtn2","ExtPwrBtn");await skip(page,95);
    assert.match(await tap("main",glass("isis")),/姿態水平/);assert.match(await tap("main",glass("clock")),/無法顯示/);
    assert.ok(await light("isis")>150,"the standby instrument is dark");
    const clock=await light("clock");assert.ok(clock<60,"the broken clock is not dark: "+clock);
    assert.match(await tap("power",glass("battery2")),/28\.0 V/);
    assert.match(await tap("tablet",at(LEFT,512,400)),/平板已開啟/);
    assert.match(await tap("tablet",at(LEFT,...tabOf("ground"))),/平板：地勤/);
    assert.match(await tap("tablet",at(LEFT,...tabOf("about"))),/平板：關於/);
    assert.match(await tap("tablet",at(LEFT,...tabOf("checklist"))),/平板：檢查單/);
    assert.match(await tap("tablet",at(LEFT,...tabOf("ground"))),/平板：地勤/);
    assert.match(await tap("tablet",at(LEFT,960,58)),/平板已關閉/);
    const told=errors.splice(0).map(e=>e.replace(/^\S+: /,""));
    assert.deepEqual(told.sort(),["[viewer] screen clock: broken on purpose","[viewer] screen tablet ground: broken on purpose"]);
    await page.close();
  }
};
const wanted=process.env.SMOKE_PARTS?.split(",")||Object.keys(parts);
try{
  for(const layout of wantedLayouts())for(const part of wanted){
    const options=LAYOUTS[layout],begun=Date.now();
    await parts[part](layout,options,!!options.hasTouch);
    console.log(layout,part,"passed in",Math.round((Date.now()-begun)/1000)+" s");
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
