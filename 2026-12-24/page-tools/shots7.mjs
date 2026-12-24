// node shots.mjs <old|new> <inside|outside> : same views, for a comparison
process.env.SMOKE_URL=process.argv[2]==="old"?"http://127.0.0.1:8125/":"http://127.0.0.1:8126/";process.env.SMOKE_CHANNEL="";
const T=process.env.A320_WORK+"/step4x/tests/browser-kit.mjs",O=process.env.A320_WORK+"/shots/sky-"+process.argv[2]+"-";
const {browser,enter,expectReady,sheet,press,view,arrived,LAYOUTS,errors}=await import(T);
const part=process.argv[3],page=await enter(LAYOUTS[part==="phone"?"phone":"desktop"],{tier:"high"});await expectReady(page);
await page.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:120000});
const shut=async()=>{if(await page.locator("#sheetClose").isVisible())await page.locator("#sheetClose").click();};
const light=async(time,weather)=>{await sheet(page,"settings");await page.evaluate(([t,w])=>{const r=document.querySelector("#timeRange");r.value=t;r.dispatchEvent(new Event("input",{bubbles:true}));r.dispatchEvent(new Event("change",{bubbles:true}));document.querySelector(`[data-weather="${w}"]`).click();},[String(time),weather]);await shut();await page.waitForTimeout(3500);};
const shot=async n=>{await page.waitForTimeout(1200);await page.screenshot({path:O+n+".png"});console.log(n);};
const turn=async dx=>{const s=await page.viewportSize(),y=s.height*.35,x=dx>0?200:s.width-200;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx/2,y,{steps:4});await page.mouse.move(x+dx,y,{steps:4});await page.mouse.up();await page.waitForTimeout(1500);};
const list=part==="day"?[[10,"clear"],[10,"few"],[10,"scattered"],[10,"broken"]]:part==="dull"?[[13,"cloudy"],[13,"rain"],[13,"fog"],[21,"broken"]]:[[18,"broken"],[18.6,"broken"],[19,"clear"],[18.6,"few"]];
for(const [t,w] of list){await light(t,w);await view(page,"captain");await page.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:90000}).catch(()=>console.log("busy"));await page.waitForTimeout(3000);await shot(w+t);
 await sheet(page,"views");await press(page,'[data-place="outside"]');await press(page,'[data-view="outFrontLeft"]');await page.waitForFunction(()=>document.querySelector("#placeButton").textContent==="回座艙",null,{timeout:90000});await shut();await page.waitForTimeout(2500);await shot(w+t+"-out");}
console.log("errors",errors);await browser.close();
