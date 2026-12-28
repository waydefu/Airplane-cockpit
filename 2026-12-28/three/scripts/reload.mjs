import {settings,kit,phaseIs,msg,phase,R} from "./common.mjs";
import fs from "node:fs";
const ctx=await kit.browser.newContext({viewport:{width:393,height:851},isMobile:true,hasTouch:true});const page=await ctx.newPage();await settings(page);
page.on("pageerror",e=>console.log("  pageerror",e.message.slice(0,200)));page.on("console",m=>{if(m.type()==="error")console.log("  console",m.text().slice(0,200));});page.on("response",r=>{if(r.status()>=400)console.log("  ",r.status(),r.url());});
const go=async(label)=>{await page.waitForTimeout(1000);await page.locator("#enterButton").click();await page.waitForTimeout(500);if(await page.locator("#manualModal").isVisible()){await page.waitForTimeout(500);await page.locator("#enterButton").click();}
  try{await phaseIs(page,["ready","error"],40000);}catch{console.log("  neither; modal",await page.locator("#manualModal").isVisible(),await page.locator("#enterButton").textContent(),await page.locator("body").innerText().then(t=>t.slice(0,300)));}console.log(label,"->",await phase(page),(await msg(page)).slice(0,100));};
for(let i=0;i<3;i++){fs.writeFileSync(R+"/scripts/current","old");try{await page.goto("http://127.0.0.1:8196/",{waitUntil:"domcontentloaded"});await go("before release");}catch(e){console.log(e.message.slice(0,100));}
  if(await phase(page)==="ready")break;await page.reload();}
fs.writeFileSync(R+"/scripts/current","new");await page.waitForTimeout(8000);
await page.reload({waitUntil:"domcontentloaded"});await go("release, reload 1");
await page.reload({waitUntil:"domcontentloaded"});await go("reload 2");
await page.goto("http://127.0.0.1:8196/?x",{waitUntil:"domcontentloaded"});await go("new navigation");
process.exit(0);
