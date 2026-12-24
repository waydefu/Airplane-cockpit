import fs from "node:fs";
const S="WORK/full";fs.mkdirSync(S,{recursive:true});
const {LAYOUTS,browser,open,url,expectReady,sheet,text,errors}=await import("./browser-kit.mjs");
const page=await open(LAYOUTS.phone);page.setDefaultTimeout(8000);
await page.addInitScript(()=>{if(!localStorage.getItem("a320-settings-v1"))localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:true,marksSeen:true,time:10}));});
await page.goto(url);await page.locator("#enterButton").click();await expectReady(page);await page.waitForTimeout(6000);
const t0=Date.now(),clock=()=>((Date.now()-t0)/1000).toFixed(0),bar=page.locator("#departBar");await sheet(page,"systems");
let n=0,last=0,k=0;const views=["captain","outFrontLeft","captain","outTail","outTerminal"];let seen="";
const shot=async tag=>page.screenshot({path:`${S}/${String(n++).padStart(3,"0")}-${tag}.png`});
const faster=async()=>{const w=page.locator("#timeWait",{hasText:"等到完成"});if(await w.isVisible())await w.click({timeout:900}).catch(()=>{});};
const once=async()=>{
  if(await bar.isVisible()){
    const now=(await bar.innerText()).replace(/\s+/g," "),title=now.slice(0,14);
    if(await page.locator("#sheetClose").isVisible()&&!/帶我去/.test(now))await page.locator("#sheetClose").click();
    if(title!==seen){seen=title;console.log(clock(),now.slice(0,90),"|",await text(page,"enginesReadout"));}
    if(Date.now()-last>7000){last=Date.now();await shot(clock()+"s");if(!/帶我去/.test(now)){k++;const v=views[k%5];await page.evaluate(v=>document.querySelector(`[data-view="${v}"]`).click(),v);}}
    if(/示範結束/.test(now)){await shot("end");return true;}
    if(/帶我去/.test(now)){await bar.getByRole("button",{name:"帶我去"}).click();await page.waitForTimeout(500);const nx=page.locator(".is-next");if(await nx.count()){console.log(clock(),"  led to",await nx.getAttribute("data-control"));await nx.click();}await page.waitForTimeout(300);return;}
    if(/開始後推/.test(now)){await page.waitForTimeout(450);await bar.getByRole("button",{name:"開始後推"}).click();return;}
    return faster();
  }
  if(await page.locator("#coachFold").isVisible()&&/^逐步引導完成/.test(await text(page,"coachText"))){console.log(clock(),"guide done");await page.locator("#coachFold").click();return;}
  if(!await page.locator("#coachGo").isVisible())return faster();
  await page.locator("#coachGo").click();const nx=page.locator(".is-next");if(await nx.count())await nx.click();
};
for(let end=Date.now()+1100000;Date.now()<end;await page.waitForTimeout(200)){try{if(await once())break;}catch(e){console.log(clock(),"again:",e.message.slice(0,120));}}
console.log(clock(),"errors",JSON.stringify(errors));await browser.close();
