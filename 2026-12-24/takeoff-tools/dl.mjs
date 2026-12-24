// bytes the page asks for: from opening to rest, first look outside; port as argument
import {createRequire} from "node:module";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const b=await chromium.launch({args:["--use-gl=angle","--use-angle=swiftshader","--enable-webgl"]});
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const c=await p.context().newCDPSession(p);await c.send("Network.enable");
let sum=0,n=0;const url=new Map(),by={};c.on("Network.responseReceived",e=>url.set(e.requestId,e.response.url));c.on("Network.loadingFinished",e=>{sum+=e.encodedDataLength;n++;const u=(url.get(e.requestId)||"").replace(/\?.*/,"").split("/").slice(3).join("/");by[u]=(by[u]||0)+e.encodedDataLength;});
const quiet=async()=>{for(let s=-1,q=0;q<8;){await p.waitForTimeout(1000);if(s===sum)q++;else{q=0;s=sum;}}};
const say=t=>console.log(process.argv[2],t,(sum/1e6).toFixed(2)+" MB",n);
await p.goto(`http://127.0.0.1:${process.argv[2]}/`);await p.waitForTimeout(4000);say("before entering");await p.locator("#enterButton").click();await quiet();say("cockpit");
await p.evaluate(()=>document.querySelector('[data-view="outFrontLeft"]').click());await quiet();say("outside");
import fs from "node:fs";fs.writeFileSync(`WORK/dl-${process.argv[2]}.json`,JSON.stringify(by));await b.close();
