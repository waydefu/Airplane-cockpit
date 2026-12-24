#!/usr/bin/env node
// SPDX-License-Identifier: GPL-2.0-only
// Remakes docs/images from the running website: start the static server first, then
//   SMOKE_URL=http://127.0.0.1:8000/ node scripts/take-screenshots.mjs [desktop|night|tablet|phone ...]
// Needs Playwright like the browser tests. Software rendering is enough for pictures, it says nothing about speed.
// `share` remakes the preview of shared links in public/share.
import {fileURLToPath} from "node:url";
import {browser,LAYOUTS,enter,expectReady,sheet,system,skip,controlIn} from "../tests/browser-kit.mjs";

const OUT=fileURLToPath(new URL("../docs/images/",import.meta.url));
const press=async(page,tab,id,position)=>{
  await system(page,tab);
  await page.locator(controlIn(id,position)).click();
};
const call=async(page,id)=>{await sheet(page,"ground");await page.locator(`[data-service="${id}"]`).click();};
const close=async page=>{if(await page.locator("#sidePanel").isVisible())await page.locator("#sheetClose").click();};
async function go(page,id){
  await sheet(page,"views");
  await page.evaluate(id=>document.querySelector(`[data-view="${id}"]`).click(),id);
  await page.waitForFunction(outside=>(document.querySelector("#placeButton").textContent==="回座艙")===outside,id.startsWith("out"),{timeout:90000});
}
// More pixels, scaled down again, because software rendering makes the page lower its own resolution. Reduced motion:
// without the moving scenery only the needed pictures are drawn.
const sharp=layout=>({...LAYOUTS[layout],deviceScaleFactor:1.6,reducedMotion:"reduce"});
/** Everything has arrived, and nobody speaks: a subtitle would lie over the picture. */
const calm=async page=>{await page.waitForTimeout(3500);await page.waitForFunction(()=>document.querySelector("#netStatus").hidden&&document.querySelector("#subtitle").hidden,null,{timeout:120000});await page.waitForTimeout(1500);};
const shoot=async(page,name)=>{await calm(page);await page.screenshot({path:OUT+name+".jpg",type:"jpeg",quality:82,scale:"css"});console.log(name);};
async function power(page){
  for(const [tab,id] of [["elec","BatteryBtn1"],["elec","BatteryBtn2"],["elec","ExtPwrBtn"]])await press(page,tab,id);
  await system(page,"irs");for(const n of [1,2,3])await page.locator(controlIn(`IR${n}ModeKnb`,1)).click();
  await skip(page,335); // the alignment, or every display would show its flags
}
async function startEngines(page){
  await press(page,"apu","APUMasterBtn");await press(page,"apu","APUStartBtn");await skip(page,67);await press(page,"apu","APUBleedBtn");
  await call(page,"clearance");await skip(page,30);
  await page.evaluate(()=>document.querySelector('[data-control="BeaconLtSwtch"]').click());
  await press(page,"eng","eng_mode",2);await press(page,"eng","Rcutoff");await skip(page,80);
  await press(page,"eng","Lcutoff");await skip(page,80);await press(page,"eng","eng_mode",1);
}
/** The picture that other sites show for a link to the page; index.html names it. */
async function share(){
  const page=await enter({viewport:{width:1200,height:630},deviceScaleFactor:1.6,reducedMotion:"reduce"},{tier:"high"});await expectReady(page);
  await power(page);await sheet(page,"scene");await page.locator('[data-time="18.6"]').click();
  await go(page,"captain");await close(page);
  await page.addStyleTag({content:".deck>:not(canvas){visibility:hidden}"});
  await calm(page);await page.screenshot({path:fileURLToPath(new URL("../public/share/preview.jpg",import.meta.url)),type:"jpeg",quality:78,scale:"css"});await page.close();
}
const sets={
  share,
  async desktop(){
    const page=await enter(sharp("desktop"),{tier:"high"});await expectReady(page);
    await shoot(page,"captain-cold");await power(page);
    for(const id of ["stairs","loadForward","fuelling","catering"])await call(page,id);
    await skip(page,30);await go(page,"outTerminal");await close(page);await shoot(page,"outside-services");
    await go(page,"outFrontLeft");await close(page);await shoot(page,"outside-front-left");
    await startEngines(page);await press(page,"hyd","FlapsLever",4);await skip(page,60);
    await go(page,"outWing");await close(page);await shoot(page,"outside-flaps-full");
    await go(page,"outEngine");await close(page);await shoot(page,"outside-engine");
    await go(page,"main");await close(page);await shoot(page,"main-engines-running");await page.close();
  },
  async night(){
    const page=await enter(sharp("desktop"),{tier:"high"});await expectReady(page);await power(page);
    await sheet(page,"scene");await page.locator('[data-time="21"]').click();
    await press(page,"exterior","NavLogoLtSwtch",1);await press(page,"exterior","WingLtSwtch");await press(page,"exterior","StrobeLtSwtch",2);
    await go(page,"outFrontLeft");await close(page);await shoot(page,"outside-night");await page.close();
  },
  async tablet(){
    const page=await enter(sharp("desktop"),{tier:"high"});await expectReady(page);await power(page);await skip(page,95);
    await go(page,"tablet");await close(page);await page.waitForTimeout(800);
    await page.mouse.click(600,420);await shoot(page,"tablet-checklist");await page.close();
  },
  async phone(){
    const page=await enter(sharp("phone"),{coach:true,tier:"medium"});await expectReady(page);
    await go(page,"outFrontLeft");await sheet(page,"ground");await shoot(page,"phone-ground");
    await page.setViewportSize({width:851,height:393});await go(page,"outFrontLeft");await close(page);await shoot(page,"phone-landscape");await page.close();
  }
};
try{for(const name of process.argv.length>2?process.argv.slice(2):Object.keys(sets))await sets[name]();}
finally{await browser.close();}
