// SPDX-License-Identifier: GPL-2.0-only
// The developer switch ?depart: an aircraft that turns, taxies and climbs, seen from the flight deck. Controls are found where
// they are, displays are painted one at a time, nothing is saved, and without the switch nothing of it is fetched.
import assert from "node:assert/strict";
import {LAYOUTS,browser,errors,expectReady,gripPoint,hurry,modelPoint,open,sheet,stateOf,system,text,url,view,wantedLayouts} from "./browser-kit.mjs";
import {broken} from "./phone-rules.mjs";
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

const parts=process.env.SMOKE_PARTS?.split(",")||["way","said","crew","lead","switch","hand"];
try{
  for(const layout of parts.includes("crew")?wantedLayouts(["phone"]):[]){
    // The first officer reads, the user answers with one key; the voices come with subtitles, and what does not match is named.
    const page=await open(LAYOUTS[layout]);
    await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10,toolsRest:false})));
    await page.goto(url+"?depart&alone&panel=0&at=coupling:20",{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#enterButton").click();await expectReady(page);
    const bar=page.locator("#departBar"),key=name=>bar.getByRole("button",{name,exact:true}),says=goal=>page.waitForFunction(([id,goal])=>new RegExp(goal).test(document.querySelector(id).innerText),["#departBar",goal],{timeout:8000});
    await says("啟動前檢查單 1／5");for(const name of ["已設定","交給副機長"]){const r=await key(name).boundingBox();assert.ok(r&&r.x>=0&&r.x+r.width<=page.viewportSize().width&&r.height>=40,name);}
    await page.waitForTimeout(450);await key("已設定").click();await says("2／5");
    await page.waitForFunction(()=>/示意・(副)?機長/.test(document.querySelector("#subtitleWho").textContent)&&!document.querySelector("#subtitle").hidden,null,{timeout:15000});
    await page.waitForTimeout(450);await key("已關閉").click();await says("3／5");await page.waitForTimeout(450);await key("交給副機長").click();
    await page.waitForFunction(()=>!/檢查單/.test(document.querySelector("#departBar").innerText),null,{timeout:5000});
    await page.close();console.log(layout,"crew");
  }
  for(const layout of parts.includes("way")?wantedLayouts(["phone"]):[]){
    // As a user: only the buttons of the bar and what they lead to. The long ways between are jumped over.
    const page=await open(LAYOUTS[layout]);
    await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10,toolsRest:false})));
    const bar=page.locator("#departBar"),said=()=>bar.innerText(),led=[],answers=[];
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
        if(/啟動後檢查單/.test(now)){const answer=await bar.getByRole("button",{name:/^(NORM|供電中|已關閉)$/}).textContent();answers.push(answer);await press(answer);continue;}
        const chip=page.locator("#waitChip");if(!/起飛中/.test(now)&&await chip.isVisible()&&!await text(page,"waitSpeed"))await hurry(page).catch(()=>{});
      }
      assert.fail(goal+" does not come: "+await said());
    };
    await begin("stand");await comes(/地速 [1-9]/,120);assert.deepEqual(led,["BeaconLtSwtch","ParkBrk"],"the beacon when the ground is clear, the brake when the chocks are away");led.length=0;await press("停下");await comes(/繼續後推/,10);await press("繼續後推");await comes(/停下/,5);
    led.length=0;await begin("uncoupling:80");await comes(/滑行[^]*地速 [1-9]/,90);assert.deepEqual(led,["eng_mode","APUBleedBtn","APUMasterBtn","FlapsLever","NoseLtSwtch","TurnoffLtSwtch"]);assert.deepEqual(answers,["NORM","供電中","已關閉","已關閉"],"each once: it is so at the first answer");
    // Every light has its moment: the strobes with the clearance onto the runway, the last ones with that for the take-off.
    led.length=0;await begin("hold");await comes(/^進入跑道/,60);assert.deepEqual(led,["StrobeLtSwtch"]);
    led.length=0;await begin("askTakeoff:0");assert.match(await said(),/等待起飛許可/);await comes(/秒後自動起飛/,60);assert.deepEqual(led,["LandingLtSwtch","LandingLtRSwtch","NoseLtSwtch"]);
    await begin("lineUp");await press("先停在這裡");await page.waitForTimeout(12000);assert.match(await said(),/開始起飛/,"it waits for the user");
    assert.equal(await text(page,"enginesReadout"),"2/2 慢車");await press("開始起飛");
    await comes(/空速 [1-9]\d+ 節/,60);assert.match(await said(),/放棄起飛/);await comes(/離地 [1-9]/,120);
    assert.match(await text(page,"enginesReadout"),/^2\/2 N1 [78]\d%$/,"the thrust that is there, not idle");assert.doesNotMatch(await said(),/放棄起飛/);
    await begin("ft2000");await comes(/3,000 呎，示範結束/,120);await press("回到停機位");await comes(/88 號停機位/,20);
    // The guide that was asked for in the air has nothing left to ask for at the stand: everybody is on board and the engines run.
    await begin("ft2000");await system(page,"guide");await page.locator("#coachToggle").click();await page.locator("#sheetClose").click();await comes(/示範結束/,120);await press("回到停機位");
    await page.locator("#coach").waitFor({state:"visible",timeout:10000});assert.match(await text(page,"coachText"),/^飛機準備好了，可以後推$/,"the guide after a flight");
    console.log(layout,"way");await page.close();
    // The tools of a phone put themselves away: the bar gets small, but says what is missing, who flies, and keeps its buttons.
    const small=await open(LAYOUTS[layout]);
    await small.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10})));
    await small.goto(url+"?depart&alone&at=uncoupling:80",{waitUntil:"domcontentloaded",timeout:30000});await small.locator("#enterButton").click();await expectReady(small);
    await small.evaluate(()=>{const p=document.querySelector("#departPanel");p.querySelector("button").click();p.style.display="none";});
    await small.locator(".deck.is-resting").waitFor({timeout:20000});const strip=small.locator("#departBar"),lead=strip.getByRole("button",{name:"帶我去"});
    await small.waitForFunction(()=>/還有 \d+ 項/.test(document.querySelector("#departBar").innerText),null,{timeout:30000});await lead.waitFor({state:"visible",timeout:5000});assert.match(await strip.innerText(),/還有 \d+ 項[^]*請[^]*示範程式操作/);
    const box=await strip.boundingBox(),key=await lead.boundingBox();
    assert.ok(box.height<=110&&key.height>=44&&key.x+key.width<=box.x+box.width,"the small bar "+JSON.stringify([box,key]));
    await small.waitForTimeout(450); // a tap as soon as the button changes does not count, see TAP_MS
    await lead.click();await small.locator(".is-next").waitFor({state:"visible",timeout:5000});await small.close();
  }
  for(const layout of parts.includes("said")?wantedLayouts(["phone"]):[]){
    // What somebody says stays in the small bar of a phone, or nobody would know to leave the brake alone; the note about the demonstration has its place in the panel.
    for(const size of [[393,851],[360,640],[915,412]]){
      const page=await open({...LAYOUTS[layout],viewport:{width:size[0],height:size[1]}});
      await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10})));
      await page.goto(url+"?depart&alone&panel=0&at=chocks:1",{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#enterButton").click();await expectReady(page);
      const said=page.locator("#departBar .depart-detail"),where=size.join("x")+": ";await said.waitFor({state:"visible",timeout:10000});assert.match(await said.textContent(),/耳機員：「可以拿走輪擋嗎？」|機長：「可以，我先不放煞車」/);
      await page.locator(".deck.is-resting").waitFor({timeout:20000});assert.equal(await said.isVisible(),true,where+"still there when the tools are put away");assert.equal((await broken(page)).join("\n"),"",where+"the rules hold");
      const {x,y,width,height}=await said.boundingBox();assert.ok(x>=0&&y>=0&&x+width<=size[0]&&y+height<=size[1]&&height<=44,where+"in one line or two "+JSON.stringify([x,y,width,height]));
      if(process.env.SMOKE_PICTURES)await page.screenshot({path:process.env.SMOKE_PICTURES+"/said-"+size.join("x")+".png"});
      // With the key, not the finger (browser-touch does that): whoever uses the keys keeps the tools, however long a busy machine takes. A finger has five seconds.
      await page.locator("#toolsButton").press("Enter");await system(page,"guide");assert.match(await page.locator("#departNote").innerText(),/為示意/,where+"the note can be read");await page.close();
    }
    console.log(layout,"said");
  }
  for(const layout of parts.includes("lead")?wantedLayouts(["phone"]):[]){
    // What the bar leads to and what comes afterwards: the picture goes back, nothing old stays marked or said, and no switch lies under the bar.
    const runs=page=>page.evaluate(()=>document.querySelector("#departPanel button").click());
    const start=async(options,place,held=false)=>{
      const page=await open(options);await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10,toolsRest:false})));
      await page.goto(url+"?depart&alone&at="+place,{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#enterButton").click();await expectReady(page);
      await page.evaluate(()=>{document.querySelector("#departPanel").style.display="none";});if(!held)await runs(page);return page;
    };
    // The first tap may only bring the picture closer, with the control still under the finger: the next one selects it. In between the page gets the time it needs.
    const grab=async(page,{x,y},what)=>{
      const bar=page.locator(".grip-bar");
      for(let i=0;i<3;i++){await page.touchscreen.tap(x,y);if(await bar.waitFor({timeout:3000}).then(()=>true,()=>false))return;}
      assert.fail(what+": the finger found nothing at "+Math.round(x)+", "+Math.round(y));
    };
    const viewOf=page=>page.evaluate(()=>document.querySelector('[data-view][aria-pressed="true"]')?.dataset.view),go=page=>page.locator("#departBar").getByRole("button",{name:"帶我去",exact:true});
    const follow=async page=>{await go(page).waitFor({timeout:40000});await page.waitForTimeout(450);await go(page).click();const next=page.locator(".is-next");await next.waitFor({timeout:5000});assert.notEqual(await viewOf(page),"captain");await page.waitForTimeout(300);await next.click();};
    const isBack=async(page,what)=>{await page.waitForFunction(()=>document.querySelector("#sidePanel").inert||!document.querySelector('.dock [aria-expanded="true"]'),null,{timeout:5000}).catch(()=>assert.fail(what+": the panel stays open"));assert.equal(await viewOf(page),"captain",what);};
    const taxi=await start(LAYOUTS[layout],"hold");await follow(taxi);await isBack(taxi,"after the strobes");
    // Whoever goes on doing something is left alone: at once another panel, another switch, or a finger that turns the picture.
    for(const [what,act,stays] of [
      ["another panel",page=>sheet(page,"ground"),page=>page.evaluate(()=>document.querySelector('.dock [data-sheet="ground"]').getAttribute("aria-expanded")==="true")],
      ["another switch",page=>page.locator('[data-control="WingLtSwtch"]').first().click(),page=>page.locator('[data-control="WingLtSwtch"]').first().isVisible()],
      ["turned by hand",async page=>{await page.locator("#sheetClose").click();await page.mouse.move(200,300);await page.mouse.down();for(let i=1;i<9;i++){await page.mouse.move(200+6*i,300);await page.waitForTimeout(200);}await page.mouse.up();},()=>true]]){
      const page=taxi;await page.evaluate(q=>document.querySelector(q).click(),at("hold"));await view(page,"captain");await runs(page);await follow(page);const seen=await viewOf(page);await act(page);await page.waitForTimeout(2500);
      assert.equal(await viewOf(page),seen,what);assert.ok(await stays(page),what);if(await page.locator("#sheetClose").isVisible())await page.locator("#sheetClose").click();
    }
    await taxi.close();

    const stand=await start(LAYOUTS[layout],"stand");await system(stand,"exterior");await stand.locator('[data-control="NavLogoLtSwtch"][data-position="0"]').click();await stand.locator("#sheetClose").click();
    await stand.waitForTimeout(450);await go(stand).click();await stand.locator(".is-next").waitFor({timeout:5000});await stand.waitForTimeout(300);await stand.locator(".is-next").click();await stand.waitForTimeout(200);
    assert.equal(await stand.locator(".is-next").count(),0,"the last thing is done, nothing is marked");await isBack(stand,"on the stand");await stand.close();

    // A refusal at the switch goes when its reason has gone. Time stands still until then: the headset person walks away within seconds.
    const early=await start(LAYOUTS[layout],"afterStart:0",true);await view(early,"overhead");await early.waitForTimeout(900);const nose=await modelPoint(early,"overhead","NoseLtSwtch");
    const note=early.locator(".grip-bar p");await grab(early,nose,"NOSE");await early.waitForTimeout(450);await early.locator(".grip-keys").getByRole("button",{name:"TAXI"}).click();
    assert.match(await note.textContent(),/先不要開/);await runs(early);await early.waitForFunction(()=>!/先不要開/.test(document.querySelector(".grip-bar p").textContent),null,{timeout:40000});await early.close();

    // On its side the bar lies over the lower part of the overhead panel: what it asks for comes out from under it.
    const page=await start(LAYOUTS.landscape,"askTakeoff:0");
    for(const where of ["overhead","apu"]){
      await view(page,where);await go(page).waitFor({timeout:40000});await page.waitForTimeout(1200);
      const wanted="LandingLtSwtch",{x,y,hit}=await gripPoint(page,where,wanted,await page.evaluate(async()=>{const {initialState}=await import(new URL("./src/sim.mjs",document.baseURI).href);const s=initialState();s.exteriorLights.landing=[1,1];return s;}));
      if(process.env.SMOKE_PICTURES)await page.screenshot({path:process.env.SMOKE_PICTURES+"/lead-"+where+".png"});
      assert.equal(hit,"world",where+": the bar lies over what it asks for");await grab(page,{x,y},where);
      assert.match(await page.locator(".grip-bar strong").textContent(),/^LAND L$/,where);await page.locator(".grip-close").click();
    }
    await page.close();
    console.log(layout,"lead");
  }
  for(const layout of parts.includes("switch")?wantedLayouts(["phone"]):[]){
    const page=await open(LAYOUTS[layout]);
    await page.addInitScript(watch,[HORIZON,LAND]);
    await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10,toolsRest:false})));
    await page.goto(url+"?depart&at=push60",{waitUntil:"domcontentloaded",timeout:30000});await page.waitForFunction(()=>document.querySelector("#panelHint").textContent,null,{timeout:90000});
    assert.equal(await page.locator("#beginRow").isVisible(),false,"the address says where it begins, nothing else is offered");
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
    // Somewhere else while the user sits inside, and at rest there: outside, the aircraft stands where it is now. A finger finds it.
    const choose=q=>page.evaluate(q=>document.querySelector(q).click(),q);
    await choose('[data-view="captain"]');await page.waitForFunction(()=>document.querySelector("#placeText").textContent!=="回座艙");await page.waitForTimeout(1200);
    await choose(at("hold"));await page.waitForTimeout(1200);await choose('[data-view="outFrontLeft"]');
    await page.waitForFunction(()=>document.querySelector("#placeText").textContent==="回座艙",null,{timeout:60000});await page.waitForTimeout(1500);
    const {width,height}=page.viewportSize();let found="";
    for(const up of [.5,.46,.54,.42])if(!found){await page.touchscreen.tap(width/2,height*up);await page.waitForTimeout(600);if(await page.locator("#partCard").isVisible())found=await page.locator("#partName").textContent();}
    assert.ok(found,"the aircraft is not where it stands");console.log(layout,"outside at the holding point:",found);
    assert.equal(await page.evaluate(()=>{dispatchEvent(new Event("pagehide"));return localStorage.getItem("a320-save");}),null,"a flight of the switch is not kept");

    const fetched=[];page.on("request",r=>fetched.push(r.url()));
    await page.goto(url,{waitUntil:"domcontentloaded"});await page.locator("#enterButton").click();await expectReady(page);
    assert.equal(await page.locator("#departPanel").count(),0);assert.deepEqual(fetched.filter(f=>/\/(depart|depart-script-logic|departure-bar|departure-view-logic|pavement|tug|tug-model)\.mjs/.test(f)),[],"without the switch");
    assert.deepEqual(errors,[],"browser page errors");
    console.log(layout,"passed");await page.close();
  }
  for(const layout of parts.includes("hand")?wantedLayouts(["phone"]):[]){
    // The user steers: pad, keys and brake, off the line and off the pavement, and back to the demonstration without a jump.
    const page=await open(LAYOUTS[layout]);await page.addInitScript(watch,[HORIZON,LAND]);
    await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:10})));
    await page.goto(url+"?depart&alone&panel=0&run&at=300",{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#enterButton").click();await expectReady(page);
    const bar=page.locator("#departBar"),pad=page.locator(".taxi-pad"),brake=page.locator(".taxi-brake"),map=page.locator(".taxi-map");
    const press=async name=>{await page.waitForTimeout(450);await bar.getByRole("button",{name,exact:true}).click();};
    /** What is folded away takes two taps, each on a place of its own. */
    const unfold=async name=>{const item=page.locator("#departMore").getByRole("button",{name,exact:true});assert.equal(await item.isVisible(),false,name+" is folded away");await press("更多");await item.waitFor({state:"visible",timeout:5000});await page.waitForTimeout(450);await item.click();};
    const keysNow=()=>bar.locator(".depart-keys>button:visible").evaluateAll(all=>all.map(b=>b.getAttribute("aria-label")||b.textContent));
    const says=(goal,most=20000)=>page.waitForFunction(([source])=>new RegExp(source).test(document.querySelector("#departBar").innerText),[goal.source],{timeout:most}).catch(async()=>assert.fail(goal+" does not come: "+await bar.innerText()));
    const most=()=>page.evaluate(async()=>{frames.length=0;await new Promise(done=>setTimeout(done,1500));return Math.max(...frames.map(f=>f.draws));});
    assert.equal(await pad.isVisible(),false,"nothing is in the way of who does not choose");
    await press("手動滑行");await says(/示範程式操作，碰操縱板就換你/);await pad.waitFor({state:"visible"});await says(/地速 [1-9]/);
    assert.deepEqual(await keysNow(),["更多"],"the choice that was made is out of the way, and the brake is the only thing that stops the aircraft");
    const box=await pad.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    // Straight ahead where the line turns left: it leaves the line to the right and then the pavement.
    await page.mouse.move(x,y);await page.mouse.down();await says(/你在操作/);await page.mouse.move(x,y-30,{steps:4});await says(/偏右 \d+ 公尺/);const hand=await most();
    await says(/離開鋪面，陷住/,30000);await page.mouse.up();
    await bar.getByRole("button",{name:"拖回黃線"}).waitFor({timeout:30000}); // it has come to a stop: the buttons stay where they are now
    for(const [width,height] of [[320,568],[844,390],[393,851]]){ // with the most words and all the buttons nothing lies over the words
      await page.setViewportSize({width,height});await page.waitForTimeout(300);
      const over=await page.evaluate(()=>{const [,...lines]=[0,...document.querySelectorAll("#departBar .depart-words>*")].map(e=>{if(!e)return e;const r=document.createRange();r.selectNodeContents(e);return [...r.getClientRects()];});
        return [...document.querySelectorAll("#departBar button")].filter(b=>b.offsetHeight).filter(b=>{const k=b.getBoundingClientRect();return lines.flat().some(r=>r.left<k.right-1&&r.right>k.left+1&&r.top<k.bottom-1&&r.bottom>k.top+1);}).map(b=>b.textContent);});
      assert.deepEqual(over,[],width+": buttons over the words");
    }
    await unfold("交給自動");await page.locator("#targetInfo",{hasText:"接不回黃線"}).waitFor({timeout:5000});await says(/你在操作/);
    await press("拖回黃線");await says(/你在操作(?![^]*陷住)(?![^]*偏[左右])/);
    // The keys of a keyboard, although a button still has the focus. On the long straight, where a slow computer does not get off the pavement meanwhile.
    await page.goto(url+"?depart&alone&panel=0&run&at=700",{waitUntil:"domcontentloaded",timeout:30000});await page.locator("#enterButton").click();await expectReady(page);
    await press("手動滑行");await page.keyboard.down("Space");await says(/你在操作・(?!地速)/,30000);await page.keyboard.up("Space");
    await page.keyboard.down("ArrowUp");await says(/地速 [1-9]/,60000);await page.keyboard.up("ArrowUp");await page.keyboard.down("Space");await says(/你在操作・(?!地速)/,30000);await page.keyboard.up("Space");
    // One tap on the brake stops it as well, although thrust is still asked for, and it stays stopped until thrust is asked for anew.
    const isOn=()=>brake.getAttribute("aria-pressed"),stands=async what=>{await says(/你在操作・(?!地速)/,30000);assert.equal(await isOn(),"true",what);};
    await page.keyboard.down("ArrowUp");await says(/你在操作・地速 [1-9]/,60000);assert.deepEqual(await keysNow(),["更多"]);await brake.click();await stands("a tap on the brake");
    await page.waitForTimeout(1500);await stands("it stays on");await page.keyboard.up("ArrowUp");await page.waitForTimeout(700);await stands("nobody asks for thrust");
    await page.keyboard.down("ArrowUp");await says(/你在操作・地速 [1-9]/,60000);assert.equal(await isOn(),"false");await page.keyboard.up("ArrowUp");await brake.focus();await page.keyboard.press("Enter");await stands("with the keyboard");
    // Whoever cannot drag taps beside the middle of the pad: a little of what is written there, and then nothing any more.
    const knob=()=>page.locator(".taxi-knob").evaluate(k=>new DOMMatrix(k.style.transform).e),edge=await pad.boundingBox();
    for(const [share,sign] of [[.12,-1],[.88,1]]){
      // Noted in the page: the moment may be over before a busy machine answers a question from here.
      await page.locator(".taxi-knob").evaluate(k=>{globalThis.went=[0];new MutationObserver(()=>went.push(new DOMMatrix(k.style.transform).e)).observe(k,{attributeFilter:["style"]});});
      await page.mouse.click(edge.x+edge.width*share,edge.y+edge.height/2);await page.waitForFunction(sign=>went.some(x=>x*sign>10),sign,{timeout:5000}).catch(async()=>assert.fail("a tap steers: "+await page.evaluate(()=>went)));await page.waitForTimeout(900);assert.equal(await knob(),0,"for a moment only");}
    // "Back" closes what is folded out, and nothing else.
    await press("更多");await page.locator("#departMore").waitFor({state:"visible",timeout:5000});await page.waitForTimeout(500);await page.goBack();await page.locator("#departMore").waitFor({state:"hidden",timeout:5000});await says(/你在操作/);await page.waitForTimeout(500);
    await unfold("交給自動");await says(/^(?![^]*你在操作)[^]*示範程式操作/);assert.equal(await pad.isVisible(),false);await says(/地速 [1-9]/,60000);const program=await most();
    // One thumb stays on the pad, the other presses: a browser gives no click for a second finger. With the keyboard the focus is never lost.
    const cdp=await page.context().newCDPSession(page),touch=(type,...points)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points});
    // Without waiting for the page in between: while it draws slowly here, a tap would become a long press.
    const quick=(...events)=>Promise.all(events.map(e=>touch(...e)));
    const middle=async(item,id)=>{const b=await item.boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2,id};};
    for(const [width,height] of [[393,851],[844,390]]){
      await page.setViewportSize({width,height});await page.waitForTimeout(500);const key=name=>bar.getByRole("button",{name,exact:true});
      if(await key("手動滑行").isVisible())await press("手動滑行");if(await key("繼續滑行").isVisible())await press("繼續滑行");
      const held=await middle(pad,1),up={...held,y:held.y-45};
      await touch("touchStart",held);await touch("touchMove",up);await says(/你在操作・地速 [1-9]/,60000);await page.waitForTimeout(500);
      const tap=async item=>{const p=await middle(item,2);await quick(["touchStart",up,p],["touchEnd",p]);}; // the point that is lifted
      await tap(brake);await stands(width+": a second finger stops it");await page.waitForTimeout(1200);await stands("one tap counts once, and the thumb that is still on the pad does not undo it"); // then the list does not change any more
      // A thumb rolls a little while it is lifted: just beside the key still counts.
      const roll=async(item,first)=>{const b=await item.boundingBox(),p={x:b.x+b.width/2,y:b.y+3,id:2},q={...p,y:b.y-7};await quick(["touchStart",...first,p],["touchMove",...first,q],["touchEnd",q]);};
      await touch("touchMove",held);await page.waitForTimeout(100);await touch("touchMove",up);await says(/地速 [1-9]/,60000);assert.equal(await isOn(),"false",width+": pushed anew");await page.waitForTimeout(500);
      await roll(brake,[up]);await stands(width+": lifted beside the brake");await page.waitForTimeout(500);
      await roll(key("更多"),[up]);await key("交給自動").waitFor({timeout:3000}).catch(()=>assert.fail(width+": lifted beside the key"));await page.waitForTimeout(500);await tap(key("更多"));await key("交給自動").waitFor({state:"hidden",timeout:3000});await page.waitForTimeout(500);
      await tap(key("更多"));await key("交給自動").waitFor({timeout:3000});await page.waitForTimeout(500);
      const slid=await middle(key("交給自動"),2);await touch("touchStart",up,slid);const away={...slid,x:5,y:slid.y-150};await touch("touchMove",up,away);await touch("touchEnd",away);
      await page.waitForTimeout(300);assert.match(await bar.innerText(),/你在操作/,"a finger that slides off presses nothing");
      await touch("touchEnd",up);if(await key("交給自動").isVisible())await page.mouse.click(5,5);
      await page.waitForTimeout(450);await key("更多").focus();await page.keyboard.press("Enter");await page.waitForTimeout(450);await key("交給自動").focus();await page.keyboard.press("Enter");
      await page.waitForTimeout(400);assert.ok(await page.evaluate(()=>document.activeElement.closest("#departBar")&&document.activeElement.offsetHeight>0),width+": the focus after a choice from the list");
    }
    // When it has been braked to a stop more buttons come. None of them takes a tap that was meant for the one before.
    for(const [width,height] of [[393,851],[844,390]]){
      await page.setViewportSize({width,height});const key=name=>bar.getByRole("button",{name,exact:true});
      if(await key("手動滑行").isVisible())await press("手動滑行");
      await page.keyboard.down("ArrowUp");await says(/你在操作・地速 [1-9]/,60000);await page.keyboard.up("ArrowUp");await page.waitForTimeout(500);const was=await key("更多").boundingBox();
      await press("更多");await page.waitForTimeout(500);assert.equal(await key("回到停機位").count(),0,"no way back while it rolls");
      await page.evaluate(()=>{const list=document.querySelector("#departMore");globalThis.tapped=0;
        new MutationObserver((_,o)=>{const stand=[...list.children].find(b=>b.textContent==="回到停機位");if(stand){o.disconnect();globalThis.tapped++;stand.click();}}).observe(list,{childList:true});});
      await page.keyboard.down("Space");await key("回到停機位").waitFor({timeout:30000});await page.waitForTimeout(500);
      // The one that was there already has not moved, so it can be pressed at any moment: also when it rolls on and the others go.
      assert.deepEqual(await key("更多").boundingBox(),was,width+": 更多 stays where it is when others come");assert.ok(await bar.locator(".depart-keys button:visible").evaluateAll(all=>all.every(b=>b.scrollWidth<=b.clientWidth)),width+": the words fit in the keys");await page.keyboard.up("Space");
      assert.equal(await page.evaluate(()=>globalThis.tapped),1);assert.match(await bar.innerText(),/你在操作/,"a tap at the moment when the buttons change");
      const now=await key("回到停機位").boundingBox(),{x:left,y:top,width:w,height:h}=now;assert.ok(left>=0&&top>=0&&left+w<=width&&top+h<=height,width+": the list is on the page "+JSON.stringify(now));
      for(const other of [was,await pad.boundingBox(),await brake.boundingBox()])assert.ok(left>=other.x+other.width||left+w<=other.x||top>=other.y+other.height||top+h<=other.y,width+": back to the stand lies where something else is pressed: "+JSON.stringify([other,now]));
      await page.mouse.click(5,5);assert.equal(await key("回到停機位").isVisible(),false,"a tap elsewhere folds the list");
    }
    // Somebody who has gone to a button of another part with the keyboard can press it with the space bar; else it brakes.
    const presses=()=>page.evaluate(()=>{const b=document.createElement("button");b.id="elsewhere";b.textContent="x";b.style.cssText="position:fixed;left:0;top:0;z-index:99";b.onclick=()=>{globalThis.pressed=(globalThis.pressed||0)+1;};document.body.prepend(b);});
    await presses();await page.locator("#elsewhere").focus();await page.keyboard.press("Shift+Tab");await page.keyboard.press("Tab");await page.keyboard.press("Space");assert.equal(await page.evaluate(()=>globalThis.pressed),1);
    await page.mouse.click(5,5);await page.keyboard.press("ArrowUp");await page.keyboard.press("Space");assert.equal(await page.evaluate(()=>globalThis.pressed),2,"after a click with the mouse the space bar brakes");
    await page.evaluate(()=>document.querySelector("#elsewhere").remove());if(await pad.isVisible())await unfold("交給自動");
    // Everything can be reached, upright and on its side: the brake for one hand, the pad for the other. And the rules of public/phone.css hold.
    const rules=async what=>assert.equal((await broken(page)).join("\n"),"",what);
    for(const [width,height] of [[393,851],[360,640],[915,412]]){await page.setViewportSize({width,height});await page.waitForTimeout(500);await rules(width+": the demonstration steers");}
    await press("手動滑行");
    for(const [width,height] of [[393,851],[360,640],[320,568],[915,412],[667,375]]){
      await page.setViewportSize({width,height});await page.waitForTimeout(400);await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));const [p,b,all]=[await pad.boundingBox(),await brake.boundingBox(),await bar.boundingBox()],size=width+"x"+height+" ";
      for(const [name,r] of [["pad",p],["brake",b],["bar",all]])assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height,size+name+" "+JSON.stringify(r));
      assert.ok(p.width>=110&&p.height>=100&&b.width>=60&&b.height>=44&&b.x+b.width<=p.x,size+JSON.stringify([p,b]));if(width>350)assert.ok(await map.isVisible());
      if(width>height)assert.ok(p.x>width*.6&&b.x+b.width<width*.4,size+"one at each side "+JSON.stringify([p,b,all,await page.evaluate(()=>[innerWidth,innerHeight,...[".deck","#departBar"].map(q=>document.querySelector(q).className)])]));
      for(const key of await bar.locator(".depart-keys button:visible").all())assert.ok((await key.boundingBox()).height>=44,size+"a key");
      if(width>350)await rules(size+"by hand");
    }
    assert.deepEqual(errors,[],"browser page errors");console.log(layout,"hand: draws",hand,"by hand,",program,"by the demonstration");await page.close();
  }
}finally{await browser.close();}
