import fs from "node:fs";
const root="../../../../";
const K=await import(root+"tests/browser-kit.mjs");
const {open,expectReady,sheet,settled,browser,url,errors}=K;
const out=process.argv[2],only=process.argv[3]?.split(",");fs.mkdirSync(out,{recursive:true});
const SIZES={side:[915,412],up:[412,915],small:[360,640]};
const fn=eval("("+fs.readFileSync(new URL("measure-fn.js",import.meta.url),"utf8").replace(/^\/\/.*\n/,"")+")");
const dpr=Number(process.env.DPR||1),file=out+"/"+(only?only.join("_"):"all")+".json",rows={};
const shoot=async(page,name,again)=>{for(const [k,[width,height]] of Object.entries(SIZES)){if(process.env.SIZE&&!process.env.SIZE.split(",").includes(k))continue;
  await page.setViewportSize({width,height});await page.waitForTimeout(900);await again?.(k);await page.waitForTimeout(500);
  const r=await page.evaluate(fn);rows[name+"/"+k]=r;const {targets,...s}=r;console.log(name+"/"+k,JSON.stringify(s));await page.screenshot({path:`${out}/${name}-${k}.png`});}};
const start=async(q,settings={},coach=true)=>{const page=await open({viewport:{width:915,height:412},isMobile:true,hasTouch:true,deviceScaleFactor:dpr});
  await page.addInitScript(s=>{if(!localStorage.getItem("a320-settings-v1"))localStorage.setItem("a320-settings-v1",JSON.stringify(s));},{tier:"low",coach,marksSeen:true,time:15,toolsRest:false,...settings});
  await page.goto(url+q,{waitUntil:"domcontentloaded"});await page.locator("#enterButton").click();await expectReady(page);await settled(page);await page.waitForTimeout(3500);return page;};
const depart=async(at,s)=>{const page=await start("?depart&alone&at="+at,s,false);await page.evaluate(()=>{const p=document.querySelector("#departPanel");p.querySelector("button").click();p.style.display="none";});return page;};
const outside=async(page,id="outFrontLeft")=>{await page.evaluate(id=>document.querySelector(`[data-view="${id}"]`).click(),id);await page.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:90000});await settled(page);await page.waitForTimeout(3000);};
const S={
 async cold(){const p=await start("");await shoot(p,"cold");await p.close();},
 async rest(){const p=await start("",{toolsRest:true});await p.locator(".is-resting").waitFor({timeout:20000});await shoot(p,"rest");await p.close();},
 async knob(){const p=await start("");
   await shoot(p,"knob",async()=>{await p.evaluate(()=>document.querySelector('[data-view="fcu"]')?.click());await p.waitForTimeout(1500);if(!await p.locator(".grip-bar").isVisible()){const m=await K.modelPoint(p,"fcu","hdg_sel");for(let i=0;i<3&&!await p.locator(".grip-bar").isVisible();i++){await p.touchscreen.tap(m.x,m.y);await p.waitForTimeout(1500);}}});await p.close();},
 async panels(){const p=await start("");for(const n of ["views","systems","ground","scene","radio","settings"]){await sheet(p,n).catch(e=>console.log(n,e.message));await shoot(p,"panel-"+n);}
   if(await p.locator("#moreButton").count()){await p.locator("#moreButton").click();await shoot(p,"panel-more");}await p.close();},
 async wait(){const p=await start("");await p.evaluate(()=>{document.querySelector('[data-service="stairs"]').click();document.querySelector('[data-service="cones"]')?.click();});await p.waitForTimeout(5000);await shoot(p,"wait");await p.locator("#waitChip").click();await p.waitForTimeout(700);await shoot(p,"waitlist");await p.close();},
 async restwait(){const p=await start("",{toolsRest:true});await p.evaluate(()=>{for(const id of ["BatteryBtn1","BatteryBtn2","ExtPwrBtn"])document.querySelector(`[data-control="${id}"]`).click();document.querySelector("[data-service=stairs]").click();});await p.waitForTimeout(6000);await p.locator(".is-resting").waitFor({timeout:20000});await shoot(p,"restwait");await p.locator("#waitChip").click();await shoot(p,"restopen");await p.close();},
 async out(){const p=await start("");await outside(p);await shoot(p,"outside");await p.setViewportSize({width:915,height:412});await p.waitForTimeout(800);
   await shoot(p,"card",async()=>{for(const [x,y] of [[.45,.45],[.5,.4],[.4,.4],[.5,.5],[.35,.45]]){if(await p.locator("#partCard").isVisible())break;const v=p.viewportSize();await p.touchscreen.tap(v.width*x,v.height*y);await p.waitForTimeout(700);}});await p.close();},
 async push(){const p=await depart("push60");await outside(p);await shoot(p,"push");await p.close();},
 async auto(){const p=await depart("taxi");await outside(p);await shoot(p,"auto");await p.close();},
 async hand(){const p=await depart("700");await outside(p);await p.locator("#departBar").getByRole("button",{name:/^(手動滑行|自己滑)$/}).click();await p.waitForTimeout(800);await p.keyboard.down("ArrowUp");await p.waitForTimeout(6000);await p.keyboard.up("ArrowUp");await shoot(p,"hand");
   await p.evaluate(()=>document.querySelector("#placeButton").click());await p.waitForTimeout(3000);await shoot(p,"handin");await p.close();},
 async takeoff(){const p=await depart("roll100");await outside(p);await shoot(p,"takeoff");await p.close();}
};
for(const n of only||Object.keys(S))try{await S[n]();}catch(e){console.log("FAIL",n,e.message.slice(0,300));}
fs.writeFileSync(file,JSON.stringify(rows));if(errors.length)console.log("errors",errors);await browser.close();
