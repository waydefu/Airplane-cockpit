// Film tool, not part of the site: the real page, its frame loop driven by a film clock.
import fs from "node:fs";
process.env.SMOKE_URL="http://127.0.0.1:8126/";process.env.SMOKE_CHANNEL="";
const kit=await import("../step7/tests/browser-kit.mjs");
export const {press,sheet,system,controlIn,skip}=kit;
export const tap=async(page,tab,id,position)=>{await system(page,tab);await page.locator(controlIn(id,position)).click();};
const swap=(text,from,to)=>{if(!text.includes(from))throw new Error("not found: "+from);return text.replace(from,to);};
export async function deck({width=1920,height=804,time=18.4,clock=false}){
  const page=await kit.enter({viewport:{width,height},deviceScaleFactor:1,reducedMotion:"reduce"},{tier:"high",routes:async page=>{
    await page.addInitScript(CLOCK=>{const real=requestAnimationFrame.bind(window);let held=false,queue=new Map(),n=1e9;window.requestAnimationFrame=f=>held?(queue.set(++n,f),n):real(t=>f(CLOCK?performance.now():t));const drop=cancelAnimationFrame.bind(window);window.cancelAnimationFrame=i=>queue.delete(i)||drop(i);
      const pn=performance.now.bind(performance);let off=0,at=0;if(CLOCK)performance.now=()=>held?at:pn()+off;window.step=ms=>{at+=ms;};
      window.hold=()=>{at=performance.now();held=true;};window.free=()=>{off=at-pn();held=false;for(const f of queue.values())real(t=>f(CLOCK?performance.now():t));queue.clear();};window.turn=now=>{const q=[...queue.values()];queue.clear();for(const f of q)f(now);};},clock);
    await page.route("**/src/viewer.mjs",async route=>{const r=await route.fetch();let t=await r.text();t=swap(t,"  function dispose(){","  globalThis.filmDeck={cameras,camera,canvas,again(){dirty=true;}};\n  function dispose(){");t=swap(t,"governor.sample(gap)","null");await route.fulfill({response:r,body:t});});
  }});
  await kit.expectReady(page);
  await sheet(page,"scene");await page.locator(`[data-time="${time}"]`).click().catch(()=>console.log("no such time"));
  return page;
}
export async function still(page){await page.evaluate(async()=>{hold();await new Promise(q=>setTimeout(q,300));window.now=performance.now()+100;window.cam=filmDeck.cameras.borrow();});}
export const frame=async(page,{p,t,fov,dt=1/24},file)=>fs.writeFileSync(file,Buffer.from(await page.evaluate(async({p,t,fov,dt})=>{
  cam.pose.set([...p,...t,fov,0,0].slice(0,cam.pose.length));cam.apply();filmDeck.again();now+=dt*1000;turn(now);
  const blob=await new Promise(q=>filmDeck.canvas.toBlob(q,"image/jpeg",.96));return new Promise(q=>{const f=new FileReader();f.onload=()=>q(f.result.split(",")[1]);f.readAsDataURL(blob);});
},{p,t,fov,dt}),"base64"));
export const stop=()=>kit.browser.close();
