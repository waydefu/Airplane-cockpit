// SPDX-License-Identifier: GPL-2.0-only
// Scripted radio demonstration for a parked aircraft. Not real ATC: call sign, clearance,
// squawk and weather values are invented, and no real frequency is stated anywhere.
// scripts/build-atc.mjs renders the audio from SCENARIOS, so subtitles and speech share one source.
import {createPlayer} from "./speech-player.mjs";
import {AMOUNTS,visibilityText,weatherReport} from "./weather-logic.mjs";

export const DISCLAIMER_ZH="預錄腳本示範，非真實塔台通話；呼號、許可、應答機碼與氣象數值皆為虛構，不可用於航行。";

// voice: key used by the build script. label: shown to the user, always marked as a demonstration.
export const ROLES=Object.freeze({
atis:Object.freeze({voice:"atis",label:"示範・松山 ATIS"}),
delivery:Object.freeze({voice:"delivery",label:"示範・松山許可頒發"}),
ground:Object.freeze({voice:"ground",label:"示範・松山地面管制"}),
tower:Object.freeze({voice:"tower",label:"示範・松山塔台"}),
pilot:Object.freeze({voice:"pilot",label:"示範・DEMOAIR 320 機組"})
});

// Seconds of silence before a line, [least, most]: a readback comes quickly, a controller who has to look something up
// or to coordinate takes clearly longer, and a clearance leaves time to get a pen. Sources: docs/REFERENCES.zh-TW.md.
const WAIT={"radio-check-2":[1.4,3],"radio-check-3":[.6,1.4],
"clearance-2":[4,7],"clearance-3":[2,4],"clearance-4":[1.2,2.4],"clearance-5":[.6,1.4],
"startup-hold-2":[3,5.5],"startup-hold-3":[.6,1.4],"startup-approved-2":[3,6],"startup-approved-3":[.7,1.6],
"ground-info-2":[2.4,4.6],"ground-info-3":[1,2.2]};
const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const line=(id,role,...cues)=>({id,role,...(WAIT[id]?{wait:WAIT[id]}:{}),cues:cues.map(([en,zh])=>({en,zh}))});
const degrees=n=>String(n).padStart(3,"0");
// The sentences that name a value of the weather. Whoever changes one of these values has to record the clips again: atc.test.mjs.
const {wind:WIND,celsius:CELSIUS,qnh}=weatherReport("clear"),QNH="QNH "+qnh;
const WIND_EN=degrees(WIND.from)+" degrees, "+WIND.kt+" knots.",WIND_ZH="風向 "+degrees(WIND.from)+" 度，風速 "+WIND.kt+" 節。";
/** Visibility, what falls or lies, and the clouds, as the picture outside has them: [en, zh] for each cue. */
function conditions({cavok,visibility,event,layers}){
if(cavok)return [["CAVOK.","雲幕與能見度良好（CAVOK）。"]];
const {number:far,unit:short}=visibilityText(visibility),[unit,unitZh]={m:["metres","公尺"],km:["kilometres","公里"]}[short];
return [["Visibility "+far+" "+unit+(event?", "+event.en:"")+"."+layers.map(l=>` ${AMOUNTS[l.amount].en}, ${l.feet} feet.`).join(""),
"能見度 "+far+" "+unitZh+(event?"，"+event.zh:"")+"。"+(layers.length?layers.map(l=>`${AMOUNTS[l.amount].zh}，雲底 ${l.feet} 呎`).join("；")+"。":"")]];
}
const atis=(weather,title,...more)=>{const report=weatherReport(weather);return {
id:"atis-"+weather,title,channel:"ATIS",weather,
description:"模擬的機場資訊通播。沒有報時，因為本站時間可自由調整。",
lines:[line("atis-"+weather,"atis",
["Simulated broadcast. Songshan Airport, information Alfa.","模擬通播。松山機場，資訊 Alfa。"],
["Runway in use, 10. Wind "+WIND_EN,"使用跑道 10。"+WIND_ZH],
...conditions(report),...more,
["Temperature "+report.celsius+", dewpoint "+report.dewpoint+". "+QNH+".","溫度 "+report.celsius+" 度，露點 "+report.dewpoint+" 度。"+QNH+"。"],
["Acknowledge information Alfa on first contact.","首次聯絡時，請告知已收到資訊 Alfa。"])]
};};

// Wind, temperature, QNH and runway are the same in every scenario so that they never contradict each other.
export const SCENARIOS=freeze([
atis("clear","ATIS 通播（晴朗）"),
atis("few","ATIS 通播（少雲）"),
atis("scattered","ATIS 通播（疏雲）"),
atis("broken","ATIS 通播（多雲）"),
atis("cloudy","ATIS 通播（陰天）"),
atis("rain","ATIS 通播（降雨）"),
atis("fog","ATIS 通播（起霧）",["Low visibility procedures in force.","低能見度程序實施中。"]),
{id:"radio-check",title:"無線電測試",channel:"地面管制",weather:null,
description:"呼叫地面管制，確認通話清晰度。實際通話會報出所用頻率，示範中省略。",
lines:[
line("radio-check-1","pilot",["Songshan Ground, DEMOAIR 320, radio check.","松山地面，DEMOAIR 320，無線電測試。"]),
line("radio-check-2","ground",["DEMOAIR 320, Songshan Ground, readability 5.","DEMOAIR 320，松山地面，清晰度 5。"]),
line("radio-check-3","pilot",["Readability 5 also, DEMOAIR 320.","你的清晰度也是 5，DEMOAIR 320。"])
]},
{id:"clearance",title:"航路許可",channel:"許可頒發",weather:null,
description:"請求航路許可並完整複誦。航路、高度與應答機碼皆為虛構，不會寫入飛機系統。",
lines:[
line("clearance-1","pilot",["Songshan Delivery, DEMOAIR 320, on stand, information Alfa, request clearance to Taitung.","松山許可頒發，DEMOAIR 320，在停機位，已收到資訊 Alfa，請求前往台東的許可。"]),
line("clearance-2","delivery",
["DEMOAIR 320, cleared to Taitung, flight planned route, runway 10.","DEMOAIR 320，許可前往台東，依飛航計畫航路，跑道 10。"],
["Climb to 5000 feet, squawk 2341.","爬升至 5000 呎，應答機 2341。"]),
line("clearance-3","pilot",
["Cleared to Taitung, flight planned route, runway 10.","許可前往台東，依飛航計畫航路，跑道 10。"],
["Climb to 5000 feet, squawk 2341, DEMOAIR 320.","爬升至 5000 呎，應答機 2341，DEMOAIR 320。"]),
line("clearance-4","delivery",["DEMOAIR 320, readback correct. Contact Songshan Ground for start up.","DEMOAIR 320，複誦正確。開車請聯絡松山地面。"]),
line("clearance-5","pilot",["Contact Songshan Ground for start up, DEMOAIR 320.","開車聯絡松山地面，DEMOAIR 320。"])
]},
{id:"startup-hold",title:"請求開車（等待）",channel:"地面管制",weather:null,
description:"請求開車，但因航情須等待，情境停在等待。",
lines:[
line("startup-hold-1","pilot",["Songshan Ground, DEMOAIR 320, on stand, information Alfa, "+QNH+", request start up.","松山地面，DEMOAIR 320，在停機位，已收到資訊 Alfa，"+QNH+"，請求開車。"]),
line("startup-hold-2","ground",
["DEMOAIR 320, Songshan Ground, stand by for start up.","DEMOAIR 320，松山地面，開車請等待。"],
["Expect 15 minutes delay due traffic.","因航情，預計延誤 15 分鐘。"]),
line("startup-hold-3","pilot",["Standing by for start up, DEMOAIR 320.","等待開車許可，DEMOAIR 320。"])
]},
{id:"startup-approved",title:"請求開車（核准）",channel:"地面管制",weather:null,
description:"請求開車並獲得核准。許可不會改變飛機狀態；啟動前仍要由地勤確認引擎周圍淨空。",
lines:[
line("startup-approved-1","pilot",["Songshan Ground, DEMOAIR 320, on stand, information Alfa, request start up.","松山地面，DEMOAIR 320，在停機位，已收到資訊 Alfa，請求開車。"]),
line("startup-approved-2","ground",["DEMOAIR 320, Songshan Ground, start up approved, "+QNH+".","DEMOAIR 320，松山地面，核准開車，"+QNH+"。"]),
line("startup-approved-3","pilot",["Start up approved, "+QNH+", DEMOAIR 320.","核准開車，"+QNH+"，DEMOAIR 320。"])
]},
{id:"ground-info",title:"離場資訊",channel:"地面管制",weather:null,
description:"向地面管制詢問離場資訊。飛機仍停在停機位，沒有滑行許可。",
lines:[
line("ground-info-1","pilot",["Songshan Ground, DEMOAIR 320, request departure information.","松山地面，DEMOAIR 320，請求離場資訊。"]),
line("ground-info-2","ground",
["DEMOAIR 320, Songshan Ground, departure runway 10, wind "+WIND_EN,"DEMOAIR 320，松山地面，離場跑道 10，"+WIND_ZH],
[QNH+", temperature "+CELSIUS+".",QNH+"，溫度 "+CELSIUS+" 度。"]),
line("ground-info-3","pilot",["Runway 10, "+QNH+", DEMOAIR 320.","跑道 10，"+QNH+"，DEMOAIR 320。"])
]},
{id:"tower-birds",title:"塔台廣播（鳥群）",channel:"塔台",weather:null,
description:"塔台對所有電台的廣播，不需回覆。場景中沒有對應的鳥群。",
lines:[line("tower-birds","tower",
["All stations, Songshan Tower, caution, large flock of birds south of runway 10.","各電台，松山塔台，注意，跑道 10 南側有大群鳥類。"],
["Songshan Tower, out.","松山塔台，通話完畢。"])]},
{id:"tower-lvp",title:"塔台廣播（低能見度）",channel:"塔台",weather:"fog",
description:"塔台宣布實施低能見度程序，適合搭配起霧天氣。",
lines:[line("tower-lvp","tower",
["All stations, Songshan Tower, low visibility procedures in force.","各電台，松山塔台，低能見度程序實施中。"],
["Songshan Tower, out.","松山塔台，通話完畢。"])]}
]);

export const MANIFEST_FILE="atc.json";
/** The tower scenarios on a speech player; `player` also plays other pieces, one at a time. Options: see speech-player.mjs. */
export function createAtc({baseUrl=new URL("../public/audio/atc/",import.meta.url).href,...options}={}){
const player=createPlayer(options);
return {
scenarios:SCENARIOS,
disclaimer:DISCLAIMER_ZH,
player,
// Id of what is playing, or null.
get playing(){return player.playing;},
// Call from a user gesture: the audio context is unlocked here if needed. Never throws.
start(id){
const scenario=SCENARIOS.find(s=>s.id===id);
if(!scenario){player.stop();player.notice("Unknown scenario.","找不到這個通話情境。");return false;}
return player.play(scenario,{baseUrl,manifestFile:MANIFEST_FILE,bus:"atc",roles:ROLES});
},
stop:player.stop,
dispose:player.dispose
};
}
