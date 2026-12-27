// SPDX-License-Identifier: GPL-2.0-only
// The views from outside: loading on first use, downloads that fail, every view, the name of what is tapped, a door,
// a ground service, a lost and restored GPU, and the way back in. Prints the draw counts against the budget in docs/ARCHITECTURE.zh-TW.md.
// In two pieces: "views", and "walk", the walk-round.
//   SMOKE_LAYOUT=desktop|phone (default: both) SMOKE_PARTS=views,walk (default: both)
import assert from "node:assert/strict";
import {outsideViews} from "../src/views-outside.mjs";
import {standRefusal} from "../src/departure-logic.mjs";
import {browser,errors,LAYOUTS,wantedLayouts,enter,expectReady,settled,sheet,system,part,text,skip,outsidePoint,fingers,open,url,countDraws,comesToRest} from "./browser-kit.mjs";
import {broken} from "./phone-rules.mjs";

const MAX_DRAWS=130,MAX_TRIANGLES=450000;
const AIRCRAFT="**/public/assets/aircraft/aircraft.glb",CREW="**/public/assets/ground/ground.glb",EQUIPMENT="**/public/assets/aircraft/equipment.glb";
// View, name on the card, and where to tap: metres in the frame of the aircraft. The door comes last, its card is used on.
const NAMED=[
  ["outEngine",/引擎/,[[9.7,-2.3,5.6]]],
  ["outFront",/指揮員/,[[-17.2,-2.7,3.2],[-17.2,-3.2,3.2]]],
  ["outFrontLeft",/左前.*門/,[[2.7,.6,1.95]]]
];
const isOutside=page=>page.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:90000});
async function outsideView(page,id){
  await sheet(page,"views");await page.locator('[data-place="outside"]').click();await page.locator(`[data-view="${id}"]`).click();
}
async function counts(page){
  await page.evaluate(()=>{document.querySelector("#diagnostics").textContent="";}); // or the numbers of an earlier view are read
  await part(page,"settings","about");await page.waitForTimeout(900);
  await page.waitForFunction(()=>/\d/.test(document.querySelector("#diagnostics").textContent),null,{timeout:30000}); // a busy computer writes them later
  const [draws,triangles]=(await text(page,"diagnostics")).match(/\d+/g).map(Number);
  await page.locator("#sheetClose").click();return {draws,triangles};
}
/** With reduced motion and nothing going on, not a single picture may be drawn. */
async function expectStill(page,where){
  await page.emulateMedia({reducedMotion:"reduce"});await page.waitForTimeout(4000); // the finer ground of the last view may still be on its way
  await comesToRest(page);const before=await page.evaluate(()=>drawCalls);
  const from=await page.evaluate(()=>performance.now());await page.waitForTimeout(2000);
  const drawn=await page.evaluate(()=>drawCalls)-before;
  // Should it happen, tell what has just arrived and what is still under way.
  const why=drawn&&await page.evaluate(from=>JSON.stringify({parts:[...document.querySelectorAll("#partsList div")].map(row=>row.textContent).filter(line=>!line.endsWith("正常")),
    arrived:performance.getEntriesByType("resource").filter(e=>e.responseEnd>from-8000).map(e=>e.name.split("/").pop()+" "+Math.round(e.responseEnd-from)+" ms")}),from);
  assert.equal(drawn,0,"draws while nothing moves, "+where+": "+why);
  await page.emulateMedia({reducedMotion:"no-preference"});
}
/** How much two screenshots differ, 0 to 255 on average. */
const difference=(page,a,b)=>page.evaluate(async shots=>{
  const [a,b]=await Promise.all(shots.map(async shot=>{
    const image=await createImageBitmap(await (await fetch("data:image/png;base64,"+shot)).blob()),c=new OffscreenCanvas(image.width,image.height).getContext("2d");
    c.drawImage(image,0,0);return c.getImageData(0,0,image.width,image.height).data;
  }));
  return a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/a.length;
},[a,b].map(shot=>shot.toString("base64")));
/** Who has walked around the aircraft is at the same place after the phone was turned and turned back; chosen again, the view starts afresh. */
async function expectOwnPlace(page,{width,height}){
  await page.emulateMedia({reducedMotion:"reduce"});const touch=await fingers(page);
  const shoot=async()=>{await page.waitForTimeout(1500);return page.screenshot({clip:{x:0,y:height*.25,width,height:height*.4}});}; // nothing of the interface is there
  const turn=async(width,height)=>{await page.setViewportSize({width,height});await page.waitForTimeout(900);};
  await outsideView(page,"outFrontLeft");const usual=await shoot();
  await turn(height,width);await turn(width,height);const same=await difference(page,usual,await shoot());
  await touch.drag([width*.3,height*.5],[width*.7,height*.45]);await touch.pinch([width*.5,height*.5],60,130);const own=await shoot(),moved=await difference(page,usual,own);
  await turn(height,width);await turn(width,height);const back=await difference(page,own,await shoot());
  console.log("  turned: usual picture off by",same.toFixed(1)+", walked",moved.toFixed(1)+", then off by",back.toFixed(1));
  assert.ok(moved>12&&same<moved/4,"the usual picture has changed");assert.ok(back<moved/4,"the place the user had walked to is lost");
  await outsideView(page,"outFrontLeft");const again=await difference(page,usual,await shoot());assert.ok(again<moved/4,"chosen again: "+again);
  await page.emulateMedia({reducedMotion:"no-preference"});
}
/**
 * On a phone, while the bar of the departure is open, the card about a cowl leaves the engine in sight, the point that was
 * tapped above all. It is there as a whole, and its button is as large as ever.
 */
const ENGINE=[[10.2,-2.3,7],[9.7,-2.3,5.6],[10.2,-1.3,6.4],[11.5,-2.3,7]];
async function expectEngineInSight(options,{width,height}){
  const page=await open({...options,viewport:{width,height}}),label=width+"x"+height;
  await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:12,toolsRest:false})));
  await page.goto(url+"?depart&alone&at=stand",{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#enterButton").click();await expectReady(page);
  await page.evaluate(()=>{const p=document.querySelector("#departPanel");p.querySelector("button").click();p.style.display="none";});
  await outsideView(page,"outEngine");await page.locator("#departBar").waitFor({state:"visible",timeout:30000});await page.waitForTimeout(700);
  const points=[];for(const point of ENGINE)points.push(await outsidePoint(page,"outEngine",point));
  const [[x,y]]=points,near=[];for(const [dx,dy] of [[0,0],[-6,0],[6,0],[0,-8],[0,8]])near.push([x+dx,y+dy]);
  await find(page,true,/1 號引擎左側風扇罩/,near);
  const seen=await page.evaluate(points=>{
    const box=id=>document.getElementById(id).getBoundingClientRect(),card=box("partCard"),key=box("partAction"),bar=box("departBar"),words=document.getElementById("partText");
    return {covered:points.filter(([x,y])=>document.elementFromPoint(x,y)?.id!=="world"),key:[key.width,key.height],card:card.width,
      whole:card.left>=0&&card.top>=0&&card.right<=innerWidth&&card.bottom<=innerHeight&&key.bottom<=card.bottom&&words.scrollHeight<=words.clientHeight+1,
      apart:card.bottom<=bar.top||card.left>=bar.right,pressed:document.elementFromPoint(key.left+key.width/2,key.top+key.height/2)?.id};
  },points);
  assert.deepEqual([seen.covered,seen.whole,seen.apart,seen.pressed],[[],true,true,"partAction"],"the card at "+label+": "+JSON.stringify(seen));
  assert.ok(seen.key[1]>=44&&seen.key[0]>=seen.card-30,"the button of the card at "+label);
  // Nothing opens once the aircraft is about to leave; the press is answered all the same.
  await page.locator("#partAction").click();assert.equal(await text(page,"targetInfo"),standRefusal({departure:{stage:"leaving"}}));await page.close();
}
/** The walk-round, begun from the picker: the picture and the card go from stop to stop, it can be left and taken up again, and a panel comes first. */
async function expectWalk(page,layout,touch){
  const card=page.locator("#walkCard"),next=card.locator(".solid:visible"),stands=(at,name)=>page.waitForFunction(([at,name])=>{
    const c=document.querySelector("#walkCard");return c&&!c.hidden&&c.querySelector(".walk-head").textContent===name+at+"／12"&&!/^正在走過去/.test(c.querySelector(".walk-looks").textContent);
  },[at,name],{timeout:60000});
  await sheet(page,"views");await page.locator('[data-place="outside"]').click();await page.locator("#walkButton").click();
  await stands(1,"機鼻");assert.equal(await page.locator("#sidePanel").isVisible(),false,"the panel has made way");
  await next.click();await stands(2,"前起落架");await next.click();await stands(3,"右前機身");
  assert.match(await card.innerText(),/前貨艙門/);if(touch)assert.equal((await broken(page,{middle:1})).join("\n"),"","the card of the walk");
  await card.getByRole("button",{name:"上一站",exact:true}).click();await stands(2,"前起落架");
  // From a stop to another view of the outside: the card goes with the picture, and waits for whoever comes back.
  const goes=()=>page.waitForFunction(()=>document.querySelector("#walkCard").hidden,null,{timeout:2000});
  await outsideView(page,"outTail");await goes();await sheet(page,"views");await page.locator("#walkButton").click();await stands(2,"前起落架");
  // The "back" of a phone puts the card away, from there it leads out again.
  await page.waitForTimeout(600);await page.goBack();await goes();assert.notEqual(await text(page,"placeButton"),"回座艙");await page.locator("#placeButton").click();await isOutside(page);await stands(2,"前起落架");
  await card.getByRole("button",{name:"回座艙",exact:true}).click();await page.waitForFunction(()=>document.querySelector("#placeButton").textContent!=="回座艙");
  assert.equal(await card.isVisible(),false);await page.locator("#placeButton").click();await isOutside(page);await stands(2,"前起落架");
  await sheet(page,"systems");assert.equal(await card.isVisible(),false,"a panel comes first");await page.locator("#sheetClose").click();await stands(2,"前起落架");
  for(let at=3;at<=12;at++){await next.click();await page.waitForFunction(at=>document.querySelector(".walk-head span").textContent===at+"／12",at);if(at!==4&&at!==12)continue;
    await page.waitForTimeout(3000);const {draws,triangles}=await counts(page);console.log(" ",layout,"walk, stop",at,draws,"draws",triangles,"triangles");assert.ok(draws<=MAX_DRAWS&&triangles<=MAX_TRIANGLES);}
  if(touch)assert.equal((await broken(page,{middle:1})).join("\n"),"","the last card of the walk");
  await next.click();await page.waitForFunction(()=>document.querySelector("#placeButton").textContent!=="回座艙");assert.equal(await card.isVisible(),false,"the walk is over");
  await outsideView(page,"outTail");await isOutside(page);
}
/**
 * The walk belongs to the stand. A flight that begins further on: at the runway there is none, and who begins again from a stop is not left there.
 * Elsewhere the card tells what is there now, and gives way to the button that is due.
 */
async function expectWalkFrom(options,layout){
  const page=await open(options),card=page.locator("#walkCard"),line=(what,how)=>page.waitForFunction(([what,how])=>[...document.querySelectorAll("#walkCard:not([hidden]) li:not([hidden])")].some(li=>li.children[0].textContent===what&&li.children[1].textContent===how),[what,how],{timeout:60000});
  await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:12,toolsRest:false})));
  await page.goto(url,{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#beginChoice [data-begin=runway]").click();await page.locator("#enterButton").click();await expectReady(page);
  const again=async(id,label)=>{
    await system(page,"guide");await page.locator(`#restartChoice [data-begin=${id}]`).click();await page.locator("#resetButton").click();await page.waitForTimeout(500);await page.locator("#resetButton").click();
    await page.waitForFunction(label=>document.querySelector("#targetInfo").textContent==="已從"+label+"重新開始",label,{timeout:90000});await page.locator("#sheetClose").click();
  };
  const offersWalk=async()=>{await sheet(page,"views");await page.locator('[data-place="outside"]').click();await page.waitForTimeout(400);return page.locator("#walkButton").isVisible();};
  assert.equal(await offersWalk(),false,"at the runway");await page.locator("#sheetClose").click();
  await again("boarded","登機完成");assert.equal(await offersWalk(),true,"with everybody on board");await page.locator("#walkButton").click();await isOutside(page);
  await line("左前登機門","開著");await line("登機梯","靠著機門");
  // A later visit goes on at the same stop; from the seat, the walk does so when it is taken up again.
  if(layout==="phone"){
    const isAt=at=>page.waitForFunction(at=>document.querySelector("#walkCard:not([hidden]) .walk-head span")?.textContent===at+"／12",at,{timeout:90000});
    const comeBack=async()=>{await page.reload({waitUntil:"domcontentloaded"});await page.locator("#resumeButton").click();await expectReady(page);};
    await isAt(1);await card.getByRole("button",{name:"下一站"}).click();await isAt(2);await comeBack();await isAt(2);assert.match(await card.innerText(),/前起落架/);
    await card.getByRole("button",{name:"回座艙",exact:true}).click();await page.waitForFunction(()=>document.querySelector("#placeButton").textContent!=="回座艙");
    await comeBack();assert.equal(await card.count()?await card.isVisible():false,false);assert.equal(await offersWalk(),true);await page.locator("#walkButton").click();await isOutside(page);await isAt(2);
    await card.getByRole("button",{name:"上一站",exact:true}).click();await isAt(1);
  }
  await again("push","準備後推");await line("左前登機門","關著");assert.doesNotMatch(await card.innerText(),/登機梯/);
  await page.locator("#departBar").getByRole("button",{name:"開始後推",exact:true}).waitFor({state:"visible",timeout:30000});await page.waitForTimeout(600);
  assert.equal(await card.locator(".solid:visible").count(),0,"one main button, the one that is due");assert.match(await card.innerText(),/下一站/);
  await again("runway","跑道頭");await page.waitForFunction(()=>document.querySelector("#walkCard").hidden);
  await page.waitForFunction(()=>document.querySelector('[data-view="outFrontLeft"]').classList.contains("is-current"),null,{timeout:30000});assert.equal(await offersWalk(),false,"at the runway again");
  console.log(" ",layout,"walk after beginning at each place");await page.close();
}
const tap=async(page,touch,x,y)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
/**
 * Taps along a line until a card names something that matches. The picture still glides after a panel was closed, on a busy
 * computer for many seconds, and until it rests a tap misses what it was aimed at: so the line is tapped again for a while.
 */
async function find(page,touch,pattern,places,seconds=30){
  const seen=[],end=Date.now()+seconds*1000;
  do for(const [x,y] of places){
    await tap(page,touch,x,y);await page.waitForTimeout(150);
    if(!await page.locator("#partCard").isVisible())continue;
    const name=await text(page,"partName");assert.ok(name.length>1&&(await text(page,"partText")).length>5,name);
    seen.push(name);if(pattern.test(name))return name;
  }while(Date.now()<end);
  assert.fail("nothing named "+pattern+", only "+[...new Set(seen)]);
}
const parts=process.env.SMOKE_PARTS?.split(",")||["views","walk"];
try{
  for(const layout of parts.includes("walk")?wantedLayouts():[]){
    const options=LAYOUTS[layout],begun=Date.now(),page=await enter(options,{routes:countDraws});await expectReady(page);
    await sheet(page,"ground");await page.locator('[data-service="catering"]').click();await skip(page,60);await page.locator("#sheetClose").click(); // with a truck beside the aircraft
    await expectWalk(page,layout,!!options.hasTouch);await page.close();
    await expectWalkFrom(options,layout);console.log(layout,"walk passed in",((Date.now()-begun)/1000).toFixed(1)+" s");
  }
  for(const layout of parts.includes("views")?wantedLayouts():[]){
    const options=LAYOUTS[layout],touch=!!options.hasTouch,{width,height}=options.viewport,begun=Date.now();
    const page=await enter(options,{routes:countDraws});await expectReady(page);
    // Nothing of the outside may be downloaded before it is asked for.
    const requests=[];page.on("request",r=>requests.push(r.url()));
    // A download that keeps failing leaves the user in the cockpit, says so and can be tried again. It is given up
    // after half a minute of attempts, see download.mjs. The crew's file fails once and is fetched again unasked.
    await page.route(AIRCRAFT,route=>route.abort());
    let refusals=1;await page.route(CREW,route=>refusals-->0?route.abort():route.continue());
    // The walk-round is one way to ask for it: its card says that as well, instead of walking there for ever.
    await sheet(page,"views");await page.locator('[data-place="outside"]').click();await page.locator("#walkButton").click();
    const card=page.locator("#walkCard"),retry=card.getByRole("button",{name:"再試一次",exact:true});await page.waitForFunction(()=>/^正在走過去/.test(document.querySelector("#walkCard:not([hidden]) .walk-looks")?.textContent));
    await page.locator("#netButton").waitFor({state:"visible",timeout:60000});
    await retry.waitFor({state:"visible",timeout:3000});assert.match(await card.innerText(),/沒有載入/);assert.equal(await card.getByRole("button",{name:"回座艙",exact:true}).isVisible(),true);
    if(touch)assert.equal((await broken(page,{middle:1})).join("\n"),"","the card that could not get there");
    assert.match(await text(page,"netText"),/沒有載入成功：機外的飛機/);assert.equal(await text(page,"placeButton"),"看機外");
    await part(page,"settings","about");
    await page.waitForFunction(()=>/機外的飛機失敗：/.test(document.querySelector("#partsList").textContent));
    await page.locator("#sheetClose").click();
    await page.unroute(AIRCRAFT);
    await (touch?retry:page.locator("#netButton")).click();await isOutside(page);await page.waitForFunction(()=>/^看皮托管/.test(document.querySelector("#walkCard:not([hidden]) .walk-looks")?.textContent),null,{timeout:3000});
    assert.equal(await retry.isVisible(),false);assert.ok(refusals<0,"the crew was not fetched again");
    await settled(page);
    assert.ok(requests.some(u=>u.endsWith("aircraft.glb"))&&requests.some(u=>u.endsWith("ground.glb")));
    assert.ok(!requests.some(u=>u.endsWith("equipment.glb")),"what lies under the covers was fetched although all are shut");
    // Its first answer, when the cowl opens below, is an error: that is said, and the view goes on without it.
    await page.route(EQUIPMENT,route=>route.fulfill({status:404,body:"gone"}));
    // Every view: within budget and at the aircraft.
    for(const id of Object.keys(outsideViews)){
      await outsideView(page,id);await page.waitForTimeout(700);
      assert.equal(await page.locator(`[data-view="${id}"]`).getAttribute("aria-pressed"),"true");
      const {draws,triangles}=await counts(page);console.log(" ",layout,id,draws,"draws",triangles,"triangles");
      assert.ok(draws>5&&draws<=MAX_DRAWS&&triangles>50000&&triangles<=MAX_TRIANGLES,id);
    }
    await expectStill(page,"outside");
    // Names, and a door that is opened from the card.
    for(const [id,pattern,points] of NAMED){
      await outsideView(page,id);await page.waitForTimeout(700);const around=[];
      for(const point of points){const [x,y]=await outsidePoint(page,id,point);for(const [dx,dy] of [[0,0],[-6,0],[6,0],[0,-8],[0,8]])around.push([x+dx,y+dy]);}
      console.log(" ",layout,"tapped",await find(page,touch,pattern,around));
    }
    assert.equal(await text(page,"partAction"),"開啟");await page.locator("#partAction").click();
    assert.match(await text(page,"partText"),/開啟中/);await skip(page,8);assert.match(await text(page,"partText"),/已開啟/);
    // A cowl opens the same way. What is behind it shares the pictures of the skin: more triangles, not one draw more.
    // It has failed to arrive so far; the button brings it.
    await outsideView(page,"outEngine");await page.waitForTimeout(700);const shut=await counts(page),near=[];
    for(const point of [[10.2,-2.3,7],[10,-1.7,6.85],[10.5,-2.8,6.8]])near.push(await outsidePoint(page,"outEngine",point));
    await find(page,touch,/1 號引擎左側風扇罩/,near);await page.locator("#partAction").click();await skip(page,8);
    assert.match(await text(page,"partText"),/已開啟/);
    await page.locator("#netButton").waitFor({state:"visible",timeout:60000});assert.match(await text(page,"netText"),/沒有載入成功：蓋子裡的設備/);
    await part(page,"settings","about");await page.waitForFunction(()=>/蓋子裡的設備失敗：伺服器回應 404/.test(document.querySelector("#partsList").textContent));await page.locator("#sheetClose").click();
    await page.waitForTimeout(700);const bare=await counts(page);
    // The failure made here on purpose, and nothing but that, leaves the list of errors.
    const wanted=errors.filter(e=>/: 404 \S+\/equipment\.glb$|: 蓋子裡的設備載入失敗 .*404（equipment\.glb）/.test(e));
    assert.equal(wanted.length,2,"one answer and one message: "+wanted.join(" | "));for(const e of wanted)errors.splice(errors.indexOf(e),1);
    await page.unroute(EQUIPMENT);await page.locator("#netButton").click();await settled(page);
    await part(page,"settings","about");await page.waitForFunction(()=>/蓋子裡的設備正常/.test(document.querySelector("#partsList").textContent));await page.locator("#sheetClose").click();
    await page.waitForTimeout(700);const open=await counts(page);
    console.log(" ",layout,"cowl open",open.draws,"draws",open.triangles,"triangles, before its equipment",bare.draws,bare.triangles,"shut",shut.draws,shut.triangles);
    assert.ok(open.triangles>shut.triangles+3000&&open.triangles>bare.triangles+2000&&open.draws<=shut.draws+1&&open.triangles<=MAX_TRIANGLES);
    await page.locator("#partAction").click();await skip(page,8);assert.match(await text(page,"partText"),/已關閉/);
    if(touch)await expectOwnPlace(page,options.viewport);
    // A service while watching.
    await sheet(page,"ground");await page.locator('[data-service="catering"]').click();await skip(page,60);
    assert.match(await page.locator('[data-service="catering"] em').textContent(),/空廚車|補給/);
    // The GPU is lost and comes back while outside: the view returns by itself, and so does everything outside.
    await page.locator("#sheetClose").click();
    await page.evaluate(()=>{globalThis.lost=document.querySelector("#world").getContext("webgl2").getExtension("WEBGL_lose_context");lost.loseContext();});
    await page.waitForTimeout(500);await page.evaluate(()=>lost.restoreContext());await page.waitForTimeout(500);
    await expectReady(page);await isOutside(page);await outsideView(page,"outTail");await page.waitForTimeout(3000);
    const again=await counts(page);console.log(" ",layout,"after the restart",again.draws,"draws",again.triangles,"triangles");assert.ok(again.triangles>150000,"something is missing after the restart: "+again.triangles);
    await sheet(page,"ground");
    // Straight back in, with the cockpit working.
    await page.locator("#sheetClose").click();await page.locator("#placeButton").click();
    assert.equal(await text(page,"placeButton"),"看機外");
    await sheet(page,"systems");await page.locator('[data-control="ExtPwrBtn"]').click();assert.equal(await text(page,"powerReadout"),"AC POWER");
    // Not at rest yet: 120.75 and 125.5 s after the catering truck was called its door begins to open and is open, and the DOOR
    // page of the ECAM shows each; the ISIS is ready 90 s after the power came on. All three are over before the count begins.
    await skip(page,100);
    const inside=await counts(page);console.log(" ",layout,"captain",inside.draws,"draws",inside.triangles,"triangles");
    await expectStill(page,"inside");
    await page.screenshot({path:"a320-outside-"+layout+".png"});await page.close();
    if(touch)for(const size of width<height?[{width,height},{width:360,height:640}]:[{width,height}])await expectEngineInSight(options,size);
    console.log(layout,"views passed in",((Date.now()-begun)/1000).toFixed(1)+" s");
  }
  // The refused aircraft is reported by the page itself, once in each layout of "views".
  assert.deepEqual(errors.filter(e=>!/機外視角無法使用/.test(e)),[],"browser page errors");
  assert.equal(errors.length,parts.includes("views")?wantedLayouts().length:0);
}finally{await browser.close();}
