// the whole page from the captain's seat, still
import {createRequire} from "node:module";const {chromium}=createRequire(process.env.NODE_TOOLS+"/")("playwright");const [,,port,out]=process.argv;
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const p=await b.newPage({viewport:{width:1100,height:620},reducedMotion:"reduce"});p.on("pageerror",e=>console.log("ERR",e.message));
await p.addInitScript(t=>localStorage.setItem("a320-settings-v1",t),JSON.stringify({tier:process.env.TIER||"low",coach:false,time:+(process.env.T||12),weather:process.env.WX||"clear"}));await p.goto(`http://127.0.0.1:${port}/`,{waitUntil:"domcontentloaded"});await p.locator("#enterButton").click({timeout:60000});await p.waitForTimeout(100000);for(const k of [1,2]){await p.screenshot({path:out+k+".png"});await p.waitForTimeout(3000);}await b.close();
