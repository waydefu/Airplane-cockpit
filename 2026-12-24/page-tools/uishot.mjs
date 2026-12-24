// node uishot.mjs OUTPREFIX WIDTH HEIGHT: what a phone shows at some steps of the guide, tools in use and put away
process.env.SMOKE_URL||="http://127.0.0.1:8127/";process.env.SMOKE_CHANNEL="";
const {enter,expectReady,skip,browser,errors}=await import("./ui/tests/browser-kit.mjs");
const [,,out,w,h]=process.argv,page=await enter({viewport:{width:+w,height:+h},isMobile:true,hasTouch:true},{coach:true,rest:true});await expectReady(page);
const shot=n=>page.screenshot({path:`${out}-${n}.png`});
const words=()=>page.locator("#coachText").textContent();
const go=async()=>{await page.locator("#coachGo").tap();await page.waitForTimeout(900);};
await page.waitForTimeout(1500);await shot("0ready");
let last="";
for(let n=0;n<70;n++){
  const t=await words();if(t===last){await page.waitForTimeout(400);if(n>66)break;}
  if(/20|完成引導/.test("")||await page.locator("#coachGo").textContent()==="看機翼")break;
  if(!await page.locator("#coachGo").isVisible()){await skip(page,40);last=t;continue;}
  if(await page.evaluate(()=>document.querySelector("#coach").classList.contains("is-done"))){await page.waitForTimeout(500);continue;}
  await go();
  if(await page.locator("#sidePanel").isVisible()){await page.locator("#serviceList .is-next").tap().catch(()=>{});await page.waitForTimeout(400);await page.locator("#sheetClose").tap().catch(()=>{});last=t;continue;}
  const name=String(n).padStart(2,"0");
  if(/六個燃油泵，還有 6|^接通 1 號電池|1 號慣性|MASTER 1|APU 主開關/.test(t)&&!last.startsWith(t.slice(0,4))){await shot(name+"-go");
    if(/燃油泵|MASTER/.test(t)){await page.waitForTimeout(5600);await shot(name+"-rest");}}
  // do it through the page itself: the ring is a place on the canvas
  const box=await page.locator(".guide-mark").boundingBox();if(!box){console.log("no ring",t);last=t;continue;}
  await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);await page.waitForTimeout(300);
  const bar=page.locator(".grip-keys button");if(await bar.count()&&await page.locator(".grip-bar").isVisible()){const g=await page.locator("#coachGoal").textContent();for(const b of await bar.all())if(g.includes((await b.textContent()).trim())&&await b.textContent()){await b.tap();break;}await page.waitForTimeout(200);await page.locator(".grip-close").tap().catch(()=>{});}
  last=t;await page.waitForTimeout(200);
}
console.log("ended at",await words(),errors);await browser.close();
