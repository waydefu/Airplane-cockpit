process.env.SMOKE_URL="http://127.0.0.1:8123/";process.env.SMOKE_CHANNEL="";
const {browser,enter,expectReady,LAYOUTS,arrived}=await import("REPO/tests/browser-kit.mjs");
const page=await enter(LAYOUTS.phone,{coach:true});await expectReady(page);
await page.evaluate(()=>{globalThis.starts=[];document.addEventListener("animationstart",e=>{if(e.animationName==="approach")starts.push(e.pseudoElement+" "+document.querySelector("#coachLabel").textContent);},true);});
await page.locator("#coachGo").click();await arrived(page);await page.waitForTimeout(1500);console.log(await page.evaluate(()=>starts.splice(0)));
const at=await page.evaluate(()=>{const r=document.querySelector(".guide-mark").getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];});
await page.touchscreen.tap(...at);await page.waitForTimeout(6500);
console.log(await page.locator("#coachText").textContent(),await page.locator(".guide-mark").isVisible(),await page.evaluate(()=>starts));await browser.close();
