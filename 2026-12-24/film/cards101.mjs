import {createRequire} from "node:module";const {chromium}=createRequire(process.env.NODE_TOOLS+"/")("playwright");import fs from "node:fs";
const b=await chromium.launch(),p=await b.newPage({viewport:{width:1920,height:1080}});
const css=["200","300","500","700"].map(w=>`<link rel=stylesheet href="font/package/${w}.css">`).join("");
const page=body=>`<!doctype html><meta charset=utf-8>${css}<style>*{margin:0}body{width:1920px;height:1080px;position:relative;font-family:"Noto Serif TC";color:#f3efe8;background:transparent}
.c{position:absolute;left:0;right:0;text-align:center}.title{font-weight:500;font-size:104px;letter-spacing:.42em;text-indent:.42em;top:464px;line-height:1.45}
.place{position:absolute;left:96px;bottom:196px;font-weight:300;font-size:34px;letter-spacing:.24em;text-shadow:0 0 14px #000a}.place b{display:block;font-weight:500;font-size:58px;letter-spacing:.16em;margin-top:6px}
.big{font-weight:500;font-size:88px;letter-spacing:.34em;text-indent:.34em}.small{font-weight:300;letter-spacing:.1em}.tag{position:absolute;right:48px;bottom:46px;font-weight:300;font-size:24px;letter-spacing:.1em;color:#a8a298}</style>${body}`;
const title=t=>`<div class="c title">${t}</div>`;
const end=`<div class="c big" style="top:236px">我們很認真</div>
<div class="c" style="top:432px;font-weight:300;font-size:42px;letter-spacing:.16em;text-indent:.16em;color:#e6e0d6">打開網頁，坐進機長席</div>
<div class="c" style="top:522px;font-weight:500;font-size:46px;letter-spacing:.03em">waydefu.github.io/Airplane-cockpit</div>
<div class="c small" style="top:612px;font-size:32px;color:#d6d0c6">免費．不用安裝．手機就能開</div>
<div class="c small" style="bottom:196px;font-size:28px;line-height:1.6;color:#c4beb3">目前可以完成地面啟動，還不能飛行<br>非 Airbus 官方產品．非經認證的飛行訓練設備<br>畫面由網頁的 3D 場景逐格算圖，燈光與熱浪經過加強，啟動時間縮短</div>
<div class="c small" style="bottom:52px;font-size:25px;letter-spacing:.05em;line-height:1.5;color:#aaa499">Music: “Vanguard”, “Titan” by Scott Buckley, CC BY 4.0, www.scottbuckley.com.au (excerpts; “Titan” a semitone lower)<br>3D cockpit, aircraft, switch and aircraft sounds: based on A320-family for FlightGear, GPL-2.0</div>`;
const cards={end101:end,place:`<div class="place">臺北松山機場<b>清晨 4:48</b></div>`,asleep:title("它還在睡"),breath:title("叫醒它"),heart:title("點火"),saw:title("你剛才看到的"),web:title("是一個網頁"),
  tag101:`<div class="tag">網頁 3D 畫面，逐格算圖並加強光影</div>`};
for(const [n,h] of Object.entries(cards)){fs.writeFileSync("card.html",page(h));await p.goto("file://"+process.cwd()+"/card.html");await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:`card-${n}.png`,omitBackground:true});}
await b.close();
