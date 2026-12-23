// SPDX-License-Identifier: GPL-2.0-only
// The automatic test as plain logic: what picture times mean, which steps to run, and the words of the result. No DOM, no GL: runs in node.
export const VERSION="A320 窗外測試 3";
export const LEVELS=Object.freeze(["low","middle","high","extreme"]);
export const LEVEL_TITLES=Object.freeze({low:"低",middle:"中",high:"高",extreme:"極高"});
export const LOADS=Object.freeze([2,3,4,6]); // the whole picture, cockpit stand-in included, drawn so many times
const round=v=>Math.round(v*10)/10;
export const median=a=>a.length?[...a].sort((x,y)=>x-y)[a.length>>1]:0;
/**
 * Which refreshes of the display to draw on so that there are 60 pictures a second, as in the game (createFrameLimiter in performance.mjs).
 * At 120 Hz every second one; so a fast display does not cost twice the work.
 */
export function limiter(target=60){
  const interval=1000/target,slack=Math.min(2.5,interval*.15);let last=-Infinity;
  return now=>{const d=now-last;if(d<interval-slack)return false;last=Math.abs(d-interval)<1.2||d>=interval*2?now:last+interval;return true;};
}
/** Rate the slowest pictures must keep. A display that cannot be divided by 60 (90, 144 Hz) has to show some of them a refresh longer. */
export function slowLimit(refresh=1000/60){const n=Math.max(1,Math.ceil(1000/60/refresh-.2));return Math.min(50,.95*1000/(n*refresh));}
/**
 * runs: lists of ms between pictures. One single slowest picture of each run is set aside (and reported as `longest`): one hiccup of the
 * phone is no proof. {kind, fps, slow, longest, n}; slow: mean rate of the slowest hundredth.
 * kind: "holds"; "stutters": enough on average, but uneven; "drops": not enough; "none": too few pictures to say.
 * runTest adds "broken": the phone did not draw the whole picture (memory, a smaller canvas), so its times prove nothing.
 */
export function judge(runs,refresh=1000/60){
  let longest=0;const all=[];for(const r of runs){const s=[...r].sort((a,b)=>b-a);longest=Math.max(longest,s[0]||0);all.push(...(s.length>5?s.slice(1):s));}
  if(all.length<5)return {kind:"none",fps:all.length?round(1000*all.length/all.reduce((a,b)=>a+b,0)):0,slow:0,longest:round(longest),n:all.length};
  all.sort((a,b)=>b-a);const k=Math.max(1,Math.round(all.length/100)),fps=1000*all.length/all.reduce((a,b)=>a+b,0),slow=1000*k/all.slice(0,k).reduce((a,b)=>a+b,0);
  return {kind:fps<58?"drops":slow<slowLimit(refresh)?"stutters":"holds",fps:round(fps),slow:round(slow),longest:round(longest),n:all.length};
}
const holds=j=>j?.kind==="holds";
const middle=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(s[(n-1)>>1]+s[n>>1])/2:0;};
/** What one picture of everything outside plus the stand-in may cost, so that the real game still has time for the rest. */
export const TARGET=Object.freeze({normal:9,fine:12});
/** Old and new are the same view at the same second: brightness of 8 x 8 parts, 0..255. In software 0.1 to 2.5 apart; far more means that a part is missing. */
export const ALIKE=10;
export const apart=(a,b)=>a&&b&&a.length===b.length?a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length:0;
/**
 * diffs: ms saved in each round, a and b measured right after each other. A gain counts only if the rounds agree on its sign (one of five or
 * more may not), it is 0.2 ms or more, and more than twice the uncertainty that the scatter of the rounds leaves; otherwise nobody can say.
 */
export function pairOf(rounds){
  const d=rounds.map(([a,b])=>a-b),m=middle(d);if(!d.length)return null;
  const same=d.filter(x=>Math.sign(x)===Math.sign(m)).length,doubt=2*1.86*middle(d.map(x=>Math.abs(x-m)))/Math.sqrt(d.length),clear=d.length>1&&Math.abs(m)>=Math.max(.2,doubt)&&same>=d.length-(d.length>4?1:0);
  return {saves:round(m),clear,low:round(Math.min(...d)),high:round(Math.max(...d)),n:d.length,a:round(middle(rounds.map(r=>r[0]))),b:round(middle(rounds.map(r=>r[1])))};
}
/** Mixed order for one round: forwards, backwards, from the middle outwards ... so that no pair always comes first or last. */
export function orderOf(n,k){const i=Array.from({length:n},(_,i)=>i);if(k%4===1)i.reverse();else if(k%4===2)i.sort((a,b)=>Math.abs(a-n/2+.2)-Math.abs(b-n/2+.2));else if(k%4===3)i.sort((a,b)=>Math.abs(b-n/2+.2)-Math.abs(a-n/2+.2));return i;}
/**
 * bench: {refresh() -> ms; load(ids, level) -> {failed:[]}; size(s); scene(name); make(settings): how the picture is made from now on;
 *   play({times, warm, ms}) -> {gaps, cpu, gpu}; timed(ms) -> ms for one picture without waiting, 0 if it failed; glance() -> 64 brightnesses of the last of them; fault(); memory(); free(); stop(); now()}.
 * ways: {old, fresh}: settings. pairs: [{id, title, from: "old"|"new", set}]. scenes: {main, dry, more: [{id, title, free}]}; free: without the flight deck, so the target does not apply.
 * Everything runs at the amount "middle", loaded once: old and new share it, so changing to and fro costs nothing.
 */
export async function runTest(bench,{sizes,ways,pairs,scenes,say=()=>{},onRow=()=>{},limit=265000,soak=20000,rounds=[6,4]}){
  const out={refresh:0,base:[],last:[],rows:[],pairs:[],fixed:[],scenes:[],high:null,stopped:"",left:0,seconds:0},t0=bench.now(),late=(x=limit)=>bench.now()-t0>x&&(out.late=true),ended=()=>out.stopped||(out.stopped=bench.stop()||"");
  const fault=()=>bench.fault?.()||"",make=w=>bench.make(ways[w]||w);
  const measure=async(times,ms=2000,warm=450)=>{
    const a=await bench.play({times,warm,ms});let runs=[a.gaps],j=judge(runs,out.refresh);
    if(!holds(j)&&j.fps>=54&&!bench.stop()){const b=await bench.play({times,warm:150,ms});runs.push(b.gaps);j=judge(runs,out.refresh);} // close call: once more, both count
    if(runs.length>1&&j.kind==="stutters"&&!bench.stop()){ // a phone does other things now and then: a third time, and two good ones of three will do
      const c=await bench.play({times,warm:150,ms});runs.push(c.gaps);j=judge(runs,out.refresh);if(j.kind==="stutters"&&runs.filter(r=>holds(judge([r],out.refresh))).length>1)j={...j,kind:"holds",patchy:true};}
    const why=fault();if(why)j={...j,kind:"broken",why};
    return {...j,cpu:round(a.cpu||0),...(a.gpu>0?{gpu:round(a.gpu)}:{})};
  };
  /** Does it hold 60, and how many times over? */
  const hold=async(row,top=LOADS)=>{row.one=await measure(1);if(ended())return;if(holds(row.one)){row.times=1;for(const k of top){const j=await measure(k,1300,300);if(ended()&&!holds(j))break;(row.loads||=[]).push([k,j.kind,j.fps]);if(!holds(j))break;row.times=k;if(ended())break;}}
    if(row.times&&row.ms*row.times>1.6*1000/60)row.odd=true;};
  /** ms of old and new in turns: O N N O O N ... */
  const both=async(scene,size,n,ms=300)=>{const r=[],far=[];for(let i=0;i<n&&!ended();i++){const [x,y]=i&1?["new","old"]:["old","new"];make(x);const p=await bench.timed(ms),g=bench.glance?.();if(ended())break;make(y);const q=await bench.timed(ms);if(!p||!q)break;far.push(apart(g,bench.glance?.()));r.push(i&1?[q,p]:[p,q]);}
    const unlike=middle(far),why=fault()||(unlike>ALIKE?"新舊畫面差太多":"");if(!r.length&&why)out.trouble=why;const p=pairOf(r),o={};for(const [i,w] of ["old","new"].entries()){o[w]={way:w,scene,size,ms:p?round(middle(r.map(x=>x[i]))):null};if(why)o[w].broken=why;if(p&&w==="new")o[w].unlike=round(unlike);if(p)out.rows.push(o[w]);}if(p)onRow(out);return o;};
  say("量螢幕更新率");await bench.load([],"low");bench.scene("main");make("old");out.refresh=await bench.refresh();if(ended())return finish();
  if(out.refresh>1000/50){out.stopped="slow-display";return finish();}
  const base=async(list,name)=>{await bench.load([],"low");bench.scene("main");make("old");for(const s of sizes){bench.size(s);say(`${name}：${s.title}`);const row={size:s.id,ms:round(await bench.timed(450))||null};if(list===out.base&&!ended())await hold(row,s===sizes[0]?LOADS:[]);const why=fault();if(why)row.one={kind:"broken",why,fps:0,slow:0};list.push(row);if(ended())return;}};
  await base(out.base,"只有座艙替身");if(ended())return finish();
  say("準備窗外");const made=await bench.load(["city","sky","weather"],"middle");out.mb=round(bench.memory());if(ended())return finish();
  if(made.failed.length){out.failed=made.failed;return finish();}
  bench.scene("main");make("old");await bench.timed(200);make("new");await bench.timed(200); // the driver finishes its shaders at the first use
  for(const [i,s] of sizes.entries()){
    out.where=`雨夜 1,000 呎，${s.title}`;bench.size(s);bench.scene("main");say(`原本和新版輪流：${s.title}`);const o=await both("main",s.id,i?3:4);if(ended()||!o.old.ms)break;
    for(const w of i?["old","new"]:["new","old"]){make(w);say(`${w==="old"?"原本":"新版"}，守得住嗎：${s.title}`);await hold(o[w]);onRow(out);if(ended())break;}if(ended())break;
    // every change alone, always next to what it is compared with
    const got=pairs.map(()=>[]),N=rounds[i];for(let k=0;k<N&&!ended()&&!late(i?200000:125000);k++)for(const j of orderOf(pairs.length,k)){const p=pairs[j];if(p.once&&k>1)continue;if(ended()||late(i?200000:125000))break;say(`一項一項比（${k+1}/${N}）：${p.title}`);
      const A=ways[p.from],B={...A,...p.set},turn=(k+j)&1;make(turn?B:A);const x=await bench.timed(300);if(ended())break;make(turn?A:B);const y=await bench.timed(300);if(ended())break;if(x&&y)got[j].push(turn?[y,x]:[x,y]);}
    const why=fault();pairs.forEach((p,j)=>{const r=pairOf(got[j]);if(!r)return;if(p.fixed)out.fixed.push({size:s.id,way:p.from,ms:r.b});else out.pairs.push({id:p.id,title:p.title,from:p.from,size:s.id,...r,...(why?{broken:why}:{})});});onRow(out);if(ended())break;
  }
  if(!ended())for(const [i,s] of sizes.entries()){out.where=`${scenes.dry.title}，${s.title}`;bench.size(s);bench.scene(scenes.dry.id);say(`${scenes.dry.title}：${s.title}`);const o=await both(scenes.dry.id,s.id,2);if(ended()||!o.old.ms)break;if(!i)for(const w of ["old","new"]){make(w);await hold(o[w],w==="new"?LOADS:LOADS.slice(0,1));onRow(out);if(ended())break;}if(ended())break;}
  if(!ended()){bench.size(sizes[0]);for(const c of scenes.more){if(ended()||late(235000))break;out.where=c.title;bench.scene(c.id);say(c.title);const o=await both(c.id,sizes[0].id,2);if(ended()||!o.new.ms)break;make("new");o.new.one=await measure(1,1500,300);const why=fault();if(why)o.new.one={...o.new.one,kind:"broken",why};onRow(out);}
    for(const s of sizes.slice(1)){if(ended())break;bench.size(s);for(const c of scenes.more){if(ended()||late(240000))break;out.where=`${c.title}，${s.title}`;bench.scene(c.id);say(out.where);const o=await both(c.id,s.id,2);if(ended()||!o.new.ms)break;}}bench.size(sizes[0]);}
  if(!ended()&&!late(245000)){out.where="連續 20 秒";bench.scene("main");make("new");say("新版連續 20 秒");const a=await bench.play({times:1,warm:500,ms:soak});if(a.gaps.length>20)out.soak=judge([a.gaps],out.refresh);onRow(out);}
  if(!ended()){out.left+=await bench.free();await base(out.last,"最後再量一次開頭");}
  // a strong phone: is the next amount possible too?
  const roomy=out.rows.find(x=>x.way==="new"&&x.scene==="main"&&x.size===sizes.at(-1).id);
  if(!ended()&&roomy?.times>=2&&!late(230000)){out.where="數量「高」";say("這支手機很快，再試「高」");const m=await bench.load(["city","sky","weather"],"high");if(!m.failed.length&&!ended()){bench.scene("main");bench.size(sizes[0]);make("new");await bench.timed(200);const row={ms:round(await bench.timed(400))};if(!ended())await hold(row);const why=fault();if(why&&row.one)row.one={...row.one,kind:"broken",why};if(row.one)out.high=row;}}
  if(!out.stopped)delete out.where;return finish();
  async function finish(){make("old");out.left+=await bench.free();out.seconds=Math.round((bench.now()-t0)/1000);return out;}
}
export const rowOf=(r,way,scene,size)=>r.rows.find(x=>x.way===way&&x.scene===scene&&x.size===size);
/** Slower at the end than at the start, in per cent, from the unlimited picture time of the same picture; null if not measured. */
export function heat(r){const v=[];for(const b of r.last){const a=r.base.find(x=>x.size===b.size);if(a?.ms>0&&b.ms>0)v.push(100*(b.ms/a.ms-1));}return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):null;}
export const STOPS=Object.freeze({
  hidden:"測試中離開了這一頁，或螢幕關了，所以提早停止。",
  lost:"手機把 3D 畫面收走了，可能是繪圖記憶體不夠；停下的那一段不能用。",
  user:"你按了停止。",
  error:"程式發生錯誤，所以提早停止。",
  "slow-display":"這支手機現在每秒只更新畫面不到 50 次，多半是省電模式。請關掉省電模式再測一次。"
});
/** The dearest scene of the new way in one size: {ms, title, complete}. The target is meant for the worst one, whichever that is on this phone. */
export function worst(r,size,scenes){
  const all=[{id:"main",title:"雨夜 1,000 呎"},scenes.dry,...scenes.more].filter(c=>!c.free),got=all.map(c=>({...c,row:rowOf(r,"new",c.id,size)})).filter(c=>c.row?.ms>0).sort((a,b)=>b.row.ms-a.row.ms);
  return got.length?{id:got[0].id,title:got[0].title,ms:got[0].row.ms,complete:got.length===all.length,whole:got.every(c=>!c.row.broken)}:null;
}
/** {headline, good, lines}: the result in plain words. */
export function words(r,sizes,scenes){
  const [a,b]=sizes,O=rowOf(r,"old","main",a.id),N=rowOf(r,"new","main",a.id),N2=b&&rowOf(r,"new","main",b.id),lines=[],W=worst(r,a.id,scenes),W2=b&&worst(r,b.id,scenes),fit=(w,s)=>w?.whole&&w.ms<=TARGET[s.id];let headline,good=false;
  if(r.failed?.length)headline=`窗外沒有準備好：${r.failed.join("、")}。`;
  else if(!N?.ms||!O?.ms)headline=r.trouble?`沒有量成，因為${r.trouble}。`:"測試沒有跑完，還不能下結論。";
  else if(N.broken)headline=`新版沒有畫完整（${N.broken}），不能下結論。`;
  else{const ok=fit(W,a),ok2=fit(W2,b),all=W.complete&&(!b||W2?.complete),steady=r.rows.every(x=>x.way!=="new"||!x.one||holds(x.one));good=ok&&(!b||ok2)&&all&&steady;
    headline=`雨夜一張畫面：原本 ${O.ms} 毫秒，新版 ${N.ms} 毫秒。`+(!W.whole||W2&&!W2.whole?"有場景沒有畫完整，還不能說有沒有達到目標。":!ok?W.id==="main"?`還沒達到目標（${TARGET[a.id]} 毫秒以內）。`:`但「${W.title}」要 ${W.ms} 毫秒，還沒達到目標（${TARGET[a.id]} 毫秒以內）。`:W2&&!ok2?`一般解析度達到目標，精細還沒有（最重的「${W2.title}」要 ${W2.ms} 毫秒，目標 ${TARGET[b.id]}）。`:!all?"量到的都達到目標，但沒有全部量完。":`每個場景、兩種解析度都達到目標（${TARGET[a.id]} 和 ${TARGET[b.id]} 毫秒以內）。`);
    if(W.id!=="main")lines.push(`新版最重的是「${W.title}」：${W.ms} 毫秒。`);}
  if(r.stopped)lines.push(STOPS[r.stopped]+(r.where?`停在：${r.where}。`:"")+(r.rows.length?"前面量到的結果仍然有效。":""));
  for(const s of sizes){const o=rowOf(r,"old","main",s.id),n=rowOf(r,"new","main",s.id),say=x=>!x?.one?"沒量":holds(x.one)?x.times>1?`同一個畫面畫 ${x.times} 次仍有 60 幀`:"守住 60 幀，但畫兩次不行":x.one.kind==="broken"?`沒畫完整（${x.one.why}）`:`守不住（${x.one.fps} 幀）`;if(o?.one||n?.one)lines.push(`${s.title}：原本${say(o)}；新版${say(n)}。`);}
  for(const c of [scenes.dry]){const o=rowOf(r,"old",c.id,a.id),n=rowOf(r,"new",c.id,a.id);if(o?.ms&&n?.ms)lines.push(`${c.title}：原本 ${o.ms} 毫秒，新版 ${n.ms} 毫秒。`);}
  for(const c of scenes.more){const n=rowOf(r,"new",c.id,a.id);if(n?.one&&!holds(n.one))lines.push(`注意：「${c.title}」新版只有 ${n.one.fps} 幀。`);}
  const best=r.pairs.filter(p=>p.from==="old"&&p.size===a.id&&p.clear&&p.saves>0).sort((x,y)=>y.saves-x.saves).slice(0,3);if(best.length)lines.push(`省最多的是：${best.map(p=>`${p.title}（${p.saves} 毫秒）`).join("、")}。`);
  const dear=r.pairs.filter(p=>p.from==="old"&&p.clear&&p.saves<0);if(dear.length)lines.push(`反而變慢的：${[...new Set(dear.map(p=>p.title))].join("、")}。`);
  if(r.high?.one)lines.push(`數量「高」的新版：一張 ${r.high.ms} 毫秒，${holds(r.high.one)?`守住 60 幀${r.high.times>1?`，畫 ${r.high.times} 次也可以`:""}`:"守不住 60 幀"}。`);
  if(r.base[0]?.one&&!holds(r.base[0].one))lines.push("連沒有窗外、只有座艙替身時都守不住，所以問題不只在窗外：可能是省電模式、手機發燙，或別的程式在忙。");
  const broken=[...new Set([...r.rows,...r.pairs].map(x=>x.broken).filter(Boolean))];if(broken.length)lines.push(`有些段落沒有畫完整，毫秒不能信：${broken.join("；")}。`);
  const far=r.rows.filter(x=>x.unlike>5);if(far.length)lines.push("新舊畫面的明暗差得比預期多，請到「看看」用左右對照看一下，並拍一張。");
  if([...r.base,...r.rows].some(x=>x.odd))lines.push("有些段落兩種量法對不上：畫面看起來準時，但不等螢幕時一張要更久。這支瀏覽器的餘裕請打折看。");
  if([...r.base,...r.rows].some(x=>x.one?.patchy))lines.push("有些段落偶爾掉一兩張，量了三次，其中兩次守住，所以算守住。");
  if(r.turned)lines.push(`測試中手機轉了 ${r.turned} 次方向，那一段可能因此變差。`);
  if(r.soak)lines.push(`新版連續畫 ${Math.round(r.soak.n/Math.max(1,r.soak.fps))} 秒：平均 ${r.soak.fps} 幀，最慢的 1% 是 ${r.soak.slow} 幀。`);
  const h=heat(r);if(h!==null)lines.push(h>=15?`最後再量一次開頭，慢了 ${h}%，很可能是發熱降速。`:h<=-15?`最後再量一次開頭，反而快了 ${-h}%：手機當時把速度調高了，這次看不出發熱。`:"最後再量一次開頭，速度差不多；幾分鐘內看不出發熱降速。");
  if(r.late)lines.push("時間到了，有些項目沒有測或少量了幾次。");return {headline,good,lines};
}
const MARK={holds:"",stutters:"頓",drops:"慢",none:"?",broken:"缺"};
/** Short enough for one photograph of the screen. */
export function report(r,{gpu,browser,screen,sizes,scenes}){
  const o=[`${VERSION}｜${gpu}｜${browser}`,`${screen}｜每秒更新 ${r.refresh?Math.round(1000/r.refresh):"?"} 次`,`數量「中」，座艙替身開著；ms＝一張（不等螢幕），×＝同一畫面畫幾次仍有 60 幀`];
  const cell=x=>!x?.ms?"?":`${x.ms}${x.broken?"缺":""}${x.one?holds(x.one)?`×${x.times||1}`:`${MARK[x.one.kind]}(${x.one.fps}/${x.one.slow})`:""}${x.odd?"?":""}${x.one?.gpu?`[GPU ${x.one.gpu}]`:""}`;
  const gain=p=>`${p.title}${p.clear?`${p.saves>=0?"−":"+"}${Math.abs(p.saves)}`:"≈0"}${p.broken?"缺":""}`;
  for(const s of sizes){
    const b=r.base.find(x=>x.size===s.id),e=r.last.find(x=>x.size===s.id);if(!b)continue;o.push(`■${s.width}×${s.height}　目標 ≤${TARGET[s.id]}｜替身 ${b.ms??"?"}${b.times>1?`×${b.times}`:""}${e?.ms?`→尾 ${e.ms}`:""}`);
    for(const c of [{id:"main",title:"雨夜 1,000 呎"},scenes.dry,...scenes.more]){const x=rowOf(r,"old",c.id,s.id),n=rowOf(r,"new",c.id,s.id);if(x||n)o.push(` ${c.title}：原 ${cell(x)}｜新 ${cell(n)}`);}
    const f=["old","new"].map(w=>r.fixed.find(x=>x.size===s.id&&x.way===w)?.ms);if(f[0]||f[1])o.push(` 幾乎不上色時：原 ${f[0]??"?"}｜新 ${f[1]??"?"}`);
    const P=r.pairs.filter(p=>p.size===s.id),A=P.filter(p=>p.from==="old"),B=P.filter(p=>p.from==="new");if(A.length)o.push(` 原本只改一項：${A.map(gain).join("｜")}`);if(B.length)o.push(` 新版再改：${B.map(gain).join("｜")}`);
  }
  if(r.high?.one)o.push(`「高」新版：${cell(r.high)}`);
  if(r.soak)o.push(`新版連續：${r.soak.fps}/${r.soak.slow}${MARK[r.soak.kind]}`);
  const cpu=r.rows.filter(x=>x.one?.cpu),most=w=>{const v=cpu.filter(x=>x.way===w).map(x=>x.one.cpu);return v.length?Math.max(...v):"?";},longest=Math.max(0,...r.rows.map(x=>x.one?.longest||0)),h=heat(r);
  const u=r.rows.filter(x=>x.unlike!==undefined).map(x=>x.unlike);if(u.length&&Math.max(...u)>0)o.push(`新舊明暗最多差 ${Math.max(...u)}（滿分 255）`);
  if(r.trouble)o.push("沒有量成："+r.trouble);
  if(r.mb)o.push(`貼圖 ${r.mb} MB｜程式 原 ${most("old")} 新 ${most("new")}ms｜最長停頓 ${Math.round(longest)}ms`);
  if(r.failed?.length)o.push("無法準備："+r.failed.join("、"));
  o.push(`${h===null?"尾段沒量":h<0?`尾段快 ${-h}%`:`尾段慢 ${h}%`}｜${r.seconds?`共 ${r.seconds} 秒`:"沒有跑完"}${r.left?`｜${r.left} 項沒釋放`:""}${r.stopped?`｜中斷：${r.stopped}${r.where?" "+r.where:""}`:""}${r.turned?`｜轉向 ${r.turned} 次`:""}${r.late?"｜時間到":""}`);
  return o.join("\n");
}
