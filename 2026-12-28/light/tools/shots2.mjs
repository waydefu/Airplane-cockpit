// 在倉庫根目錄先跑：python3 -m http.server 8196 --bind 127.0.0.1
// node shots.mjs 輸出夾 地點 天氣 時間 '[["名稱",[眼x,y,z],[目標x,y,z],視角],["名稱","view","內建視角"],["名稱","in",[眼],[目標],視角]]'
// 固定全解析度（網站平常會依速度自動降），畫面 1920x818，和參考影片同尺寸。
import {createRequire} from "node:module";import {mkdirSync,readFileSync} from "node:fs";
const {chromium}=createRequire("/opt/node-tools/")("playwright");
const [out,at,weather,time,list]=process.argv.slice(2),V=JSON.parse(list),port=process.env.PORT||8196,tier=process.env.TIER||"high";
mkdirSync(out,{recursive:true});
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:1920,height:818},deviceScaleFactor:1});p.on("console",m=>{if(m.type()==="error"||m.type()==="warning")console.log("訊息",m.text().slice(0,200));});p.on("pageerror",e=>console.log("ERR",e.message));
await p.addInitScript(([time,weather,tier])=>localStorage.setItem("a320-settings-v1",JSON.stringify({tier,coach:false,marksSeen:true,toolsRest:false,time,weather,volume:{master:0}})),[+time,weather,tier]);
const edits=[],patch=(file,from,to)=>edits.push([file,from,to]); // 同一個檔案可以改好幾處
const o="export function writeOutsidePose(out,id,aspect,{own=false}={}){",i="export function writePose(out,view,aspect=0){",g="sample(frameMs){";
patch("views-outside.mjs",o,o+"if(window.__pose){window.__pose.forEach((v,i)=>{out[i]=v;});return {min:.2,max:400};}");
patch("views.mjs",i,i+"if(window.__in){window.__in.forEach((v,i)=>{out[i]=v;});return out;}");
patch("performance.mjs",g,g+"return null;");
// 試調用：TRY='[["檔名","原文","改成"],...]' 只改瀏覽器收到的檔案，不動倉庫
for(const [f,from,to] of JSON.parse((process.env.TRYFILE?readFileSync(process.env.TRYFILE,"utf8"):process.env.TRY)||"[]"))patch(f,from,to);
for(const file of new Set(edits.map(e=>e[0])))await p.route(`**/src/${file}*`,async r=>{const x=await r.fetch();let t=await x.text();
 for(const [f,from,to] of edits)if(f===file){if(!t.includes(from)){console.log("勾子沒有套上",file,from);process.exit(1);}t=t.replace(from,to);}await r.fulfill({response:x,body:t});});
await p.route("**/gi-test/**",r=>r.fulfill({path:"WORK/gi/"+new URL(r.request().url()).pathname.split("/").pop(),contentType:"image/png"}));
await p.goto(`http://127.0.0.1:${port}/?depart&alone&panel=0&at=${at}${process.env.EXTRA||""}`);await p.locator("#enterButton").click();
await p.waitForFunction(()=>["ready","error"].includes(document.querySelector("#loadStatus")?.dataset.phase),null,{timeout:240000});
const st=await p.evaluate(()=>{const e=document.querySelector("#loadStatus");return e.dataset.phase+" "+e.textContent.slice(0,200);});if(!st.startsWith("ready"))console.log("載入失敗",st);
await p.addStyleTag({content:"body *{visibility:hidden!important}canvas{visibility:visible!important}"});
const ids=["outWing","outTail"],ins=["main","overview"];let k=0,first=true;
const quiet=()=>p.waitForFunction(()=>document.querySelector("#netStatus").hidden,null,{timeout:150000}).catch(()=>console.log("還在載入"));
await p.waitForTimeout(3000);await quiet();
for(const v of V){const [name,kind]=v,inside=kind==="in"||(kind==="view"&&!v[2].startsWith("out"));
 const pose=kind==="view"?null:kind==="in"?[...v[2],...v[3],v[4]]:[...v[1],...v[2],v[3]??45];
 const id=kind==="view"?v[2]:inside?ins[k++%2]:ids[k++%2];
 await p.evaluate(([id,pose,inside])=>{window.__pose=inside?null:pose;window.__in=inside?pose:null;document.querySelector(`[data-view="${id}"]`).click();},[id,pose,inside]);
 await p.waitForFunction(q=>!document.querySelector(`[data-views-of="${q?"inside":"outside"}"]`).hidden,inside,{timeout:240000});
 await p.waitForTimeout(first?6000:3000);await quiet();await p.waitForTimeout(first?3000:500);first=false;
 await p.screenshot({path:`${out}/${name}.png`,timeout:90000});if(process.env.CAM)console.log(name,JSON.stringify(await p.evaluate(()=>window.__cam())));console.log(name,await p.evaluate(()=>{const c=document.querySelector("canvas");return c.width+"x"+c.height;}));}
await b.close();
