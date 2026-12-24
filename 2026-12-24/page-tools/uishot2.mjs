process.env.SMOKE_URL||="http://127.0.0.1:8127/";process.env.SMOKE_CHANNEL="";
const {enter,expectReady,browser,errors}=await import("./ui/tests/browser-kit.mjs");
const [,,out,w,h]=process.argv,page=await enter({viewport:{width:+w,height:+h},isMobile:true,hasTouch:true},{coach:true,rest:true});await expectReady(page);
await page.waitForTimeout(3000);if(await page.locator("#toolsButton").isVisible())await page.locator("#toolsButton").tap();
await page.locator('.dock [data-sheet="radio"]').tap();await page.locator('[data-show-part="atc"]').tap();await page.locator("#atcList button").first().tap();await page.locator("#sheetClose").tap();await page.waitForTimeout(900);
await page.screenshot({path:`${out}-a.png`});await page.waitForTimeout(6500);await page.screenshot({path:`${out}-b.png`});
await page.locator("#coachGo").tap();await page.waitForTimeout(1200);await page.screenshot({path:`${out}-c.png`});
console.log(out,errors);await browser.close();
