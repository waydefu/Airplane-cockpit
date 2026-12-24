import {browser,open,ready,st,touch,tapKey,waitFor} from "./ui.mjs";
try{
  const page=await open(390,844,"?depart&panel=0&run&at=askTaxi:1");await ready(page);await tapKey(page,"自己滑");await waitFor(page,s=>s.stage==="taxi",60000);
  await page.evaluate(()=>{globalThis.log=[];for(const t of ["pointerdown","pointerup","pointercancel","lostpointercapture"])addEventListener(t,e=>log.push(t+" id"+e.pointerId+" "+(e.target.className||e.target.id)+" "+Math.round(e.clientX)+","+Math.round(e.clientY)),true);});
  const b=async q=>{const r=await page.locator(q).boundingBox();return [r.x+r.width/2,r.y+r.height/2];},pad=await b(".taxi-pad"),br=await b(".taxi-brake");
  const cdp=await page.context().newCDPSession(page),send=(type,...p)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:p.map(([id,x,y])=>({id,x,y}))}).catch(e=>console.log(type,"ERR",e.message));
  const show=async n=>{await page.waitForTimeout(250);console.log(n,(await st(page)).hand,await page.evaluate(()=>log.splice(0)));};
  await send("touchStart",[1,...pad]);await send("touchMove",[1,pad[0]+40,pad[1]]);await show("pad right");
  await send("touchStart",[1,pad[0]+40,pad[1]],[2,...br]);await show("+brake");
  await send("touchEnd",[2,...br]);await show("end listing the brake finger");
  await send("touchEnd");await show("end");
}finally{await browser.close();}
