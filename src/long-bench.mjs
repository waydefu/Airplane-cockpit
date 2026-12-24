// SPDX-License-Identifier: GPL-2.0-only
// The long frame-rate test on the page 設定: start, stop, how far it is, and the text to copy. Nothing is sent anywhere.
// performance.mjs measures and long-bench-logic.mjs says what it means.
import {MINUTES,PART_SECONDS,progressText,reportText} from "./long-bench-logic.mjs";
import {qs} from "./ui.mjs";

const element=(tag,text="",className="")=>{const el=document.createElement(tag);el.textContent=text;el.className=className;return el;};
/** The hour and the weather that are chosen: they decide how much there is to draw. */
const sceneText=()=>[qs("timeReadout").textContent,document.querySelector("[data-weather][aria-pressed=true]")?.textContent].filter(Boolean).join("，");
/** What must stay as it is, or the minutes cannot be compared. */
const chosen=()=>[...document.querySelectorAll(":is([data-weather],[data-tier],[data-view])[aria-pressed=true]")].map(b=>b.textContent).join()+qs("timeReadout").textContent;
const AGAIN_MS=2000; // a second tap on "stop" must not start the next test
const SILENT_MS=10000; // so long without a picture: the 3D view has stopped, for example because the GPU was lost
/** Fifteen minutes without a touch: the phone would switch its screen off. Returns what ends that, or null if it refuses; lost() if the phone takes it back. */
async function keepScreenOn(lost){
  try{const lock=await navigator.wakeLock.request("screen");lock.addEventListener("release",lost);return ()=>lock.release().catch(()=>{});}catch{return null;}
}

/** holder: where it goes. getViewer(): the 3D view, or null. onRunning(on): no other test meanwhile. */
export function bindLongBench({holder,getViewer,onRunning}){
  const button=element("button","","quiet"),note=element("p"),result=element("p","","bench-text"),copy=element("button","複製結果","quiet");
  let stop=null; // ends the test that is running, with the reason
  const idle=()=>{button.textContent="長時間測試（"+MINUTES+" 分鐘，可以中途停）";};
  button.type=copy.type="button";button.id="longBenchButton";note.id="longBenchNote";result.id="longBenchResult";copy.id="longBenchCopy";
  result.setAttribute("role","status");result.hidden=copy.hidden=true;idle();
  holder.append(button,note,copy,result);

  async function run(viewer){
    const parts=[],began=new Date(),start=performance.now(),scene=sceneText(),conditions=chosen();
    let reason=null,seen={},pictureAt=start,giveUp;const silent=new Promise(resolve=>{giveUp=resolve;});
    stop=why=>{reason??=why;button.disabled=true;}; // the next picture ends it
    const hidden=()=>{pictureAt=performance.now();if(document.hidden)stop("畫面被切走或螢幕關掉，所以中斷");}; // what there is comes with the first picture after the return
    const tell=()=>{note.textContent=progressText(parts,(performance.now()-start)/1000)+(screenOn?"":"\n這個瀏覽器不能讓螢幕保持亮著，請先把手機的自動關閉螢幕調長。");};
    let screenOn=()=>{};
    button.textContent="停止測試";result.hidden=copy.hidden=true;onRunning(true);
    document.addEventListener("visibilitychange",hidden);tell();const timer=setInterval(()=>{
      tell();
      if(chosen()!==conditions)stop("中途改了視角、時間、天氣或畫質，所以中斷");
      if(!document.hidden&&performance.now()-pictureAt>SILENT_MS){reason??="3D 畫面停住，所以中斷";giveUp({});}
    },1000);
    try{
      const measured=viewer.runBenchmark({seconds:MINUTES*60,part:PART_SECONDS,stopped(){pictureAt=performance.now();return reason!==null;},onPart:part=>{parts.push(part);tell();}});
      measured.catch(()=>{}); // it may fail while the screen is still being asked for; it is awaited below
      screenOn=await keepScreenOn(()=>{if(stop){screenOn=null;tell();}});
      seen=await Promise.race([measured,silent]);
    }catch(error){reason??=error.message;}
    finally{
      clearInterval(timer);document.removeEventListener("visibilitychange",hidden);void screenOn?.();
      stop=null;button.disabled=true;idle();onRunning(false);
      setTimeout(()=>{button.disabled=false;},AGAIN_MS);
    }
    note.textContent=parts.length?"測試結束。按「複製結果」再貼給我們；結果只留在這個畫面，不會自動傳出去。":"測試沒有量到畫面："+(reason||"沒有資料");
    if(parts.length)result.textContent=reportText(parts,{...seen,began,reason:reason||"",scene});
    result.hidden=copy.hidden=!result.textContent; // without a new one the last one stays
  }
  button.addEventListener("click",()=>{
    if(stop){stop("中途按了停止");return;}
    const viewer=getViewer();
    if(viewer?.runBenchmark)void run(viewer);else note.textContent="請先載入 3D 駕駛艙。";
  });
  copy.addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText(result.textContent);note.textContent="已複製，可以貼到對話裡了。";}
    catch{ // not allowed here: the text is marked, so that a long press copies it
      getSelection().selectAllChildren(result);note.textContent="瀏覽器不允許自動複製。文字已選取，請長按後選「複製」。";
    }
  });
  return {button};
}
