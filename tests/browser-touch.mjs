// SPDX-License-Identifier: GPL-2.0-only
// Real fingers on a phone: what they start on decides whether a control moves or the page scrolls; two fingers never
// enlarge the page; and the guide can be read and followed whatever is open.
//   SMOKE_PARTS=slide,scroll,range,zoom,fit,stack,strip,clear,stand,slow,end,cockpit,side,rest,low,crew,waiting,look,jump,hand,handSide,card,rules (default: all)
import assert from "node:assert/strict";
import {PUMP_BUTTONS} from "../src/controls-fuel.mjs";
import {STEPS} from "../src/guide.mjs";
import {TABLET,TABLETS} from "../src/tablet-logic.mjs";
import {arrived,browser,deckPoint,risen,errors,url,enter,expectReady,sheet,system,text,stateOf,controlIn,skip,tapTwice,fingers,goOn,foldGuide} from "./browser-kit.mjs";
import {broken} from "./phone-rules.mjs";

// The last three are phones on which the browser keeps its address bar.
const SIZES={small:[360,740],phone:[393,851],large:[412,915],smallSide:[740,360],side:[851,393],largeSide:[915,412],barred:[360,640],barredSide:[851,330],barredSmallSide:[780,304]};
const options=([width,height])=>({viewport:{width,height},isMobile:true,hasTouch:true});
/** Without the 3D library the interface works alone, and nothing has to be drawn. */
const flat=(size,more)=>enter(options(size),{...more,routes:page=>page.route("https://cdn.jsdelivr.net/**",route=>route.abort())});
const turn=async(page,[width,height])=>{await page.setViewportSize({width,height});await page.waitForTimeout(350);};
/** Where something stands. When the interface around it changes, the ring goes away for a moment and is drawn again: wait for it. */
const placed=async locator=>{for(let i=0;i<20;i++){await locator.waitFor({state:"visible",timeout:5000});const box=await locator.boundingBox();if(box)return box;}assert.fail("it does not stay");};
const middle=async locator=>{const b=await locator.boundingBox();return [b.x+b.width/2,b.y+b.height/2];};
const scrolled=page=>page.locator("#sidePanel").evaluate(s=>s.scrollTop+[...s.querySelectorAll(".leaves")].reduce((sum,l)=>sum+l.scrollLeft,0));
const visible=(page,selector)=>page.locator(selector).isVisible();
/** What a finger would touch in the middle of an element: nothing may lie over it. */
const free=(page,selector)=>page.locator(selector).first().evaluate(e=>{const b=e.getBoundingClientRect(),at=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return e===at||e.contains(at);});
/** For the message when free() says no: what lies there instead, how the card stands, and where the last touches and clicks went (from noteTouches). */
const noteTouches=page=>page.evaluate(()=>{globalThis.touches=[];for(const type of ["touchstart","touchend","touchcancel","click"])document.addEventListener(type,e=>touches.push(Math.round(performance.now())+" "+type+" "+(e.target.id||e.target.className||e.target.tagName)),true);});
const whatLies=(page,selector)=>page.evaluate(selector=>{
  const q=s=>document.querySelector(s),box=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(Math.round);},b=box(q(selector)),at=document.elementFromPoint(b[0]+b[2]/2,b[1]+b[3]/2);
  return JSON.stringify({now:Math.round(performance.now()),box:b,hit:at&&(at.id||at.className||at.tagName),deck:q("#simulator").className,list:!q("#waitList").hidden,time:q("#timeBox").className+" "+q("#timeBox").innerText.slice(0,60),chip:box(q("#waitChip")),coach:(q("#coach").hidden?"hidden ":"")+q("#coach").className+" "+q("#coachText").textContent,subtitle:!q("#subtitle").hidden,net:!q("#netStatus").hidden,touches:touches.slice(-8)});
},selector);
const overlap=(a,b)=>Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>1&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>1;
/** Where the next step is done; the pause after the last one is skipped. */
const go=async page=>{await goOn(page);await page.locator("#coachGo").tap();};
/** The last step of the guide: the three signs, one after the other. */
const doLast=async page=>{for(let i=0;i<3;i++){await go(page);await page.locator(".is-next").tap();await page.waitForTimeout(100);}};
/** To the next leaf of a tab. Pages without leaves scroll instead, which is how this file fails on them. */
/** The line about downloads has gone. Until then the control that the guide points to may have to make room for it. */
const allThere=async page=>{await page.locator("#netStatus").waitFor({state:"hidden",timeout:60000});await arrived(page);await page.waitForTimeout(100);};
const nextLeaf=async page=>{if(await page.locator("#leafNext:visible").count()){await page.locator("#leafNext").tap();await page.waitForTimeout(800);}else await page.locator(controlIn("FlapsLever")).scrollIntoViewIfNeeded();};
const waitWords=(page,pattern)=>page.waitForFunction(p=>new RegExp(p).test(document.querySelector("#coachText").textContent),pattern.source,{timeout:8000});
/** The same for the next step, without the pause for looking that comes before it. */
const nextWords=async(page,pattern)=>{await goOn(page);await waitWords(page,pattern);};
/** The strip has made way for the countdown in the corner. */
const waitsFor=async(page,pattern)=>{
  await goOn(page);await page.waitForFunction(p=>document.querySelector("#coach").hidden&&new RegExp(p).test(document.querySelector("#waitName").textContent),pattern.source,{timeout:5000});
  assert.equal(await free(page,"#waitChip"),true,"the countdown is covered");
};

/** Opens the page again with the aircraft as it is when the guide asks for the step with this index; "board": when the briefing is offered and the guide waits for the passengers; "sheet": when the last load sheet has just come; "still": a little later, on ground power, when nothing moves any more. */
const startAt=async(page,index)=>{
  await page.evaluate(async n=>{
    const {sheetWaits}=await import("./src/loadsheet-logic.mjs"),{briefingIsOffered}=await import("./src/briefing-logic.mjs"),isThere=n==="board"?s=>briefingIsOffered(s)&&nextStep(s).waiting:sheetWaits;
    const S=await import("./src/sim.mjs"),{nextStep}=await import("./src/guide.mjs"),s=S.initialState();
    for(let i=0,step;i<4000&&(step=nextStep(s))&&(typeof n==="string"?!isThere(s):step.index!==n||step.waiting);i++)
      if(step.waiting)S.advance(s,1);else if(step.id==="alt-sel")S.adjustFcu(s,"altitude",5000-s.altitude);else if(step.service)S.requestService(s,step.service);else if(step.position!==undefined)S.selectPosition(s,step.id,step.position);else S.operate(s,step.id,1);
    s.briefing.seen=n!=="board";
    if(n==="still")S.operate(s,"APUMasterBtn",1);
    if(n==="still")for(let i=0;i<2000&&S.needsTick(s);i++)S.advance(s,1);
    sessionStorage.setItem("a320-reload-v1",JSON.stringify((await import("./src/state-save-logic.mjs")).packSave({state:s,guideDone:false,endSeen:false,seat:"captain",outside:null},Date.now())));setTimeout(()=>location.reload()); // after the answer to this call: with the page the answer would be lost
  },index);
  if(typeof index!=="string")await page.waitForFunction(n=>document.querySelector("#coachCount")?.textContent.startsWith(n+1+"/"),index);
};

/** A control with several positions, tapped in the 3D view: its bar opens, sets the position and is put away again. */
async function tapAndSet(page,point,index){
  await page.touchscreen.tap(...point);await page.locator(".grip-bar").waitFor({state:"visible",timeout:3000});await page.waitForTimeout(400);
  const name=await text(page,"gripSlot");
  await page.locator(".grip-keys button:visible").nth(index).tap();await page.locator(".grip-close").tap();return name;
}

const parts={
  // A finger that starts on a control moves it, follows it, and nothing scrolls.
  async slide(){
    const page=await flat(SIZES.small),touch=await fingers(page),lever=page.locator(controlIn("FlapsLever")),y=()=>lever.locator(".turns").evaluate(g=>{const b=g.getBoundingClientRect();return b.y+b.height/2;});
    await system(page,"hyd");await nextLeaf(page);
    const before=await scrolled(page),[x]=await middle(lever.locator(".turns")),from=await y();
    await touch.down([x,from]);await touch.move([x,from+100]);
    assert.equal(await stateOf(page,"FlapsLever").then(t=>t.slice(0,1)),"2","the lever goes with the finger");
    assert.ok(Math.abs(await y()-from-100)<3,"the handle is under the finger, it is off by "+(await y()-from-100));
    await touch.up();await page.waitForTimeout(300);
    assert.ok(Math.abs(await y()-from-88)<3,"and rests in the nearest position");
    assert.equal(await scrolled(page),before,"the page scrolled with the lever");
    // Back up, beginning on a name; the finger ends on another name, which is not a tap.
    const name=await middle(page.locator(controlIn("FlapsLever",2)));
    await touch.drag(name,[name[0],name[1]-88]);
    assert.match(await stateOf(page,"FlapsLever"),/^0/);assert.equal(await scrolled(page),before);
    // Taps still work: a name, and the lever itself.
    await page.locator(controlIn("FlapsLever",3)).tap();assert.match(await stateOf(page,"FlapsLever"),/^3/);
    await lever.tap();assert.match(await stateOf(page,"FlapsLever"),/^(2|FULL)/);
    // A quick tap right after a slide counts as well. The browser used to lose about one in three.
    for(let n=0;n<8;n++){
      await page.waitForTimeout(400);const name=await middle(page.locator(controlIn("FlapsLever",2)));await touch.drag(name,[name[0],name[1]-88]);
      await page.locator(controlIn("FlapsLever",3)).tap();await page.waitForTimeout(100);assert.match(await stateOf(page,"FlapsLever"),/^3/,"tap "+n+" after a slide was lost");
    }
    // A switch, whose names go upwards, a knob and a knob without end.
    await system(page,"exterior");await page.waitForTimeout(200);
    const strobe=await middle(page.locator(controlIn("StrobeLtSwtch")));await touch.drag(strobe,[strobe[0],strobe[1]-70]);
    assert.equal(await page.locator(controlIn("StrobeLtSwtch",2)).getAttribute("aria-pressed"),"true");
    await system(page,"irs");const ir=await middle(page.locator(controlIn("IR1ModeKnb")));await touch.drag(ir,[ir[0]+28,ir[1]+4]);
    assert.equal(await page.locator(controlIn("IR1ModeKnb",1)).getAttribute("aria-pressed"),"true");
    await system(page,"elec");await page.locator(controlIn("ExtPwrBtn")).tap();
    await system(page,"fcu");const alt=await middle(page.locator(controlIn("alt-sel"))),was=Number(await text(page,"altitudeReadout"));
    await touch.drag(alt,[alt[0]+3,alt[1]-70]);assert.equal(Number(await text(page,"altitudeReadout"))-was,5000);
    assert.equal(await page.locator("#sidePanel").evaluate(s=>s.scrollTop),0);
    await page.close();
  },
  // Beside the controls the page scrolls; a tab goes to its next leaf; and everything comes back as it was left.
  async scroll(){
    const page=await flat(SIZES.small),touch=await fingers(page),top=()=>page.locator("#sidePanel").evaluate(s=>s.scrollTop);
    await sheet(page,"ground");assert.equal(await visible(page,"#moreBelow"),true,"there is more below, and it shows");
    const row=await middle(page.locator("[data-service=stairs]"));await touch.drag(row,[row[0],row[1]-120],{hold:120});await page.waitForTimeout(500);
    const at=await top();assert.ok(at>60,"the list scrolls: "+at);assert.match(await page.locator("[data-service=stairs] small").textContent(),/呼叫/,"scrolling is not pressing");
    await page.locator("#sheetClose").tap();await sheet(page,"ground");assert.equal(await top(),at,"scrolled as before");
    await page.locator("#sidePanel").evaluate(s=>{s.scrollTop=s.scrollHeight;});await page.waitForTimeout(200);assert.equal(await visible(page,"#moreBelow"),false);
    // The leaves of a tab: swiped in a gap, or with the button.
    await system(page,"eng");assert.match(await text(page,"leafNext"),/^1\/3/);
    const leaf=await page.locator("[data-panel=eng] .plate").first().boundingBox(),gap=leaf.y+leaf.height-6;await touch.drag([leaf.x+280,gap],[leaf.x+40,gap]);await page.waitForTimeout(900);
    assert.match(await text(page,"leafNext"),/^2\/3/,"swiped to the next leaf");
    await page.locator("#leafNext").tap();await page.waitForTimeout(900);assert.match(await text(page,"leafNext"),/^3\/3/);
    assert.equal(await free(page,controlIn("ACPack1Btn")),true);
    await system(page,"elec");assert.equal(await visible(page,"#leafNext"),false);await sheet(page,"scene");await sheet(page,"systems");
    assert.equal(await page.locator("[data-tab=elec]").getAttribute("aria-selected"),"true","the tab is remembered");
    await system(page,"eng");assert.match(await text(page,"leafNext"),/^3\/3/,"and its leaf");
    await sheet(page,"settings");await page.locator("[data-show-part=sound]").tap();await sheet(page,"scene");await sheet(page,"settings");assert.equal(await visible(page,"[data-volume=master]"),true);
    await page.close();
  },
  // Up or down over a horizontal slider scrolls and changes nothing, not even for a moment. Sideways moves it.
  async range(){
    const page=await flat(SIZES.small),touch=await fingers(page),input=page.locator("#timeRange"),value=()=>input.inputValue();
    await sheet(page,"scene");await page.waitForTimeout(400);const box=await input.boundingBox(),from=[box.x+box.width*.25,box.y+box.height/2],was=await value();
    await page.evaluate(()=>{globalThis.told=[];document.querySelector("#timeRange").addEventListener("input",e=>globalThis.told.push(e.target.value));});
    await touch.drag(from,[from[0]+4,from[1]-90]);await touch.drag(from,[from[0]-3,from[1]+60]);await page.waitForTimeout(200);
    assert.equal(await value(),was,"scrolling changed the time of day");assert.deepEqual(await page.evaluate(()=>globalThis.told),[]);
    assert.equal(await text(page,"timeReadout"),"17:30");
    from[1]=(await middle(input))[1]; // the page has scrolled a little
    await touch.drag(from,[from[0]+box.width*.3,from[1]+3]);
    const slid=Number(await value());assert.ok(slid>8&&slid<18&&slid!==Number(was),"slid to "+slid);
    assert.equal(await text(page,"timeReadout"),String(Math.floor(slid)).padStart(2,"0")+":"+String(slid%1*60).padStart(2,"0"));
    await page.touchscreen.tap(box.x+box.width*.9,from[1]);assert.ok(Number(await value())>20,"a tap sets it: "+await value());
    await page.close();
  },
  // Two fingers on the dock, the panel or the guide leave the page at its size. The pages before it can be enlarged.
  async zoom(){
    const WIDE=340; // the browser enlarges only from about 125 px between the fingers on: 150 was hardly more, and on a busy machine nothing
    const page=await flat(SIZES.phone,{coach:true}),touch=await fingers(page),scale=()=>page.evaluate(()=>visualViewport.scale);
    await sheet(page,"settings");
    for(const selector of [".dock","#sidePanel","#coach",".status"]){
      if(selector===".status")await sheet(page,"systems"); // the readouts are there with the systems
      const [x,y]=await middle(page.locator(selector).first()),{width}=await page.locator(selector).first().boundingBox();
      await touch.pinch([x,y],30,Math.min(WIDE,Math.max(150,width-20)));assert.equal(await scale(),1,"the page was enlarged from "+selector);
    }
    await page.close();
    const before=await browser.newPage(options(SIZES.phone));await before.goto(url,{waitUntil:"domcontentloaded"});
    await (await fingers(before)).pinch([196,300],30,WIDE);assert.ok(await before.evaluate(()=>visualViewport.scale)>1.2,"the page of text can be enlarged");
    await before.close();
  },
  // No tab of the systems needs scrolling, on any phone; other pages say when there is more.
  async fit(){
    const page=await flat(SIZES.small),long=[];
    for(const [name,size] of Object.entries(SIZES)){
      await turn(page,size);await sheet(page,"systems");
      const found=await page.evaluate(async()=>{
        const out=[],s=document.querySelector("#sidePanel"),more=document.querySelector("#moreBelow"),settle=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(r,40)))); // sizes are told with a frame
        for(const tab of document.querySelectorAll("[data-tab]")){
          tab.click();await settle();const over=s.scrollHeight-s.clientHeight;
          if(tab.dataset.tab!=="guide"&&over>0)out.push(tab.textContent+" needs "+over+" px more");
          const cut=[...document.querySelectorAll(`[data-panel="${tab.dataset.tab}"] :is(.korry span,.korry small,.control .title,.control small)`)].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow!=="visible");
          for(const e of cut)out.push(e.textContent+" is cut off");
        }
        for(const page of ["views","ground","scene","radio","settings"]){
          document.querySelector(`[data-sheet="${page}"]`).click();await settle();
          for(const part of [...document.querySelectorAll("#partSwitch button")].map(b=>b.dataset.showPart).concat("").slice(0,document.querySelector("#partSwitch").hidden?1:-1)){
            if(part)document.querySelector(`[data-show-part="${part}"]`).click();await settle();
            if(s.scrollHeight-s.clientHeight>=12&&(!more.offsetParent||more.getBoundingClientRect().bottom>s.getBoundingClientRect().bottom+1))out.push(page+" "+part+" does not say that there is more");
          }
          if(document.documentElement.scrollWidth>innerWidth)out.push(page+": the page is too wide");
        }
        return out;
      });
      long.push(...found.map(f=>name+": "+f));
    }
    assert.deepEqual(long,[]);
    // A page that just fits the highest sheet and then grows says so as well, though the sheet stays as it is.
    await turn(page,SIZES.small);await sheet(page,"settings");await page.locator("[data-show-part=sound]").tap();
    const grown=await page.evaluate(async()=>{
      const s=document.querySelector("#sidePanel"),more=document.querySelector("#moreBelow"),extra=document.createElement("div"),wait=()=>new Promise(r=>setTimeout(r,300)),say=()=>[s.offsetHeight,s.scrollHeight-s.clientHeight,!more.hidden];
      [...s.querySelectorAll(".page")].find(p=>p.offsetParent).append(extra);extra.style.height="2000px";await wait();
      extra.style.height=2000-(s.scrollHeight-s.clientHeight)+"px";await wait();const fits=say();
      extra.style.height=parseFloat(extra.style.height)+60+"px";await wait();const now=say();extra.remove();return {fits,now};
    });
    assert.deepEqual([grown.fits[0],grown.fits[2],grown.now[2]],[grown.now[0],false,true],JSON.stringify(grown));
    await page.close();
  },
  // Whatever is on show at the same time, nothing lies over anything else: the longest subtitle, what is still arriving with
  // its button, the last action and the guide, with and without a panel.
  async stack(){
    const page=await flat(SIZES.small,{coach:true}),found=[];
    await page.evaluate(()=>{
      const net=document.querySelector("#netStatus");net.hidden=false;Object.defineProperty(net,"hidden",{set(){}}); // the page has nothing to tell itself
      globalThis.showNote=on=>net.toggleAttribute("hidden",!on);
      document.querySelector("#netText").textContent="1 個聲音沒有載入成功。";document.querySelector("#netButton").hidden=false;
      for(const [id,text] of Object.entries({subtitleTag:"原創・合成語音・機內廣播",subtitleWho:"頻道上的另一個人",subtitleZh:"我們兩個都覺得，這樣分工很好。",subtitleEn:"We both find this a very good arrangement."})){const e=document.querySelector("#"+id);e.textContent=text;e.hidden=false;}
      document.querySelector("#subtitle").hidden=false;
    });
    for(const size of Object.values(SIZES)){
      await turn(page,size);
      for(const name of [null,"","systems","radio","views"]){ // closed without the note, closed, a page
        await page.evaluate(on=>globalThis.showNote(on),name!==null);
        if(name)await sheet(page,name);else if(await visible(page,"#sidePanel"))await page.locator("#sheetClose").tap();
        await page.evaluate(()=>document.querySelector("[data-control=Gen1Btn]").click());await page.waitForTimeout(250);
        const boxes=await page.evaluate(()=>Object.fromEntries([".status","#netStatus","#netButton","#subtitle","#subtitleZh","#targetInfo","#coach","#sidePanel",".dock"].map(s=>[s,document.querySelector(s)])
          .filter(([,e])=>e.offsetHeight&&getComputedStyle(e).clipPath==="none").map(([s,e])=>{const {x,y,width,height}=e.getBoundingClientRect();return [s,{x,y,width,height}];}))),names=Object.keys(boxes),where=(name||"closed")+" at "+size.join("x")+": ";
        for(const [i,a] of names.entries())for(const b of names.slice(i+1))if(!(a==="#netStatus"&&b==="#netButton"||a==="#subtitle"&&b==="#subtitleZh")&&overlap(boxes[a],boxes[b]))found.push(where+a+" and "+b);
        const waits=name===null||name&&size===SIZES.barred; // there the note waits until nobody speaks
        for(const id of [...waits?[]:["#netButton"],"#subtitleZh","#coachText","#subtitleStop"])if(!await visible(page,id))found.push(where+id+" is not shown");
        const zh=boxes["#subtitleZh"],around=boxes["#subtitle"];if(zh&&zh.y+zh.height>around.y+around.height+1)found.push(where+"the subtitle is cut off");
        assert.match(await text(page,"coachSaid"),/GEN 1/);assert.equal(await visible(page,"#coachSaid"),true,where+"the answer stands in the strip");
      }
      // At a tablet the readouts stand in a column, but not beside a panel: there a subtitle would lie over them.
      await page.locator('.dock [data-sheet="views"]').tap();if(!await visible(page,"#sidePanel"))await sheet(page,"views");
      await page.locator('[data-view="tablet"]').tap();
      for(const name of ["ground","systems","settings"]){
        await sheet(page,name);await page.waitForTimeout(60);
        const [status,...others]=await Promise.all([".status","#subtitle","#coach","#sidePanel"].map(s=>page.locator(s).boundingBox()));
        assert.equal(!!status,name==="systems","the readouts belong to the systems");
        others.forEach((other,i)=>{if(status&&overlap(status,other))found.push("tablet and "+name+" at "+size.join("x")+": the readouts and "+["the subtitle","the guide","the panel"][i]);});
      }
      await page.locator("#sheetClose").tap();await sheet(page,"views");await page.locator('[data-view="captain"]').tap();
    }
    assert.deepEqual(found,[]);
    await page.close();
  },
  // The strip of the guide: readable over every page, ticks by itself, stays calm, folds, and lists the steps.
  async strip(){
    const page=await flat(SIZES.small,{coach:true});
    for(const size of Object.values(SIZES)){
      await turn(page,size);
      for(const name of ["views","systems","ground","scene","radio","settings"]){
        await sheet(page,name);await page.waitForTimeout(60);
        const [strip,panel]=await Promise.all(["#coach","#sidePanel"].map(s=>page.locator(s).boundingBox())),where=name+" at "+size.join("x");
        assert.ok(strip,"the guide is hidden behind "+where);assert.ok(!overlap(strip,panel),"the guide lies over "+where);
        for(const id of ["#coachText","#coachLabel","#coachGo","#coachCount"])assert.equal(await free(page,id),true,id+" is covered: "+where);
        assert.ok(strip.x>=0&&strip.y>=48&&strip.height<=130,where+": "+JSON.stringify(strip));
      }
    }
    await turn(page,SIZES.small);
    // From another page: one press shows the control, a second one does the step, and the next one is there by itself.
    await sheet(page,"settings");assert.match(await text(page,"coachPlace"),/頂板・「電力」分頁/);
    await go(page);assert.match(await text(page,"coachPlace"),/就在這一頁/);
    assert.equal(await page.locator(".is-next").count(),1);assert.equal(await free(page,".is-next"),true);
    await page.locator(controlIn("Gen1Btn")).tap();assert.equal(await text(page,"coachText"),"接通 1 號電池","another button changes nothing");
    await page.locator(".is-next").tap();assert.equal(await text(page,"coachText"),"完成：BAT 1");assert.equal(await text(page,"coachSaid"),"BAT 1 → AUTO");assert.equal(await text(page,"coachWhy"),STEPS[0].look);assert.equal(await page.locator(".is-next").count(),0,"nothing is asked for while the user looks");
    await nextWords(page,/^接通 2 號電池$/);assert.equal(await visible(page,"#sidePanel"),true);
    await page.locator(".is-next").tap();await page.locator(controlIn("ExtPwrBtn")).tap();await nextWords(page,/航行燈/);await page.locator(".is-next").tap();await nextWords(page,/1 號慣性系統/);
    assert.equal(await page.locator('[data-tab][aria-selected="true"]').getAttribute("data-tab"),"irs","led to the tab");assert.equal(await free(page,".is-next"),true);assert.match(await text(page,"coachPlace"),/就在這一頁/);assert.equal(await text(page,"coachGoal"),"到 NAV");
    // The list of all steps opens over the page the user was on, and leads back to it.
    await sheet(page,"scene");await page.locator("#coachCount").tap();
    assert.equal(await page.locator("#stepList li").count(),STEPS.length);assert.equal(await page.locator("#stepList .is-done").count(),4);assert.equal(await text(page,"sheetTitle"),"系統");
    await page.locator("#coachCount").tap();assert.equal(await text(page,"sheetTitle"),"場景");
    // So does the key of the phone that goes back, before it closes the page.
    await page.locator("#coachCount").tap();await page.waitForTimeout(400);await page.goBack();await page.waitForTimeout(400);assert.equal(await text(page,"sheetTitle"),"場景");
    await page.goBack();await page.waitForTimeout(400);assert.equal(await visible(page,"#sidePanel"),false);
    // Folded to a chip, it still ticks and counts.
    await foldGuide(page);assert.equal(await visible(page,"#coachText"),false);assert.ok((await page.locator("#coachCount").boundingBox()).width<130);
    const chip=await page.locator("#coach").boundingBox();assert.ok(chip.width<160&&chip.width>=57&&chip.height<=60&&chip.height>=57,"a label that can be pressed: "+JSON.stringify(chip));assert.equal(await visible(page,"#coachGo"),false,"nobody is urged");
    await system(page,"irs");for(const id of ["IR1ModeKnb","IR3ModeKnb","IR2ModeKnb"])await page.locator(controlIn(id,1)).tap();
    await page.waitForFunction(total=>document.querySelector("#coachCount").textContent==="8/"+total,STEPS.length);
    // Something runs now: the label is part of the countdown, which opens to both.
    assert.equal(await visible(page,"#coach"),false);assert.equal(await text(page,"waitStep"),"引導 8/"+STEPS.length);
    await page.locator("#waitChip").tap();await page.waitForTimeout(400);await page.locator("#coachCount").tap();assert.equal(await visible(page,"#coachText"),true);await page.locator("#waitClose").tap();
    // The ground crew comes next: five calls, one after the other; the passengers wait until the fuel is in and the purser asks. The calls come from the row the guide highlights. A control on another leaf
    // follows; then only the countdown is there, and it leads on.
    await nextWords(page,/^呼叫地勤：.*還有 6 項/);
    for(let i=0;i<5;i++){await go(page);await page.waitForTimeout(200);assert.equal(await text(page,"sheetTitle"),"地勤");{const isFree=await free(page,".is-next");assert.equal(isFree,true,"the row of call "+(i+1)+" is in view");}await page.locator(".is-next").tap();await page.waitForTimeout(100);}
    await nextWords(page,/打開六個燃油泵/);
    for(let i=0;i<6;i++){await go(page);await page.locator(".is-next").tap();await page.waitForTimeout(100);}
    await nextWords(page,/FCU 高度/);for(let i=0;i<3;i++){await go(page);await page.locator(".is-next").tap();await page.waitForTimeout(100);}
    await waitsFor(page,/^(旅客登機|加油)$/);assert.match(await text(page,"waitTime"),/^\d+:\d\d$/);assert.equal(await page.locator(".is-next").count(),0);
    await page.close();
  },
  // The same from where everybody is on board: the APU gives the power, the cable goes, and the crew clears the stand.
  async clear(){
    const page=await flat(SIZES.phone,{coach:true});await startAt(page,STEPS.findIndex(step=>step.id==="APUBleedBtn"));
    for(let i=0;i<3;i++){await go(page);await page.waitForTimeout(200);await page.locator(".is-next").tap();} // APU BLEED, EXT PWR, the cable
    await sheet(page,"scene");await nextWords(page,/座艙長.*關艙門並淨空/);await go(page);
    assert.equal(await text(page,"sheetTitle"),"地勤");await page.waitForTimeout(200);assert.equal(await free(page,".is-next"),true,"the row of the crew is in view");
    await page.locator(".is-next").tap();assert.match(await text(page,"coachText"),/已通知地勤/);
    await page.close();
  },
  // Calling everybody but the passengers, who wait for the fuel: each press marks the next service, and the page goes to it. Then all of them at once behind the countdown.
  async stand(){
    for(const size of ["phone","side"]){
      const page=await flat(SIZES[size],{coach:true});await startAt(page,STEPS.findIndex(step=>step.service==="stairs"));await go(page);
      for(let n=5;n>0;n--){
        await page.waitForTimeout(250);assert.equal(await free(page,".is-next"),true,size+": in view with "+n+" left: "+await text(page,"coachText"));
        if(process.env.SMOKE_PICTURES)await page.screenshot({path:process.env.SMOKE_PICTURES+"/stand-"+size+"-"+n+".png"});
        await page.locator(".is-next").tap();
      }
      await page.locator("#sheetClose").tap();await page.locator("#waitChip").tap();await page.waitForTimeout(500);
      assert.ok(await page.locator("#waitRows li").count()>=5,"all five are on the list");const look=()=>page.evaluate(()=>{
        const e=document.querySelector(".wait-rows"),box=e.getBoundingClientRect(),keys=document.querySelector("#timeSpeeds").getBoundingClientRect(),list=document.querySelector("#waitList").getBoundingClientRect();
        return {rows:box.height,more:e.scrollHeight-e.clientHeight,keys:keys.top>=box.bottom-1&&keys.bottom<=list.bottom};});
      const seen=await look();assert.ok(seen.keys&&seen.rows>=56,size+": "+JSON.stringify(seen));assert.equal(await free(page,'#timeSpeeds [data-factor="16"]'),true,size);
      if(process.env.SMOKE_PICTURES)await page.screenshot({path:process.env.SMOKE_PICTURES+"/stand-"+size+"-list.png"});
      await page.close();
    }
  },
  // On a slow line the bar of the departure is asked for while the guide still goes on; until it is there the strip says so.
  async slow(){
    let asked=0,letGo;const held=new Promise(done=>{letGo=done;});
    const page=await enter({viewport:{width:SIZES.phone[0],height:SIZES.phone[1]},isMobile:true,hasTouch:true},{coach:true,routes:page=>page.route("**/src/departure-bar.mjs*",async route=>{asked++;await held;await route.continue();})});
    await startAt(page,STEPS.length-1);await page.waitForTimeout(600);assert.ok(asked>0,"fetched before the guide has ended");
    await doLast(page);await nextWords(page,/^飛機準備好了，可以後推$/);await page.locator("#coachGo").tap();await page.waitForTimeout(500);
    assert.equal(await text(page,"coachGo"),"載入中");assert.match(await text(page,"coachWhy"),/離場控制還在載入/);assert.equal(await visible(page,"#coach"),true);
    letGo();await page.locator("#departBar").waitFor({state:"visible",timeout:15000});assert.equal(await visible(page,"#coach"),false);await page.close();
  },
  // The last step: the strip says that the guide is through, offers the wing, and goes when it is put away.
  async end(){
    const page=await flat(SIZES.phone,{coach:true});await startAt(page,STEPS.length-1);
    await doLast(page);await nextWords(page,/^飛機準備好了，可以後推$/);
    assert.equal(await text(page,"coachCount"),STEPS.length+"/"+STEPS.length);assert.equal(await text(page,"coachGo"),"準備離場");
    await system(page,"guide");assert.equal(await text(page,"coachToggle"),"關閉逐步引導");
    await page.locator("#coachFold").tap();assert.equal(await visible(page,"#coach"),false);assert.equal(await text(page,"coachToggle"),"顯示逐步引導");
    await page.locator("#coachToggle").tap();assert.equal(await text(page,"coachText"),"飛機準備好了，可以後推","asked again, it says so again");
    // Who has read it does not get it again with the saved flight; who has not, does.
    for(const isRead of [true,false]){
      if(isRead)await page.locator("#coachFold").tap();else{await system(page,"guide");await page.locator("#coachToggle").tap();}
      await page.reload();await page.locator("#resumeButton").tap();assert.equal(await visible(page,"#coach"),!isRead,"read: "+isRead);
      if(!isRead)assert.equal(await text(page,"coachText"),"飛機準備好了，可以後推");
    }
    await system(page,"guide");await page.locator("#resetButton").tap();assert.equal(await text(page,"coachText"),"接通 1 號電池");
    await page.close();
  },
  // After a wait nothing moves by itself: the countdown says that it is over, a press on it brings the next step and its ring.
  async waiting(){
    const at=STEPS.findIndex(step=>step.id==="APUStartBtn"),page=await enter(options(SIZES.phone),{coach:true}),ring=page.locator(".guide-mark");await startAt(page,at);await expectReady(page);await allThere(page);
    await go(page);await ring.waitFor({state:"visible",timeout:5000});await page.waitForTimeout(300);await page.touchscreen.tap(...await middle(ring));
    await waitsFor(page,/^(旅客登機|APU)$/);assert.equal(await ring.isVisible(),false,"there is nothing to press");
    // Passengers take a quarter of an hour: there is something to do meanwhile. It goes away when a button is due.
    const offer=page.locator("#walkOffer");
    await offer.waitFor({state:"visible",timeout:20000});assert.match(await offer.textContent(),/繞機檢查/);
    await arrived(page);assert.equal((await broken(page)).join("\n"),"","the countdown and the offer");
    for(let i=0;i<60&&!await page.locator("#timeBox.leads-on").isVisible();i++)await skip(page,15);
    await page.locator("#timeBox.leads-on").waitFor({timeout:5000});assert.equal(await visible(page,"#coach"),false);assert.equal(await ring.isVisible(),false);assert.equal(await offer.isVisible(),false,"a button is due");
    await nextWords(page,/^接通 APU 引氣/);await page.waitForTimeout(700);await ring.waitFor({state:"visible",timeout:5000});await page.waitForTimeout(300);
    await page.touchscreen.tap(...await middle(ring));await waitWords(page,/^完成：/);
    await page.close();
  },
  // 去看 in the list leads to where something can be watched, only for a press, and 退回 back to where the user was.
  async look(){
    const page=await enter(options(SIZES.phone),{coach:true}),back=page.locator(".grip-back"),view=()=>page.locator("#viewMap .is-current").getAttribute("data-view");
    await startAt(page,7);await expectReady(page);await allThere(page);
    for(const id of ["APUMasterBtn","APUStartBtn"]){await system(page,"apu");await page.locator(controlIn(id)).tap();}await page.locator("#sheetClose").tap();await page.waitForTimeout(400);const from=await view();
    const look=async name=>{await page.locator("#waitChip").tap();await page.waitForTimeout(450);await page.locator("#waitRows li",{hasText:name}).getByRole("button",{name:/去看/}).tap();await back.waitFor({state:"visible",timeout:30000});await page.waitForTimeout(700);};
    await look("APU");assert.equal(await view(),"main");assert.equal(await visible(page,"#waitList"),false);
    const [key,chip]=await Promise.all([back,page.locator("#timeBox")].map(l=>l.boundingBox()));assert.ok(key.height>=44&&key.width>=44&&!overlap(key,chip));
    await page.screenshot({path:"a320-look.png"});await back.tap();await page.waitForTimeout(700);assert.equal(await view(),from);assert.equal(await back.isVisible(),false);
    // From two places in a row the way back is still the first one; a view chosen by hand ends it.
    await look("APU");await look("慣導");assert.equal(await view(),"captain");await page.goBack();await page.waitForTimeout(700);assert.equal(await view(),from);
    await look("APU");await sheet(page,"views");await page.locator('[data-view="overhead"]').tap();await page.waitForTimeout(500);assert.equal(await back.isVisible(),false);
    await page.close();
  },
  // What there is to read on the tablet while the guide waits. It has a job of its own in the workflow: three aircraft are got ready for it.
  async tablet(){
    const page=await enter(options(SIZES.phone),{coach:true}),back=page.locator(".grip-back"),view=()=>page.locator("#viewMap .is-current").getAttribute("data-view");
    // The briefing: three pages, each a touch further. While it is read the tablet does not turn, and afterwards it is where it was; then the walk-round has its place.
    const paper=page.locator("#tabletOffer"),walk=page.locator("#walkOffer"),sizes=[SIZES.barred,SIZES.side,SIZES.phone],kept=()=>page.evaluate(()=>{dispatchEvent(new Event("pagehide"));return JSON.parse(localStorage.getItem("a320-save")).state;});
    const [a,b,,d]=TABLETS[0].corners,lastRow=()=>deckPoint(page,"tablet",a.map((v,i)=>v+(b[i]-v)*.8+(d[i]-v)*713/TABLET[1])),shown=async()=>{const {tablet:t}=await kept();return [t.page,t.part,t.chosen];};
    await startAt(page,"board");await expectReady(page);await allThere(page);await paper.waitFor({state:"visible",timeout:20000});assert.match(await paper.textContent(),/起飛簡報/);
    for(const size of sizes){await turn(page,size);await arrived(page);assert.equal((await broken(page)).join("\n"),"",String(size));assert.equal(await walk.isVisible(),false,"one at a time");}
    const before=await shown();await paper.tap();await back.waitFor({state:"visible",timeout:30000});await arrived(page);await page.waitForTimeout(700);assert.deepEqual(await shown(),["departure",2,false]);assert.equal((await kept()).briefing.seen,true);
    for(const part of [3,4]){const row=await lastRow();assert.equal(row.hit,"world","something lies over the way to the next page");await page.touchscreen.tap(row.x,row.y);await page.waitForTimeout(500);assert.deepEqual(await shown(),["departure",part,false]);}
    const seat=await view(),end=await lastRow();assert.equal(seat,"tablet");assert.equal(end.hit,"world");await page.touchscreen.tap(end.x,end.y);await back.waitFor({state:"hidden",timeout:20000}); // the last row of the last page does what 退回 does
    await page.waitForTimeout(900);assert.equal(await view(),"captain");assert.deepEqual(await shown(),before,"the tablet is where it was");assert.deepEqual([await paper.isVisible(),await walk.isVisible()],[false,true]);
    // Who has come without the button has no key 退回: that row leads to the seat beside the tablet.
    await page.evaluate(()=>document.querySelector('#viewMap [data-view="tablet"]').click());await arrived(page);await page.waitForTimeout(500);assert.equal(await view(),"tablet");
    // The last load sheet comes while the last passengers sit down: one small button leads to the tablet, and the way back is the same.
    await startAt(page,"sheet");await expectReady(page);await allThere(page);const go=id=>page.evaluate(id=>document.querySelector(`#viewMap [data-view="${id}"]`).click(),id);
    for(const size of sizes){
      await turn(page,size);await paper.waitFor({state:"visible",timeout:20000});await arrived(page);assert.equal(await walk.isVisible(),false,"one at a time");
      assert.equal(await visible(page,"#coach"),false,"nothing is due");assert.equal((await broken(page)).join("\n"),"",String(size));
    }
    await paper.tap();await back.waitFor({state:"visible",timeout:30000});await page.waitForTimeout(700);assert.equal(await view(),"tablet");assert.equal(await paper.isVisible(),false,"it is here");
    for(const size of sizes){await turn(page,size);await arrived(page);await page.waitForTimeout(500);assert.equal((await lastRow()).hit,"world",size+": something lies over the row");}
    // It has been looked at: the walk-round has its place again, though nobody has accepted anything. That can be done at any time.
    await back.tap();await page.waitForTimeout(700);assert.equal(await view(),"captain");assert.deepEqual([await paper.isVisible(),await walk.isVisible()],[false,true]);
    {const {loadsheet,tablet}=await kept();assert.deepEqual([loadsheet.by,tablet.chosen],["",false],"reading it is not accepting it, and no choice of a page");}
    await go("tablet");await arrived(page);await page.waitForTimeout(700);const row=await lastRow();await page.touchscreen.tap(row.x,row.y);await page.waitForTimeout(500);
    {const {tablet,loadsheet}=await kept();assert.deepEqual([tablet.page,tablet.part,loadsheet.by,loadsheet.passengers],["departure",1,"captain",144]);}
    // To look at it does not stop a wait that is being passed quickly.
    await startAt(page,"sheet");await expectReady(page);await allThere(page);await paper.waitFor({state:"visible",timeout:20000});await page.locator("#waitChip").tap();await page.waitForTimeout(450);
    assert.equal(await page.evaluate(()=>{[...document.querySelectorAll("#waitRows button")].find(b=>b.textContent==="等到完成"&&!b.hidden).click();document.querySelector("#tabletOffer").click();return document.querySelector("#timeBox").classList.contains("is-fast");}),true,"still fast");
    await page.locator("#timeBox.leads-on").waitFor({state:"attached",timeout:20000});assert.equal(await view(),"tablet");
    // Without the guide, and with nothing on the move that would bring the page up to date: whoever saw only the dark tablet is still offered it.
    await startAt(page,"still");await expectReady(page);await allThere(page);await sheet(page,"settings");await page.locator("#coachToggle").evaluate(e=>e.click());await page.locator("#sheetClose").tap();
    await paper.waitFor({state:"visible",timeout:20000});await page.waitForTimeout(1500);
    await go("tablet");await page.waitForTimeout(900);assert.equal(await paper.isVisible(),false,"the tablet is here");await go("captain");await page.waitForTimeout(900);assert.equal(await paper.isVisible(),true,"nobody has looked at it yet");
    await paper.tap();await back.waitFor({state:"visible",timeout:30000});await page.waitForTimeout(700);assert.equal(await paper.isVisible(),false);assert.equal((await kept()).loadsheet.seen,1,"who closes the page here is not offered it again");await back.tap();await page.waitForTimeout(900);assert.equal(await paper.isVisible(),false,"it has been looked at");
    await page.close();
  },
  // 跳到下一個: one press shows the next step and leads there, exactly as 帶我去; without a press nothing moves.
  async jump(){
    const page=await enter(options(SIZES.small),{coach:true}),ring=page.locator(".guide-mark"),button=page.locator("#coachGo"),view=()=>page.locator("#viewMap .is-current").getAttribute("data-view");
    const led=async(id,what)=>{await ring.waitFor({state:"visible",timeout:30000}).catch(()=>assert.fail(what+": no ring"));assert.equal(await page.locator(".is-next").getAttribute("data-control"),id,what);};
    const offers=async(words=/^跳到下一個$/)=>{
      assert.match(await button.textContent(),words);const box=await button.boundingBox();assert.ok(box.width>=44&&box.height>=44,JSON.stringify(box));
      assert.ok(await button.evaluate(e=>e.scrollWidth<=e.clientWidth&&e.scrollHeight<=e.clientHeight),"the words are cut off");assert.equal(await free(page,"#coachGo"),true);
    };
    await expectReady(page);await allThere(page);const start=await view();
    // Out of the pause. The step was done on a panel, the user looks at another one or at the aircraft from outside.
    await system(page,"elec");await page.locator(controlIn("BatteryBtn1")).tap();await page.locator("#sheetClose").tap();await offers();
    await waitWords(page,/^接通 2 號電池$/);await page.waitForTimeout(1500);assert.equal(await view(),start,"nobody has pressed");assert.equal(await ring.isVisible(),false);
    await system(page,"elec");await page.locator(controlIn("BatteryBtn2")).tap();await page.locator("#sheetClose").tap();await offers();await page.screenshot({path:"a320-jump.png"});
    await button.tap();await led("ExtPwrBtn","in the pause");
    await system(page,"elec");await page.locator(controlIn("ExtPwrBtn")).tap();await system(page,"exterior");await page.locator(controlIn("NavLogoLtSwtch",1)).tap();await sheet(page,"scene");await offers();await button.tap();
    assert.equal(await page.locator('[data-tab][aria-selected="true"]').getAttribute("data-tab"),"irs","from another panel to the tab");await led("IR1ModeKnb","from another panel");
    // Folded it is a label without a button. One tap opens it, the next one leads there.
    await page.locator("#sheetClose").tap();await foldGuide(page);await page.locator("#viewMap [data-view=\"captain\"]").evaluate(e=>e.click());await page.waitForTimeout(700);
    assert.equal(await visible(page,"#coachGo"),false);const label=await page.locator("#coach").boundingBox();await page.locator("#coachCount").tap();
    await offers(/^帶我去$/);await button.tap();await led("IR1ModeKnb","folded");await foldGuide(page);await page.waitForTimeout(700);assert.ok((await page.locator("#coach").boundingBox()).width<=label.width+1);
    const [at,strip]=[await placed(ring),await page.locator("#coach").boundingBox()];assert.ok(!overlap(at,strip),"the chip covers the control");await page.screenshot({path:"a320-jump-folded.png"});
    // The crew is asked for: the panel opens. Then there is only a wait, and nowhere to go to.
    await startAt(page,14);await expectReady(page);await allThere(page);await system(page,"elec");await page.locator(controlIn("ExtPwrBtn")).tap();await page.locator("#sheetClose").tap();
    await offers();await button.tap();assert.equal(await text(page,"sheetTitle"),"地勤");await page.waitForTimeout(400);await page.locator(".is-next").tap();
    await offers();await button.tap();await page.waitForTimeout(400);await page.locator(".is-next").tap();await offers(/^繼續$/);await button.tap();await waitsFor(page,/^淨空檢查$/);
    // From outside, on the green countdown.
    await page.locator("#placeButton").evaluate(e=>e.click());await page.waitForFunction(()=>/回座艙/.test(document.querySelector("#placeButton").textContent),null,{timeout:60000});await allThere(page);
    await skip(page,130);await page.locator("#timeBox.leads-on").waitFor({timeout:5000});assert.equal(await text(page,"waitTime"),"跳到下一個");await page.waitForTimeout(1500);
    assert.match(await text(page,"placeButton"),/回座艙/,"nothing moves by itself");await page.locator("#waitChip").tap();await led("SeatBeltSwtch","from outside");assert.match(await text(page,"placeButton"),/看機外/);
    await page.close();
  },
  // With the panel closed the same button turns the 3D view: the control gets a ring, and nothing covers it.
  async cockpit(name="small"){
    const page=await enter(options(SIZES[name]),{coach:true});await expectReady(page);await allThere(page);
    const ring=page.locator(".guide-mark"),covers="#coach,#timeBox,.status,.round,#placeButton,.dock,#sidePanel,#netStatus,#subtitle,.toast.is-on";
    const clipped=box=>box.evaluate(e=>getComputedStyle(e).clipPath!=="none");
    const isFree=async what=>{
      await ring.waitFor({state:"visible",timeout:5000});await page.waitForTimeout(300);const at=await placed(ring);
      // Without a box it has gone since: then it covers nothing.
      for(const other of await page.locator(covers).all()){const box=await other.isVisible()&&!await clipped(other)&&await other.boundingBox();if(box)assert.ok(!overlap(at,box),what+": the ring is covered by "+await other.evaluate(e=>e.id||e.className)+" "+JSON.stringify(at));}
      return [at.x+at.width/2,at.y+at.height/2];
    };
    await go(page);assert.equal(await visible(page,"#sidePanel"),false,"nothing opens over the cockpit");
    const point=await isFree(name);await page.touchscreen.tap(...point);
    assert.match(await text(page,"coachText"),/完成：BAT 1/,"the ring is around the control: "+await text(page,"targetInfo"));
    await waitWords(page,/^接通 2 號電池$/); // nobody presses: the pause ends by itself, and the picture stays
    // The next one is in the same picture and has the ring already. A tap beside it changes nothing.
    const next=await isFree(name+", next");assert.ok(Math.hypot(next[0]-point[0],next[1]-point[1])>5,"the ring has moved on");
    await page.screenshot({path:"a320-guide-"+name+".png"});
    await page.touchscreen.tap(...next);await waitWords(page,/^接上地面電源/);
    // The third one is out of this picture: the picture stays until the user asks. The three IR knobs stand close together, and each is hit.
    await page.waitForTimeout(1200);if(name==="small")assert.equal(await ring.isVisible(),false,"the picture has moved by itself");
    await go(page);await page.waitForTimeout(700);await page.touchscreen.tap(...await isFree(name+", EXT PWR"));await waitWords(page,/航行燈/);
    await go(page);await page.waitForTimeout(700);assert.match(await tapAndSet(page,await isFree(name+", NAV & LOGO"),1),/NAV & LOGO/);await waitWords(page,/1 號慣性系統/);
    assert.equal(await ring.isVisible(),false,"another view is up to the user");await go(page);
    for(const n of [1,2,3]){
      await waitWords(page,new RegExp(n+" 號慣性系統"));await page.waitForTimeout(500);const at=await isFree(name+", IR "+n);
      if(n===1)await page.screenshot({path:"a320-guide-"+name+"-ir.png"});
      assert.match(await tapAndSet(page,at,1),new RegExp("IR "+n));
    }
    await nextWords(page,/^呼叫地勤/);await startAt(page,STEPS.findIndex(step=>step.id==="APUMasterBtn"));await expectReady(page);await allThere(page);
    await nextWords(page,/APU 主開關/);await go(page);await isFree(name+", APU MASTER");
    // Looking around takes the ring away; the button brings the picture and the ring back, also with the panel open.
    const touch=await fingers(page),[x,y]=[SIZES[name][0]*.4,SIZES[name][1]*.4];await touch.drag([x,y],[x+70,y+20]);assert.equal(await ring.isVisible(),false);
    await sheet(page,"scene");await go(page);await isFree(name+" with the panel");assert.equal(await free(page,".is-next"),true);
    await page.screenshot({path:"a320-guide-"+name+"-panel.png"});
    await page.close();
  },
  side:()=>parts.cockpit("side"),
  // A press while the picture turns only stops it. So the ring may not come before the picture stands, also on a phone that draws slowly.
  async early(){
    const page=await enter(options(SIZES.phone),{coach:true});await expectReady(page);await allThere(page);await goOn(page);
    await page.evaluate(()=>{
      const ring=document.querySelector(".guide-mark"),canvas=document.querySelector("#world");
      const press=()=>{
        if(ring.hidden)return;
        seen.disconnect();const {left,top,width,height}=ring.getBoundingClientRect(),at={clientX:left+width/2,clientY:top+height/2,pointerId:77,pointerType:"touch",isPrimary:true,button:0,bubbles:true,cancelable:true};
        for(const type of ["pointerdown","pointerup"])canvas.dispatchEvent(new PointerEvent(type,at));
      },seen=new MutationObserver(press);
      const draw=requestAnimationFrame;window.requestAnimationFrame=next=>setTimeout(()=>draw(next),400);
      seen.observe(ring,{attributes:true});document.querySelector("#coachGo").click();
    });
    await page.waitForFunction(()=>/完成：BAT 1/.test(document.querySelector("#coachText").textContent),null,{timeout:10000,polling:50}).catch(async()=>assert.fail("the first press on the ring did nothing: "+await text(page,"targetInfo")));
    await page.close();
  },
  // A new visitor: what nobody uses is put away, one button brings it back, and the guide shows a control in the very middle.
  async rest(){
    for(const name of ["phone","side"]){
      const [width,height]=SIZES[name],page=await enter(options(SIZES[name]),{coach:true,rest:true}),tools=[".dock","#moreButton"];await expectReady(page);
      const button=page.locator("#toolsButton"),away=()=>button.waitFor({state:"visible",timeout:20000}),each=async on=>{for(const id of tools)assert.equal(await visible(page,id),on,name+": "+id);};
      await away();await each(false);
      await page.waitForFunction(()=>!document.querySelector("#targetInfo").classList.contains("is-on"),null,{timeout:10000}); // while something is said, the strip says it in place of the label
      // Nobody is urged to press on: of the guide only a small label is left, without its button, and a tap brings all of it back.
      const strip=await page.locator("#coach").boundingBox();assert.ok(strip.height<=60&&strip.width<width*.4,name+": the guide is a small label, "+JSON.stringify(strip));
      for(const id of ["#coachText","#coachGo"])assert.equal(await visible(page,id),false,name+": "+id+" is put away");
      // The way out of the cockpit and back stays, where it is in the dock, unless the user does not want that.
      for(const id of ["#coachCount","#toolsButton","#placeButton"])assert.equal(await free(page,id),true,name+": "+id);
      const near=async()=>{const b=await page.locator("#placeButton").boundingBox();return [b.x+b.width/2,b.y+b.height/2];},away1=await near();assert.equal((await broken(page)).join("\n"),"",name+": put away");
      await page.locator("#coachCount").tap();await each(true);for(const id of ["#coachText","#coachLabel","#coachGo"])assert.equal(await free(page,id),true,name+": "+id);
      assert.equal(await visible(page,"#sidePanel"),false,"the label opens the strip, not the list");
      const there=await page.locator("#placeButton").boundingBox();assert.ok(away1[0]>there.x&&away1[0]<there.x+there.width&&away1[1]>there.y&&away1[1]<there.y+there.height,name+": it has not moved from under the thumb");
      const keep=on=>page.evaluate(on=>{const t=document.querySelector("#placeStaysToggle");if(t.checked!==on)t.click();},on);
      await keep(false);await away();assert.equal(await visible(page,"#placeButton"),false,name+": switched off");await keep(true);assert.equal(await visible(page,"#placeButton"),true);
      await button.tap();await each(true);assert.equal(await button.isVisible(),false);
      await sheet(page,"scene");await page.waitForTimeout(6500);assert.equal(await visible(page,".dock"),true,name+": a panel is open, the dock stays");await page.locator("#sheetClose").tap();await away();
      await page.locator("#coachCount").tap();await go(page);const ring=page.locator(".guide-mark");await ring.waitFor({state:"visible",timeout:5000});await page.waitForTimeout(300);
      const at=await ring.boundingBox(),x=at.x+at.width/2,y=at.y+at.height/2;
      assert.ok(Math.hypot(x-width/2,y-height/2)<3,name+": the control is in the middle, not at "+[x,y]);await page.screenshot({path:"a320-rest-"+name+".png"});
      await page.touchscreen.tap(x,y);assert.match(await text(page,"coachText"),/完成：BAT 1/);
      // Put away, it says for a moment where to look, without a button to hurry on, and is a label again.
      await away();if(await page.locator("#coach.is-done").count()){assert.equal(await visible(page,"#coachWhy"),true);assert.equal(await visible(page,"#coachGo"),false);}
      await page.locator("#coach.is-folded").waitFor({timeout:10000});assert.equal(await visible(page,"#coachGo"),false);await page.close();
    }
  },
  // On the lowest phone, with the panel open: no hole in the 3D picture, whichever tab is open, and a ring in sight.
  async low(){
    const page=await enter(options(SIZES.barred),{coach:true}),ring=page.locator(".guide-mark");await expectReady(page);
    /** The height of the largest band of one colour, across the picture above the strip of the guide. */
    const band=async()=>{
      const [status,strip]=await Promise.all([".status","#coach"].map(s=>page.locator(s).boundingBox())),top=Math.ceil(status.y+status.height)+2;
      const shot=(await page.screenshot()).toString("base64"); // the whole page: a cut-out one is drawn in another way, without the fault
      return page.evaluate(async([shot,top,end])=>{
        const image=await createImageBitmap(await (await fetch("data:image/png;base64,"+shot)).blob()),{width,height}=image,c=new OffscreenCanvas(width,height).getContext("2d");
        c.drawImage(image,0,0);const {data}=c.getImageData(0,0,width,height);let rows=0,most=0;
        for(let y=top;y<end;y++){
          const row=data.subarray((y*width+20)*4,(y*width+width-30)*4),isPlain=row.every((v,i)=>Math.abs(v-row[i%4])<3);
          rows=isPlain?rows+1:0;most=Math.max(most,rows);
        }
        return most;
      },[shot,top,Math.floor(strip.y)-2]);
    };
    const inSight=async what=>{
      // Pressed while finer pictures still arrive, the control makes room for the line about them; then it has to come back.
      await allThere(page);
      await ring.waitFor({state:"visible",timeout:5000});await page.waitForTimeout(300);const at=await placed(ring);
      for(const other of [".status","#timeBox","#coach",".grip-back","#sidePanel"]){const box=await visible(page,other)&&await page.locator(other).boundingBox();if(box)assert.ok(!overlap(at,box),what+": "+other+" lies over the ring "+JSON.stringify(at));}
    };
    await sheet(page,"systems");
    for(const index of [0,1]){await go(page);await page.waitForTimeout(700);await inSight("step "+(index+1));await page.locator(".is-next").tap();await page.waitForTimeout(1300);}
    await page.locator(controlIn("ExtPwrBtn")).tap();await page.locator('.dock [data-sheet="views"]').tap();await risen(page,"views");await page.locator('[data-view="main"]').tap();
    await sheet(page,"systems");const holes=[];
    for(const tab of await page.locator("[data-tab]").all()){
      await tab.tap();await page.waitForTimeout(400);const rows=await band();if(rows>40)holes.push(await tab.textContent()+": "+rows+" px");
    }
    assert.deepEqual(holes,[],"a part of the picture is not drawn");
    const pumps=STEPS.findIndex(step=>step.id===PUMP_BUTTONS[0]);await startAt(page,pumps);await expectReady(page);await sheet(page,"systems");await go(page);await page.waitForTimeout(700);await inSight("the first pump");
    // The stairs have come and the purser asks: while the subtitle is there the control makes room for it, and then it is clear of everything again.
    await skip(page,130);await page.locator("#subtitle").waitFor({state:"visible",timeout:15000});await page.waitForTimeout(1500);
    { // so low a page leaves 42 px between the two, less than the ring is high: its middle has to be there
      const [said,own,strip]=await Promise.all([page.locator("#subtitle"),ring,page.locator("#coach")].map(e=>e.boundingBox())),y=own.y+own.height/2;
      assert.ok(y>said.y+said.height+15&&y<strip.y-15,"the pump is covered while the purser asks: "+JSON.stringify([said,own,strip]));
    }
    await page.locator("#subtitleStop").tap();await page.locator("#subtitle").waitFor({state:"hidden",timeout:5000});await page.waitForTimeout(1500);await inSight("after the purser");
    // Now a countdown goes and nobody speaks: the picture does not move, so the ring stays as it is.
    const ringAt=()=>ring.evaluate(e=>e.style.transform),stood=await ringAt();
    await ring.evaluate(e=>{globalThis.blinks=0;new MutationObserver(()=>{if(e.hidden)globalThis.blinks++;}).observe(e,{attributes:true,attributeFilter:["hidden"]});});
    const names=()=>text(page,"waitName"),was=await names();for(let i=0;i<20&&await names()===was;i++)await skip(page,15);await page.waitForTimeout(1500);assert.equal(await visible(page,"#subtitle"),false);assert.notEqual(await names(),was,"nothing has changed in the corner");
    assert.equal(await ringAt(),stood);assert.equal(await page.evaluate(()=>blinks),0,"the ring blinks");
    await page.locator(".is-next").tap();await nextWords(page,/還有 5 個/);await go(page);await page.waitForTimeout(1500);await inSight("the second pump");
    await page.screenshot({path:"a320-guide-low.png"});await page.close();
  },
  // Who works in the 3D cockpit is led to the ground crew and back to the 3D cockpit, not to the panel.
  async crew(){
    const page=await enter(options(SIZES.phone),{coach:true});await startAt(page,STEPS.findIndex(step=>step.service==="clearance"));await expectReady(page);await allThere(page);
    await go(page);assert.equal(await text(page,"sheetTitle"),"地勤");await page.waitForTimeout(400);await page.locator(".is-next").tap();
    assert.match(await text(page,"coachText"),/^已通知地勤/);await waitsFor(page,/^淨空檢查$/);
    await skip(page,130);await page.locator("#timeBox.leads-on").waitFor({timeout:5000});await nextWords(page,/^把 SEAT BELTS/);await go(page);await page.locator(".guide-mark").waitFor({state:"visible",timeout:5000});
    assert.equal(await visible(page,"#sidePanel"),false,"the panel is in the way");
    // Who has chosen the panel stays there.
    await sheet(page,"ground");await go(page);assert.equal(await text(page,"sheetTitle"),"系統");assert.equal(await visible(page,"#sidePanel"),true);
    await page.close();
  },
  /**
   * The guide and the hand on the same picture: a closer picture has the way back that a finger gets, the ring is where
   * the control is after every move, and nobody takes the picture or the selected control away from a hand that uses it.
   */
  async hand(name="phone"){
    const page=await enter(options(SIZES[name]),{coach:true});await expectReady(page);await allThere(page);
    const ring=page.locator(".guide-mark"),bar=page.locator(".grip-bar"),back=page.locator(".grip-back"),touch=await fingers(page),[width,height]=SIZES[name],empty=name==="phone"?[30,480]:[255,118]; // no control there in the closer picture
    const at=async()=>{await ring.waitFor({state:"visible",timeout:5000});await page.waitForTimeout(400);return middle(ring);};
    const tap=async point=>{await page.touchscreen.tap(...point);await page.waitForTimeout(250);};
    /** The next control is not in the middle, where the guide would have put it. */
    const isAside=async()=>!await ring.isVisible()||Math.abs((await middle(ring))[0]-width/2)>40;
    const pressed=()=>page.waitForFunction(()=>/^完成：BAT 1/.test(document.querySelector("#coachText").textContent));
    const again=async()=>{await system(page,"elec");await page.locator(controlIn("BatteryBtn1")).tap();await page.locator("#sheetClose").tap();await waitWords(page,/^接通 1 號電池$/);};
    await go(page);const near=await at(),isCloser=await back.isVisible();
    if(name==="phone")assert.ok(isCloser,"upright the buttons are so small that the picture comes closer");
    if(isCloser){
      assert.ok(!overlap(await ring.boundingBox(),await back.boundingBox()),"the way back lies over the control");
      await page.screenshot({path:"a320-guide-closer-"+name+".png"});
      // Back to the usual picture, with the key and with two taps. The ring is around the control there as well.
      await back.tap();await page.waitForTimeout(700);assert.equal(await back.isVisible(),false);
      if(await ring.isVisible())assert.ok(Math.hypot(...(await at()).map((v,i)=>v-near[i]))>3,"the ring has stayed behind");
      await go(page);const second=await at();assert.ok(Math.hypot(second[0]-near[0],second[1]-near[1])<3,"asked again, the picture is the same");
      await tapTwice(page,true,{x:empty[0],y:empty[1]});await page.waitForTimeout(800);assert.equal(await back.isVisible(),false,"two taps lead back");
      await go(page);
    }
    await tap(await at());await pressed();await again();
    // A finger rests on the picture while the step is done: nothing moves, not even once it is lifted.
    await go(page);await at();await touch.down(empty);
    await page.evaluate(()=>{for(const id of ["BatteryBtn1","BatteryBtn2"])document.querySelector(`[data-control="${id}"]`).click();});
    await waitWords(page,/^接上地面電源/);await page.waitForTimeout(2200);await touch.up();await page.waitForTimeout(1500);const stays=await isAside();
    await go(page);await page.waitForTimeout(700);await at();assert.equal(await stateOf(page,"ExtPwrBtn"),"可接通");
    if(name==="phone")assert.ok(stays,"the picture went on by itself");
    await tap(await middle(ring));await nextWords(page,/航行燈/);await system(page,"exterior");await page.locator(controlIn("NavLogoLtSwtch",1)).tap();await page.locator("#sheetClose").tap();await nextWords(page,/1 號慣性系統/);
    // A knob is selected first. Its bar stands beside the strip of the guide, and stays when the step is done.
    await go(page);await tap(await at());await bar.waitFor({state:"visible"});await page.waitForTimeout(600);
    const apart=async what=>{
      const boxes=await Promise.all([bar,page.locator("#coach"),page.locator(".dock")].map(l=>l.boundingBox())),[own]=boxes;
      assert.ok(own.x>=0&&own.y>=0&&own.x+own.width<=width&&own.y+own.height<=height,what+": the bar leaves the picture");
      boxes.forEach((a,i)=>boxes.forEach((b,j)=>assert.ok(j<=i||!overlap(a,b),what+": "+i+" lies over "+j+" "+JSON.stringify([a,b]))));
    };
    await apart("selected");assert.equal(await ring.isVisible(),false,"a selected control has the ring of the hand");
    const strip=await page.locator("#coach").boundingBox();await page.screenshot({path:"a320-guide-bar-"+name+".png"});
    await page.locator(".grip-keys button:visible").nth(1).tap();await waitWords(page,/2 號慣性系統/);await page.waitForTimeout(2200);
    assert.equal(await page.locator(".grip-bar strong").textContent(),"IR 1","the guide has taken the control away");await apart("done");
    assert.ok(Math.abs((await page.locator("#coach").boundingBox()).x-strip.x)<1,"the strip has moved");
    await page.locator(".grip-close").tap();await tap(await at());assert.equal(await page.locator(".grip-bar strong").textContent(),"IR 2","then it goes on");
    // Whoever presses is taken on from a selected control as well: its bar goes, and the ring is around the next one.
    await page.locator(".grip-keys button:visible").nth(1).tap();await nextWords(page,/3 號慣性系統/);await page.waitForTimeout(700);assert.equal(await bar.isVisible(),false);
    await tap(await at());assert.equal(await page.locator(".grip-bar strong").textContent(),"IR 3","led on by one press");
    // Asked for by the user, the panel opens and the bar goes. "Back" closes the panel, then it leaves the closer picture.
    await sheet(page,"scene");assert.equal(await bar.isVisible(),false);const layers=[page.locator("#sidePanel"),back];assert.equal(await back.isVisible(),true);
    for(const layer of layers){await page.waitForTimeout(400);assert.equal(await layer.isVisible(),true);await page.goBack();await page.waitForTimeout(800);assert.equal(await layer.isVisible(),false);}
    await page.close();
  },
  handSide:()=>parts.hand("side"),
  // The countdown and the guide are one card: small one label with both, pressed the list with the speeds and the step.
  async card(){
    const page=await enter(options(SIZES.phone),{coach:true,rest:true}),chip=page.locator("#waitChip");await expectReady(page);
    await page.evaluate(()=>{for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])document.querySelector(`[data-control="${id}"]`).click();document.querySelector("[data-service=stairs]").click();});
    await noteTouches(page);
    for(const name of ["phone","barred","largeSide","barredSmallSide"]){
      await turn(page,SIZES[name]);await page.locator(".is-resting").waitFor({timeout:20000});await page.locator("#coach.is-done").waitFor({state:"detached",timeout:9000});await page.waitForTimeout(400);
      assert.equal(await visible(page,"#coach"),false,name+": one label, not two");assert.match(await text(page,"waitStep"),/^引導 \d+\/\d+$/);assert.match(await chip.getAttribute("aria-label"),/引導 \d+/);
      assert.equal((await broken(page)).join("\n"),"",name+": small");
      await chip.tap();await page.waitForTimeout(600);await arrived(page); // the guide unfolds with the next picture, and that one can take longer than any fixed time
      for(const id of ["#coachText","#coachGo",'#timeSpeeds [data-factor="16"]',"#waitClose"]){const isFree=await free(page,id);assert.equal(isFree,true,name+": "+id+(isFree?"":" "+await whatLies(page,id)));}
      const [list,strip]=await Promise.all(["#waitList","#coach"].map(s=>page.locator(s).boundingBox()));
      assert.ok(Math.abs(list.y+list.height-strip.y)<2&&Math.abs(list.x-strip.x)<2&&Math.abs(list.width-strip.width)<2,name+": one card "+JSON.stringify([list,strip]));
      assert.equal((await broken(page,{middle:1})).join("\n"),"",name+": open");if(process.env.SMOKE_PICTURES)await page.screenshot({path:process.env.SMOKE_PICTURES+"/card-"+name+".png"});
      await page.locator("#waitClose").tap();
    }
    await page.close();
  },
  // The rules at the top of public/phone.css, at every moment that needs no 3D picture. By hand: browser-depart.mjs.
  async rules(){
    const page=await flat(SIZES.small,{coach:true}),found=[],pages=["views","systems","ground","scene","radio","settings","more"];
    // The message of the 3D picture that cannot be loaded here is no part of what is measured.
    await page.addStyleTag({content:"#loadStatus{display:none!important}"});
    const check=async(what,options)=>{await page.waitForTimeout(250);for(const wrong of await broken(page,options))found.push(what+": "+wrong);};
    const more=()=>page.locator("#moreButton").tap();
    for(const [name,size] of Object.entries(SIZES)){
      await turn(page,size);await check("cold, "+name);
      // 塔台 is one of the dock, not behind 更多. On its side the way out of the cockpit is alone in the left corner.
      const dock=await page.locator(".dock button").evaluateAll(all=>all.filter(b=>b.offsetHeight).map(b=>[b.textContent.trim(),b.getBoundingClientRect()]).map(([n,r])=>[n,r.left<innerWidth/3&&r.top<innerHeight/3]));
      assert.deepEqual(dock.map(([n])=>n),["看機外","視角","系統","地勤","塔台","更多"],name);
      if(size[0]>size[1])assert.deepEqual(dock.filter(([,left])=>left).map(([n])=>n),["看機外"],name+": at the left");
      for(const which of pages){if(which==="more")await more();else await sheet(page,which);await check(which+", "+name,{middle:1});}
      await page.locator("#sheetClose").tap();
    }
    // While the crew works: the countdown, and its list. A panel and the list are never open at the same time.
    await turn(page,SIZES.phone);await sheet(page,"ground");await page.locator("[data-service=stairs]").tap();await page.locator("#waitChip").tap();await page.waitForTimeout(400);
    assert.equal(await visible(page,"#sidePanel"),false,"the list closes the panel");
    for(const [name,size] of Object.entries(SIZES)){
      await turn(page,size);if(!await visible(page,"#waitList"))await page.locator("#waitChip").tap();await page.waitForTimeout(400);await check("list, "+name,{middle:1});
      assert.equal(await visible(page,"#placeButton"),size[0]<size[1],name+": the open list has the whole height on its side");
      await sheet(page,"ground");assert.equal(await visible(page,"#waitList"),false,"the panel closes the list");await page.locator("#sheetClose").tap();await check("waiting, "+name);assert.equal(await visible(page,"#placeButton"),true,name+": the button is back");
    }
    // What was put away comes back with one tap, and "back" closes the page behind 更多 as every other.
    await more();await page.waitForTimeout(500);await page.goBack();await page.waitForTimeout(500);assert.equal(await visible(page,"#sidePanel"),false);
    await more();await page.locator('[data-press="hideButton"]').tap();assert.equal(await visible(page,".dock"),false);await page.locator("#showButton").tap();
    for(const id of [".dock","#coachText","#moreButton"])assert.equal(await visible(page,id),true,id);
    assert.equal(found.join("\n"),"");await page.close();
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
