// SPDX-License-Identifier: GPL-2.0-only
// After a merge: is the public site the same as main, file by file, and does it open?
//   git fetch origin main && node scripts/dev/check-live.mjs [--open]
// --open also starts the site once in a phone-sized browser (needs playwright). It proves nothing about a real phone.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";

const SITE="https://waydefu.github.io/Airplane-cockpit/",REF="origin/main";
const big=/(?:cockpit\.glb|flightgear-source\.tar\.gz)$/;            // sources only, the page does not load them
const git=(...a)=>execFileSync("git",a,{maxBuffer:2**28});
const sha=data=>createHash("sha256").update(data).digest("hex");
const files=git("ls-tree","-r","--name-only","-z",REF,"--","index.html","styles.css","src","public").toString().split("\0").filter(f=>f&&!big.test(f));

const different=[];
const check=async file=>{
  let why="";
  for(let tries=0;tries<3;tries++){
    try{
      const answer=await fetch(SITE+file.split("/").map(encodeURIComponent).join("/")+"?check="+Date.now(),{signal:AbortSignal.timeout(60000)});
      if(answer.ok&&sha(Buffer.from(await answer.arrayBuffer()))===sha(git("show",REF+":"+file)))return;
      why=answer.ok?"other content":"HTTP "+answer.status;
    }catch(error){why=String(error.cause?.code||error.message);}
  }
  different.push(file+": "+why);
};
const queue=[...files];
await Promise.all(Array.from({length:8},async()=>{while(queue.length)await check(queue.shift());}));
console.log(`${files.length-different.length} of ${files.length} files are the same as ${REF}`);
different.forEach(line=>console.log("  "+line));

if(process.argv.includes("--open")){
  const {chromium}=await import("playwright");
  const proxy=process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY}:undefined;
  const browser=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"],proxy});
  const page=await browser.newPage({viewport:{width:393,height:851},isMobile:true,hasTouch:true}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url());});
  await page.goto(SITE,{timeout:30000});
  await page.locator("#enterButton").tap();
  await page.waitForFunction(()=>document.querySelector("#loadStatus").dataset.phase==="ready",null,{timeout:120000});
  console.log("opened, errors:",errors.length?errors:"none");
  await browser.close();
  if(errors.length)process.exitCode=1;
}
if(different.length)process.exitCode=1;
