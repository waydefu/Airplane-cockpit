// SPDX-License-Identifier: GPL-2.0-only
// What the picture times mean, the order of the test, and the words of the result. No DOM, no GL: runs in node.
export const VERSION="A320 座艙重用測試 1";
export const WAYS={plain:"原本",reuse:"重用",layers:"重用＋分層",sharp:"重用＋分層＋全解析度"};
const round=(v,n=1)=>{const k=10**n;return Math.round(v*k)/k;};
export const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return n?(s[(n-1)>>1]+s[n>>1])/2:0;};
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
/** Which refreshes of the display to draw on so that there are 60 pictures a second, as in the game. */
export function limiter(target=60){const interval=1000/target,slack=Math.min(2.5,interval*.15);let last=-Infinity;return now=>{const d=now-last;if(d<interval-slack)return false;last=Math.abs(d-interval)<1.2||d>=interval*2?now:last+interval;return true;};}
/**
 * rounds: lists of ms, picture by picture. Every round shows exactly the same pictures, so picture k is compared with picture k of the
 * other rounds: its middle value is what it costs, and a hiccup of the phone in one round drops out. A picture that is dear each time,
 * because the flight deck is made anew in it, stays. {mid, mean, slow: mean of the slowest hundredth, longest: of all, each: mean of every round}.
 */
export function stats(rounds){
  if(!rounds.length)return null;const n=Math.min(...rounds.map(r=>r.length)),same=Array.from({length:n},(_,k)=>rounds.length<3?Math.min(...rounds.map(r=>r[k])):median(rounds.map(r=>r[k]))).sort((a,b)=>b-a),k=Math.max(1,Math.round(n/100));
  return {mid:round(median(same)),mean:round(mean(same),2),slow:round(mean(same.slice(0,k))),longest:round(Math.max(...rounds.flat())),each:rounds.map(r=>round(mean(r),2)),n};
}
/** gaps between shown pictures: {fps, slow: rate of the slowest hundredth, longest}. The single slowest one is set aside. */
export function pace(gaps){const s=[...gaps].sort((a,b)=>b-a),longest=s[0]||0,a=s.length>5?s.slice(1):s;if(a.length<5)return null;const k=Math.max(1,Math.round(a.length/100));return {fps:round(1000/mean(a)),slow:round(1000/mean(a.slice(0,k))),longest:Math.round(longest)};}
/**
 * Is `to` worth it against `from`? cells: {case: {way: stats}}. Every case counts the same. "yes": 1.5 ms and 12 % on average, in every round,
 * no case dearer, and the slowest hundredth not worse by more than half a millisecond anywhere.
 */
export function verdict(cells,from,to,cases){
  const rows=cases.map(c=>({id:c.id,title:c.title,a:cells[c.id]?.[from],b:cells[c.id]?.[to]})).filter(r=>r.a&&r.b);if(rows.length<cases.length||!rows.length)return {kind:"none",rows};
  const saves=mean(rows.map(r=>r.a.mean-r.b.mean)),was=mean(rows.map(r=>r.a.mean)),now=was-saves,rounds=Math.min(...rows.flatMap(r=>[r.a.each.length,r.b.each.length])),each=Array.from({length:rounds},(_,i)=>mean(rows.map(r=>r.a.each[i]-r.b.each[i])));
  const dearer=rows.filter(r=>r.b.mean-r.a.mean>Math.max(.3,.04*r.a.mean)),jerky=rows.filter(r=>r.b.slow-r.a.slow>Math.max(.5,.05*r.a.slow)),sure=each.length>1&&each.every(x=>Math.sign(x)===Math.sign(saves)),part=saves/was;
  const kind=each.length<2?"none":saves<=-.3&&sure?"no":!sure||Math.abs(saves)<.3?"same":saves>=1.5&&part>=.12&&!dearer.length&&!jerky.length?"yes":saves<.3||dearer.length>rows.length/2?"no":saves>=1.5&&part>=.12?"yes-but":"same";
  return {kind,saves:round(saves),part:Math.round(part*100),was:round(was),now:round(now),dearer:dearer.map(r=>r.title),jerky:jerky.map(r=>r.title),each:each.map(x=>round(x)),rows};
}
export const SAYS={yes:"值得做",'yes-but':"值得做，但有條件",same:"差不多",no:"不值得",none:"還不能下結論"};
/** Mixed order: every way comes first, in the middle and last equally often. */
export const orderOf=(list,k)=>{const n=list.length,r=list.map((_,i)=>list[(i+k)%n]);return k%2?r.reverse():r;};
/**
 * bench: see app.mjs. sizes: {base, sharp}: [width, height]. cases: of pose.mjs. Two minutes at most; what does not fit is left out and said.
 */
export async function runTest(bench,{sizes,cases,weight,say=()=>{},onRow=()=>{},limit=95000,first=52000}){
  const t0=bench.now(),spent=()=>bench.now()-t0,out={cells:{},full:{},base:[],play:{},memory:{},stopped:"",weight,sizes,cases},ended=()=>out.stopped||(out.stopped=bench.stop()||"");
  const collect=(into,c,w,times)=>{((into[c.id]||={})[w]||=[]).push(times);};
  const raw={},rawFull={},brief=()=>{for(const [from,to] of [[raw,out.cells],[rawFull,out.full]])for(const id in from){to[id]={};for(const w in from[id])to[id][w]=stats(from[id][w]);}onRow(out);};
  const done=()=>{brief();out.fault=bench.fault();out.seconds=Math.round(spent()/1000);return out;};
  say("量螢幕更新率");out.refresh=await bench.refresh();if(ended())return done();
  say("調整窗外的重量");Object.assign(out,await bench.weigh(weight,sizes.base));if(ended())return done();
  const heat=async()=>{const s=stats([await bench.run("plain",cases[0],sizes.base),await bench.run("plain",cases[0],sizes.base)]);if(s)out.base.push(s.mean);};
  const warm=bench.now();say("暖身");for(const w of ["plain","reuse","layers"]){await bench.run(w,cases[1],sizes.base);out.memory[w]=bench.memory();if(ended())return done();}
  // A slow phone gets fewer pictures of the same movement, so that two rounds always fit. The usual phone gets them all.
  {const each=(bench.now()-warm)/3/cases[1].frames,round=each*3*cases.reduce((a,c)=>a+c.frames,0);out.part=Math.max(.3,Math.min(1,.45*first/round));bench.thin?.(out.part);}
  await heat();if(ended())return done();
  // Round by round; inside a round case by case, so that the ways of one case stand right next to each other.
  let k=0;for(;k<5&&(k<2||spent()<first);k++)for(const [i,c] of cases.entries()){for(const w of orderOf(["plain","reuse","layers"],k+i)){say(`第 ${k+1} 輪：${c.title}，${WAYS[w]}`);const t=await bench.run(w,c,sizes.base);if(ended())return done();if(t.length)collect(raw,c,w,t);}if(k>1&&spent()>limit){k=9;break;}brief();}
  if(spent()<limit)for(let r=0;r<3&&(r<2||spent()<limit-12000);r++)for(const c of [cases[0],cases[1]])for(const w of orderOf(["layers","sharp"],r)){say(`全解析度：${c.title}`);const t=await bench.run(w,c,w==="sharp"?sizes.sharp:sizes.base);if(w==="sharp")out.memory.sharp=bench.memory();if(ended())return done();if(t.length)collect(rawFull,c,w,t);}
  brief();
  for(const w of ["plain","layers"]){say(`照遊戲的節奏播放：${WAYS[w]}`);const g=await bench.play(w,cases[1],sizes.base,3500);if(ended())return done();out.play[w]=pace(g);}
  say("最後再量一次開頭");await heat();return done();
}
const MAIN="layers";
export function words(r){
  const all=verdict(r.cells,"plain",MAIN,r.cases),keep=verdict(r.cells,"plain","reuse",r.cases),split=verdict(r.cells,"reuse","layers",r.cases),lines=[];
  const headline=all.kind==="none"?`${SAYS.none}：${all.saves===undefined?"測試沒有跑完":"只量完一輪，少了可以對照的第二輪"}。`:`${SAYS[all.kind]}：一張畫面平均從 ${all.was} 毫秒變成 ${all.now} 毫秒，${all.saves>=0?"省":"多花"} ${Math.abs(all.saves)} 毫秒（${Math.abs(all.part)}%）。`;
  if(r.stopped)lines.push(STOPS[r.stopped]||r.stopped);if(r.fault)lines.push(`有東西沒有畫完整（${r.fault}），數字不能信。`);
  if(all.kind!=="none"){
    if(all.kind==="yes-but")lines.push(`條件：${[all.dearer.length&&`「${all.dearer.join("」「")}」反而比較慢`,all.jerky.length&&`「${all.jerky.join("」「")}」最慢的那幾張變得更慢，可能會頓一下`].filter(Boolean).join("；")}。`);
    else if(all.jerky.length)lines.push(`注意：「${all.jerky.join("」「")}」最慢的那幾張變得更慢。`);
    const part=(v,name)=>`${name}：${SAYS[v.kind]}，${v.kind==="same"&&Math.abs(v.saves)<.3?"分不出差別":`平均${v.saves>=0?"省":"多花"} ${Math.abs(v.saves)} 毫秒`}。`;lines.push(part(keep,"只做「座艙重用」"),part(split,"再加「窗外自己一張、小一點」"));
    const worst=[...all.rows].sort((a,b)=>b.a.slow-a.a.slow)[0],after=[...all.rows].sort((a,b)=>b.b.slow-a.b.slow)[0];lines.push(`最吃力的時候（最慢 1%）：原本 ${worst.a.slow} 毫秒（${worst.title}），新的 ${after.b.slow} 毫秒（${after.title}）。60 幀需要 16.7 毫秒以內。`);
  }
  const f=r.full[r.cases[0].id],o=r.cells[r.cases[0].id]?.plain,g=r.full[r.cases[1].id],o2=r.cells[r.cases[1].id]?.plain;
  if(f?.sharp&&o&&g?.sharp&&o2)lines.push(`座艙和儀表用手機的全解析度（${r.sizes.sharp.join("×")}）：頭不動 ${f.sharp.mean} 毫秒、慢慢轉頭 ${g.sharp.mean} 毫秒；原本的一般解析度是 ${o.mean} 和 ${o2.mean} 毫秒。${f.sharp.mean<=o.mean&&g.sharp.mean<=o2.mean?"字更清楚，還不比原本慢。":"更清楚，但比原本慢。"}`);
  const p=r.play;if(p.plain&&p.layers)lines.push(`照遊戲的節奏慢慢轉頭：原本 ${p.plain.fps} 幀（最慢 1% ${p.plain.slow}），新的 ${p.layers.fps} 幀（最慢 1% ${p.layers.slow}）。`);
  const h=heatOf(r);if(h!==null)lines.push(Math.abs(h)>=15?`最後再量一次開頭，${h>0?"慢":"快"}了 ${Math.abs(h)}%：手機中途改變了速度，但各種畫法是輪流量的，比較仍然公平。`:"最後再量一次開頭，速度差不多。");
  return {headline,kind:all.kind,good:all.kind.startsWith("yes"),lines,all,keep,split};
}
export const heatOf=r=>r.base.length>1&&r.base[0]?Math.round(100*(r.base.at(-1)/r.base[0]-1)):null;
export const STOPS={hidden:"測試中離開了這一頁，或螢幕關了，所以提早停止。",lost:"手機把 3D 畫面收走了，可能是繪圖記憶體不夠；停下的那一段不能用。",user:"你按了停止。",error:"程式發生錯誤，所以提早停止。"};
/** Short enough for one photograph of the screen. */
export function report(r,{gpu,browser,screen}){
  const w=words(r),cell=s=>s?`${s.mid}/${s.mean}/${s.slow}`:"?",o=[`${VERSION}｜${gpu}｜${browser}`,`${screen}｜每秒更新 ${r.refresh?Math.round(1000/r.refresh):"?"} 次`,`結論：${w.headline}`,`ms＝一張（等 GPU 畫完）：中位/平均/最慢1%`,`窗外「${r.weight?.title||"?"}」：看窗外時 ${r.outsideMs??"?"}ms，雜訊 ${r.work??"?"} 輪`];
  o.push(`■${r.sizes.base.join("×")}　原本｜重用｜重用＋分層`);for(const c of r.cases){const x=r.cells[c.id];if(x)o.push(` ${c.title}：${cell(x.plain)}｜${cell(x.reuse)}｜${cell(x.layers)}`);}
  if(Object.keys(r.full).length){o.push(`■座艙 ${r.sizes.sharp.join("×")}，窗外不變　重用＋分層｜全解析度`);for(const c of r.cases){const x=r.full[c.id];if(x)o.push(` ${c.title}：${cell(x.layers)}｜${cell(x.sharp)}`);}}
  const v=x=>x.saves===undefined?"?":`${SAYS[x.kind]} ${x.saves>=0?"−":"+"}${Math.abs(x.saves)}ms（各輪 ${x.each.join("、")}）`;o.push(`重用：${v(w.keep)}`,`分層：${v(w.split)}`);
  const p=x=>x?`${x.fps}/${x.slow}，最長 ${x.longest}ms`:"?";if(r.play.plain)o.push(`播放（幀/最慢1%）：原 ${p(r.play.plain)}｜新 ${p(r.play.layers)}`);
  const m=r.memory;o.push(`畫面用的記憶體 MB：原 ${m.plain??"?"}｜重用 ${m.reuse??"?"}｜分層 ${m.layers??"?"}｜全解析度 ${m.sharp??"?"}；座艙本身 ${r.deckMb??"?"}`);
  const h=heatOf(r);o.push(`${h===null?"尾段沒量":h<0?`尾段快 ${-h}%`:`尾段慢 ${h}%`}${r.part<1?`｜每段只播 ${Math.round(r.part*100)}% 的張數`:""}｜共 ${r.seconds??"?"} 秒${r.fault?`｜錯誤：${r.fault}`:""}${r.stopped?`｜中斷：${r.stopped}`:""}`);return o.join("\n");
}
