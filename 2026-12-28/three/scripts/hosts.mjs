import {cdn,settings,kit,phaseIs,msg,phase} from "./common.mjs";
const cases=process.argv.slice(2);
for(const c of cases){
  const [a,b="ok",mode]=c.split(",");
  const page=await kit.open(kit.LAYOUTS.phone);await settings(page);const errs=[];page.on("pageerror",e=>errs.push(e.message));
  let heal=false;const log=await cdn(page,(i)=>heal?"ok":[a,b][i]);
  await page.goto("http://127.0.0.1:8395/",{waitUntil:"domcontentloaded"});
  const t=Date.now();await page.locator("#enterButton").click();
  try{await phaseIs(page,["ready","error"],170000);}catch{}
  const secs=((Date.now()-t)/1000).toFixed(1);
  console.log("==",c,"->",await phase(page),secs+"s",await msg(page));
  console.log(log.slice(0,16).map(l=>l.join(" ")).join(" | "),"total",log.length,errs.slice(0,3));
  if(mode==="retry"){heal=true;await page.evaluate(()=>window.same=1);const t2=Date.now();await page.locator("#retryButton").click();
    await page.waitForTimeout(1500);try{await phaseIs(page,["ready","error"],120000);}catch{}
    await page.waitForTimeout(1000);
    console.log("  retry ->",await phase(page),((Date.now()-t2)/1000).toFixed(1)+"s",await msg(page),"samePage",await page.evaluate(()=>!!window.same));}
  await page.close();
}
process.exit(0);
