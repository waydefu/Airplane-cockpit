// node cost.mjs portA portB poseJson time weather tier rounds : CPU seconds of the GPU process per drawn picture, A and B in turn
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const [pa,pb,poses,time,weather,tier="medium",rounds="5",AT="boarding:1"]=process.argv.slice(2),V=JSON.parse(poses);
async function open(port){
 const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--enable-webgl"]});
 let pid;const c=await b.newBrowserCDPSession();
 const p=await b.newPage({viewport:{width:844,height:390},deviceScaleFactor:1});
 await p.addInitScript(([tier,time,weather])=>{localStorage.setItem("a320-settings-v1",JSON.stringify({tier,coach:false,marksSeen:true,toolsRest:false,time,weather}));
  window.__go=true;window.__d=0;window.__f=0;let last=0;const raf=window.requestAnimationFrame.bind(window),held=[];
  window.requestAnimationFrame=f=>window.__go?raf(t=>{const a=window.__d;f(t);if(window.__d>a){if(t!==last)window.__f++;last=t;}}):(held.push(f),0);window.__resume=()=>{window.__go=true;for(const f of held.splice(0))window.requestAnimationFrame(f);};
  for(const k of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced","drawRangeElements"]){const o=WebGL2RenderingContext.prototype[k];WebGL2RenderingContext.prototype[k]=function(...a){window.__d++;return o.apply(this,a);};}},[tier,+time,weather]);
 await p.route("**/src/views-outside.mjs*",async r=>{const x=await r.fetch();let t=await x.text();
  t=t.replace("export function writeOutsidePose(out,id,aspect,{own=false}={}){","export function writeOutsidePose(out,id,aspect,{own=false}={}){if(window.__pose){window.__pose.forEach((v,i)=>{out[i]=v;});return {min:.2,max:120};}");await r.fulfill({response:x,body:t});});
  await p.route("https://cdn.jsdelivr.net/npm/three@0.186.1/**",r=>r.fulfill({path:"WORK/round1/flow/three-npm/package/"+new URL(r.request().url()).pathname.split("three@0.186.1/")[1],headers:{"access-control-allow-origin":"*"}}));
 await p.goto(`http://127.0.0.1:${port}/?depart&alone&panel=0&run&at=${AT}`);await p.locator("#enterButton").click();
 await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:120000});
 for(let i=0;!pid&&i<40;i++){const {processInfo}=await c.send("SystemInfo.getProcessInfo");pid=processInfo.find(x=>/gpu/i.test(x.type))?.id;if(!pid)await p.waitForTimeout(250);}
 const ticks=()=>{const s=fs.readFileSync(`/proc/${pid}/stat`,"utf8").split(") ")[1].split(" ");return +s[11]+ +s[12];};
 return {b,p,ticks};}
const THREE="WORK/round1/flow/three-npm/package/";
const X=await open(pa);await X.p.waitForTimeout(12000);await X.p.evaluate(()=>{window.__go=false;});const Y=await open(pb);await Y.p.waitForTimeout(12000);await Y.p.evaluate(()=>{window.__go=false;});
const ids=["outWing","outTail"];let k=0;
for(const [name,eye,at,fov=45] of V){const R=[[],[]],S=[[],[]],D=[0,0];
 for(const q of [X,Y]){await q.p.evaluate(()=>window.__resume());await q.p.evaluate(([v,q])=>{window.__pose=q;document.querySelector(`[data-view="${v}"]`).click();},eye==="view"?[at,null]:[ids[k%2],[...eye,...at,fov]]);await q.p.waitForTimeout(4000);await q.p.evaluate(()=>{window.__go=false;});}k++;
 for(let i=0;i<+rounds;i++)for(const j of i%2?[1,0]:[0,1]){const q=[X,Y][j];await q.p.evaluate(()=>window.__resume());await q.p.waitForTimeout(700);
  const t=q.ticks(),[f,d]=await q.p.evaluate(()=>[window.__f,window.__d]);await q.p.waitForTimeout(3500);const t2=q.ticks(),[f2,d2]=await q.p.evaluate(()=>[window.__f,window.__d]);const px=await q.p.evaluate(()=>{window.__go=false;const c=document.querySelector('canvas');return c.width*c.height/1e3;});S[j].push(Math.round(px));R[j].push((t2-t)/(f2-f)*10);D[j]=(d2-d)/(f2-f);await q.p.waitForTimeout(300);}
 const med=a=>[...a].sort((x,y)=>x-y)[a.length>>1],r=R[0].map((a,i)=>R[1][i]/a).filter((_,i)=>S[0][i]===S[1][i]&&true);
 console.log(name,tier,weather,"A",med(R[0]).toFixed(1),"B",med(R[1]).toFixed(1),"cpu-ms/picture; B/A",(med(r)??NaN).toFixed(3),"["+r.map(x=>x.toFixed(2)).join(" ")+"] kpx",S.join(" / ")," draws",D.map(x=>x.toFixed(1)).join(" "));}
await X.b.close();await Y.b.close();
