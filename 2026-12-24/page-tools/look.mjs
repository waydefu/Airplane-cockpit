// node look.mjs PREFIX TIME WEATHER ... : captain's window, turned left, and from outside
process.env.SMOKE_URL="http://127.0.0.1:8126/";process.env.SMOKE_CHANNEL="";
const T=process.env.A320_WORK+"/step7/tests/browser-kit.mjs",O=process.env.A320_WORK+"/shots/"+process.argv[2]+"-";
const {enter,expectReady,sheet,press,view,browser,LAYOUTS,errors}=await import(T);
const page=await enter(LAYOUTS.desktop,{tier:"high"});await expectReady(page);
const calm=()=>page.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:120000}).catch(()=>console.log("busy"));
const shut=async()=>{if(await page.locator("#sheetClose").isVisible())await page.locator("#sheetClose").click();};
const light=async(time,weather)=>{await sheet(page,"settings");await page.evaluate(([t,w])=>{for(const [q,v] of [["#timeRange",t]]){const r=document.querySelector(q);r.value=v;r.dispatchEvent(new Event("input",{bubbles:true}));r.dispatchEvent(new Event("change",{bubbles:true}));}document.querySelector(`[data-weather="${w}"]`).click();},[String(time),weather]);await shut();};
const args=process.argv.slice(3),list=[];for(let i=0;i<args.length;i+=2)list.push([+args[i],args[i+1]]);
await calm();
const cut=async(label)=>{if(await page.locator("#placeButton").textContent()!==label){await page.locator("#placeButton").click();await page.waitForFunction(l=>document.querySelector("#placeButton").textContent===l,label,{timeout:120000});}};
for(const [i,place] of ["inside","outside"].entries()){
  await cut(place==="outside"?"回座艙":"看機外");
  if(place==="outside"){await sheet(page,"views");await press(page,'[data-view="outFrontLeft"]');await shut();}else await view(page,"captain");
  for(const [t,w] of list){await light(t,w);await page.waitForTimeout(1500);await calm();await page.waitForTimeout(6500);await page.screenshot({path:O+place+"-"+w+t+".png"});console.log(place,t,w);}
}
console.log("errors",errors);await browser.close();
