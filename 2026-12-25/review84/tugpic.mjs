// The place that touch.mjs reached with the pad alone (t=172 s), put into the page to see what is drawn there
import {browser,open,ready,bar,st,shot,tapKey} from "./ui.mjs";
try{
  const page=await open(844,390,"?depart&panel=0&run&at=400",{settings:{toolsRest:false}});await ready(page);await tapKey(page,"自己滑");
  await page.locator(".taxi-brake").tap();await page.evaluate(()=>{const m=globalThis.__get().motion;Object.assign(m,{u:1389.4,v:229.5,heading:74/57.3,noseWheel:0,groundSpeed:0,driver:"hand",furthest:403});});
  await page.waitForTimeout(12000);console.log(JSON.stringify(await st(page)),"|",await bar(page));await shot(page,"tug-1-inside");
  for(const v of ["outFrontLeft","outTerminal"]){await page.locator('.dock [data-sheet="views"]').click({timeout:5000}).catch(e=>console.log(e.message.slice(0,80)));await page.waitForTimeout(700);await page.evaluate(v=>document.querySelector(`[data-view="${v}"]`).click(),v);await page.waitForTimeout(9000);await shot(page,"tug-2-"+v);}
  console.log("errors",page.errs);
}catch(e){console.log("FAILED",e.message);}finally{await browser.close();}
