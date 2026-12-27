// SPDX-License-Identifier: GPL-2.0-only
// The page on bad connections, against a server that misbehaves on purpose. Run by browser-smoke.mjs as "network".
import assert from "node:assert/strict";
import {startServer} from "./net-server.mjs";
import fs from "node:fs";
import {PARTS} from "../src/code.mjs";
import {VERSION,outsideFiles} from "../src/library-hosts.mjs";
import {stateOf,keepTools,sheet,risen,enterCold} from "./browser-kit.mjs";
const THREE="public/vendor/three-"+VERSION+"/";
const ASSET=/\.(glb|bin|ktx2|gz|land|avif|webp|sky)$/,OUTSIDE=/rcss\/.*\.(ktx2|gz)$|\.land$|assets\/sky\//;
const phase=page=>page.locator("#loadStatus").getAttribute("data-phase");
const text=(page,id)=>page.locator("#"+id).textContent();
const hidden=(page,id)=>page.waitForFunction(id=>document.getElementById(id).hidden,id,{timeout:90000,polling:200});
const reach=(page,...wanted)=>page.waitForFunction(w=>w.includes(document.querySelector("#loadStatus").dataset.phase),wanted,{timeout:90000,polling:200});
const read=name=>JSON.parse(fs.readFileSync(new URL("../public/assets/"+name,import.meta.url)));
/** Bytes of everything that comes without being asked for: all but the outside views, the pictures that replace the real ground when it fails, and the ground itself (groundBytes). */
const CONTENT=(()=>{const {files}=read("rcss/manifest.json"),size=name=>fs.statSync(new URL("../public/assets/a320/"+name,import.meta.url)).size;
  return size("cockpit.opt.glb")+size("cockpit.surface.bin.gz")+size("surface-detail.bin.gz")+Object.entries(files).filter(([name])=>!/^(apron|pano-)/.test(name)).reduce((sum,[,bytes])=>sum+bytes,0);})();
const ONLY_OUTSIDE={test:path=>/assets\/(aircraft|ground)\/|apron/.test(path)||PARTS.outside.some(name=>path==="src/"+name)};
/** Modules of the page itself: the browser fetches them before any program runs; index.html tells when one is missing. */
const ownModule=path=>/src\/[a-z-]+\.mjs(\?|$)/.test(path)&&!/\/three\.mjs(\?|$)/.test(path)&&!Object.values(PARTS).flat().includes(path.split("/").pop().split("?")[0]);
/** Files of the real ground that were asked for; which ones depends on where the eye is. */
const groundBytes=server=>[...new Set(server.log.map(e=>e.path).filter(path=>path.endsWith(".land")))].reduce((sum,path)=>sum+fs.statSync(new URL("../"+path,import.meta.url)).size,0);
/** The same for the sky: which files depends on hour and weather. */
const skyBytes=server=>[...new Set(server.log.map(e=>e.path).filter(path=>/assets\/sky\/.*\.(avif|webp|sky)$/.test(path)))].reduce((sum,path)=>sum+fs.statSync(new URL("../"+path,import.meta.url)).size,0);
const loaded=server=>server.log.filter(e=>ASSET.test(e.path)).reduce((sum,e)=>sum+e.sent,0);

export function networkParts(browser){
  async function visit(options,run,expected=0){ // expected: errors the page is meant to have
    const server=await startServer(options),context=await browser.newContext({viewport:{width:412,height:915},isMobile:true,hasTouch:true});
    const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
    await keepTools(page);page.scripts=new Set();page.fetched=new Set(); // addresses, by who asked for them
    page.on("request",r=>(r.resourceType()==="script"?page.scripts:page.fetched).add(r.url()));
    try{await run(page,server,context);assert.equal(errors.length,expected,errors.join());}finally{await context.close();await server.close();}
  }
  async function enter(page,server){await page.goto(server.url,{waitUntil:"domcontentloaded"});await enterCold(page);}
  /** Opens the diagnostics and returns them as {name: state}. */
  async function diagnostics(page){
    if(await page.locator(".dock [data-sheet=settings]").getAttribute("aria-expanded")!=="true")await sheet(page,"settings");
    // The page writes the list anew by its own timer, and only while it is on show: emptied, it tells when that has happened.
    await page.evaluate(()=>{const list=document.querySelector("#partsList");list.textContent="";delete list.dataset.shown;});
    await page.locator("[data-show-part=about]").tap();
    await page.waitForFunction(()=>document.querySelector("#partsList div"),null,{timeout:20000,polling:100}).catch(async error=>{ // say what is on show instead
      throw new Error("no diagnostics: "+JSON.stringify(await page.evaluate(()=>({part:document.querySelector("#partSwitch .is-current")?.textContent,sheet:document.querySelector("[data-sheet][aria-expanded=true]")?.dataset.sheet,
        shown:!!document.querySelector("#partsList").offsetParent,phase:document.querySelector("#loadStatus").dataset.phase,status:document.querySelector("#netText").textContent}))),{cause:error});
    });
    const list=await page.locator("#partsList div").evaluateAll(rows=>Object.fromEntries(rows.map(r=>[r.firstChild.textContent,r.lastChild.textContent])));
    await page.locator("#sheetClose").tap();return list;
  }
  /** Bytes per second as seen by the page; 0: as fast as it goes. */
  async function limit(page,speed,latency=70){
    const client=page.client||=await page.context().newCDPSession(page);await client.send("Network.enable");
    await client.send("Network.emulateNetworkConditions",{offline:false,latency:speed?latency:0,downloadThroughput:speed||-1,uploadThroughput:speed||-1});
  }
  /** Counts from now on what reaches the page: `asked` for addresses that match, `others` for what came between the first and the last of those. */
  function countArrivals(page,pattern){
    const urls=new Map(),sums={asked:0,others:0,assets:0};let since=0; // assets: everything the server log counts as one
    page.client.on("Network.requestWillBeSent",e=>{if(e.request.url.startsWith("http"))urls.set(e.requestId,e.request.url);}); // not blob:
    page.client.on("Network.dataReceived",e=>{
      if(ASSET.test(urls.get(e.requestId)))sums.assets+=e.dataLength;
      if(pattern.test(urls.get(e.requestId))){sums.asked+=e.dataLength;sums.others+=since;since=0;}else if(sums.asked&&urls.has(e.requestId))since+=e.dataLength;
    });
    return sums;
  }
  const failed=/沒有載入成功/,
    // A failure is said at once, while the rest is still arriving; settled: nothing is on its way any more.
    settled=page=>page.waitForFunction(()=>document.querySelector("#netStatus").hidden||!document.querySelector("#netButton").hidden&&!/其餘(下載中|已下載)|會自動繼續/.test(document.querySelector("#netText").textContent),null,{timeout:90000,polling:200});
  /** Counts in the page itself how much of the files that match it has read so far. */
  const countRead=(page,pattern)=>page.addInitScript(([source])=>{
    const pattern=new RegExp(source),real=globalThis.fetch;globalThis.bytesRead=0;
    globalThis.fetch=async(...asked)=>{
      const response=await real(...asked),body=pattern.test(response.url)&&response.body;
      if(body){
        const open=body.getReader.bind(body);
        body.getReader=()=>{const reader=open(),read=reader.read.bind(reader);reader.read=async()=>{const part=await read();globalThis.bytesRead+=part.value?.length||0;return part;};return reader;};
      }
      return response;
    };
  },[pattern.source]);
  /** An audited file with a few wrong bytes. */
  function wrong(name,at){const bytes=fs.readFileSync(new URL("../public/assets/"+name,import.meta.url));for(let i=at;i<at+300;i++)bytes[i]^=0x5a;return {bytes};}
  const OUTSIDE_PARTS=["機外的飛機","地勤人員與車輛","停機坪近景"],outsideShown=page=>page.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:90000,polling:100});
  const says=(page,re,timeout=60000)=>page.waitForFunction(([source,flags])=>new RegExp(source,flags).test(document.querySelector("#netText").textContent),[re.source,re.flags],{timeout,polling:50});
  /** Takes the graphics context away as a phone does, and gives it back. */
  const loseContext=page=>page.evaluate(()=>{window.gpu=document.querySelector("#world").getContext("webgl2").getExtension("WEBGL_lose_context");window.gpu.loseContext();}).then(()=>reach(page,"error"));
  const giveContext=page=>page.evaluate(()=>window.gpu.restoreContext()).then(()=>reach(page,"ready"));
  async function expectComplete(page,more=[]){
    await hidden(page,"netStatus");let list=await diagnostics(page);
    // Another sky is only fetched when the last one has faded in: what is under way may finish, what failed or is missing stays so.
    for(let i=0;i<20&&/^(下載中|已下載，處理中)/.test(list["天空與雲"]);i++){await page.waitForTimeout(500);await hidden(page,"netStatus");list=await diagnostics(page);}
    for(const name of ["3D 程式","座艙外形與面板","座艙材質與陰影","按鈕動畫與燈號","遠山與地形","市區","機場與停放的飛機","地面","天空與雲",...more])assert.match(list[name]||"missing",/^正常/,name);
    assert.ok(["full","plain"].includes(await page.locator("#world").getAttribute("data-surfaces")));
  }
  return {
    // The first request for every file is refused or breaks off, and one stalls until the stall limit.
    "network:drops":()=>visit({fault:({path,count})=>count||path==="index.html"||ownModule(path)?null
      :/city-night/.test(path)?"stall":/\.mjs$|json$|color/.test(path)?"refuse":ASSET.test(path)?{drop:50000}:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready","error");assert.equal(await phase(page),"ready",await text(page,"loadMessage"));
      await expectComplete(page);
      assert.ok(page.scripts.size>60);
      assert.deepEqual([...page.scripts].filter(u=>!u.startsWith("blob:")&&!ownModule(u)&&!page.fetched.has(u)),[],"imported without having been fetched ahead; see src/code.mjs");
    }),
    // The connection goes away just as the cockpit opens, and comes back.
    "network:offline":()=>visit({fault:({path})=>OUTSIDE.test(path)?"stall":null},async(page,server,context)=>{
      await enter(page,server);await reach(page,"ready");
      await context.setOffline(true);await page.waitForFunction(()=>/沒有網路/.test(document.querySelector("#netText").textContent),null,{timeout:20000});
      server.fault=()=>null;const began=Date.now();
      await context.setOffline(false);await expectComplete(page);console.log("complete after",((Date.now()-began)/1000).toFixed(1),"s back online");
    }),
    // Without the lists of optional files the cockpit still opens, in its plain look and without the airport.
    "network:lists":()=>visit({fault:({path})=>/cockpit\.surface\.json|(rcss\/manifest|taiwan\/index|sky\/sky)\.json/.test(path)?404:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready","error");assert.equal(await phase(page),"ready",await text(page,"loadMessage"));
      await settled(page);assert.match(await text(page,"netText"),/^沒有載入成功：座艙材質與陰影、遠山與地形、市區、機場與停放的飛機、地面、天空與雲/);
      server.fault=()=>null;await page.locator("#netButton").tap();
      // The numbers are empty as well while a size is not known yet; the words tell whether something is still on its way.
      await page.waitForFunction(()=>/套用/.test(document.querySelector("#netText").textContent)&&!/其餘(下載中|已下載)|會自動繼續/.test(document.querySelector("#netText").textContent),null,{timeout:60000});
      const list=await diagnostics(page);for(const name of ["遠山與地形","市區","機場與停放的飛機","地面","天空與雲"])assert.match(list[name],/^正常/,name);
    }),
    // Bytes that arrive wrong once, in a part that is used before the whole file can be checked, must not stay.
    "network:damaged":async()=>{
      for(const [what,files] of [["header of the model",{"a320/cockpit.opt.glb":0}],["header and content of two pictures",{"rcss/city-color.ktx2":0,"rcss/ground-color.ktx2":120000}]])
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
      const clouds=()=>page.waitForFunction(()=>[...document.querySelectorAll("#partsList div")].some(d=>d.firstChild.textContent==="天空與雲"&&/^正常/.test(d.lastChild.textContent)),null,{timeout:60000,polling:100});
      await sheet(page,"settings");await page.locator("[data-show-part=about]").tap();await clouds();await weather("cloudy");await page.waitForTimeout(300);await clouds();assert.ok(asked(/sky\/grey-t/));
      await weather("clear");await page.waitForTimeout(300);await clouds();await page.locator("#sheetClose").tap();await limit(page,0);
      await settled(page);assert.doesNotMatch(await text(page,"netText"),failed);await expectComplete(page);
      // Failed clouds are forgotten as soon as nobody wants them any more.
      server.fault=({path})=>/sky\/grey/.test(path)?404:null;await page.evaluate(async()=>{for(const k of await caches.keys())if(/sky\/grey/.test(k))await caches.delete(k);});
      await page.reload();await page.locator("#enterButton").tap();await reach(page,"ready");await expectComplete(page);
      await weather("cloudy");await page.locator("#netButton").waitFor({state:"visible",timeout:20000});assert.match(await text(page,"netText"),/沒有載入成功：天空與雲/);
      await weather("clear");await hidden(page,"netStatus");
    }),
    // Files that never come: the cockpit opens, says what is missing and why, and the button brings it.
    "network:missing":()=>visit({fault:({path})=>OUTSIDE.test(path)||/cockpit\.surface\.bin/.test(path)?404:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready");
      await settled(page);assert.ok(await page.locator("#netButton").isVisible());
      assert.match(await text(page,"netText"),/沒有載入成功：座艙材質與陰影、遠山與地形、市區/);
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
      const list=await diagnostics(page);assert.match(list["座艙材質與陰影"],/失敗：伺服器回應 404（cockpit\.surface\.bin\.gz）/);assert.match(list["地面"],/^失敗：伺服器回應 404/);
      assert.equal(await page.locator("#world").getAttribute("data-surfaces"),"none");
      await sheet(page,"systems");await page.locator('[data-control="BatteryBtn1"]').tap();await page.locator("#sheetClose").tap();
      // Twice the view was not the chosen one on the machine of the checks, and nobody knows why. The message says what each
      // touch and click reached, how high it was, and where the panel stood.
      const chosen=()=>page.evaluate(()=>[...document.querySelectorAll("[data-view][aria-pressed=true]")].map(b=>b.dataset.view).join());
      await page.evaluate(()=>{globalThis.reached=[];for(const type of ["touchstart","click","popstate"])addEventListener(type,e=>{const at=e.target.closest?.("button,[id]"),{clientY}=e.touches?.[0]||e;
        reached.push(Math.round(e.timeStamp)+" "+type+" "+(at?.dataset.view||at?.dataset.sheet||at?.id||"")+(clientY===undefined?"":" at "+Math.round(clientY))+", panel "+Math.round(document.querySelector("#sidePanel").getBoundingClientRect().top));},true);});
      const reached=async()=>(await page.evaluate(()=>globalThis.reached||["a new page"])).join(", ");
      await sheet(page,"views");await page.locator("[data-view=overhead]").tap();
      assert.equal(await chosen(),"overhead","right after the tap: "+await reached());
      server.fault=()=>null;const model=server.log.filter(e=>/opt\.glb/.test(e.path)).length;
      await page.locator("#netButton").tap();
      await page.waitForFunction(()=>/套用/.test(document.querySelector("#netText").textContent)&&!document.querySelector("#netButton").hidden,null,{timeout:60000});
      await page.locator("#netButton").tap();await reach(page,"loading");await reach(page,"ready");
      assert.equal(await stateOf(page,"BatteryBtn1"),"自動","the aircraft keeps its state");
      assert.equal(await chosen(),"overhead","after the late files were put in: "+await reached());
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
      for(const [name,how] of [["src/feedback-logic.mjs","missing"],["src/viewer.mjs","damaged"],["src/materials-logic.mjs","damaged"],[THREE+"jsm/loaders/GLTFLoader.js","missing"],[THREE+"three.core.min.js","damaged"]])
        await visit({fault:({path,count})=>path!==name?null:how==="missing"?404:count?null:{bytes:Buffer.from("<html>login</html>")}},async(page,server)=>{
          await enter(page,server);await page.evaluate(()=>{document.querySelector('[data-control="BatteryBtn1"]').click();document.querySelector('[data-view="fcu"]').click();});
          await reach(page,"error");const reason=await text(page,"loadMessage");
          assert.equal(await page.locator("#retryButton").isVisible(),true);assert.match(reason,how==="missing"?/404/:/無法啟動/);
          assert.match((await diagnostics(page))["3D 程式"],/^失敗：/);
          server.fault=()=>null;await page.evaluate(()=>{window.samePage=true;});
          await page.locator("#retryButton").tap();await reach(page,"loading","ready");await reach(page,"ready","error");
          assert.equal(await phase(page),"ready",await text(page,"loadMessage"));
          assert.equal(await stateOf(page,"BatteryBtn1"),"自動");assert.equal(await page.locator("[data-view=fcu]").getAttribute("aria-pressed"),"true");
          assert.equal(await page.evaluate(()=>!!window.samePage),how==="missing","only a failed import needs a new page");
          console.log("retry works after",how,name+":",reason.slice(0,60));
        });
    },
    // The files of three.js that this site does not distribute have two sources. The test brings the bytes itself, from
    // whichever source answers it, so that it does not depend on both at once.
    "network:hosts":async()=>{
      const files=new Map();
      for(const {url,others} of outsideFiles())for(const address of [url,...others]){
        const response=await fetch(address).catch(()=>null);
        if(response?.ok){files.set(new URL(url).pathname.split("/").pop(),{contentType:response.headers.get("content-type"),body:Buffer.from(await response.arrayBuffer())});break;}
      }
      assert.equal(files.size,3,"no source answers the test itself");
      const allow={"access-control-allow-origin":"*"},SOURCES=["cdn.jsdelivr.net","unpkg.com"];
      /** refuses(host, file): true, "silent", or "page" for a page of somebody else instead; everything else is there. Returns the hosts that gave each file. */
      async function sources(page,refuses){
        const gave={};
        await page.route(url=>SOURCES.includes(url.host),route=>{
          const {host,pathname}=new URL(route.request().url()),name=pathname.split("/").pop();
          const how=refuses(host,name);if(how==="silent")return;
          if(how==="page")return route.fulfill({contentType:"text/html",headers:allow,body:"<!doctype html><title>login</title>"});
          if(how)return route.fulfill({status:403,headers:allow});
          (gave[name]||=new Set()).add(host);return route.fulfill({...files.get(name),headers:{...allow,"cache-control":"max-age=600"}});
        });
        return gave;
      }
      const ready=async page=>{await reach(page,"ready","error");assert.equal(await phase(page),"ready",await text(page,"loadMessage"));};
      for(const refused of [/./,/\.js$/,/\.wasm$/])await visit({},async(page,server)=>{
        const gave=await sources(page,(host,name)=>host===SOURCES[0]&&refused.test(name));await enter(page,server);await ready(page);await expectComplete(page);
        for(const name of files.keys())assert.deepEqual([...gave[name]],[SOURCES[refused.test(name)?1:0]],name);
        assert.match((await diagnostics(page))["3D 程式"],/^正常/);
      });
      // A silent host is not waited for, and the one that worked is asked first on the next visit.
      await visit({},async(page,server)=>{
        const gave=await sources(page,host=>host===SOURCES[0]&&"silent"),asked=[];await enter(page,server);await ready(page);
        for(const name of files.keys())assert.deepEqual([...gave[name]],[SOURCES[1]],name);
        page.on("request",r=>{if(SOURCES.includes(new URL(r.url()).host))asked.push(new URL(r.url()).host);});
        await enter(page,server);await ready(page);assert.ok(!asked.includes(SOURCES[0]),"the silent host is asked first again");
      });
      await visit({},async(page,server)=>{
        await sources(page,()=>"page");await enter(page,server);await reach(page,"error");
        const said=await text(page,"loadMessage");assert.match(said,/別的網頁/);assert.doesNotMatch(said,/網站可能剛更新/);
      });
      await visit({},async(page,server)=>{
        let shut=true;const gave=await sources(page,()=>shut);await enter(page,server);await reach(page,"error");
        assert.match(await text(page,"loadMessage"),/伺服器回應 403/);assert.equal(await page.locator("#retryButton").isVisible(),true);assert.match((await diagnostics(page))["3D 程式"],/^失敗：/);
        await page.evaluate(()=>{window.samePage=true;});shut=false;await page.locator("#retryButton").tap();await reach(page,"loading","ready");await ready(page);
        assert.equal(await page.evaluate(()=>!!window.samePage),true);assert.deepEqual([...gave["three.module.js"]],[SOURCES[0]]);
      });
    },
    // 120 KB/s made six times faster, so that the case stays short: same order, scaled limits.
    "network:slow":()=>visit({fault:({path})=>/airport\.bin/.test(path)?404:null},async(page,server)=>{
      await limit(page,720e3);
      const began=Date.now(),seconds=()=>(Date.now()-began)/1000;await enter(page,server);
      await page.locator("#systemsButton").tap();await risen(page,"systems");await page.locator('[data-control="BatteryBtn1"]').tap();assert.equal(await stateOf(page,"BatteryBtn1"),"自動","usable while loading");await page.locator("#sheetClose").tap();
      await page.waitForFunction(()=>/已收到 [\d.]+／[\d.]+ MB，每秒 \d/.test(document.querySelector("#loadNumbers").textContent)&&/還要/.test(document.querySelector("#loadLeft").textContent),null,{timeout:40000});
      await reach(page,"ready");const open=seconds(),before=loaded(server);
      assert.ok(before<7.5e6,"opens before the large pictures arrive, after "+before);
      assert.match(await text(page,"netText"),/下載中/);
      await page.waitForFunction(()=>document.querySelector("#netStatus").hidden||/沒有載入成功/.test(document.querySelector("#netText").textContent),null,{timeout:60000,polling:200});
      // A failure is said at once, not after minutes of other downloads.
      assert.match(await text(page,"netText"),/^沒有載入成功：機場與停放的飛機。其餘下載中$/);assert.match(await text(page,"netNumbers"),/／/);
      server.fault=()=>null;await page.locator("#netButton").tap();
      await page.waitForFunction(()=>document.querySelector("#netStatus").hidden||/^清晰圖片/.test(document.querySelector("#netText").textContent),null,{timeout:60000,polling:200});const outside=seconds();
      await expectComplete(page);console.log("cockpit",open.toFixed(1),"s, outside",outside.toFixed(1),"s, everything",seconds().toFixed(1),"s");
      const total=loaded(server),content=CONTENT+groundBytes(server)+skyBytes(server);assert.ok(total<content+200e3,"nothing is fetched twice: "+total+" of "+content);
      assert.ok(!server.log.some(e=>/pano-/.test(e.path)),"the pictures of the horizon are only for when the ground fails");
      // A reload finds everything in the browser store.
      await limit(page,0);
      await enter(page,server);await reach(page,"ready");await expectComplete(page);
      assert.ok(loaded(server)-total<100e3,"the second visit downloads "+(loaded(server)-total));
      assert.deepEqual(server.log.filter(e=>ONLY_OUTSIDE.test(e.path)).map(e=>e.path),[],"only for the outside views");
    }),
    // Recordings that do not come are said like everything else, and only they are fetched again.
    "network:sound":()=>visit({fault:({path})=>/a320\/(button\.wav|apu\.mp3)$/.test(path)?404:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready");await settled(page);assert.equal(await text(page,"netText"),"沒有載入成功：聲音");
      assert.match((await diagnostics(page))["聲音"],/^失敗：2 個聲音沒有載入成功。伺服器回應 404/);
      server.fault=()=>null;const before=server.log.length;await page.locator("#netButton").tap();await expectComplete(page);
      assert.match((await diagnostics(page))["聲音"],/^正常/);assert.deepEqual(server.log.slice(before).map(e=>e.path.split("/").pop()).sort(),["apu.mp3","button.wav"]);
    }),
    // The first outside view goes ahead of the scenery and is kept for the next visit.
    "network:outside":()=>visit({},async(page,server)=>{
      // The line is nearly closed while the cockpit is put together: most of the scenery is then still to come on any computer.
      await limit(page,1.5e6);const arrived=countArrivals(page,/(aircraft|ground)\.glb/);await enter(page,server);await page.waitForFunction(()=>/組裝/.test(document.querySelector("#loadMessage").textContent),null,{timeout:90000,polling:50});
      await limit(page,50e3);await reach(page,"ready");
      assert.ok(!server.log.some(e=>ONLY_OUTSIDE.test(e.path)),"not before it is asked for");
      await limit(page,500e3);
      // What was sent before the tap still arrives after it, however fast the computer is; that is no question of order.
      const underWay=loaded(server)-arrived.assets;
      await page.locator("#placeButton").tap();const began=Date.now();
      await page.waitForFunction(()=>/機外的飛機.*下載中/.test(document.querySelector("#netText").textContent)&&/／[34]\.\d MB/.test(document.querySelector("#netNumbers").textContent),null,{timeout:30000,polling:50});
      const queued=server.log.length; // the status names it: from here on it stands in the line
      await outsideShown(page);const {others}=arrived;
      // The browser reports the last bytes a moment later than the page uses them.
      for(let i=0;i<30&&arrived.asked<=4.1e6;i++)await page.waitForTimeout(100);
      const {asked}=arrived;
      console.log("outside view after",((Date.now()-began)/1000).toFixed(1),"s,",(asked/1e6).toFixed(1),"MB, other downloads meanwhile",(others/1e6).toFixed(1),"MB, under way before",(underWay/1e6).toFixed(1),"MB");assert.ok(asked>4.1e6);
      const isAsked=e=>/(aircraft|ground)\.glb/.test(e.path),later=server.log.slice(queued,server.log.findLastIndex(isAsked)+1);
      assert.deepEqual(later.filter(e=>ASSET.test(e.path)&&!isAsked(e)).map(e=>e.path),[],"nothing else is requested before all that is asked for");
      assert.ok(others-underWay<asked/2,"what is asked for goes first: "+others+", under way before "+underWay);
      // The apron can wait for what every view shows. The status says that there is more to come: on a slow computer only the apron is left.
      assert.match(await text(page,"netText"),/(清晰圖片|停機坪近景)下載中$/);await limit(page,1.5e6);await settled(page);
      const first=re=>server.log.findIndex(e=>re.test(e.path));for(const name of [/city-color/,/airport\.bin/,/ground-color/])assert.ok(first(name)>=0&&first(name)<first(/apron\.ktx2/),name+" before the apron");
      await limit(page,0);await expectComplete(page,OUTSIDE_PARTS);
      const visits=server.log.length;await enter(page,server);await reach(page,"ready");await page.locator("#placeButton").tap();await outsideShown(page);await expectComplete(page,OUTSIDE_PARTS);
      // Ground that only the cockpit sees may be new: on the first visit the eye had left before its turn came. Nothing is fetched twice.
      const known=new Set(server.log.slice(0,visits).map(e=>e.path)),again=server.log.slice(visits).filter(e=>ASSET.test(e.path)&&!(e.path.endsWith(".land")&&!known.has(e.path)));
      assert.ok(again.reduce((sum,e)=>sum+e.sent,0)<100e3,"the second visit downloads again: "+again.map(e=>e.path+" from "+e.from+": "+e.sent).join());
    }),
    // Whatever is wrong with the files of the outside views, the cockpit stays and one button, or nothing at all, repairs it.
    "network:outside-faults":async()=>{
      await visit({fault:({path})=>/(aircraft|ground)\.glb|apron/.test(path)?404:null},async(page,server)=>{
        await enter(page,server);await reach(page,"ready");await page.locator("#placeButton").tap();
        await page.waitForFunction(()=>/沒有載入成功：.*機外的飛機/.test(document.querySelector("#netText").textContent),null,{timeout:60000});
        assert.equal(await text(page,"placeButton"),"看機外");
        assert.match((await diagnostics(page))["機外的飛機"],/^失敗：伺服器回應 404（aircraft\.glb）/);
        // The connection comes back while the user is busy in the cockpit: the aircraft is fetched, the view stays.
        server.fault=()=>null;await page.evaluate(()=>window.dispatchEvent(new Event("online")));await expectComplete(page,["機外的飛機","地勤人員與車輛"]);
        assert.equal(await text(page,"placeButton"),"看機外","nobody asked for another view just now");
        await page.locator("#placeButton").tap();await outsideShown(page);await expectComplete(page,OUTSIDE_PARTS);
      });
      await visit({fault:({path})=>/aircraft\.glb/.test(path)?404:null},async(page,server)=>{
        await enter(page,server);await reach(page,"ready");await page.locator("#placeButton").tap();await says(page,/沒有載入成功：.*機外的飛機/);
        server.fault=()=>null;await page.locator("#netButton").tap();await outsideShown(page);await expectComplete(page,OUTSIDE_PARTS);
      });
      const old=name=>{const list=read(name),file=list.asset||list;file.bytes-=1000;file.sha256="0".repeat(64);return {bytes:Buffer.from(JSON.stringify(list))};};
      let halfRead=null; // done when the page has read a good part of the aircraft
      const DAMAGED={"aircraft/aircraft.glb":300000,"ground/ground.glb":0,"rcss/apron.ktx2":0};
      for(const [what,fault] of [["damaged",path=>{const name=Object.keys(DAMAGED).find(n=>path.endsWith(n));return name&&wrong(name,DAMAGED[name]);}],
        ["breaks off",path=>/aircraft\.glb/.test(path)?{drop:2e6,until:()=>halfRead}:/ground\.(glb|json)/.test(path)?"refuse":null],
        ["the site is updated",path=>{const name=["aircraft/aircraft.json","ground/ground.json"].find(n=>path.endsWith(n));return name&&old(name);}]])
        await visit({fault:({path,count})=>count?null:fault(path)},async(page,server)=>{
          await countRead(page,/aircraft\.glb/);await limit(page,3e6);
          await enter(page,server);await reach(page,"ready");
          // When a connection breaks, browsers throw away what has arrived but was not read yet: with a page that is busy
          // from before the first byte until after the break, that is everything. So the break waits until some was read.
          let atBreak=0;halfRead=page.waitForFunction(()=>globalThis.bytesRead>=1.2e6&&globalThis.bytesRead,null,{timeout:60000,polling:20}).then(async n=>{atBreak=await n.jsonValue();},()=>{});
          await page.locator("#placeButton").tap();await outsideShown(page);
          assert.doesNotMatch(await text(page,"netText"),failed,what);await limit(page,0);await expectComplete(page,OUTSIDE_PARTS);console.log("healed:",what);
          const parts=server.log.filter(e=>/aircraft\.glb/.test(e.path)),sum=parts.reduce((n,e)=>n+e.sent,0),size=read("aircraft/aircraft.json").bytes;
          if(what==="breaks off"){const next=Math.max(...parts.map(e=>e.from));assert.ok(atBreak>0&&next>=atBreak,"goes on where it stopped: read "+atBreak+" before the break, asked again from "+next);assert.ok(sum<size+1e6,"what came before the break is fetched again: "+sum);}
        });
    },
    // The program of the outside views.
    "network:outside-program":async()=>{
      // A program file that is missing can be fetched again; one that was damaged when it was imported needs a new page.
      for(const how of ["missing","damaged"])
        await visit({fault:({path,count})=>path!=="src/aircraft-logic.mjs"?null:how==="missing"?404:count?null:{bytes:Buffer.from("<html>login</html>")}},async(page,server)=>{
          await enter(page,server);await reach(page,"ready");await page.evaluate(()=>{window.samePage=true;document.querySelector('[data-control="BatteryBtn1"]').click();});
          await page.locator("#placeButton").tap();await page.locator("#netButton").waitFor({state:"visible",timeout:60000});
          assert.match(await text(page,"netText"),how==="missing"?/沒有載入成功：機外的飛機/:/機外的飛機程式無法啟動/);assert.equal(await phase(page),"ready");
          server.fault=()=>null;await page.waitForFunction(()=>!/下載中/.test(document.querySelector("#netText").textContent),null,{timeout:60000});
          await page.locator("#netButton").tap();await outsideShown(page);
          assert.equal(await stateOf(page,"BatteryBtn1"),"自動");assert.equal(await page.evaluate(()=>!!window.samePage),how==="missing");await expectComplete(page,OUTSIDE_PARTS);
          console.log("retry works after",how,"src/aircraft-logic.mjs");
        });
    },
    // The aircraft is shown without waiting for its crew, who come later by themselves.
    "network:crew":()=>visit({fault:({path,count})=>/ground\.glb/.test(path)&&!count?"stall":null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready");await page.locator("#placeButton").tap();await outsideShown(page);
      assert.match(await text(page,"netText"),/^地勤人員與車輛.*下載中$/);assert.match((await diagnostics(page))["地勤人員與車輛"],/^下載中/);
      await expectComplete(page,OUTSIDE_PARTS);assert.equal(await text(page,"placeButton"),"回座艙");
    }),
    // A phone takes its graphics memory back while the aircraft, and later its crew, is on its way.
    "network:lost":()=>visit({fault:({path})=>/ground\.glb/.test(path)?404:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready");await settled(page);
      await limit(page,1e6);await page.locator("#placeButton").tap();await page.waitForFunction(()=>/機外的飛機.*下載中/.test(document.querySelector("#netText").textContent)&&/^[1-9]/.test(document.querySelector("#netNumbers").textContent),null,{timeout:30000,polling:50});
      await loseContext(page);await hidden(page,"netStatus");
      const list=await diagnostics(page);assert.deepEqual(["機外的飛機","地勤人員與車輛"].filter(name=>list[name]),[],"nothing is on its way without a graphics context");
      await giveContext(page);await outsideShown(page);await says(page,/沒有載入成功：地勤人員與車輛/);
      server.fault=()=>null;await limit(page,100e3);await page.locator("#netButton").tap();await says(page,/地勤人員與車輛.*下載中/);
      await loseContext(page);await giveContext(page);await limit(page,0);await outsideShown(page);await expectComplete(page,OUTSIDE_PARTS);
    }),
    // The 3D view is built again while the aircraft is on its way: the wish to see it from outside is not forgotten.
    "network:apply":()=>visit({fault:({path})=>/cockpit\.surface\.bin/.test(path)?404:null},async(page,server)=>{
      await enter(page,server);await reach(page,"ready");await settled(page);server.fault=()=>null;await page.locator("#netButton").tap();await says(page,/套用/);
      await limit(page,500e3);await page.locator("#placeButton").tap();await says(page,/機外的飛機.*下載中/);assert.equal(await text(page,"netButton"),"套用");
      await page.locator("#netButton").tap();await reach(page,"loading");await limit(page,0);await reach(page,"ready");await outsideShown(page);await expectComplete(page,OUTSIDE_PARTS);
    })
  };
}
