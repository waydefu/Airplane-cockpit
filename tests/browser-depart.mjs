// SPDX-License-Identifier: GPL-2.0-only
// The developer switch ?depart: an aircraft that turns, taxies and climbs, seen from the flight deck. Controls are found where
// they are, displays are painted one at a time, nothing is saved, and without the switch nothing of it is fetched.
import assert from "node:assert/strict";
import {LAYOUTS,browser,errors,expectReady,hurry,modelPoint,open,sheet,stateOf,system,text,url,view,wantedLayouts} from "./browser-kit.mjs";
import {PATCH_TRIANGLES} from "../src/land-mesh-logic.mjs";

const LAND=3*PATCH_TRIANGLES; // indices of a patch of the real ground
const HORIZON=2880; // indices of a front strip of the far hills, see buildPanorama in environment.mjs; nothing else has as many
/** Counts, for each frame of the page, how often a canvas goes to the graphics processor, how often something is drawn, the strips of far hills and the patches of real ground. */
function watch([strip,patch]){
  const G=WebGL2RenderingContext.prototype,frames=globalThis.frames=[],now=globalThis.now={uploads:0,draws:0,hills:0,land:0};
  for(const name of ["texImage2D","texSubImage2D"]){const f=G[name];G[name]=function(...a){if(a.at(-1) instanceof HTMLCanvasElement)now.uploads++;return f.apply(this,a);};}
  for(const name of ["drawElements","drawArrays"]){const f=G[name];G[name]=function(...a){now.draws++;if(name==="drawElements"&&a[1]===strip)now.hills++;return f.apply(this,a);};}
  const several=G.drawElementsInstanced;G.drawElementsInstanced=function(...a){now.draws++;if(a[1]===patch)now.land+=a[4];return several.apply(this,a);};
  const ask=globalThis.requestAnimationFrame.bind(globalThis);
  globalThis.requestAnimationFrame=f=>ask(at=>{now.uploads=now.draws=now.hills=now.land=0;f(at);if(now.draws)frames.push({...now});});
}
const at=id=>`#departPanel [data-at="${id}"]`,panel=page=>page.locator("#departPanel").textContent();

const parts=process.env.SMOKE_PARTS?.split(",")||["way","switch"];
try{
  for(const layout of parts.includes("way")?wantedLayouts(["phone"]):[]){
    // As a user: only the buttons of the bar and what they lead to. The long ways between are jumped over.
    const page=await open(LAYOUTS[layout]);
    await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10,toolsRest:false})));
    const bar=page.locator("#departBar"),said=()=>bar.innerText(),led=[];
    const begin=async place=>{
      await page.goto(url+"?depart&alone&at="+place,{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#enterButton").click();await expectReady(page);
      await page.evaluate(()=>{const p=document.querySelector("#departPanel");p.querySelector("button").click();p.style.display="none";});
    };
    const press=async name=>{await page.waitForTimeout(450);await bar.getByRole("button",{name,exact:true}).click();await page.waitForTimeout(300);};
    const comes=async(goal,seconds)=>{
      for(const end=Date.now()+seconds*1000;Date.now()<end;await page.waitForTimeout(250)){
        const now=await said();if(goal.test(now))return;
        if(/帶我去/.test(now)){
          await press("帶我去");const next=page.locator(".is-next");await next.waitFor({state:"visible",timeout:5000}).catch(async()=>assert.fail("nothing is highlighted for: "+await said()));
          led.push(await next.getAttribute("data-control"));await next.click();await page.waitForTimeout(300);continue;
        }
        const chip=page.locator("#waitChip");if(!/起飛中/.test(now)&&await chip.isVisible()&&!await text(page,"waitSpeed"))await hurry(page).catch(()=>{});
      }
      assert.fail(goal+" does not come: "+await said());
    };
    await begin("stand");await comes(/地速 [1-9]/,90);await press("停下");await comes(/繼續後推/,10);await press("繼續後推");await comes(/停下/,5);
    await begin("uncoupling:80");await comes(/滑行[^]*地速 [1-9]/,90);assert.deepEqual(led,["eng_mode","APUBleedBtn","APUMasterBtn","FlapsLever","NoseLtSwtch"]);
    await begin("lineUp");await press("先停在這裡");await page.waitForTimeout(12000);assert.match(await said(),/開始起飛/,"it waits for the user");
    assert.equal(await text(page,"enginesReadout"),"2/2 慢車");await press("開始起飛");
    await comes(/空速 [1-9]\d+ 節/,60);assert.match(await said(),/放棄起飛/);await comes(/離地 [1-9]/,120);
    assert.match(await text(page,"enginesReadout"),/^2\/2 N1 [78]\d%$/,"the thrust that is there, not idle");assert.doesNotMatch(await said(),/放棄起飛/);
    await begin("ft2000");await comes(/3,000 呎，示範結束/,120);await press("回到停機位");await comes(/88 號停機位/,20);
    // The guide that was asked for in the air goes on at the stand with what is missing there; it has not come to its end.
    await begin("ft2000");await system(page,"guide");await page.locator("#coachToggle").click();await page.locator("#sheetClose").click();await comes(/示範結束/,120);await press("回到停機位");
    await page.locator("#coach").waitFor({state:"visible",timeout:10000});assert.match(await text(page,"coachText"),/襟翼手柄放到 1/,"the guide after a flight");
    console.log(layout,"way: led to",led.join(" "));await page.close();
    // The tools of a phone put themselves away: the bar gets small, but says what is missing, who flies, and keeps its buttons.
    const small=await open(LAYOUTS[layout]);
    await small.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10})));
    await small.goto(url+"?depart&alone&at=uncoupling:80",{waitUntil:"domcontentloaded",timeout:30000});await small.locator("#enterButton").click();await expectReady(small);
    await small.evaluate(()=>{const p=document.querySelector("#departPanel");p.querySelector("button").click();p.style.display="none";});
    await small.locator(".deck.is-resting").waitFor({timeout:20000});const strip=small.locator("#departBar"),lead=strip.getByRole("button",{name:"帶我去"});
    await lead.waitFor({state:"visible",timeout:30000});assert.match(await strip.innerText(),/還有 \d+ 項[^]*請[^]*示範程式操作/);
    const box=await strip.boundingBox(),key=await lead.boundingBox();
    assert.ok(box.height<=110&&key.height>=44&&key.x+key.width<=box.x+box.width,"the small bar "+JSON.stringify([box,key]));
    await small.waitForTimeout(450); // a tap as soon as the button changes does not count, see TAP_MS
    await lead.click();await small.locator(".is-next").waitFor({state:"visible",timeout:5000});await small.close();
  }
  for(const layout of parts.includes("switch")?wantedLayouts(["phone"]):[]){
    const page=await open(LAYOUTS[layout]);
    await page.addInitScript(watch,[HORIZON,LAND]);
    await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10,toolsRest:false})));
    await page.goto(url+"?depart&at=push60",{waitUntil:"domcontentloaded",timeout:30000});
    await page.locator("#enterButton").click();
    await expectReady(page);
    assert.match(await panel(page),/開發中的離場畫面：/);

    // Held in the middle of the turn a tap still finds its control.
    await view(page,"overhead");await page.waitForTimeout(900);
    const id="ACPack1Btn",before=await stateOf(page,id),{x,y,hit}=await modelPoint(page,"overhead",id);
    assert.equal(hit,"world");await page.mouse.click(x,y);await page.waitForTimeout(400);
    assert.notEqual(await stateOf(page,id),before,"a control in the turned aircraft");

    // Under way in a turn, where the displays change: every frame draws, and none makes more than one picture of a display.
    await view(page,"captain");await page.locator(at("turn")).click();await page.waitForTimeout(1500);
    await page.locator("#departPanel button",{hasText:"執行離場"}).click();await page.waitForTimeout(1500);
    await page.evaluate(()=>{frames.length=0;});await page.waitForTimeout(6000);
    const frames=await page.evaluate(()=>globalThis.frames);
    assert.ok(frames.length>3,"pictures while it turns: "+frames.length);assert.ok(frames.every(f=>f.uploads<=1),"displays in one frame: "+Math.max(...frames.map(f=>f.uploads)));
    assert.ok(frames.some(f=>f.uploads===1),"the displays go on");
    console.log(layout,frames.length,"pictures,",frames.filter(f=>f.uploads).length,"with a display,",frames[0].draws,"draws");

    // Far from the stand as well there is something out there: the real ground, or the painted hills until it has come.
    for(const place of ["stand","taxi","hold","lineUp","rotate","ft2000"]){
      await page.evaluate(()=>{frames.length=0;});await page.locator(at(place)).click();await page.waitForTimeout(1200);
      const last=await page.evaluate(()=>globalThis.frames.at(-1));assert.ok(last?.hills>=1||last?.land>=1,"nothing on the horizon at "+place+": "+JSON.stringify(last));
    }
    await sheet(page,"views");await page.evaluate(()=>document.querySelector('[data-view="outFrontLeft"]').click());await page.waitForTimeout(500);
    await page.waitForFunction(()=>document.querySelector("#placeText").textContent==="回座艙",null,{timeout:60000}); // the outside goes along
    assert.equal(await page.evaluate(()=>{dispatchEvent(new Event("pagehide"));return localStorage.getItem("a320-save");}),null,"a flight of the switch is not kept");

    const fetched=[];page.on("request",r=>fetched.push(r.url()));
    await page.goto(url,{waitUntil:"domcontentloaded"});await page.locator("#enterButton").click();await expectReady(page);
    assert.equal(await page.locator("#departPanel").count(),0);assert.deepEqual(fetched.filter(f=>/\/(depart|depart-script-logic|departure-bar|departure-view-logic|pavement|tug|tug-model)\.mjs/.test(f)),[],"without the switch");
    assert.deepEqual(errors,[],"browser page errors");
    console.log(layout,"passed");await page.close();
  }
}finally{await browser.close();}
