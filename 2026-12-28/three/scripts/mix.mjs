import {settings,kit,phaseIs,msg,phase,R} from "./common.mjs";
import fs from "node:fs";
import {PARTS} from "WORK/round1/cockpit/mix/old/src/code.mjs";
const partFiles=new Set(Object.values(PARTS).flat().map(f=>"src/"+f));
const CASES={
  "old-index,new-modules":p=>p==="index.html"?"old":"new",
  "old-shell,new-parts":p=>partFiles.has(p)||p==="src/library-hosts.mjs"?"new":"old",
  "old-index+code,new-rest":p=>p==="index.html"||p==="src/code.mjs"?"old":"new",
  "new-index,old-code":p=>p==="src/code.mjs"?"old":"new",
  "new-index,old-modules":p=>p==="index.html"||p.startsWith("public/vendor")||p==="src/three.mjs"||p==="src/library-hosts.mjs"?"new":"old",
};
for(const [name,pick] of Object.entries(CASES)){
  const page=await kit.open(kit.LAYOUTS.phone);await settings(page);const errs=[],bad=[];page.on("pageerror",e=>errs.push(e.message.slice(0,150)));
  page.on("response",r=>{if(r.status()>=400&&!r.url().endsWith("favicon.ico"))bad.push(r.status()+" "+new URL(r.url()).pathname);});
  // jsDelivr makes the .min files on request; the same code unshrunk stands in for them
  await page.route(u=>u.host==="cdn.jsdelivr.net"||u.host==="unpkg.com",r=>{const rel=new URL(r.request().url()).pathname.replace(/^(\/npm)?\/three@0\.186\.1\//,"").replace(".min.js",".js");const f=R+"/ex/package/"+rel;
    return r.fulfill({status:fs.existsSync(f)?200:404,contentType:rel.endsWith("wasm")?"application/wasm":"text/javascript",headers:{"access-control-allow-origin":"*"},body:fs.existsSync(f)?fs.readFileSync(f):""});});
  await page.route(u=>u.host==="127.0.0.1:8395"&&/\.(mjs|html|js)$|\/$/.test(u.pathname),async r=>{const path=new URL(r.request().url()).pathname.slice(1)||"index.html";
    if(pick(path)==="old"&&!new URL(r.request().url()).search){const f=R+"/old/"+path;if(!fs.existsSync(f))return r.fulfill({status:404});return r.fulfill({body:fs.readFileSync(f),contentType:path.endsWith("html")?"text/html; charset=utf-8":"text/javascript"});}
    return r.continue();});
  await page.goto("http://127.0.0.1:8395/",{waitUntil:"domcontentloaded"});await page.waitForTimeout(1000);
  await page.locator("#enterButton").click();
  try{await phaseIs(page,["ready","error"],120000);}catch{}
  console.log("==",name,"->",await phase(page),(await msg(page)).slice(0,160));
  if(await phase(page)==="error"){await page.locator("#retryButton").click();await page.waitForTimeout(2000);try{await phaseIs(page,["ready","error"],60000);}catch{}console.log("  retry button ->",await phase(page),(await msg(page)).slice(0,100));}
  console.log("  ",errs.slice(0,3),[...new Set(bad)].slice(0,4));
  await page.close();
}
process.exit(0);
