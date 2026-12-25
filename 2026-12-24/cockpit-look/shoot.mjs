// node shoot.mjs old|new phone|landscape|desktop scenes...
const [,,which,layout,...scenes]=process.argv;
process.env.SMOKE_URL=which==="old"?"http://127.0.0.1:8124/":"http://127.0.0.1:8123/";process.env.SMOKE_CHANNEL="";
const R=process.env.R||(which==="old"?"SCRATCH/base":"REPO");
const {browser,open,expectReady,sheet,press,view,arrived,LAYOUTS,errors,url,skip,settled}=await import(R+"/tests/browser-kit.mjs");
const O=`SCRATCH/shots/${which}-${layout}-`;
const shot=async(page,n)=>{await page.waitForTimeout(900);await page.screenshot({path:O+n+".png"});console.log(n);};
const light=async(page,time)=>{await sheet(page,"settings");await page.evaluate(t=>{const r=document.querySelector("#timeRange");r.value=t;r.dispatchEvent(new Event("input",{bubbles:true}));r.dispatchEvent(new Event("change",{bubbles:true}));},String(time));await page.locator("#sheetClose").click();await page.waitForTimeout(3000);};
async function start(query,chosen){
  const page=await open({...LAYOUTS[layout],deviceScaleFactor:2});
  await page.addInitScript(c=>localStorage.setItem("a320-settings-v1",JSON.stringify(c)),{tier:"high",coach:false,marksSeen:true,time:12,toolsRest:false,...chosen});
  await page.addInitScript(()=>{let ahead=0;const real=performance.now.bind(performance);performance.now=()=>real()+ahead;globalThis.skipSeconds=s=>{ahead+=s*1000;};});
  await page.goto(url+query,{waitUntil:"domcontentloaded"});return page;
}
async function alive(chosen){const page=await start("?depart&alone&at=stand",chosen);await page.locator("#enterButton").click();await expectReady(page);
  await page.evaluate(()=>{const p=document.querySelector("#departPanel");p.querySelector("button").click();p.style.display="none";});await settled(page);return page;}
for(const scene of scenes){
  if(scene==="displays"||scene==="night"){
    const page=await alive({time:scene==="night"?21:12});
    for(const v of (process.env.VIEWS||"captain,pfd,ecam,glareshield,overhead,pedestal,mcdu").split(",")){if(!await page.locator(`[data-view="${v}"]`).count()){console.log("no view",v);continue;}await view(page,v);await shot(page,scene+"-"+v);}
    await page.close();
  }
  if(scene==="tablet"||scene==="tabletnight"){
    const page=await alive({time:scene==="tablet"?12:21});const kit=await import(R+"/tests/browser-kit.mjs"),{TABLET,TABLETS}=await import(R+"/src/tablet-logic.mjs"),{PAGES}=await import(R+"/src/tablet-logic.mjs");
    const id=(process.env.TAB==="1"?"tabletRight":"tablet"),[a,b,,d]=TABLETS[process.env.TAB==="1"?1:0].corners,on=(u,v)=>a.map((x,i)=>x+(b[i]-x)*u+(d[i]-x)*v);
    await view(page,id);const tap=async(x,y)=>{const p=await kit.deckPoint(page,id,on(x/TABLET[0],y/TABLET[1]));if(layout==="desktop")await page.mouse.click(p.x,p.y);else await page.touchscreen.tap(p.x,p.y);await page.waitForTimeout(700);};
    await shot(page,scene+"-asleep");await tap(512,384);
    for(const p of PAGES){await tap(...kit.tabOf(p.id));await shot(page,scene+"-"+p.id);}
    await page.close();
  }
  if(scene==="guide"||scene==="guidenight"){
    const page=await start("",{coach:true,time:scene==="guide"?12:21});await shot(page,scene+"-gate");
    await page.locator("#enterButton").click();await expectReady(page);await settled(page);
    await page.locator("#coachGo").click();await arrived(page);await shot(page,scene+"-ring");
    await sheet(page,"systems");await shot(page,scene+"-panel");await page.locator("#sheetClose").click();
    await sheet(page,"ground");await shot(page,scene+"-ground");await page.locator("#sheetClose").click();
    await page.evaluate(()=>{const t=document.querySelector("#timeBox");t.hidden=false;t.classList.add("is-ready","is-alone");document.querySelector("#waitName").textContent="APU 好了";document.querySelector("#waitTime").textContent="跳到下一個";document.querySelector("#coach").hidden=true;});await shot(page,scene+"-chip");
    await page.close();
  }
}
console.log("errors",errors);await browser.close();
