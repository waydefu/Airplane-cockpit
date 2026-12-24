// SPDX-License-Identifier: GPL-2.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {MINUTES,PART_SECONDS,judge,progressText,reportText} from "../src/long-bench-logic.mjs";

const part=(more={})=>({avgFps:60,p1Fps:58,droppedPct:.1,samples:3600,jsMs:2,seconds:PART_SECONDS,minScale:1,...more});
const minutes=(n,at=()=>({}))=>Array.from({length:n},(_,i)=>part(at(i)));

test("a phone that keeps its speed for the whole time is said to do so",()=>{
  const {speed,heat}=judge(minutes(MINUTES));
  assert.match(speed,/每一段都穩定 60 幀，清晰度沒有降/);assert.match(heat,/沒有明顯變慢/);
});
test("each sign of slowing down is named, and heat only as one possible reason",()=>{
  for(const [slower,sign] of [[{avgFps:50,samples:3000},"平均幀率變低"],[{p1Fps:40},"最慢 1% 變慢"],[{minScale:.8},"清晰度變低"],[{jsMs:4},"程式每張花的時間變長"]]){
    const {heat}=judge(minutes(MINUTES,i=>i>9?slower:{}));
    assert.equal(heat,"有降速的跡象，最後 2 段比開頭："+sign+"。可能是發熱，也可能是手機同時在忙別的。");
  }
  assert.doesNotMatch(judge(minutes(MINUTES,i=>i<3?{p1Fps:40,minScale:.8}:{})).heat,/有降速/,"faster at the end");
  assert.doesNotMatch(judge(minutes(MINUTES,i=>i===7?{avgFps:30,samples:1800,p1Fps:9}:{})).heat,/降速/,"one bad minute in between");
  assert.match(judge(minutes(MINUTES,i=>i===7?{avgFps:30,samples:1800,p1Fps:9}:{})).speed,/15 段中有 1 段沒有穩定 60 幀，最差的是第 8 段/);
});
test("slowing down that comes and goes, or has just begun, is not denied",()=>{
  const hot=judge(minutes(MINUTES,i=>i>3&&i<13?{avgFps:35,samples:2100,p1Fps:30,minScale:.6}:{})).heat;
  assert.match(hot,/中途有降速的跡象，後來恢復：第 5、6、7、8、9、10、11、12、13 段比開頭平均幀率變低、最慢 1% 變慢、清晰度變低/);
  assert.match(judge(minutes(MINUTES,i=>i===14?{avgFps:55,samples:3300}:{})).heat,/只有最後一段比開頭平均幀率變低/);
  assert.match(judge([...minutes(10),part({seconds:28,samples:560,avgFps:20,p1Fps:9})]).speed,/不到 30 秒的段不算/);
});
test("too little time is no proof that nothing slows down",()=>{
  assert.match(judge([]).speed,/沒有結論/);assert.match(judge([part({seconds:10,samples:600})]).speed,/沒有結論/);
  assert.match(judge(minutes(3)).heat,/時間太短/);assert.match(judge(minutes(9)).heat,/還不到 10 分鐘/);
  assert.match(judge(minutes(10)).heat,/沒有明顯變慢/);assert.match(judge(minutes(6,i=>i>3?{p1Fps:30}:{})).heat,/有降速的跡象/);
  const cut=[...minutes(10),part({seconds:4,samples:9,avgFps:20,p1Fps:5})];assert.doesNotMatch(judge(cut).heat,/有降速/,"the few seconds before the stop are not judged");
});
test("the text has every part, both ends and what the page cannot know",()=>{
  const parts=[...minutes(10,i=>({jsMs:i})),part({seconds:12,samples:720})],began=new Date(2026,0,2,3,4);
  const said=reportText(parts,{began,reason:"中途按了停止",scene:"17:30，多雲",place:"outside",tier:"medium",width:1828,height:822,gpu:"Some GPU"});
  assert.match(said,/1 月 2 日 03:04 開始，跑了 10 分 12 秒（中途按了停止）/);assert.match(said,/機外，17:30，多雲，畫質 medium，結束時解析度 1828×822/);
  for(let i=1;i<=10;i++)assert.match(said,new RegExp("第 "+i+" 段：60\\.0／58\\.0／0\\.1%／1\\.00／"+(i-1)+"\\.0"));
  assert.match(said,/第 11 段（12 秒）/);assert.match(said,/開頭 2 段：60\.0／58\.0／1\.00／0\.5/);assert.match(said,/最後 2 段：60\.0／58\.0／1\.00／8\.5/);
  assert.match(said,/Some GPU/);assert.match(said,/讀不到溫度/);assert.doesNotMatch(said,/undefined|NaN|\n\n\n/);
  assert.doesNotMatch(reportText(minutes(2),{began,reason:"效能測試已取消"}),/undefined|NaN/);
});
test("while it runs it tells how far it is and what the last minute was",()=>{
  assert.match(progressText([],5),/測試中：0 分 05 秒／15 分鐘/);assert.doesNotMatch(progressText([],5),/上一段/);
  assert.match(progressText([part()],65),/1 分 05 秒[^]*上一段：平均 60\.0 幀，最慢 1% 為 58\.0 幀/);
});
