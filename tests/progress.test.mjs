// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {createProgress,openingText,statusText,partText,speedText,timeText} from "../src/progress-logic.mjs";

test("the opening total appears only when all sizes are known",()=>{
  const p=createProgress();let changes=0;p.onChange=()=>changes++;
  p.start("code",{total:30,received:12});p.start("model");p.start("surfaces",{total:1.5e6,received:()=>.5e6});
  assert.equal(p.opening(),null);p.start("model",{total:5e6,received:1e6});
  assert.deepEqual(p.opening(),{total:6.5e6,received:1.5e6},"files are not counted as bytes");assert.equal(changes,4);
  p.done("code");assert.match(openingText(p),/座艙外形與面板。同時：座艙材質/);
});
test("the small status names what is coming, what failed, and what can be done",()=>{
  const p=createProgress();assert.equal(statusText(p),null);
  p.start("airport",{total:4e6,received:1e6});p.start("sharp",{total:4e6,received:1e6});
  assert.deepEqual(statusText(p,{seconds:60}),{text:"機場與清晰圖片下載中",numbers:"2.0／8.0 MB，約 1 分鐘",action:null});
  assert.match(statusText(p,{trouble:"沒有網路"}).text,/沒有網路。會自動繼續/);
  p.fail("airport",new Error("伺服器回應 500"),()=>{});
  assert.deepEqual(statusText(p),{text:"沒有載入成功：機場與停放的飛機。其餘下載中",numbers:"1.0／4.0 MB",action:"retry"},"not only after minutes of other downloads");
  p.done("sharp");assert.deepEqual(statusText(p),{text:"沒有載入成功：機場與停放的飛機",numbers:"",action:"retry"});
  assert.equal(partText(p.get("airport")),"失敗：伺服器回應 500");
  p.done("airport");p.offer("surfaces");assert.deepEqual(statusText(p),{text:"座艙材質與陰影已下載，重新載入 3D 畫面即可套用",numbers:"",action:"apply"});
  p.start("sharp",{total:4e6,received:1e6});assert.deepEqual([statusText(p).action,statusText(p).numbers],["apply","1.0／4.0 MB"]);p.done("sharp");
  p.done("surfaces");assert.equal(statusText(p),null);
  p.fail("controls",new Error("x"));assert.equal(statusText(p).action,null);p.clear();assert.deepEqual(p.list,[]);
});
test("what has arrived in full is not called on its way, also while something is still done with it",()=>{
  const p=createProgress();p.start("sharp",{total:4e6,received:4e6});p.start("airport",{total:2e6,received:2e6});
  assert.deepEqual(statusText(p,{seconds:0}),{text:"機場與清晰圖片已下載，處理中",numbers:"",action:null});assert.equal(partText(p.get("sharp")),"已下載，處理中","the same words as in the list");
  p.fail("airport",new Error("x"),()=>{});assert.equal(statusText(p).text,"沒有載入成功：機場與停放的飛機。其餘已下載，處理中");
  p.start("clouds");assert.equal(statusText(p).text,"沒有載入成功：機場與停放的飛機。其餘下載中","the size is not known yet");
  assert.match(statusText(p,{trouble:"沒有網路"}).text,/沒有網路。會自動繼續$/);
});
test("the aircraft goes first, its crew and the apron do not hide that the airport is still on its way",()=>{
  const p=createProgress();p.start("airport",{total:4e6,received:1e6});p.start("outside",{total:4e6,received:1e6});p.start("crew",{total:1e6,received:0});p.start("apron",{total:1e6,received:0});
  assert.deepEqual(statusText(p),{text:"機外的飛機、地勤人員與車輛下載中",numbers:"1.0／5.0 MB",action:null});
  p.done("outside");assert.deepEqual(statusText(p),{text:"地勤人員與車輛、機場與清晰圖片下載中",numbers:"5.0／10.0 MB",action:null});
  p.done("crew");assert.equal(statusText(p).text,"機場與清晰圖片下載中");
  p.done("airport");assert.deepEqual(statusText(p),{text:"停機坪近景下載中",numbers:"0.0／1.0 MB",action:null},"alone it counts alone");
});
test("sound that is fetched again has no size and does not take the numbers of the others away",()=>{
  const p=createProgress();p.start("sound");assert.deepEqual(statusText(p),{text:"聲音下載中",numbers:"",action:null});
  p.start("sharp",{total:4e6,received:1e6});assert.deepEqual(statusText(p),{text:"清晰圖片下載中",numbers:"1.0／4.0 MB",action:null});
});
test("a part that is gone with the graphics context is not said to be on its way",()=>{
  const p=createProgress();let changes=0;p.start("crew",{total:1e6});p.onChange=()=>changes++;p.forget("crew");p.forget("crew");
  assert.equal(statusText(p),null);assert.deepEqual(p.list,[]);assert.equal(changes,1);
});
test("the diagnostics count program files as files, and never show a bare English message",()=>{
  const p=createProgress();p.start("code",{total:37,received:12});assert.equal(partText(p.get("code")),"下載中 12／37 個檔案");
  p.fail("ground",new TypeError("x is null"));assert.equal(partText(p.get("ground")),"失敗：程式無法處理（x is null）");
});
test("speeds and times are plain",()=>{
  assert.equal(speedText(118e3),"每秒 120 KB");assert.equal(speedText(2.34e6),"每秒 2.3 MB");assert.equal(speedText(null),"");
  assert.equal(timeText(30),"約 30 秒");assert.equal(timeText(90),"約 1 分半");assert.equal(timeText(120),"約 2 分鐘");
});
