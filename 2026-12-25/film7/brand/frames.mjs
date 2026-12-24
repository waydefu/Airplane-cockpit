// node frames.mjs PART SECONDS FPS WIDTH OUT  | node frames.mjs board OUT
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const [,,part,secs,fps,width,out]=process.argv,board=part==="board",W=board?1600:Number(width),H=board?1290:W*9/16,b=await chromium.launch(),p=await b.newPage({viewport:{width:W,height:H}});p.on("pageerror",e=>console.log("ERR",e.message));
const css=["noto-sans-tc/400","noto-sans-tc/700","b612/400","b612/700"].map(x=>{const [f,w]=x.split("/");return `<link rel=stylesheet href="/fontsource-${f}/package/${w}.css">`;}).join("");
await p.route("http://film/**",r=>{const u=new URL(r.request().url()).pathname;if(u==="/")return r.fulfill({contentType:"text/html",body:`<!doctype html><meta charset=utf-8>${css}<style>*{margin:0}canvas{display:block}</style><canvas width=${W} height=${H}></canvas><script>${fs.readFileSync("logo.js","utf8")}</script>`});return r.fulfill({path:"font"+u});});
await p.goto("http://film/");const text="機長席起飛前冷艙網頁駕駛個開關能操作具引擎啟動網址就到免費．不用安裝手機和電腦都能開起飛與爬升由示範程式操作，還不能自己駕駛非官方產品非經認證的飛行訓練設備畫面以本站預先算圖通話為虛構腳本合成語音影片模型貢獻者來源見網站";
const rows=JSON.parse(fs.readFileSync("names.json","utf8"));await p.evaluate(async t=>{for(const f of ['400 30px "Noto Sans TC"','700 30px "Noto Sans TC"'])await document.fonts.load(f,t);await document.fonts.load('400 30px B612',"Aa1");await document.fonts.load('700 30px B612',"Aa1");},text+JSON.stringify(rows));
const shot=async(js,arg,file)=>{const d=await p.evaluate(([js,arg])=>{const v=document.querySelector("canvas"),c=v.getContext("2d");c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;window[js](c,v.width,v.height,arg);return v.toDataURL("image/png").split(",")[1];},[js,arg]);fs.writeFileSync(file,Buffer.from(d,"base64"));};
if(board)await shot("board",rows,secs);else{fs.mkdirSync(out,{recursive:true});const n=Math.round(secs*fps);for(let i=0;i<n;i++)await shot(part,i/fps,`${out}/${String(i).padStart(4,"0")}.png`);}
await b.close();
