// SPDX-License-Identifier: GPL-2.0-only
// Browser regression: random radio exchanges and crew announcements, their labels and sources, and when they keep quiet.
// SMOKE_LAYOUT=desktop|phone|landscape runs one layout; SMOKE_PARTS=quiet,piece,cabin,limits a subset. SHOTS=DIR keeps pictures.
import assert from "node:assert/strict";
import {browser,errors,LAYOUTS,enter,expectReady,open,part,press,pressTool,sheet,skip,system,text,url} from "./browser-kit.mjs";
import {PIECES,heading} from "../src/chatter-scripts.mjs";

const SIZES={...LAYOUTS,landscape:{viewport:{width:915,height:412},isMobile:true,hasTouch:true},narrow:{viewport:{width:360,height:740},isMobile:true,hasTouch:true}};
const wanted=process.env.SMOKE_LAYOUT?[process.env.SMOKE_LAYOUT]:["desktop","phone","landscape"],only=process.env.SMOKE_PARTS?.split(",");
const all=PIECES.map(p=>p.id),LONG=600; // more seconds than any pause between pieces
const find=id=>PIECES.find(p=>p.id===id);
const visible=(page,id)=>page.locator("#"+id).isVisible();
const picture=async(page,name)=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+"/"+name+".png"});};

/** Enters the cockpit; `next` is the only piece not heard yet. Returns the page and what it has asked for so far. */
async function visit(size,{next,coach=false}={}){
  const asked=[],page=await enter(size,{coach,routes:async page=>{
    if(next)await page.addInitScript(ids=>localStorage.setItem("a320-chatter-v1",JSON.stringify(ids)),all.filter(id=>id!==next));
    page.on("request",r=>{if(/chatter/.test(r.url()))asked.push(r.url());});
  }});
  await page.waitForFunction(()=>document.querySelector("#loadStatus").dataset.phase!=="loading",null,{timeout:120000});
  const early=[...asked];
  await expectReady(page);
  await page.locator("#chatterNow").waitFor({state:"attached",timeout:60000});
  return {page,asked,early};
}
const sounds=asked=>asked.filter(u=>/audio\/chatter\//.test(u));
const shown=(page,pattern)=>page.waitForFunction(([id,p])=>{const el=document.querySelector(id);return !el.hidden&&new RegExp(p).test(el.textContent);},["#subtitle",pattern],{timeout:20000});
async function gone(page){await page.waitForFunction(()=>document.querySelector("#subtitle").hidden,null,{timeout:5000});}
/** What is wrong with the box on the page and its button. Runs in the page. */
function misfits(){
  const box=document.querySelector("#subtitle").getBoundingClientRect(),stop=document.querySelector("#subtitleStop").getBoundingClientRect(),out=[];
  if(box.left<0||box.right>innerWidth+.5||box.bottom>innerHeight)out.push("the subtitle leaves the page");
  for(const el of document.querySelectorAll("#subtitle small,#subtitle b,#subtitle i,#subtitle p"))if(el.scrollWidth>el.clientWidth+1&&getComputedStyle(el).display!=="inline")out.push(el.id+" is cut off");
  if(stop.width<44||stop.height<44)out.push("the stop button is too small");
  if(document.elementFromPoint(stop.left+stop.width/2,stop.top+stop.height/2)?.id!=="subtitleStop")out.push("something covers the stop button");
  if(document.documentElement.scrollWidth>innerWidth)out.push("the page scrolls sideways");
  return out;
}
const expectFits=async page=>assert.deepEqual(await page.evaluate(misfits),[]);
/**
 * Looks at the box in the moment it changes. "等待回覆…" stands for one second or two, less than a slow machine needs
 * for one picture and one question from outside. When it comes, the panel is closed and the piece is stopped. Call it
 * before the piece begins; heard() then waits for the end and tells what was seen.
 */
const listen=page=>page.evaluate(source=>{
  const misfits=(0,eval)("("+source+")"),$=id=>document.getElementById(id),texts=()=>Object.fromEntries(["Tag","Who","Weak","Zh","En","Wait"].map(k=>[k,$("subtitle"+k).hidden?"":$("subtitle"+k).textContent]));
  const heard=globalThis.heard={said:[],first:null,wait:null};
  const watch=new MutationObserver(()=>{
    if($("subtitle").hidden)return;
    const now=texts();heard.said.push(now.Wait||now.En);
    if(!heard.first&&/sitting on the taxiway/.test(now.En))heard.first={...now,bad:misfits()};
    if(now.Wait!=="等待回覆…")return;
    watch.disconnect();const bad=misfits();$("sheetClose").click();
    heard.wait={...now,bad,badAlone:misfits(),alone:texts(),closed:$("sidePanel").hidden};
    $("subtitleStop").click();heard.wait.gone=$("subtitle").hidden;
  });
  watch.observe($("subtitle"),{childList:true,subtree:true,characterData:true,attributes:true});
},misfits.toString());
async function heard(page){
  await page.waitForFunction(()=>globalThis.heard.wait,null,{timeout:20000}).catch(async error=>{
    throw new Error("nobody was waited for; the box said: "+JSON.stringify(await page.evaluate(()=>[globalThis.heard.said,document.querySelector("#chatterStatus").textContent])),{cause:error});});
  return page.evaluate(()=>globalThis.heard);
}
const parts={
  // Nothing before the cockpit; nothing by itself while the guide waits, without power, outside, or over a scenario.
  async quiet(size){
    const {page,asked,early}=await visit(size,{coach:true});
    assert.deepEqual(early,[],"nothing of the random pieces is fetched before the cockpit");
    assert.deepEqual(sounds(asked),[],"no sound is fetched before a piece begins");
    await skip(page,LONG);assert.equal(await visible(page,"subtitle"),false);
    await sheet(page,"radio");await skip(page,1);assert.match(await text(page,"chatterStatus"),/逐步引導/);
    await system(page,"guide");await press(page,"#coachToggle");await skip(page,LONG);
    await sheet(page,"radio");assert.match(await text(page,"chatterStatus"),/沒有電/);
    await system(page,"elec");await press(page,'[data-control="ExtPwrBtn"]');
    await part(page,"radio","atc");
    await page.locator("#atcList button",{hasText:"航路許可"}).click();await shown(page,"示範");
    await skip(page,LONG);assert.match(await text(page,"subtitleWho"),/^示範/);assert.equal(await text(page,"subtitleTag"),"");
    assert.deepEqual(sounds(asked),[],"a tower scenario is never interrupted");
    await expectFits(page);await press(page,"#subtitleStop");await gone(page);
    // Now everything allows it; the scenario leaves at least 20 quiet seconds behind.
    await skip(page,5);assert.equal(await visible(page,"subtitle"),false);
    await skip(page,LONG);await shown(page,"合成語音");assert.ok(sounds(asked).length>=2);
    await part(page,"radio","chatter");await press(page,'[data-chatter="off"]');await gone(page);
    await skip(page,LONG);assert.equal(await visible(page,"subtitle"),false);assert.match(await text(page,"chatterStatus"),/已關閉/);
    const kept=await page.evaluate(()=>JSON.parse(localStorage.getItem("a320-settings-v1")).chatter);assert.equal(kept,"off");
    await page.close();
  },
  // The button plays at once. Labels, weak proof, the silence before a reply, and the card with all sources.
  async piece(size,name){
    const piece=find("r-gator"),{page}=await visit(size,{next:piece.id});
    await part(page,"radio","chatter");await listen(page);await press(page,"#chatterNow");
    if(process.env.SHOTS){await shown(page,"sitting on the taxiway");await picture(page,name+"-radio-sheet");}
    const {first,wait}=await heard(page);
    assert.equal(first.Tag,heading(piece));assert.equal(first.Who,"機組");assert.equal(first.Weak,"證據較弱，僅見於 WSB-TV");assert.match(first.Zh,/短吻鱷/);
    assert.deepEqual([first.bad,wait.bad,wait.badAlone],[[],[],[]],"in the panel at the first words, during the silence, and then without the panel");
    assert.ok(wait.closed);assert.equal(wait.alone.Zh,first.Zh,"the last sentence stays during the silence");assert.ok(wait.gone,"the button ends it at once");
    await page.waitForTimeout(3500);assert.equal(await visible(page,"subtitle"),false,"a reply that was stopped must not come");
    await part(page,"radio","chatter");await press(page,"#chatterCard summary");await picture(page,name+"-radio-card");
    const card=await text(page,"chatterCard");
    for(const part of [piece.title,"真實通話重現・合成語音",piece.date,piece.place,piece.cuts,piece.weak,"證據較弱","不是原始錄音"])assert.ok(card.includes(part),part);
    const links=await page.locator("#chatterCard a").evaluateAll(list=>list.map(a=>[a.href,a.target,a.rel]));
    assert.deepEqual(links.map(l=>l[0]),Object.values(piece.sources).map(s=>s[1]));for(const [,target,rel] of links){assert.equal(target,"_blank");assert.match(rel,/noreferrer/);}
    await page.close();
  },
  // An announcement plays through, with its chime.
  async cabin(size,name){
    const piece=find("c-ground-crew"),{page,asked}=await visit(size,{next:piece.id});
    await part(page,"radio","chatter");await press(page,"#chatterNow");await press(page,"#sheetClose");
    await shown(page,"示範・機長");assert.equal(await text(page,"subtitleTag"),heading(piece));assert.match(await text(page,"subtitleTag"),/^原創/);
    await expectFits(page);await picture(page,name+"-cabin");
    await page.waitForFunction(()=>document.querySelector("#subtitle").hidden,null,{timeout:40000});
    assert.equal(sounds(asked).filter(u=>u.endsWith(".mp3")).length,1);
    await page.close();
  },
  // What needs attention ends a piece, and the button explains itself. Going into the background or hiding the interface ends it too.
  async limits(size){
    const {page}=await visit(size);
    await system(page,"elec");await press(page,'[data-control="ExtPwrBtn"]');await press(page,"#sheetClose");
    await skip(page,1);await skip(page,LONG);await shown(page,"合成語音"); // the first tick after a block does not count in full
    await system(page,"apu");await press(page,'[data-control="APUMasterBtn"]');
    // The button is pressed inside the page as soon as the piece ends: on a slow machine the APU would be running before a click arrives.
    const told=await page.evaluate(()=>new Promise((done,fail)=>{
      const $=s=>document.querySelector(s),late=setTimeout(()=>fail(new Error("the start of the APU did not end the piece")),5000);
      $('[data-control="APUStartBtn"]').click();
      const timer=setInterval(()=>{if(!$("#subtitle").hidden)return;clearInterval(timer);clearTimeout(late);$("#chatterNow").click();done($("#targetInfo").textContent);},20);
    }));
    assert.match(told,/啟動 APU/);assert.equal(await visible(page,"subtitle"),false);await sheet(page,"radio");
    await skip(page,90);await press(page,"#chatterNow");await shown(page,"合成語音");
    await page.evaluate(()=>{Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));});await gone(page);
    await skip(page,LONG);assert.equal(await visible(page,"subtitle"),false);
    // A phone freezes the page: ten minutes pass without one tick, then it is visible again. None of that time counts.
    await page.evaluate(s=>{
      globalThis.skipSeconds(s);Object.defineProperty(document,"hidden",{value:false,configurable:true});document.dispatchEvent(new Event("visibilitychange"));
    },LONG);
    await page.waitForTimeout(1500);assert.equal(await visible(page,"subtitle"),false,"nothing starts at the moment of the return");
    await skip(page,10);assert.equal(await visible(page,"subtitle"),false);
    // Hiding the interface clears the view: what came by itself ends and nothing new comes. What the user asked for goes on.
    await skip(page,LONG);await shown(page,"合成語音");await press(page,"#sheetClose");
    await pressTool(page,"hideButton");await gone(page);await skip(page,LONG);assert.equal(await visible(page,"subtitle"),false);
    await press(page,"#showButton");await part(page,"radio","chatter");await press(page,"#chatterNow");await shown(page,"合成語音");
    // Pressed inside the page: the shortest piece lasts eight seconds, and on a slow machine two clicks can take as long.
    const [before,after]=await page.evaluate(async()=>{
      const $=s=>document.querySelector(s),seen=()=>[$("#subtitle").hidden,$("#subtitleTag").textContent],was=seen();
      $("#sheetClose").click();$("#hideButton").click();await new Promise(done=>setTimeout(done,800));
      return [was,[...seen(),$("#simulator").classList.contains("is-clean")]];
    });
    assert.equal(before[0],false);assert.deepEqual(after,[false,before[1],true],"what the user asked for goes on");
    await page.close();
  }
};
// A page that never gets its random pieces says so and stays usable.
async function missing(){
  const page=await open(SIZES.desktop);
  await page.route("**/src/chatter-radio.mjs",route=>route.fulfill({status:404,body:""}));
  await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,toolsRest:false})));
  await page.goto(url,{waitUntil:"domcontentloaded"});await press(page,"#enterButton");await expectReady(page);
  await page.waitForFunction(()=>/沒有載入成功：隨機對話與廣播/.test(document.querySelector("#netText").textContent),null,{timeout:90000});
  await page.unroute("**/src/chatter-radio.mjs");await press(page,"#netButton");
  await page.locator("#chatterNow").waitFor({state:"attached",timeout:30000});
  await sheet(page,"radio");assert.ok(await page.locator("#atcList button").count());
  await page.close();
  const expected=errors.filter(e=>/chatter-radio\.mjs|隨機對話無法使用/.test(e));assert.ok(expected.length);
  for(const e of expected)errors.splice(errors.indexOf(e),1);
}
try{
  for(const name of wanted)for(const [title,run] of Object.entries(parts))if(!only||only.includes(title)){await run(SIZES[name],name);console.log("ok",name,title);}
  if((!only||only.includes("missing"))&&wanted.includes("desktop")){await missing();console.log("ok missing");}
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
