import {createRequire} from "node:module";const {chromium}=createRequire(process.env.NODE_TOOLS+"/")("playwright");import fs from "node:fs";
const last=d=>{const f=fs.readdirSync(d).sort();return d+"/"+f[f.length-1];},mid=d=>{const f=fs.readdirSync(d).sort();return d+"/"+f[f.length>>1];},r=n=>`ritual2/${n}.jpg`;
const A=[["第一幕　沉睡","0:00–0:13","天還沒亮，沒有人，只有風聲。",[
 [5.4,["done/sleep/0040.jpg"],"天亮前的停機坪，飛機一盞燈都沒有。鏡頭幾乎不動。","風聲；音樂只有很輕的一層"],
 [3.6,[mid("done/wheel")],"貼著地面，滑過前輪。","遠處一聲金屬輕響"],
 [4,[r("03-dark")],"駕駛艙全黑，只看得到窗外航廈的燈。","幾乎全靜"]]],
["第二幕　喚醒","0:13–0:47","一拍一個動作，每按一下，飛機就多活過來一點。",[
 [3.6,[r("04a-bat"),r("04b-bat")],"按下兩顆電瓶。第一排燈亮起。","「喀」一聲（網站現有的繼電器聲），第一個重拍"],
 [3.6,[r("05a-ext"),r("05b-ext")],"接上外部電源，整片頭頂面板從黑暗裡亮起來。","接觸器一聲重響，風扇開始轉"],
 [3.6,[r("06a-screens")],"螢幕一塊一塊醒來，先是紅字，還不知道自己在哪。","風扇聲慢慢升高"],
 [5.4,[r("07-irs")],"三個旋鈕，一、二、三，一拍轉一個。","喀、喀、喀，對準鼓點"],
 [3.6,[r("08-pfd")],"紅字消失，藍天和地平線出現：它找到方向了。","弦樂第一次往上揚"],
 [3.6,[r("09-apu")],"按下 APU START，藍色的 ON 亮起。","尾巴傳來越來越高的哨音"],
 [3.6,["ritual/10-tail.jpg"],"從機尾往上看，尾巴裡的小引擎醒了。","哨音接成低沉的轟聲"],
 [3.6,["scout/beacon-08.jpg"],"機腹紅燈閃第一下，像第一次心跳。","一下心跳般的低音鼓"],
 [3.6,["ritual/12-man.jpg"],"地勤站在機頭前，舉起指揮棒：可以了。","音樂收一口氣"]]],
["第三幕　點火","0:47–1:07","鼓開始進來，越來越滿，最後突然全靜。",[
 [3.6,[r("11a-mode"),r("11b-mode")],"旋鈕轉到啟動，拉起 2 號引擎的開關。","兩聲按鍵，鼓進來"],
 [3.6,[r("12-n2")],"轉速數字往上爬。（拍攝時避開右側說明文字）","啟動機聲跟著數字升高"],
 [7.2,[last("done/still"),mid("done/spin")],"風扇葉片一片一片走過鏡頭，越轉越快，直到看不清。","引擎點著，全曲第一次全開（慢慢推上去，不突然變大聲）"],
 [3.6,[r("14-alive"),"scout/all-2.jpg"],"整個駕駛艙都亮了；機外所有燈一起亮。","鼓點連打"],
 [1.8,[],"全黑。","完全安靜，只剩呼吸般的風"]]],
["第四幕　日出","1:07–1:36","它醒了。",[
 [7.2,["done/orbit/0060.jpg"],"太陽出來，鏡頭繞著飛機慢慢升起。（圖是傍晚版，會改拍日出）","全曲最高點，換第二首 Titan"],
 [3.6,["done/against/0040.jpg"],"雲快速流過，一天過去，光從清晨走到下午。","節奏放寬"],
 [12.4,["done/man/0060.jpg","done/man/0295.jpg"],"下午，地勤的背影，慢慢繞到正臉，陽光照上來。","旋律最後一次升高，停在他的臉"],
 [6,["END"],"我們很認真","一聲收尾，留白"]]]];
const b=await chromium.launch(),p=await b.newPage({viewport:{width:1080,height:1000}});let k=0,no=0;
const css=["300","500","700"].map(w=>`<link rel=stylesheet href="font/package/${w}.css">`).join("");
for(const [title,time,line,shots] of A){k++;
 const cards=shots.map(([s,pics,what,sound])=>{no++;const im=pics[0]==="END"?`<div class=black><b>我們很認真</b><i>waydefu.github.io/Airplane-cockpit</i></div>`:!pics.length?`<div class=black></div>`:pics.map(x=>{if(!fs.existsSync(x))console.log("missing",x);return `<img src="${x}" class=n${pics.length}>`;}).join(pics.length>1?`<span class=ar>→</span>`:"");
  return `<section><div class=pics>${im}</div><div class=t><b class=no>${no}</b><div><p>${what}</p><p class=s>${sound}</p></div><em>${s} 秒</em></div></section>`;}).join("");
 fs.writeFileSync("board.html",`<!doctype html><meta charset=utf-8>${css}<style>*{margin:0;box-sizing:border-box}body{width:1080px;background:#0c0d10;color:#efe9df;font-family:"Noto Serif TC";padding:44px 40px}h1{font-size:52px;font-weight:700;letter-spacing:.08em}h2{font-size:30px;font-weight:300;color:#b9b3a8;margin:8px 0 34px}h2 u{text-decoration:none;color:#e8b26a;margin-right:22px}
 section{margin-bottom:34px;background:#15171c;border-radius:14px;overflow:hidden}.pics{display:flex;align-items:center;background:#000;position:relative;flex-wrap:wrap}.n1{width:1000px;height:419px;object-fit:cover}.n2{width:500px;height:300px;object-fit:cover}.ar{position:absolute;left:478px;top:126px;width:44px;height:44px;border-radius:22px;background:#e8b26a;color:#111;text-align:center;line-height:42px;font-size:28px;font-weight:700}
 .black{width:1000px;height:230px;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}.black b{font-size:44px;font-weight:300;letter-spacing:.3em}.black i{font-style:normal;font-size:24px;color:#b9b3a8}
 .t{display:flex;gap:22px;padding:20px 24px 22px;align-items:flex-start}.t div{flex:1}.no{color:#e8b26a;font-size:38px;line-height:1.15;min-width:46px}.t p{font-size:32px;line-height:1.45;font-weight:500}.t .s{font-size:27px;color:#a9b7c6;font-weight:300}.t em{font-style:normal;font-size:27px;color:#b9b3a8;white-space:nowrap;padding-top:4px}</style><h1>${title}</h1><h2><u>${time}</u>${line}</h2>${cards}`);
 await p.goto("file://"+process.cwd()+"/board.html");await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);await p.screenshot({path:`storyboard-${k}.jpg`,fullPage:true,type:"jpeg",quality:88});
 console.log(title,shots.reduce((a,x)=>a+x[0],0).toFixed(1));}
await b.close();
