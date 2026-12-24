// SPDX-License-Identifier: GPL-2.0-only
// What the long frame-rate test says: one line a minute, whether it became slower, and the text to be sent on by hand.
// A web page cannot read the temperature; it only sees that the same picture takes longer than at the start.
import {benchmarkVerdict} from "./guide.mjs";

/** ENOUGH: fewer minutes do not show what heat does. SHORTEST: a part with fewer seconds is listed but not judged. */
export const MINUTES=15,PART_SECONDS=60,ENOUGH=10,SHORTEST=30;
const ENDS=2; // so many parts at the start and at the end are compared
const STABLE=benchmarkVerdict({samples:1e4,avgFps:60,p1Fps:60});
const sum=(list,f)=>list.reduce((n,x)=>n+f(x),0),two=n=>String(n).padStart(2,"0");
const spanText=s=>Math.floor(s/60)+" 分 "+two(Math.floor(s%60))+" 秒";
/** Several parts as one: frames by time, the slowest 1% as the mean of the parts, the lowest sharpness. */
function together(parts){
  const frames=sum(parts,p=>p.samples),ms=sum(parts,p=>p.samples*1000/p.avgFps);
  return {avgFps:1000*frames/ms,p1Fps:sum(parts,p=>p.p1Fps)/parts.length,jsMs:sum(parts,p=>p.jsMs)/parts.length,minScale:Math.min(...parts.map(p=>p.minScale))};
}
/** In what a part, or some together, is slower than the start. */
function signs(p,start){
  const found=[];
  if(p.avgFps<start.avgFps*.95)found.push("平均幀率變低");
  if(p.p1Fps<start.p1Fps*.9)found.push("最慢 1% 變慢");
  if(p.minScale<start.minScale-.05)found.push("清晰度變低");
  if(p.jsMs>start.jsMs*1.25&&p.jsMs>start.jsMs+.5)found.push("程式每張花的時間變長");
  return found;
}
/**
 * parts: results of createBenchmarkRun() in performance.mjs, in order. Returns {speed, heat, start, end}: two sentences,
 * and the two ends that were compared, or null for them when there is too little to compare.
 */
export function judge(parts){
  const whole=parts.filter(p=>p.seconds>=SHORTEST&&p.samples>1),nth=p=>parts.indexOf(p)+1;
  if(!whole.length)return {speed:"時間太短，沒有結論。",heat:"至少要跑 "+ENOUGH+" 分鐘，才看得出發熱後會不會變慢。",start:null,end:null};
  const slow=whole.filter(p=>benchmarkVerdict(p)!==STABLE),lowest=Math.min(...whole.map(p=>p.minScale));
  const sharp=(lowest<.995?"清晰度曾降到 "+lowest.toFixed(2)+" 倍":"清晰度沒有降")+(whole.length<parts.length?"（不到 "+SHORTEST+" 秒的段不算）":"");
  const worst=slow.reduce((a,b)=>!a||b.p1Fps<a.p1Fps?b:a,null);
  const speed=slow.length?whole.length+" 段中有 "+slow.length+" 段沒有穩定 60 幀，最差的是第 "+nth(worst)+" 段；"+sharp+"。":"每一段都穩定 60 幀，"+sharp+"。";
  if(whole.length<2*ENDS)return {speed,heat:"時間太短，看不出發熱後會不會變慢，請跑滿 "+ENOUGH+" 分鐘。",start:null,end:null};
  const start=together(whole.slice(0,ENDS)),end=together(whole.slice(-ENDS)),atEnd=signs(end,start),MAYBE="。可能是發熱，也可能是手機同時在忙別的。";
  // Heat may come and go: two parts in a row that are slower count too, and so does the very last one. One in between does not; `speed` names it.
  const slower=whole.slice(ENDS).filter(p=>signs(p,start).length),run=slower.filter(p=>slower.some(q=>Math.abs(whole.indexOf(p)-whole.indexOf(q))===1));
  const enough=sum(whole,p=>p.seconds)>=ENOUGH*60-5;
  let heat;
  if(atEnd.length)heat="有降速的跡象，最後 "+ENDS+" 段比開頭："+atEnd.join("、")+MAYBE;
  else if(run.length)heat="中途有降速的跡象，後來恢復：第 "+run.map(nth).join("、")+" 段比開頭"+[...new Set(run.flatMap(p=>signs(p,start)))].join("、")+MAYBE;
  else if(slower.includes(whole.at(-1)))heat="只有最後一段比開頭"+signs(whole.at(-1),start).join("、")+"，看不出會不會繼續變慢，請再測一次。";
  else heat=enough?"和開頭相比，後面沒有明顯變慢。":"到目前沒有明顯變慢，但還不到 "+ENOUGH+" 分鐘，不能說明發熱後的表現。";
  return {speed,heat,start,end};
}
/** While it runs. */
export function progressText(parts,seconds){
  const last=parts.at(-1);
  return "測試中："+spanText(seconds)+"／"+MINUTES+" 分鐘。請把手機放著，不要碰畫面，也不要切到別的 App。"
    +(last?"\n上一段：平均 "+last.avgFps.toFixed(1)+" 幀，最慢 1% 為 "+last.p1Fps.toFixed(1)+" 幀":"");
}
/**
 * The whole text. about: {began: Date, reason: why it ended early or "", scene: hour and weather in words, place, tier,
 * width, height, gpu}; the last five are what the 3D view tells at the end, if it still could.
 */
export function reportText(parts,{began,reason="",scene="",place,tier,width,height,gpu}={}){
  const {speed,heat,start,end}=judge(parts),line=(name,p)=>name+"："+p.avgFps.toFixed(1)+"／"+p.p1Fps.toFixed(1);
  const rest=p=>"／"+p.minScale.toFixed(2)+"／"+p.jsMs.toFixed(1);
  return ["A320 網頁駕駛艙：長時間幀率測試",
    (began?began.getMonth()+1+" 月 "+began.getDate()+" 日 "+two(began.getHours())+":"+two(began.getMinutes())+" 開始，":"")+"跑了 "+spanText(sum(parts,p=>p.seconds))+(reason?"（"+reason+"）":""),
    [place&&(place==="outside"?"機外":"機內"),scene,tier&&"畫質 "+tier,width&&"結束時解析度 "+width+"×"+height].filter(Boolean).join("，"),
    "",speed,heat,"",
    "每段：平均幀率／最慢 1%／掉幀／清晰度倍率／程式毫秒",
    ...parts.map((p,i)=>line("第 "+(i+1)+" 段"+(Math.abs(p.seconds-PART_SECONDS)>5?"（"+Math.round(p.seconds)+" 秒）":""),p)+"／"+p.droppedPct.toFixed(1)+"%"+rest(p)),
    ...start?[line("開頭 "+ENDS+" 段",start)+rest(start),line("最後 "+ENDS+" 段",end)+rest(end)]:[],
    "",gpu||"","網頁讀不到溫度；本網頁最多 60 幀，看不出還剩多少餘裕。"].join("\n").replace(/\n{3,}/g,"\n\n");
}
