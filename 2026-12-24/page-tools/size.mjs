// First visit: bytes as the site sends them (text compressed by gzip, pictures and sounds as they are), then what the first look outside adds.
process.env.SMOKE_CHANNEL="";process.env.SMOKE_URL=process.argv[2]||"http://127.0.0.1:8123/";
import zlib from "node:zlib";
const {browser,url}=await import(process.env.A320_WORK+"/step4/tests/browser-kit.mjs");
const page=await browser.newPage({viewport:{width:393,height:851},isMobile:true,hasTouch:true});
const seen=new Map(),pending=new Set();
page.on("requestfinished",r=>{const p=(async()=>{const u=r.url();if(!/^http/.test(u))return;const s=await r.response();if(!s||s.status()>=400)return;let b;try{b=await s.body();}catch{return;}
  const text=/\.(mjs|js|css|html|json|txt|webmanifest|svg|wasm)(\?|$)|\/$/.test(u);seen.set(u,text?zlib.gzipSync(b).length:b.length);})();pending.add(p);p.finally(()=>pending.delete(p));});
await page.goto(url);await page.locator("#enterButton").click();
const quiet=async()=>{let n=-1,same=0;for(;;){await page.waitForTimeout(1000);await Promise.all(pending);const hidden=await page.evaluate(()=>document.querySelector("#netStatus").hidden&&document.querySelector("#loadStatus").dataset.phase==="ready");same=hidden&&seen.size===n?same+1:0;n=seen.size;if(same>=8)return;}};
const sum=()=>[...seen.values()].reduce((a,b)=>a+b,0)/1e6;
await quiet();const first=sum(),names=new Set(seen.keys());console.log("first visit",first.toFixed(2),"MB",seen.size,"files");
await page.locator('#placeButton').click();await page.waitForTimeout(3000);await quiet();console.log("outside adds",(sum()-first).toFixed(2),"MB");
console.log([...seen].sort((a,b)=>b[1]-a[1]).slice(0,14).map(([u,b])=>(b/1e6).toFixed(2)+" "+u.split("/").pop()+(names.has(u)?"":" (outside)")).join("\n"));
await browser.close();
