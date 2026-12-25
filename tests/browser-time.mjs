// SPDX-License-Identifier: GPL-2.0-only
// The small countdown: that it comes by itself, can be reached and read on every phone, and that time runs as it says.
//   SMOKE_PARTS=chip,voices,wait,limits,leave (default: all). Without the 3D library: tests/browser-story.mjs plays with it.
import assert from "node:assert/strict";
import {STEPS} from "../src/guide.mjs";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {browser,errors,enter,sheet,system,part,text,controlIn,skip,goOn,hurry,setSpeed,foldGuide,pressTool} from "./browser-kit.mjs";

const SIZES={small:[360,740],phone:[393,851],large:[412,915],smallSide:[740,360],side:[851,393],largeSide:[915,412],barred:[360,640],barredSide:[851,330],barredSmallSide:[780,304],narrowSide:[640,360]};
const flat=(size,more)=>enter({viewport:{width:size[0],height:size[1]},isMobile:true,hasTouch:true},{coach:true,...more,routes:page=>page.route("https://cdn.jsdelivr.net/**",route=>route.abort())});
const visible=(page,selector)=>page.locator(selector).isVisible();
const overlap=(a,b)=>Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>1&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>1;
/** Seconds of the alignment that are left, from the status line at the top. */
const left=async page=>{const [,m,s]=(await text(page,"irsReadout")).match(/^校準 (\d):(\d\d)$/)||[];return m===undefined?0:m*60+ +s;};
const says=(page,id,pattern,timeout=8000)=>page.waitForFunction(([id,p])=>new RegExp(p).test(document.querySelector("#"+id).textContent),[id,pattern.source],{timeout});
const LAST_UNIT=STEPS.findIndex(({id})=>id==="IR3ModeKnb");
/** The first steps of the guide, up to the three units, by the buttons that the guide highlights. */
async function align(page){
  await sheet(page,"systems");
  for(let i=0;i<=LAST_UNIT;i++){
    await goOn(page);
    await page.locator("#coachGo").tap();await page.locator(".is-next").tap();
  }
  await goOn(page);await page.locator("#timeBox").waitFor({state:"visible",timeout:3000});
}
/** The FCU altitude that the guide asks for. */
const altitude=async page=>{await system(page,"fcu");for(let i=0;i<4;i++)await page.locator(controlIn("alt-sel")).tap();};
const close=async page=>{if(await visible(page,"#sidePanel"))await page.locator("#sheetClose").tap();};

const parts={
  // Nothing before there is something to wait for; then it is there without looking for it, and lies over nothing.
  async chip(){
    const page=await flat(SIZES.small),found=[];
    assert.equal(await visible(page,"#timeBox"),false,"a cold aircraft has nothing to wait for");
    await align(page);
    assert.equal(await text(page,"waitName"),"慣導");assert.match(await text(page,"waitTime"),/^5:[123]\d$/);assert.equal(await text(page,"waitSpeed"),"","real time needs no words");
    const measure=()=>page.evaluate(()=>{
      const boxes=Object.fromEntries([".status","#timeBox","#coach","#sidePanel",".dock"].map(s=>[s,document.querySelector(s)]).filter(([,e])=>e.offsetHeight)
        .map(([s,e])=>{const {x,y,width,height}=e.getBoundingClientRect();return [s,{x,y,width,height}];}));
      // A long list scrolls: every button of it has to be reachable, one after the other.
      const keys=[...document.querySelectorAll("#timeBox button")].filter(b=>b.offsetHeight).map(b=>{b.scrollIntoView({block:"nearest"});const r=b.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {name:b.textContent||b.id,width:r.width,height:r.height,free:b===at||b.contains(at),cut:b.scrollWidth>b.clientWidth+1};});
      return {boxes,keys,cut:["waitName","timeHint"].filter(id=>{const e=document.getElementById(id);return e.offsetHeight&&e.scrollWidth>e.clientWidth+1;})};
    });
    for(const size of Object.values(SIZES)){
      await page.setViewportSize({width:size[0],height:size[1]});await page.waitForTimeout(350);
      for(const name of [null,"systems","radio","ground"]){
        if(name)await sheet(page,name);else await close(page);
        await page.waitForTimeout(200);
        const where=(name||"closed")+" at "+size.join("x")+": ",rest=await measure();
        for(const open of [false,true]){
          if(open){await page.locator("#waitChip").tap();await page.waitForTimeout(400);} // the list wakes up a moment later
          const {boxes,keys,cut}=open?await measure():rest,names=Object.keys(boxes),line=boxes["#timeBox"],what=where+(open?"list: ":"");
          if(!line){found.push(what+"the countdown is not shown");continue;}
          for(const [i,a] of names.entries())for(const b of names.slice(i+1))if(overlap(boxes[a],boxes[b]))found.push(what+a+" and "+b);
          for(const key of keys)if(key.width<44||key.height<44||!key.free||key.cut)found.push(what+JSON.stringify(key));
          if(keys.length!==(open?8:1))found.push(what+keys.length+" buttons");
          if(cut.length)found.push(what+cut+" is cut off");
          if(line.x<0||line.x+line.width>size[0]||line.y<0)found.push(what+"outside the picture");
          if(open)continue;
          if(line.height>58||line.width>size[0]/2+1)found.push(what+"it is not small: "+JSON.stringify(line));
          // Upright, with nothing open, it is in the lower part of the picture, where the thumb is.
          if(!name&&size[1]>size[0]&&line.y<size[1]*.6)found.push(what+"too high for the thumb: "+line.y);
        }
        await page.locator("#waitClose").tap();
      }
      if(process.env.SMOKE_PICTURES)for(const name of [null,"systems"]){
        if(name)await sheet(page,name);else await close(page);
        await page.waitForTimeout(250);await page.screenshot({path:process.env.SMOKE_PICTURES+"/time-"+size.join("x")+(name?"-"+name:"")+".png"});
      }
    }
    assert.deepEqual(found,[]);
    // Clear of the notch and of the line for gestures as well, and of what the interface puts there.
    for(const [size,safe] of [[SIZES.phone,{t:59,b:34,l:0,r:0}],[SIZES.side,{t:0,b:21,l:59,r:59}]]){
      await page.setViewportSize({width:size[0],height:size[1]});await page.evaluate(safe=>{for(const [side,px] of Object.entries(safe))document.documentElement.style.setProperty("--safe-"+side,px+"px");},safe);
      for(const name of [null,"systems"]){
        if(name)await sheet(page,name);else await close(page);
        await page.waitForTimeout(350);const {boxes}=await measure(),chip=boxes["#timeBox"],where=(name||"closed")+" with a notch at "+size.join("x")+": ";
        if(chip.x<safe.l||chip.y<safe.t||chip.x+chip.width>size[0]-safe.r||chip.y+chip.height>size[1]-safe.b)found.push(where+JSON.stringify(chip));
        for(const [other,box] of Object.entries(boxes))if(other!=="#timeBox"&&overlap(chip,box))found.push(where+other);
      }
    }
    assert.deepEqual(found,[]);await page.evaluate(()=>document.documentElement.removeAttribute("style"));
    // Without the strip it stands alone in the same place; with the interface hidden it is only there while time runs fast.
    await page.setViewportSize({width:SIZES.phone[0],height:SIZES.phone[1]});await close(page);
    await foldGuide(page);await page.waitForTimeout(300);assert.equal(await visible(page,"#coach"),false,"one label for both");assert.match(await text(page,"waitStep"),/^引導 \d+\/\d+$/);
    await page.locator("#waitChip").tap();await page.waitForTimeout(400);await page.locator("#coachCount").tap();assert.equal(await visible(page,"#coachGo"),true,"and a way back to the guide");await page.locator("#waitClose").tap();await foldGuide(page);
    await pressTool(page,"hideButton");assert.equal(await visible(page,"#timeBox"),false);
    await page.locator("#showButton").tap();await hurry(page);await says(page,"waitSpeed",/×16/);
    await pressTool(page,"hideButton");assert.equal(await visible(page,"#waitChip"),true);
    await page.locator("#showButton").tap();
    // Beside the bar of a selected control as well it is there while time runs fast, and nothing lies over anything else.
    if(await page.locator("#coach.is-folded").count()){await page.locator("#waitChip").tap();await page.waitForTimeout(400);await page.locator("#coachCount").tap();await page.locator("#waitClose").tap();}
    await page.evaluate(()=>{const bar=document.querySelector(".grip-bar");bar.hidden=false;bar.querySelector("strong").textContent="ENG MODE";});
    for(const size of [SIZES.small,SIZES.phone,SIZES.side,SIZES.narrowSide]){
      await page.setViewportSize({width:size[0],height:size[1]});await page.waitForTimeout(350);
      const {keys}=await measure(),at=await page.evaluate(()=>[".grip-bar","#timeBox","#coach",".dock"].map(s=>{const {x,y,width,height}=document.querySelector(s).getBoundingClientRect();return {x,y,width,height};}));
      if(keys.length!==1||!keys[0].name.endsWith("×16")||!keys[0].free)found.push("selected control at "+size.join("x")+": "+JSON.stringify(keys));
      for(const [i,a] of at.entries())for(const b of at.slice(i+1))if(overlap(a,b))found.push("selected control at "+size.join("x")+": "+JSON.stringify([a,b]));
      if(process.env.SMOKE_PICTURES)await page.screenshot({path:process.env.SMOKE_PICTURES+"/time-selected-"+size.join("x")+".png"});
    }
    assert.deepEqual(found,[]);
    await page.evaluate(()=>{document.querySelector(".grip-bar").hidden=true;});await page.setViewportSize({width:SIZES.phone[0],height:SIZES.phone[1]});
    // Two quick taps open the list and press nothing in it.
    await hurry(page);await says(page,"waitSpeed",/^$/);
    const spot=await page.locator("#waitChip").boundingBox();for(let i=0;i<2;i++)await page.touchscreen.tap(spot.x+spot.width/2,spot.y+spot.height/2);
    await page.waitForTimeout(500);assert.equal(await visible(page,"#waitList"),true);assert.equal(await page.locator("#timeSpeeds .is-current").textContent(),"×1");
    await page.close();
  },
  // The longest subtitle and a note about something that did not arrive, at the same time: nothing lies over anything else.
  // Whatever has no room waits, but the countdown comes back, and the words that somebody speaks are always there.
  async voices(){
    const page=await flat(SIZES.small),found=[];await align(page);
    await page.evaluate(()=>{
      const net=document.querySelector("#netStatus");net.hidden=false;Object.defineProperty(net,"hidden",{set(){}});
      document.querySelector("#netText").textContent="1 個聲音沒有載入成功。";document.querySelector("#netButton").hidden=false;
      for(const [id,text] of Object.entries({subtitleTag:"原創・合成語音・機內廣播",subtitleWho:"頻道上的另一個人",subtitleZh:"我們兩個都覺得，這樣分工很好。",subtitleEn:"We both find this a very good arrangement."})){const e=document.querySelector("#"+id);e.textContent=text;e.hidden=false;}
    });
    for(const size of Object.values(SIZES))for(const speaks of [true,false]){
      await page.evaluate(on=>{document.querySelector("#subtitle").hidden=!on;},speaks);await page.setViewportSize({width:size[0],height:size[1]});
      for(const name of [null,"systems","radio"]){
        if(name)await sheet(page,name);else await close(page);
        await page.waitForTimeout(300);
        const boxes=await page.evaluate(()=>Object.fromEntries([".status","#netStatus","#subtitle","#timeBox","#coach","#sidePanel",".dock"].map(s=>[s,document.querySelector(s)]).filter(([,e])=>e.offsetHeight&&getComputedStyle(e).clipPath==="none")
          .map(([s,e])=>{const {x,y,width,height}=e.getBoundingClientRect();return [s,{x,y,width,height}];}))),names=Object.keys(boxes),where=(name||"closed")+" at "+size.join("x")+(speaks?", speaking: ":": ");
        for(const [i,a] of names.entries())for(const b of names.slice(i+1))if(overlap(boxes[a],boxes[b]))found.push(where+a+" and "+b);
        if(speaks&&!boxes["#subtitle"])found.push(where+"no subtitle");if(!speaks&&!boxes["#timeBox"])found.push(where+"no countdown");
        if(speaks&&!name&&size[1]>size[0]&&!boxes["#timeBox"])found.push(where+"no countdown although there is room");
      }
      if(speaks&&process.env.SMOKE_PICTURES&&["360x640","915x412"].includes(size.join("x"))){await close(page);await page.waitForTimeout(300);await page.screenshot({path:process.env.SMOKE_PICTURES+"/time-voice-"+size.join("x")+".png"});}
    }
    assert.deepEqual(found,[]);
    await page.close();
  },
  // Real time until somebody asks; then the countdown falls sixteen times as fast, ends by itself, and is said.
  async wait(){
    const page=await flat(SIZES.phone);await align(page);
    let from=await left(page),begun=Date.now();await page.waitForTimeout(5000);
    const real=(from-await left(page))/((Date.now()-begun)/1000);assert.ok(real>.6&&real<1.4,"real time runs at "+real.toFixed(2));
    from=await left(page);begun=Date.now();await hurry(page,"慣導");await says(page,"waitSpeed",/^×16$/);
    await page.waitForTimeout(3000);
    const fast=(from-await left(page))/((Date.now()-begun)/1000);assert.ok(fast>8&&fast<20,"fast time runs at "+fast.toFixed(1));
    // Back to real time at once by the same button, and on again to the end.
    await page.locator("#waitChip").tap();assert.match(await text(page,"timeHint"),/聲音照常/);const stop=page.locator("#waitRows button",{hasText:"停止快轉"});await page.waitForTimeout(400);await stop.tap();
    await says(page,"waitSpeed",/^$/);from=await left(page);await page.waitForTimeout(2000);assert.ok(from-await left(page)<=4);
    // The countdown turns green with a chime, which nothing else on the page has: its second tone is one of 659 Hz.
    await page.evaluate(()=>{window.chimes=[];const {start}=AudioBufferSourceNode.prototype;AudioBufferSourceNode.prototype.start=function(...at){if(Math.abs(this.playbackRate.value*494-659)<1&&!this.loop)window.chimes.push(document.querySelector("#waitName").textContent);return start.apply(this,at);};});
    await hurry(page,"慣導");await says(page,"irsReadout",/^3\/3 NAV$/,40000);await says(page,"waitName",/^慣導好了$/);assert.match(await text(page,"targetInfo"),/時間回到 ×1/);
    await page.locator("#timeBox").waitFor({state:"hidden",timeout:9000}); // nothing is left to wait for
    assert.deepEqual(await page.evaluate(()=>window.chimes),["慣導好了"],"one chime for one thing that is done");
    console.log("  real time",real.toFixed(2),"fast time",fast.toFixed(1));
    // Somebody who starts the APU at once and sends the crew away: the guide waits for the APU. The strip makes way, and once it is ready only a press brings the next step.
    // The passengers come once the purser has asked: the stairs first, so that the time they take is not that of the APU.
    await part(page,"ground","services");await page.locator(`[data-service="stairs"]`).tap();for(let i=0;i<20&&!/可以登機嗎/.test(await page.locator("#sidePanel").textContent());i++)await skip(page,10);
    for(const id of ["APUMasterBtn","APUStartBtn"]){await system(page,"apu");await page.locator(controlIn(id)).tap();}
    await system(page,"fuel");for(const id of PUMP_BUTTONS)await page.locator(controlIn(id)).tap(); // what can be done meanwhile
    await part(page,"ground","services");for(const id of ["fuelling","loadForward","loadAft","catering","boarding"])for(let i=0;i<2;i++)await page.locator(`[data-service="${id}"]`).tap();
    await altitude(page);
    await page.waitForFunction(()=>document.querySelector("#coach").hidden,null,{timeout:8000});await says(page,"waitName",/^APU$/,30000);
    await hurry(page);await says(page,"apuReadout",/AVAIL/,30000);await page.locator("#timeBox.leads-on").waitFor({timeout:5000});
    assert.equal(await text(page,"waitName")+await text(page,"waitTime"),"APU 好了跳到下一個");assert.equal(await page.evaluate(()=>window.chimes.filter(name=>name==="APU 好了").length),1,"and one for the next; vehicles that leave have their own");await page.waitForTimeout(1500);assert.equal(await visible(page,"#coach"),false,"nothing comes by itself");
    await page.locator("#waitChip").tap();await says(page,"coachText",/接通 APU 引氣/);assert.equal(await visible(page,"#coach"),true);
    // Who has asked the system for less motion gets the colour and the words, but nothing that blinks.
    const moves=()=>page.evaluate(()=>{document.querySelector("#timeBox").classList.add("is-calling");return getComputedStyle(document.querySelector("#waitChip")).animationName;});
    assert.equal(await moves(),"calling");await page.emulateMedia({reducedMotion:"reduce"});assert.equal(await moves(),"none");
    await page.close();
  },
  // What holds the fast time back is said, and what ends it.
  async limits(){
    const page=await flat(SIZES.phone);await align(page);await close(page);
    await setSpeed(page,4);await says(page,"waitSpeed",/^×4$/);
    // A voice takes real time; the wish is kept.
    await part(page,"radio","atc");await page.locator("#atcList button").first().tap();await says(page,"waitSpeed",/^×1$/);
    await close(page);await page.locator("#waitChip").tap();assert.equal(await text(page,"timeHint"),"無線電通話中，暫時 ×1");await page.waitForTimeout(400);await page.locator("#waitClose").tap();
    if(process.env.SMOKE_PICTURES)await page.screenshot({path:process.env.SMOKE_PICTURES+"/time-limited.png"});
    await page.evaluate(()=>document.querySelector("#subtitleStop").click()); // without the 3D view its loading screen lies over it
    await says(page,"waitSpeed",/^×4$/);
    // A press in the cockpit ends the waiting, not the speed that was chosen.
    await hurry(page);await says(page,"waitSpeed",/^×16$/);await page.evaluate(()=>document.querySelector("[data-control=BatteryBtn1]").click());await says(page,"waitSpeed",/^×4$/);
    // So does a page that is hidden.
    await hurry(page);await says(page,"waitSpeed",/^×16$/);
    await page.evaluate(()=>{Object.defineProperty(document,"hidden",{configurable:true,get:()=>true});document.dispatchEvent(new Event("visibilitychange"));delete document.hidden;});await says(page,"waitSpeed",/^×4$/);
    // Reset: a new aircraft begins in real time.
    await system(page,"guide");await page.locator("#resetButton").tap();assert.equal(await visible(page,"#timeBox"),false);
    await align(page);await page.waitForTimeout(600);assert.equal(await text(page,"waitSpeed"),"");
    await page.close();
  },
  // "Back" closes the list first. A later visit goes on where it was, in real time.
  async leave(){
    const page=await flat(SIZES.phone);await align(page);await close(page);await page.waitForTimeout(500);
    await page.locator("#waitChip").tap();assert.equal(await visible(page,"#waitList"),true);await page.waitForTimeout(500);
    await page.goBack();await page.waitForTimeout(500);assert.equal(await visible(page,"#waitList"),false);assert.equal(await visible(page,"#timeBox"),true);
    await setSpeed(page,8);await page.waitForTimeout(3000);
    const before=await left(page);assert.ok(before>0&&before<320);
    await page.reload();assert.match(await text(page,"resumeWhat"),/慣性系統校準中/);await page.waitForTimeout(1500);
    await page.locator("#resumeButton").tap();await page.waitForTimeout(500);const after=await left(page);
    assert.ok(before-after<=12&&before-after>=0,"went on at "+after+" after "+before);assert.equal(await text(page,"waitSpeed"),"");
    await page.close();
  }
};
const wanted=process.env.SMOKE_PARTS?.split(",")||Object.keys(parts),failed=[];
try{
  for(const name of wanted){
    const begun=Date.now();
    try{await parts[name]();console.log(name,"passed in",((Date.now()-begun)/1000).toFixed(1)+" s");}
    catch(error){failed.push(name);console.log(name,"FAILED:",error.stack?.split("\n").slice(0,20).join("\n"));}
  }
  assert.deepEqual(failed,[]);assert.deepEqual(errors.filter(e=>!/ERR_FAILED/.test(e)),[],"browser page errors");
}finally{await browser.close();}
