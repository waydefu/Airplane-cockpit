import {createRequire} from "node:module";const require=createRequire(import.meta.url);const {chromium}=require("playwright");
export const URL0="http://127.0.0.1:8184/";
export const browser=await chromium.launch({headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]});
export async function open(w,h,query,{settings={},save=null,look=true}={}){
  const page=await browser.newPage({viewport:{width:w,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:1});page.errs=[];
  page.on("pageerror",e=>page.errs.push("pageerror "+e.message));page.on("console",m=>{if(m.type()==="error")page.errs.push("console "+m.text().slice(0,200));});
  // only in this test browser: lets the script read the state
  if(look)await page.route("**/src/departure.mjs*",async r=>{const res=await r.fetch(),t=await res.text();await r.fulfill({response:res,body:t.replace("const clock = time.carry({","globalThis.__get=getState; const clock = time.carry({")});});
  await page.addInitScript(([s,v])=>{if(!localStorage.getItem("a320-settings-v1"))localStorage.setItem("a320-settings-v1",JSON.stringify(s));if(v&&!sessionStorage.getItem("put")){localStorage.setItem("a320-save",v);sessionStorage.setItem("put","1");}},[{tier:"low",coach:false,marksSeen:true,time:10,...settings},save]);
  await page.goto(URL0+query,{waitUntil:"domcontentloaded",timeout:30000});return page;
}
export async function ready(page){await page.locator("#enterButton").click();await page.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});}
export const bar=page=>page.locator("#departBar").innerText().then(t=>t.replace(/\n+/g," / "));
export const st=page=>page.evaluate(()=>{const s=globalThis.__get?.();if(!s)return null;const m=s.motion;return {stage:s.departure.stage,byHand:s.departure.byHand,u:m.u,v:m.v,heading:m.heading,noseWheel:m.noseWheel,groundSpeed:m.groundSpeed,way:m.way,goal:m.goal,driver:m.driver,trouble:m.trouble,hand:{...m.hand},furthest:m.furthest,brakes:m.brakes};});
export const shot=(page,name)=>page.screenshot({path:new URL("./shots/"+name+".png",import.meta.url).pathname});
export async function touch(page){const cdp=await page.context().newCDPSession(page);const pts=new Map();const send=type=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:[...pts].map(([id,[x,y]])=>({x,y,id}))});
  return {down:async(id,at)=>{pts.set(id,at);await send("touchStart");},move:async(id,at)=>{pts.set(id,at);await send("touchMove");},up:async id=>{const p=pts.get(id);pts.delete(id);await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[{x:p[0],y:p[1],id}]});}};}
export const tapKey=async(page,name)=>{await page.waitForTimeout(450);await page.locator("#departBar").getByRole("button",{name,exact:true}).tap();};
export const waitFor=async(page,test,ms,arg)=>{const end=Date.now()+ms;for(;;){const s=await st(page);if(s&&test(s))return s;if(Date.now()>end)throw Error("wait: "+JSON.stringify(s)+" "+await bar(page));await page.waitForTimeout(150);}};
/** what lies over each control */
export const covered=page=>page.evaluate(()=>{const out=[];const list=[["pad",".taxi-pad"],["brake",".taxi-brake"],["map",".taxi-map"],...[...document.querySelectorAll("#departBar .depart-keys button")].filter(b=>!b.hidden).map(b=>["key "+b.textContent,b])];
  for(const [name,q] of list){const el=typeof q==="string"?document.querySelector(q):q;if(!el){out.push([name,"none"]);continue;}const r=el.getBoundingClientRect();if(!r.width){out.push([name,"hidden"]);continue;}let bad={},n=0;for(let i=1;i<8;i++)for(let j=1;j<8;j++){const x=r.left+r.width*i/8,y=r.top+r.height*j/8,h=document.elementFromPoint(x,y);n++;if(!(h&&(h===el||el.contains(h))))bad[(h?.id||h?.className||h?.tagName||"off")+""]=(bad[(h?.id||h?.className||h?.tagName||"off")+""]||0)+1;}
    out.push([name,[r.left,r.top,r.width,r.height].map(Math.round).join(","),Object.keys(bad).length?bad:"free","font "+getComputedStyle(el).fontSize]);}
  return out;});
