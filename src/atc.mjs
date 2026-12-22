// SPDX-License-Identifier: GPL-2.0-only
// Scripted radio demonstration for a parked aircraft. Not real ATC: call sign, clearance,
// squawk and weather values are invented, and no real frequency is stated anywhere.
// scripts/build-atc.mjs renders the audio from SCENARIOS, so subtitles and speech share one source.

export const DISCLAIMER_ZH="預錄腳本示範，非真實塔台通話；呼號、許可、應答機碼與氣象數值皆為虛構，不可用於航行。";

// voice: key used by the build script. label: shown to the user, always marked as a demonstration.
export const ROLES=Object.freeze({
atis:Object.freeze({voice:"atis",label:"示範・松山 ATIS"}),
delivery:Object.freeze({voice:"delivery",label:"示範・松山許可頒發"}),
ground:Object.freeze({voice:"ground",label:"示範・松山地面管制"}),
tower:Object.freeze({voice:"tower",label:"示範・松山塔台"}),
pilot:Object.freeze({voice:"pilot",label:"示範・DEMOAIR 320 機組"}),
system:Object.freeze({voice:null,label:"系統"})
});

const freeze=v=>{if(v&&typeof v==="object"){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const line=(id,role,...cues)=>({id,role,cues:cues.map(([en,zh])=>({en,zh}))});
const atis=(weather,title,conditions,dewpoint)=>({
id:"atis-"+weather,title,channel:"ATIS",weather,
description:"模擬的機場資訊通播。沒有報時，因為本站時間可自由調整。",
lines:[line("atis-"+weather,"atis",
["Simulated broadcast. Songshan Airport, information Alfa.","模擬通播。松山機場，資訊 Alfa。"],
["Runway in use, 10. Wind 090 degrees, 4 knots.","使用跑道 10。風向 090 度，風速 4 節。"],
...conditions,
["Temperature 18, dewpoint "+dewpoint+". QNH 1015.","溫度 18 度，露點 "+dewpoint+" 度。QNH 1015。"],
["Acknowledge information Alfa on first contact.","首次聯絡時，請告知已收到資訊 Alfa。"])]
});

// Wind, temperature, QNH and runway are the same in every scenario so that they never contradict each other.
export const SCENARIOS=freeze([
atis("clear","ATIS 通播（晴朗）",[["CAVOK.","雲幕與能見度良好（CAVOK）。"]],12),
atis("cloudy","ATIS 通播（多雲）",[["Visibility 10 kilometres. Broken, 3000 feet.","能見度 10 公里。裂雲，雲底 3000 呎。"]],15),
atis("rain","ATIS 通播（降雨）",[["Visibility 5 kilometres, moderate rain. Overcast, 2000 feet.","能見度 5 公里，中雨。密雲，雲底 2000 呎。"]],17),
atis("fog","ATIS 通播（起霧）",[["Visibility 500 metres, fog.","能見度 500 公尺，有霧。"],["Low visibility procedures in force.","低能見度程序實施中。"]],18),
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
line("clearance-1","pilot",["Songshan Delivery, DEMOAIR 320, on stand, information Alfa, request clearance to Kinmen.","松山許可頒發，DEMOAIR 320，在停機位，已收到資訊 Alfa，請求前往金門的許可。"]),
line("clearance-2","delivery",
["DEMOAIR 320, cleared to Kinmen, flight planned route, runway 10.","DEMOAIR 320，許可前往金門，依飛航計畫航路，跑道 10。"],
["Climb to 5000 feet, squawk 2341.","爬升至 5000 呎，應答機 2341。"]),
line("clearance-3","pilot",
["Cleared to Kinmen, flight planned route, runway 10.","許可前往金門，依飛航計畫航路，跑道 10。"],
["Climb to 5000 feet, squawk 2341, DEMOAIR 320.","爬升至 5000 呎，應答機 2341，DEMOAIR 320。"]),
line("clearance-4","delivery",["DEMOAIR 320, readback correct. Contact Songshan Ground for start up.","DEMOAIR 320，複誦正確。開車請聯絡松山地面。"]),
line("clearance-5","pilot",["Contact Songshan Ground for start up, DEMOAIR 320.","開車聯絡松山地面，DEMOAIR 320。"])
]},
{id:"startup-hold",title:"請求開車（等待）",channel:"地面管制",weather:null,
description:"請求開車，但因航情須等待，情境停在等待。",
lines:[
line("startup-hold-1","pilot",["Songshan Ground, DEMOAIR 320, on stand, information Alfa, QNH 1015, request start up.","松山地面，DEMOAIR 320，在停機位，已收到資訊 Alfa，QNH 1015，請求開車。"]),
line("startup-hold-2","ground",
["DEMOAIR 320, Songshan Ground, stand by for start up.","DEMOAIR 320，松山地面，開車請等待。"],
["Expect 15 minutes delay due traffic.","因航情，預計延誤 15 分鐘。"]),
line("startup-hold-3","pilot",["Standing by for start up, DEMOAIR 320.","等待開車許可，DEMOAIR 320。"])
]},
{id:"startup-approved",title:"請求開車（核准）",channel:"地面管制",weather:null,
description:"請求開車並獲得核准。許可不會改變飛機狀態；啟動前仍要由地勤確認引擎周圍淨空。",
lines:[
line("startup-approved-1","pilot",["Songshan Ground, DEMOAIR 320, on stand, information Alfa, request start up.","松山地面，DEMOAIR 320，在停機位，已收到資訊 Alfa，請求開車。"]),
line("startup-approved-2","ground",["DEMOAIR 320, Songshan Ground, start up approved, QNH 1015.","DEMOAIR 320，松山地面，核准開車，QNH 1015。"]),
line("startup-approved-3","pilot",["Start up approved, QNH 1015, DEMOAIR 320.","核准開車，QNH 1015，DEMOAIR 320。"])
]},
{id:"ground-info",title:"離場資訊",channel:"地面管制",weather:null,
description:"向地面管制詢問離場資訊。飛機仍停在停機位，沒有滑行許可。",
lines:[
line("ground-info-1","pilot",["Songshan Ground, DEMOAIR 320, request departure information.","松山地面，DEMOAIR 320，請求離場資訊。"]),
line("ground-info-2","ground",
["DEMOAIR 320, Songshan Ground, departure runway 10, wind 090 degrees, 4 knots.","DEMOAIR 320，松山地面，離場跑道 10，風向 090 度，風速 4 節。"],
["QNH 1015, temperature 18.","QNH 1015，溫度 18 度。"]),
line("ground-info-3","pilot",["Runway 10, QNH 1015, DEMOAIR 320.","跑道 10，QNH 1015，DEMOAIR 320。"])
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
const GAP_S=.55,NOTICE_S=2.5,UNLOCK_LIMIT_S=4,LOAD_LIMIT_S=12,LEAD_S=.02;

const estimate=cue=>.8+cue.en.length*.075;
// Cue start times and length of one transmission: measured values if available, else scaled estimates.
export function timing(clip,cues,actual){
const valid=clip&&Number.isFinite(clip.duration)&&Array.isArray(clip.cues)&&clip.cues.length===cues.length&&clip.cues.every(Number.isFinite);
if(valid)return {duration:actual||clip.duration,starts:clip.cues};
const lengths=cues.map(estimate),sum=lengths.reduce((a,b)=>a+b,0),duration=actual||sum;
let at=0;
return {duration,starts:lengths.map(v=>{const t=at*duration/sum;at+=v;return t;})};
}

export function createAtc({audio,onSubtitle,onEnd,baseUrl=new URL("../public/audio/atc/",import.meta.url).href,
fetch:load=(...a)=>globalThis.fetch(...a),setTimer=(f,ms)=>setTimeout(f,ms),clearTimer=t=>clearTimeout(t)}={}){
let run=null,manifest=null,disposed=false;
const call=(f,value)=>{try{f?.(value);}catch(error){console.error("ATC callback failed",error);}};
const show=(role,cue,id)=>call(onSubtitle,{speaker:ROLES[role].label,label:ROLES[role].label,en:cue.en,zh:cue.zh,id,role});
const notice=(en,zh)=>show("system",{en,zh},"notice");

// Everything a run waits on goes through these, so stop() leaves nothing behind.
const after=(r,seconds,f)=>{const t=setTimer(()=>{r.timers.delete(t);if(!r.dead)f();},Math.max(0,seconds*1000));r.timers.add(t);return t;};
const sleep=(r,seconds)=>new Promise(resolve=>after(r,seconds,resolve));
const limit=(r,promise,seconds)=>new Promise((resolve,reject)=>{
const t=after(r,seconds,()=>reject(new Error("timeout")));
const done=f=>v=>{clearTimer(t);r.timers.delete(t);f(v);};
Promise.resolve(promise).then(done(resolve),done(reject));
});

async function getFile(r,name,read){
const response=await load(baseUrl+name,{signal:r.abort.signal});
if(!response.ok)throw new Error(name+": HTTP "+response.status);
return response[read]();
}
const running=()=>{try{const ctx=audio?.ctx;return ctx&&ctx.state==="running"?ctx:null;}catch{return null;}};
async function output(r,unlocked){
if(!running())await limit(r,unlocked,UNLOCK_LIMIT_S).catch(()=>{});
const ctx=running();
if(!ctx)return null;
try{const bus=audio.bus("atc");return bus?{ctx,bus}:null;}catch{return null;}
}
const loadClip=(r,out,id)=>limit(r,getFile(r,id+".mp3","arrayBuffer").then(data=>out.ctx.decodeAudioData(data)),LOAD_LIMIT_S);

function speak(r,{ctx,bus},buffer,item,clip){
return new Promise(resolve=>{
const source=ctx.createBufferSource(),{starts}=timing(clip,item.cues,buffer.duration);
source.buffer=buffer;source.connect(bus);r.source=source;
source.onended=()=>{source.disconnect();r.source=null;if(!r.dead)resolve();};
const begin=ctx.currentTime+LEAD_S;
source.start(begin);
// Follow the audio clock, not wall time: a suspended context also holds the subtitles.
const next=k=>{
show(item.role,item.cues[k],item.id);
if(k+1<starts.length)arm(k+1);
};
const arm=k=>{
const left=begin+starts[k]-ctx.currentTime;
if(left<=.01)next(k);
else after(r,ctx.state==="running"?left:Math.max(left,.25),()=>arm(k));
};
next(0);
});
}
async function caption(r,item,clip){
const {duration,starts}=timing(clip,item.cues);
for(let k=0;k<starts.length;k++){
show(item.role,item.cues[k],item.id);
await sleep(r,(starts[k+1]??duration)-starts[k]);
}
}
async function perform(r,scenario,unlocked){
if(!manifest)limit(r,getFile(r,MANIFEST_FILE,"json"),LOAD_LIMIT_S).then(v=>{manifest=v;},()=>{});
let out=await output(r,unlocked),upcoming=null;
if(r.dead)return;
const silent=async why=>{
console.warn("ATC audio unavailable",why);
out=null;upcoming=null;
notice("Audio unavailable. Subtitles only.","語音無法播放，改為僅顯示字幕。");
await sleep(r,NOTICE_S);
};
if(!out)await silent("no running audio output");
for(let i=0;i<scenario.lines.length;i++){
const item=scenario.lines[i];
let buffer=null;
if(out){
try{buffer=await (upcoming||loadClip(r,out,item.id));}
catch(error){if(r.dead)return;await silent(error);}
if(r.dead)return;
}
const clip=manifest?.clips?.[item.id];
if(buffer){
// Fetch only the next clip while this one plays: small download peak, one decoded clip in reserve.
const following=scenario.lines[i+1];
upcoming=following?loadClip(r,out,following.id):null;
upcoming?.catch(()=>{});
try{await speak(r,out,buffer,item,clip);}
catch(error){if(r.dead)return;await silent(error);await caption(r,item,clip);}
}else await caption(r,item,clip);
if(i+1<scenario.lines.length)await sleep(r,GAP_S);
}
}
function finish(r,reason){
if(r.dead)return;
r.dead=true;run=null;
r.abort.abort();
r.timers.forEach(clearTimer);r.timers.clear();
if(r.source){r.source.onended=null;try{r.source.stop();}catch{}try{r.source.disconnect();}catch{}r.source=null;}
call(onEnd,{id:r.id,reason});
}
const stop=()=>{if(run)finish(run,"stopped");};
return {
scenarios:SCENARIOS,
disclaimer:DISCLAIMER_ZH,
// Id of the running scenario, or null.
get playing(){return run?run.id:null;},
// Call from a user gesture: the audio context is unlocked here if needed. Never throws.
start(id){
if(disposed)return false;
stop();
const scenario=SCENARIOS.find(s=>s.id===id);
if(!scenario){notice("Unknown scenario.","找不到這個通話情境。");return false;}
const r=run={id,dead:false,timers:new Set(),source:null,abort:new AbortController()};
let unlocked=null;
if(!running())try{unlocked=audio?.unlock?.();}catch(error){console.warn("Audio unlock failed",error);}
perform(r,scenario,unlocked).then(()=>finish(r,"completed"),error=>{
if(r.dead)return;
console.error("ATC scenario failed",error);
notice("Radio demonstration interrupted.","通話示範中斷。");
finish(r,"error");
});
return true;
},
stop,
dispose(){stop();disposed=true;}
};
}
