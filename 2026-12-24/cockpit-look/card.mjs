// node card.mjs old|new layout [w h] : the card of a part while the bar of the departure is open
const [,,which,layout,w,h]=process.argv;
process.env.SMOKE_URL=which==="old"?"http://127.0.0.1:8124/":"http://127.0.0.1:8123/";process.env.SMOKE_CHANNEL="";
const {browser,open,expectReady,sheet,press,arrived,LAYOUTS,errors,url,settled,outsidePoint,text}=await import("REPO/tests/browser-kit.mjs");
const viewport=w?{width:+w,height:+h}:LAYOUTS[layout].viewport,tag=which+"-"+layout+(w?"-"+w+"x"+h:"");
const page=await open({...LAYOUTS[layout],viewport,deviceScaleFactor:2});
await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:12,toolsRest:false})));
await page.goto(url+(process.env.Q??"?depart&alone&at=stand"),{waitUntil:"domcontentloaded"});await page.locator("#enterButton").click();await expectReady(page);
await page.evaluate(()=>{const p=document.querySelector("#departPanel");if(p){p.querySelector("button").click();p.style.display="none";}});
const spots={outEngine:[[10.2,-2.3,7],[10,-1.7,6.85],[10.5,-2.8,6.8]],outFrontLeft:[[10.2,-2.3,7],[10.5,-2,6.9]]};
for(const id of (process.env.V||"outEngine").split(",")){
  await sheet(page,"views");await press(page,'[data-place="outside"]').catch(()=>{});await press(page,`[data-view="${id}"]`);await page.waitForFunction(()=>document.querySelector("#placeButton").textContent.includes("回座艙"),null,{timeout:60000});await arrived(page);await settled(page);await page.waitForTimeout(1200);
  let hit=null;for(const p of spots[id]||spots.outEngine){const [x,y]=await outsidePoint(page,id,p);LAYOUTS[layout].hasTouch?await page.touchscreen.tap(x,y):await page.mouse.click(x,y);await page.waitForTimeout(500);if(await page.locator("#partCard").isVisible()&&await page.locator("#partAction").isVisible()){hit=[x,y];break;}}
  const box=await page.evaluate(()=>Object.fromEntries(["partCard","partAction","timeBox","departBar","coach"].map(i=>{const e=document.getElementById(i),r=e?.getBoundingClientRect();return [i,r&&r.height?[r.left,r.top,r.right,r.bottom].map(Math.round):null];})));
  console.log(tag,id,"tapped",hit?.map(Math.round),await text(page,"partName"),JSON.stringify(box));await page.screenshot({path:`${process.env.OUT||"SCRATCH/shots"}/card-${tag}-${id}.png`});
}
console.log("errors",errors);await browser.close();
