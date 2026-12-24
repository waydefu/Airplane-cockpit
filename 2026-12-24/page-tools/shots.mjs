// node shots.mjs <old|new> <inside|outside> : same views, for a comparison
process.env.SMOKE_URL=process.argv[2]==="old"?"http://127.0.0.1:8124/":"http://127.0.0.1:8123/";process.env.SMOKE_CHANNEL="";
const T=process.env.A320_WORK+"/step4/tests/browser-kit.mjs",O=process.env.A320_WORK+"/shots/"+process.argv[2]+"-";
const {browser,enter,expectReady,sheet,press,view,arrived,LAYOUTS,errors}=await import(T);
const part=process.argv[3],page=await enter(LAYOUTS[part==="phone"?"phone":"desktop"],{tier:"high"});await expectReady(page);
await page.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:120000});
const shut=async()=>{if(await page.locator("#sheetClose").isVisible())await page.locator("#sheetClose").click();};
const light=async(time,weather)=>{await sheet(page,"settings");await page.evaluate(([t,w])=>{const r=document.querySelector("#timeRange");r.value=t;r.dispatchEvent(new Event("input",{bubbles:true}));r.dispatchEvent(new Event("change",{bubbles:true}));document.querySelector(`[data-weather="${w}"]`).click();},[String(time),weather]);await shut();await page.waitForTimeout(3500);};
const shot=async n=>{await page.waitForTimeout(1200);await page.screenshot({path:O+n+".png"});console.log(n);};
const turn=async dx=>{const s=await page.viewportSize(),y=s.height*.35,x=dx>0?200:s.width-200;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx/2,y,{steps:4});await page.mouse.move(x+dx,y,{steps:4});await page.mouse.up();await page.waitForTimeout(1500);};
if(part==="inside"){
  for(const [n,t,w] of [["day",12,"clear"],["night",20,"clear"],["rain",15,"rain"],["fog",9,"fog"]]){
    await light(t,w);await view(page,"captain");await shot(n+"-ahead");
    if(n==="day"||n==="night"){await turn(700);await shot(n+"-left");await view(page,"firstOfficer");await turn(-700);await shot(n+"-right");}
  }
}else{
  await light(part==="outnight"?20:part==="phone"?12:15,"clear");await sheet(page,"views");await press(page,'[data-place="outside"]');
  const ids=await page.evaluate(()=>[...document.querySelectorAll("[data-view^=out]")].map(b=>b.dataset.view));
  for(const id of ids){await sheet(page,"views");await press(page,`[data-view="${id}"]`);await arrived(page);await page.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:90000}).catch(()=>console.log("busy"));await shot(part+"-"+id);}
}
console.log("errors",errors);await browser.close();
