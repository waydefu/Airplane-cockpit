// SPDX-License-Identifier: GPL-2.0-only
// The page on bad connections, against a server that misbehaves on purpose. Run by browser-smoke.mjs as "network".
import assert from "node:assert/strict";
import {startServer} from "./net-server.mjs";
import fs from "node:fs";
const ASSET=/\.(glb|bin|ktx2|gz)$/,OUTSIDE=/rcss\/.*\.(ktx2|gz)$/;
const phase=page=>page.locator("#loadStatus").getAttribute("data-phase");
const text=(page,id)=>page.locator("#"+id).textContent();
const hidden=(page,id)=>page.waitForFunction(id=>document.getElementById(id).hidden,id,{timeout:90000,polling:200});
const reach=(page,...wanted)=>page.waitForFunction(w=>w.includes(document.querySelector("#loadStatus").dataset.phase),wanted,{timeout:90000,polling:200});
const loaded=server=>server.log.filter(e=>ASSET.test(e.path)).reduce((sum,e)=>sum+e.sent,0);

export function networkParts(browser){
  async function visit(options,run,expected=0){ // expected: errors the page is meant to have
    const server=await startServer(options),context=await browser.newContext({viewport:{width:412,height:915},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    page.scripts=new Set();page.fetched=new Set(); // addresses, by who asked for them
    page.on("request",r=>(r.resourceType()==="script"?page.scripts:page.fetched).add(r.url()));
    try{await run(page,server,context);assert.equal(errors.length,expected,errors.join());}finally{await context.close();await server.close();}
  }
  async function enter(page,server){await page.goto(server.url,{waitUntil:"domcontentloaded"});await page.locator("#enterButton").tap();}
  /** Opens the diagnostics and returns them as {name: state}. */
  async function diagnostics(page){
    if(await page.locator("[data-sheet=settings]").getAttribute("aria-expanded")!=="true")await page.locator("[data-sheet=settings]").tap();
    await page.waitForTimeout(700);
    const list=await page.locator("#partsList div").evaluateAll(rows=>Object.fromEntries(rows.map(r=>[r.firstChild.textContent,r.lastChild.textContent])));
    await page.locator("#sheetClose").tap();return list;
  }
  /** Bytes per second as seen by the page; 0: as fast as it goes. */
  async function limit(page,speed,latency=70){
    const client=await page.context().newCDPSession(page);await client.send("Network.enable");
    await client.send("Network.emulateNetworkConditions",{offline:false,latency:speed?latency:0,downloadThroughput:speed||-1,uploadThroughput:speed||-1});
  }
  const failed=/沒有載入成功/,
    // A failure is said at once, while the rest is still arriving; settled: nothing is on its way any more.
    settled=page=>page.waitForFunction(()=>document.querySelector("#netStatus").hidden||!document.querySelector("#netButton").hidden&&!/其餘下載中|會自動繼續/.test(document.querySelector("#netText").textContent),null,{timeout:90000,polling:200});
  /** An audited file with a few wrong bytes. */
  function wrong(name,at){const bytes=fs.readFileSync(new URL("../public/assets/"+name,import.meta.url));for(let i=at;i<at+300;i++)bytes[i]^=0x5a;return {bytes};}
  async function expectComplete(page){
    await hidden(page,"netStatus");
    const list=await diagnostics(page);
    for(const name of ["3D 程式","座艙外形與面板","座艙材質與陰影","按鈕動畫與燈號","遠山與市區","機場與停放的飛機","地面","雲"])assert.match(list[name]||"missing",/^正常/,name);
    assert.ok(["full","plain"].includes(await page.locator("#world").getAttribute("data-surfaces")));
  }
  return {
    // The first request for every file is refused or breaks off, and one stalls until the stall limit.
    "network:drops":()=>visit({fault:({path,count})=>count||path==="index.html"||/app|sim|guide|ui|progress|loading|download|store|code/.test(path)&&!ASSET.test(path)?null
      :/pano-night/.test(path)?"stall":/\.mjs$|json$|color/.test(path)?"refuse":ASSET.test(path)?{drop:50000}:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready","error");assert.equal(await phase(page),"ready",await text(page,"loadMessage"));
      await expectComplete(page);
      const own=/\/src\/(app|ui|guide|sim|download|download-logic|store|code|loading|progress-logic)\.mjs$/; // the page itself
      assert.ok(page.scripts.size>20);
      assert.deepEqual([...page.scripts].filter(u=>!u.startsWith("blob:")&&!own.test(u)&&!page.fetched.has(u)),[],"imported without having been fetched ahead; see src/code.mjs");
    }),
    // The connection goes away just as the cockpit opens, and comes back.
    "network:offline":()=>visit({fault:({path})=>OUTSIDE.test(path)?"stall":null},async(page,server,context)=>{
      await enter(page,server);await reach(page,"ready");
      await context.setOffline(true);await page.waitForFunction(()=>/沒有網路/.test(document.querySelector("#netText").textContent),null,{timeout:20000});
      server.fault=()=>null;const began=Date.now();
      await context.setOffline(false);await expectComplete(page);console.log("complete after",((Date.now()-began)/1000).toFixed(1),"s back online");
    }),
    // Without the lists of optional files the cockpit still opens, in its plain look and without the airport.
    "network:lists":()=>visit({fault:({path})=>/cockpit\.surface\.json|rcss\/manifest\.json/.test(path)?404:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready","error");assert.equal(await phase(page),"ready",await text(page,"loadMessage"));
      await settled(page);assert.match(await text(page,"netText"),/^沒有載入成功：座艙材質與陰影、遠山與市區、機場與停放的飛機、地面、雲/);
      server.fault=()=>null;await page.locator("#netButton").tap();
      await page.waitForFunction(()=>/套用/.test(document.querySelector("#netText").textContent)&&!document.querySelector("#netNumbers").textContent,null,{timeout:60000});
      const list=await diagnostics(page);for(const name of ["遠山與市區","機場與停放的飛機","地面","雲"])assert.match(list[name],/^正常/,name);
    }),
    // Bytes that arrive wrong once, in a part that is used before the whole file can be checked, must not stay.
    "network:damaged":async()=>{
      for(const [what,files] of [["header of the model",{"a320/cockpit.opt.glb":0}],["header and content of two pictures",{"rcss/pano-color.ktx2":0,"rcss/ground-color.ktx2":120000}]])
        await visit({fault:({path,count})=>{const name=Object.keys(files).find(f=>path.endsWith(f));return name&&!count?wrong(name,files[name]):null;}},async(page,server)=>{
          await limit(page,2.5e6,200);await enter(page,server);await reach(page,"ready","error");
          assert.equal(await phase(page),"ready",what+": "+await text(page,"loadMessage"));
          await limit(page,0);await settled(page);assert.doesNotMatch(await text(page,"netText"),failed,what);await expectComplete(page);console.log("healed:",what);
        });
    },
    // The site is updated while it is being loaded: the list in the browser's cache describes the old model.
    "network:update":()=>visit({fault:({path,count})=>{
      if(!path.endsWith("cockpit.opt.json")||count)return null;
      const old=JSON.parse(fs.readFileSync(new URL("../public/assets/a320/cockpit.opt.json",import.meta.url)));return {bytes:Buffer.from(JSON.stringify({...old,bytes:old.bytes-1000,sha256:"0".repeat(64)}))};
    }},async(page,server)=>{await enter(page,server);await reach(page,"ready","error");assert.equal(await phase(page),"ready",await text(page,"loadMessage"));await expectComplete(page);}),
    // The weather is changed there and back while pictures arrive, and the clouds of the other weather fail.
    "network:weather":()=>visit({},async(page,server)=>{
      const weather=id=>page.evaluate(id=>document.querySelector(`[data-weather=${id}]`).click(),id),asked=re=>server.log.some(e=>re.test(e.path));
      await limit(page,900e3,70);await enter(page,server);await reach(page,"ready");
      const clouds=()=>page.waitForFunction(()=>[...document.querySelectorAll("#partsList div")].some(d=>d.firstChild.textContent==="雲"&&/^正常/.test(d.lastChild.textContent)),null,{timeout:60000,polling:100});
      await page.locator("[data-sheet=settings]").tap();await clouds();await weather("cloudy");await page.waitForTimeout(300);await clouds();assert.ok(asked(/clouds-broken/));
      await weather("clear");await page.waitForTimeout(300);await clouds();await page.locator("#sheetClose").tap();await limit(page,0);
      await settled(page);assert.doesNotMatch(await text(page,"netText"),failed);await expectComplete(page);
      // Failed clouds are forgotten as soon as nobody wants them any more.
      server.fault=({path})=>/clouds-broken/.test(path)?404:null;await page.evaluate(async()=>{for(const k of await caches.keys())if(/clouds-broken/.test(k))await caches.delete(k);});
      await page.reload();await page.locator("#enterButton").tap();await reach(page,"ready");await expectComplete(page);
      await weather("cloudy");await page.locator("#netButton").waitFor({state:"visible",timeout:20000});assert.match(await text(page,"netText"),/沒有載入成功：雲/);
      await weather("clear");await hidden(page,"netStatus");
    }),
    // Files that never come: the cockpit opens, says what is missing and why, and the button brings it.
    "network:missing":()=>visit({fault:({path})=>OUTSIDE.test(path)||/cockpit\.surface\.bin/.test(path)?404:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready");
      await settled(page);assert.ok(await page.locator("#netButton").isVisible());
      assert.match(await text(page,"netText"),/沒有載入成功：座艙材質與陰影、遠山與市區/);
      for(const viewport of [{width:412,height:915},{width:915,height:412}]){
        await page.setViewportSize(viewport);await page.waitForTimeout(300);
        const [button,box,coach]=await Promise.all(["#netButton","#netStatus","#coach"].map(s=>page.locator(s).boundingBox()));
        assert.ok(button.height>=44&&button.width>=44&&box.x>=0&&box.x+box.width<=viewport.width);assert.ok(box.y+box.height<=coach.y,"covers the coach");
        assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y).id,{x:button.x+22,y:button.y+22}),"netButton");
      }
      // On a desktop the subtitles are in the same corner; they have to stay below.
      await page.setViewportSize({width:1280,height:800});await page.evaluate(()=>{document.querySelector("#subtitle").hidden=false;document.querySelector("#subtitleZh").textContent="測試";});await page.waitForTimeout(300);
      const [status,subtitle]=await Promise.all(["#netStatus","#subtitle"].map(s=>page.locator(s).boundingBox()));assert.ok(subtitle.y>=status.y+status.height,"the subtitles cover the status");
      await page.evaluate(()=>{document.querySelector("#subtitle").hidden=true;});
      await page.setViewportSize({width:412,height:915});
      const list=await diagnostics(page);assert.match(list["座艙材質與陰影"],/失敗：伺服器回應 404（cockpit\.surface\.bin）/);assert.match(list["地面"],/^失敗：伺服器回應 404/);
      assert.equal(await page.locator("#world").getAttribute("data-surfaces"),"none");
      await page.locator("[data-sheet=systems]").tap();await page.locator('[data-control="BatteryBtn1"]').tap();await page.locator("#sheetClose").tap();
      await page.locator("[data-sheet=views]").tap();await page.locator("[data-view=overhead]").tap();
      server.fault=()=>null;const model=server.log.filter(e=>/opt\.glb/.test(e.path)).length;
      await page.locator("#netButton").tap();
      await page.waitForFunction(()=>/套用/.test(document.querySelector("#netText").textContent)&&!document.querySelector("#netButton").hidden,null,{timeout:60000});
      await page.locator("#netButton").tap();await reach(page,"loading");await reach(page,"ready");
      assert.equal(await text(page,"bat1Readout"),"自動","the aircraft keeps its state");
      assert.equal(await page.locator("[data-view=overhead]").getAttribute("aria-pressed"),"true");
      assert.equal(server.log.filter(e=>/opt\.glb/.test(e.path)).length,model,"the model comes from the browser store");
      await expectComplete(page);
    }),
    // Program files that are missing, or so damaged once that the import fails. Browsers remember a failed import, so the
    // retry after the second kind has to go through a new page, which must carry on by itself.
    "network:modules":async()=>{
      // Before anything else: a part of the page itself is missing.
      await visit({fault:({path,count})=>path==="src/guide.mjs"&&!count?503:null},async(page,server)=>{
        await page.goto(server.url);await page.locator("#startError button").tap();
        await page.waitForFunction(()=>document.querySelector("#panelHint").textContent);assert.equal(await page.locator("#startError").isVisible(),false);
      });
      // Damaged, which the browser would keep, and stalled.
      await visit({fault:({path,count})=>path==="src/guide.mjs"&&!count?{bytes:Buffer.from("<html>login</html>")}:null},async(page,server)=>{
        await page.goto(server.url);await page.locator("#startError button").tap();
        await page.waitForFunction(()=>document.querySelector("#panelHint").textContent);assert.equal(await page.locator("#startError").isVisible(),false);
      },1);
      await visit({fault:({path,count})=>path==="src/guide.mjs"&&!count?"stall":null},async(page,server)=>{
        await page.goto(server.url,{waitUntil:"commit"});await page.locator("#startError").waitFor({state:"visible",timeout:15000});assert.match(await text(page,"startText"),/仍在下載/);
        await page.locator("#startError button").tap();await page.waitForFunction(()=>document.querySelector("#panelHint").textContent,null,{timeout:20000});
      });
      // Sound is missing: it can be brought later without a new page.
      await visit({fault:({path})=>/src\/(audio|atc)\.mjs/.test(path)?404:null},async(page,server)=>{
        await enter(page,server);await reach(page,"ready");await settled(page);assert.match(await text(page,"netText"),/沒有載入成功：聲音/);
        server.fault=()=>null;await page.locator("#netButton").tap();await expectComplete(page);assert.match((await diagnostics(page))["聲音"],/^正常/);assert.ok(await page.locator("#atcList button").count());
      });
      for(const [name,how] of [["src/feedback-logic.mjs","missing"],["src/viewer.mjs","damaged"],["src/materials-logic.mjs","damaged"],["loaders/GLTFLoader.js","missing"],["build/three.core.min.js","damaged"]])
        await visit({fault:({path,count})=>path!==name?null:how==="missing"?404:count?null:{bytes:Buffer.from("<html>login</html>")}},async(page,server)=>{
          let broken=true; // for the files that come from the CDN
          if(!name.startsWith("src/"))await page.route(url=>url.host==="cdn.jsdelivr.net"&&url.pathname.endsWith(name),route=>!broken?route.continue()
            :how==="missing"?route.fulfill({status:404,headers:{"access-control-allow-origin":"*"}}):route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:"<html>login</html>"}));
          await enter(page,server);await page.evaluate(()=>{document.querySelector('[data-control="BatteryBtn1"]').click();document.querySelector('[data-view="fcu"]').click();});
          await reach(page,"error");const reason=await text(page,"loadMessage");
          assert.equal(await page.locator("#retryButton").isVisible(),true);assert.match(reason,how==="missing"?/404/:/無法啟動/);
          assert.match((await diagnostics(page))["3D 程式"],/^失敗：/);
          server.fault=()=>null;broken=false;await page.evaluate(()=>{window.samePage=true;});
          await page.locator("#retryButton").tap();await reach(page,"loading","ready");await reach(page,"ready","error");
          assert.equal(await phase(page),"ready",await text(page,"loadMessage"));
          assert.equal(await text(page,"bat1Readout"),"自動");assert.equal(await page.locator("[data-view=fcu]").getAttribute("aria-pressed"),"true");
          assert.equal(await page.evaluate(()=>!!window.samePage),how==="missing","only a failed import needs a new page");
          console.log("retry works after",how,name+":",reason.slice(0,60));
        });
    },
    // 120 KB/s made six times faster, so that the case stays short: same order, scaled limits.
    "network:slow":()=>visit({fault:({path})=>/airport\.bin/.test(path)?404:null},async(page,server)=>{
      await limit(page,720e3);
      const began=Date.now(),seconds=()=>(Date.now()-began)/1000;await enter(page,server);
      await page.locator("#systemsButton").tap();await page.locator('[data-control="BatteryBtn1"]').tap();assert.equal(await text(page,"bat1Readout"),"自動","usable while loading");await page.locator("#sheetClose").tap();
      await page.waitForFunction(()=>/已收到 [\d.]+／[\d.]+ MB，每秒 \d/.test(document.querySelector("#loadNumbers").textContent)&&/還要/.test(document.querySelector("#loadLeft").textContent),null,{timeout:40000});
      await reach(page,"ready");const open=seconds(),before=loaded(server);
      assert.ok(before<9.5e6,"opens before the large pictures arrive, after "+before);
      assert.match(await text(page,"netText"),/下載中/);
      await page.waitForFunction(()=>document.querySelector("#netStatus").hidden||/沒有載入成功/.test(document.querySelector("#netText").textContent),null,{timeout:60000,polling:200});
      // A failure is said at once, not after minutes of other downloads.
      assert.match(await text(page,"netText"),/^沒有載入成功：機場與停放的飛機。其餘下載中$/);assert.match(await text(page,"netNumbers"),/／/);
      server.fault=()=>null;await page.locator("#netButton").tap();
      await page.waitForFunction(()=>document.querySelector("#netStatus").hidden||/^清晰圖片/.test(document.querySelector("#netText").textContent),null,{timeout:60000,polling:200});const outside=seconds();
      await expectComplete(page);console.log("cockpit",open.toFixed(1),"s, outside",outside.toFixed(1),"s, everything",seconds().toFixed(1),"s");
      const total=loaded(server);assert.ok(total<27e6,"nothing is fetched twice: "+total);
      // A reload finds everything in the browser store.
      await limit(page,0);
      await enter(page,server);await reach(page,"ready");await expectComplete(page);
      assert.ok(loaded(server)-total<100e3,"the second visit downloads "+(loaded(server)-total));
    })
  };
}
