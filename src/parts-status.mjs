// SPDX-License-Identifier: GPL-2.0-only
// Shows how the downloads for the outside views go: the card above the dock, and the list under diagnostics.
import {outsideText,partText,speedText} from "./progress-logic.mjs";
import {qs} from "./ui.mjs";
const POLL_MS=500;
const put=(id,text)=>{const el=qs(id);if(el.textContent!==text)el.textContent=text;};

/** onRetry(): the user wants everything that failed to be tried again. */
export function createPartsStatus({progress,downloads,onRetry}){
  let timer=0,aside=""; // aside: the failure the user has put aside
  function renderCard(){
    const now=outsideText(progress,downloads.trouble);
    if(!now?.failed)aside="";
    const shown=!!now&&(!now.failed||now.text!==aside);
    qs("outsideLoad").hidden=!shown;
    if(!shown)return;
    put("outsideMessage",now.text);
    qs("outsideBar").parentElement.hidden=now.share===null;qs("outsideBar").style.transform="scaleX("+(now.share||0)+")";
    qs("outsideActions").hidden=!now.failed;
  }
  function renderDiagnostics(){
    const list=qs("partsList");
    if(!list.offsetParent)return; // only while the settings are open
    const lines=[...progress.list.map(p=>[p.label,partText(p),p.state]),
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
    renderCard();renderDiagnostics();
    // Nothing is polled once everything has arrived and nobody is reading the diagnostics.
    const busy=progress.loading.length>0||!!qs("partsList").offsetParent;
    if(busy&&!timer)timer=setInterval(render,POLL_MS);
    else if(!busy&&timer){clearInterval(timer);timer=0;}
  }
  progress.onChange=render;
  qs("outsideRetry").addEventListener("click",()=>onRetry());
  qs("outsideClose").addEventListener("click",()=>{aside=outsideText(progress)?.text||"";render();});
  return {render};
}
