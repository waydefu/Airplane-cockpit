// subtitles and cards as transparent pictures
import {createRequire} from "node:module";import fs from "node:fs";const {chromium}=createRequire("/opt/node-tools/")("playwright");
const lines=JSON.parse(fs.readFileSync("../voice/lines.json","utf8")),css=["serif-tc/300","serif-tc/500","sans-tc/400","sans-tc/500"].map(x=>{const [f,w]=x.split("/");return `<link rel=stylesheet href="/fontsource-noto-${f}/package/${w}.css">`;}).join("");
fs.mkdirSync("cards",{recursive:true});
const html=(body)=>`<!doctype html><meta charset=utf-8>${css}<style>*{margin:0}body{width:640px;height:360px;position:relative;background:transparent;font-family:"Noto Serif TC";color:#f3efe8}.c{position:absolute;left:0;right:0;text-align:center}.sub{font-family:"Noto Sans TC";font-weight:500;font-size:23px;letter-spacing:.06em;top:312px;color:#fff}.s{font-weight:300;letter-spacing:.06em;color:#c9c3b8;font-size:14px;line-height:1.75}</style>${body}`;
const big=(t,y=128,size=46)=>`<div class=c style="top:${y}px;font-weight:500;font-size:${size}px;letter-spacing:.22em;text-indent:.22em;text-shadow:0 0 18px #000b">${t}</div>`;
const pages={title:big("如何拍一支<br>航空大片",92,54),sleep:big("它還在睡"),wake:big("叫醒它"),fire:big("點火",128,54),serious:`<div class=c style="top:310px;font-weight:500;font-size:28px;letter-spacing:.2em;text-indent:.2em">我們很認真</div>`,seen:big("你剛才看到的"),web:`<div class=c style="top:310px;font-weight:500;font-size:28px;letter-spacing:.2em;text-indent:.2em">是一個網頁</div>`,
 card1:`<div class=c style="top:108px;font-weight:300;font-size:22px;letter-spacing:.14em">打開網頁，坐進機長席</div><div class=c style="top:150px;font-weight:500;font-size:25px">waydefu.github.io/Airplane-cockpit</div><div class=c style="top:200px;font-weight:300;font-size:18px;letter-spacing:.1em;color:#d6d0c6">免費．不用安裝．手機就能開</div>`,
 card2:`<div class="c s" style="top:92px">起飛與爬升由示範程式操作，還不能自己駕駛<br>非 Airbus 官方產品．非經認證的飛行訓練設備<br>畫面以本站 3D 引擎預先算圖</div><div class="c s" style="top:200px;font-size:11px;color:#a8a297">Music: “Vanguard”, “Titan” by Scott Buckley, CC BY 4.0, www.scottbuckley.com.au (excerpts)<br>影片與駕駛艙模型：GPL-2.0，FlightGear A320-family 貢獻者．來源見網站</div>`};

const b=await chromium.launch(),p=await b.newPage({viewport:{width:640,height:360}});
await p.route("http://film/**",r=>{const u=new URL(r.request().url()).pathname;if(u==="/")return r.fulfill({contentType:"text/html",body:html("")});return r.fulfill({path:"font"+u});});await p.goto("http://film/");
for(const [k,body] of Object.entries(pages)){await p.setContent(html(body).replaceAll('href="/','href="http://film/'),{waitUntil:"load"});await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:`cards/${k}.png`,omitBackground:true});}
await b.close();
