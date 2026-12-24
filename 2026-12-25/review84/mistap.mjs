// On its side: braking to a stop with the thumb, then tapping the left half of 交給自動
import {browser,open,ready,bar,st,shot,touch,tapKey,waitFor} from "./ui.mjs";
try{
  const page=await open(844,390,"?depart&panel=0&run&at=700");await ready(page);await tapKey(page,"自己滑");
  const t=await touch(page),r=async q=>{const b=await page.locator(q).boundingBox();return [b.x+b.width/2,b.y+b.height/2];};
  const pad=await r(".taxi-pad"),br=await r(".taxi-brake");
  await t.down(1,pad);await t.up(1);await page.waitForTimeout(600);
  const key=page.locator("#departBar button",{hasText:"交給自動"}),b=await key.boundingBox(),at=[b.x+b.width*.3,b.y+b.height/2];console.log("moving:",await bar(page),"key",JSON.stringify(b),"tap at",at.map(Math.round));await shot(page,"mistap-1-moving");
  await t.down(1,br);
  await page.waitForFunction(()=>[...document.querySelectorAll("#departBar button")].some(b=>!b.hidden&&b.textContent==="回到停機位"),null,{timeout:60000,polling:"raf"});
  const t0=Date.now();const s0=await st(page);
  const under=await page.evaluate(([x,y])=>document.elementFromPoint(x,y).textContent,at);
  await t.up(1);await page.touchscreen.tap(...at);console.log("ms after the buttons changed:",Date.now()-t0);await page.waitForTimeout(700);const s1=await st(page);
  console.log("before",s0.stage,"way",s0.way.toFixed(0),"| under the thumb now:",under,"| after the tap",s1.stage,"way",s1.way.toFixed(0),"|",await bar(page));await shot(page,"mistap-3-after");
}catch(e){console.log("FAILED",e.message);}finally{await browser.close();}
