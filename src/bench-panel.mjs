// SPDX-License-Identifier: GPL-2.0-only
// The frame-rate test on the page 設定: its button and what it says afterwards. performance.mjs measures.
import {benchmarkVerdict} from "./guide.mjs";
import {qs} from "./ui.mjs";

/** getViewer(): the 3D view, or null. */
export function bindBenchmark(getViewer){
  const button=qs("benchButton"),result=qs("benchResult");
  button.addEventListener("click",async()=>{
    const viewer=getViewer();
    if(!viewer?.runBenchmark){result.textContent="請先載入 3D 駕駛艙。";return;}
    button.disabled=true;result.textContent="測試中，請不要碰觸畫面…";
    try{
      const r=await viewer.runBenchmark(20);
      result.textContent=(r.place==="outside"?"機外：":"機內：")+benchmarkVerdict(r)+"\n平均 "+r.avgFps.toFixed(1)+" FPS，最慢 1% 為 "+r.p1Fps.toFixed(1)+" FPS，掉幀 "+r.droppedPct.toFixed(1)+"%"
        +"\n畫質 "+r.tier+"，解析度 "+r.width+"×"+r.height+"，最低倍率 "+r.minScale.toFixed(2)+"\n"+r.gpu;
    }catch(error){result.textContent="測試中斷："+error.message;}
    finally{button.disabled=false;}
  });
}
