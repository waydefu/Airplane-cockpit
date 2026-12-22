// SPDX-License-Identifier: GPL-2.0-only
// Shows how loading goes: the screen before the cockpit opens, the small status afterwards, and the list under diagnostics.
import {createEstimate} from "./download-logic.mjs";
import {openingText,statusText,partText,speedText,timeText,mb} from "./progress-logic.mjs";
import {qs} from "./ui.mjs";
const POLL_MS=500;
const put=(id,text)=>{const el=qs(id);if(el.textContent!==text)el.textContent=text;};

/** onApply(): build the 3D view again with what arrived late. */
export function createLoading({progress,downloads,onApply}){
  const estimate=createEstimate();
  let phase="idle",timer=0,action=null;
  const bar=share=>{qs("loadBar").style.transform="scaleX("+Math.min(1,Math.max(0,share))+")";};

  function renderOpening(){
    const code=progress.get("code"),known=progress.opening(),{total,received}=known||{total:0,received:0},trouble=downloads.trouble;
    if(code?.state==="loading"){put("loadMessage","正在下載：3D 程式（"+code.received+"／"+code.total+" 個檔案）");bar(.05*code.received/code.total);}
    else if(progress.get("model")){put("loadMessage",openingText(progress));bar(.05+(total?.85*received/total:0));}
    const {speed,seconds}=total?estimate.update(total-received,downloads.speed(),performance.now()):{speed:null,seconds:null};
    const left=trouble?trouble+"，會自動再試":received<total&&seconds!==null?"大約還要 "+timeText(seconds).slice(2):"";
    put("loadNumbers",[total?"已收到 "+mb(received)+"／"+mb(total)+" MB":"",received<total&&total?speedText(speed):""].filter(Boolean).join("，"));
    put("loadLeft",left);
  }
  function renderStatus(){
    let status=null;
    if(phase==="ready"){
      const sizes=progress.awaited();
      status=statusText(progress,{trouble:downloads.trouble,seconds:sizes?estimate.update(sizes.total-sizes.received,downloads.speed(),performance.now()).seconds:null});
    }
    qs("netStatus").hidden=!status;
    if(!status)return;
    put("netText",status.text);put("netNumbers",status.numbers);action=status.action;
    qs("netButton").hidden=!action;put("netButton",action==="apply"?"套用":"重試");
  }
  function renderDiagnostics(){
    const list=qs("partsList");
    if(!list.offsetParent)return; // only while the settings are open
    const parts=progress.list.map(p=>[p.label,partText(p),p.state]);
    // Failures come first, so that one screenshot shows them all.
    const lines=[...parts.filter(l=>l[2]==="failed"),...progress.problems.map(([what,why])=>["其他："+what,why,"failed"]),...parts.filter(l=>l[2]!=="failed"),
      ["連線",downloads.trouble||speedText(downloads.speed())||"尚未量測",downloads.trouble?"failed":"ready"],
      ["瀏覽器儲存",downloads.store.problem?"無法使用："+downloads.store.problem:"正常，重新開啟時不必再下載","ready"]];
    const text=JSON.stringify(lines);
    if(list.dataset.shown===text)return;
    list.dataset.shown=text;list.textContent="";
    for(const [label,value,state] of lines){
      const row=document.createElement("div"),name=document.createElement("dt"),what=document.createElement("dd");
      name.textContent=label;what.textContent=value;what.dataset.state=state;row.append(name,what);list.append(row);
    }
  }
  function render(){
    if(phase==="loading")renderOpening();
    renderStatus();renderDiagnostics();
    // Nothing is polled once everything has arrived and nobody is reading the diagnostics.
    const busy=phase==="loading"||progress.loading.length>0||qs("partsList").offsetParent;
    if(busy&&!timer)timer=setInterval(render,POLL_MS);
    else if(!busy&&timer){clearInterval(timer);timer=0;}
  }
  // Subtitles go below the status. Its height depends on the text and the width of the screen.
  const box=qs("netStatus");
  new ResizeObserver(()=>{
    const style=box.parentElement.style;
    if(box.offsetHeight)style.setProperty("--below-net",box.offsetTop+box.offsetHeight+8+"px");else style.removeProperty("--below-net");
  }).observe(box);
  progress.onChange=render;
  // automatic: nobody pressed the button, so nothing may happen but the download itself.
  const retry=automatic=>{for(const part of progress.failed)void part.retry?.(automatic);render();};
  qs("netButton").addEventListener("click",()=>action==="apply"?onApply():retry(false));
  globalThis.addEventListener("online",()=>retry(true));
  return {
    render,
    /** Loading is a durable state: idle, loading, ready or error. Ordinary messages must never overwrite it. */
    state(next,message){
      const failed=next==="error";
      if(next!==phase)estimate.reset();
      phase=next;qs("loadStatus").dataset.phase=next;
      put("loadTitle",failed?"3D 駕駛艙沒有載入成功":"正在準備駕駛艙");
      if(message)put("loadMessage",message);
      qs("retryButton").hidden=!failed;
      if(next==="loading")bar(0);else{put("loadNumbers","");put("loadLeft","");}
      render();
    }
  };
}
