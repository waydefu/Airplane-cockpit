// The card of the engine with the bar of the departure, at several sizes: node parts.mjs TREE NAME
import fs from "node:fs";
const [,,tree,name]=process.argv;
const kit=await import(tree+"/tests/browser-kit.mjs"),{AIRCRAFT_PARTS}=await import(tree+"/src/aircraft-parts.mjs"),{DOORS}=await import(tree+"/src/doors-logic.mjs");
const texts=[...new Map(AIRCRAFT_PARTS.filter(p=>p.text).map(p=>[p.name+p.text,{name:p.name,text:p.text,door:!!p.door}])).values()];
const SIZES={barred:[360,640],phone:[393,851]};
const out={};
const page=await kit.open({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
await page.addInitScript(()=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,marksSeen:true,time:12,toolsRest:false})));
await page.goto(kit.url+"?depart&alone&at=stand",{waitUntil:"domcontentloaded"});await page.locator("#enterButton").click();await kit.expectReady(page);
await page.evaluate(()=>{const p=document.querySelector("#departPanel");p.querySelector("button").click();p.style.display="none";});
await kit.sheet(page,"views");await page.locator('[data-place="outside"]').click();await page.locator('[data-view="outEngine"]').click();
await page.locator("#departBar").waitFor({state:"visible"});await page.waitForTimeout(1500);
for(const [label,[width,height]] of Object.entries(SIZES)){
  await page.setViewportSize({width,height});await page.waitForTimeout(700);
  const point=await kit.outsidePoint(page,"outEngine",[10.2,-2.3,7]);
  for(const [dx,dy] of [[0,0],[-6,0],[6,0],[0,-8],[0,8]]){await page.mouse.click(point[0]+dx,point[1]+dy);await page.waitForTimeout(400);if(await page.locator("#partCard").isVisible())break;}
  const shown=await page.locator("#partCard").isVisible();
  await page.screenshot({path:`${name}-card-${label}.png`});
  out[label]=await page.evaluate(({texts})=>{
    const q=id=>document.getElementById(id),r=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.width,b.height].map(Math.round);};
    const lines=e=>{const g=document.createRange();g.selectNodeContents(e);return new Set([...g.getClientRects()].map(c=>Math.round(c.top))).size;};
    const bar=q("departBar"),card=q("partCard"),now={card:r(card),bar:r(bar),title:q("partName").textContent,lines:lines(q("partText")),barLines:[...bar.querySelectorAll("strong,p")].map(e=>[e.textContent,lines(e)])};
    const was=[q("partName").textContent,q("partText").textContent,q("partAction").hidden];
    now.all=texts.map(t=>{q("partName").textContent=t.name;q("partText").textContent=t.text+(t.door?"目前關著。":"");q("partAction").hidden=!t.door;const b=card.getBoundingClientRect();return [t.name,lines(q("partText")),Math.round(b.height),Math.round(b.top),q("partText").scrollHeight>q("partText").clientHeight+1];}).sort((a,b)=>b[2]-a[2]).slice(0,6);
    [q("partName").textContent,q("partText").textContent,q("partAction").hidden]=was;return now;
  },{texts});out[label].shown=shown;
}
fs.writeFileSync(name+"-parts.json",JSON.stringify(out,null,1));
for(const [k,v] of Object.entries(out))console.log(k,v.shown,JSON.stringify([v.card,v.bar,v.title,v.lines,v.barLines]),"\n   ",JSON.stringify(v.all.slice(0,4)));
await kit.browser.close();
