// SPDX-License-Identifier: GPL-2.0-only
// A busy machine that holds back the pictures for 6 s: does a test take that for rest? old: 48 draws too many, new: 0.
// Run in the root of the repository; REPO: its path, SMOKE_URL: a local server.
const K=await import(process.env.REPO+"/tests/browser-kit.mjs");
const oldRest=async page=>{await page.emulateMedia({reducedMotion:"reduce"});await K.settled(page);await page.waitForTimeout(4000);let before=-1;for(let i=0;i<30;i++){const now=await page.evaluate(()=>drawCalls);if(now===before)break;before=now;await page.waitForTimeout(1000);}};
const page=await K.enter(K.LAYOUTS.desktop,{routes:async p=>{await K.countDraws(p);await p.addInitScript(()=>{const real=requestAnimationFrame.bind(globalThis);globalThis.heldUntil=0;globalThis.requestAnimationFrame=run=>real(function next(now){if(Date.now()<globalThis.heldUntil){real(next);return;}run(now);});});}});
await K.expectReady(page);await K.settled(page);await K.comesToRest(page);
for(const [name,rest] of [["old",oldRest],["new",K.comesToRest],["old",oldRest],["new",K.comesToRest]]){
  await K.sheet(page,"systems");await page.locator('[data-control="ExtPwrBtn"]').click();await page.locator("#sheetClose").click();
  await page.evaluate(()=>{heldUntil=Date.now()+6000;});await rest(page);const before=await page.evaluate(()=>drawCalls);await page.waitForTimeout(2000);
  console.log(name,"drawn while it should be still:",await page.evaluate(()=>drawCalls)-before);await page.waitForTimeout(3000);
}
await K.browser.close();
