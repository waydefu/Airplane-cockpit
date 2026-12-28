import fs from "node:fs";
export const R="WORK/round1/cockpit/mix";
export const HOSTS=["cdn.jsdelivr.net","unpkg.com"];
export const kit=await import(R+"/new/tests/browser-kit.mjs");
const allow={"access-control-allow-origin":"*"};
export async function cdn(page,behave,log=[]){
  const t0=Date.now();
  await page.route(u=>HOSTS.includes(u.host),async route=>{
    const {host,pathname}=new URL(route.request().url()),rel=pathname.replace(/^(\/npm)?\/three@0\.186\.1\//,""),name=rel.split("/").pop();
    const how=behave(HOSTS.indexOf(host),name);log.push([((Date.now()-t0)/1000).toFixed(1),HOSTS.indexOf(host)+1,name,how,route.request().resourceType()]);
    const file=R+"/ex/package/"+rel;const type=name.endsWith(".wasm")?"application/wasm":"text/javascript";
    const data=fs.existsSync(file)?fs.readFileSync(file):Buffer.from("");
    try{
      if(how==="ok")await route.fulfill({body:data,contentType:type,headers:allow});
      else if(how==="403")await route.fulfill({status:403,headers:allow});
      else if(how==="403nocors")await route.fulfill({status:403,body:"no"});
      else if(how==="503")await route.fulfill({status:503,headers:allow});
      else if(how==="html")await route.fulfill({body:"<!doctype html><title>blocked</title>",contentType:"text/html",headers:allow});
      else if(how==="damaged"){const d=Buffer.from(data);d[d.length>>1]^=1;await route.fulfill({body:d,contentType:type,headers:allow});}
      else if(how==="abort")await route.abort();
      else if(how==="silent"){}
      else if(how.startsWith("slow")){await new Promise(r=>setTimeout(r,Number(how.slice(4))*1000));await route.fulfill({body:data,contentType:type,headers:allow});}
    }catch{}
  });
  return log;
}
export const settings=page=>page.addInitScript(()=>{if(!localStorage.getItem("a320-settings-v1"))localStorage.setItem("a320-settings-v1",JSON.stringify({tier:"low",coach:false,toolsRest:false}));});
export const phaseIs=(page,list,timeout=150000)=>page.waitForFunction(w=>w.includes(document.querySelector("#loadStatus")?.dataset.phase),list,{timeout,polling:200});
export const msg=page=>page.locator("#loadMessage").textContent();
export const phase=page=>page.locator("#loadStatus").getAttribute("data-phase");
