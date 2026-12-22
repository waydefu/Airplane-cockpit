// SPDX-License-Identifier: GPL-2.0-only
// What has arrived, what is missing and why, and the sentences that say so. No DOM: tested in Node.
export const LABELS=Object.freeze({code:"3D 程式",model:"座艙外形與面板",surfaces:"座艙材質與陰影",controls:"按鈕動畫與燈號",
  horizon:"遠山與市區",airport:"機場與停放的飛機",ground:"地面",clouds:"雲",sharp:"清晰的座艙圖片","outside-sharp":"清晰的窗外圖片",outside:"機外的飛機",crew:"地勤人員與車輛",apron:"停機坪近景",sound:"聲音"});
const ON_DEMAND=["outside","crew","apron"]; // fetched when an outside view is first opened
const OPENING=["code","model","surfaces"]; // needed before the cockpit opens
export const mb=bytes=>(bytes/1e6).toFixed(1);
export const speedText=speed=>speed===null?"":speed>=950e3?"每秒 "+mb(speed)+" MB":"每秒 "+Math.round(speed/1e4)*10+" KB";
export function timeText(seconds){
  if(seconds===null)return "";
  if(seconds<60)return "約 "+seconds+" 秒";
  const half=Math.round(seconds/30)/2;return "約 "+Math.floor(half)+(half%1?" 分半":" 分鐘");
}

const value=x=>typeof x==="function"?x():x;
export function createProgress(){
  const parts=new Map(),problems=new Map();let changed=()=>{};
  const set=(id,part)=>{parts.set(id,{...part,id,label:LABELS[id]||id});changed();};
  const reason=error=>error?.message||String(error);
  const has=state=>[...parts.values()].filter(p=>p.state===state);
  const sum=list=>!list.length||list.some(p=>p.state==="loading"&&!value(p.total))?null:list.reduce((s,p)=>({total:s.total+(value(p.total)||0),received:s.received+(value(p.received)||0)}),{total:0,received:0});
  return {
    /** Called whenever a part changes its state; growing numbers have to be polled. */
    set onChange(listener){changed=listener;},
    /** total and received are bytes, or functions returning them. */
    start(id,{total=0,received=0}={}){set(id,{state:"loading",total,received});},
    done(id,note=""){const total=value(parts.get(id)?.total)||0;set(id,{state:"ready",total,received:total,note});},
    /** retry: called by the button; without it only the reason is shown. */
    fail(id,error,retry){set(id,{state:"failed",reason:reason(error),retry,total:0,received:0});},
    /** The part has arrived but can only be used after the 3D view has been built again. */
    offer(id){set(id,{state:"waiting",total:0,received:0});},
    /** Trouble that is no download: shown under diagnostics. */
    problem(what,error){problems.set(what,reason(error));changed();},
    clear(){for(const id of [...parts.keys()])if(id!=="code"&&id!=="sound")parts.delete(id);problems.clear();},
    get:id=>parts.get(id),
    get failed(){return has("failed");},
    get offered(){return has("waiting");},
    get loading(){return has("loading");},
    get list(){return [...parts.values()].sort((a,b)=>Object.keys(LABELS).indexOf(a.id)-Object.keys(LABELS).indexOf(b.id));},
    get problems(){return [...problems];},
    // {total, received} in bytes, or null until all sizes are known: a total that jumps would be no help.
    opening:()=>sum([...parts.values()].filter(p=>p.id!=="code"&&OPENING.includes(p.id))),
    all:()=>sum([...parts.values()].filter(p=>p.id!=="code"))
  };
}
/** What the loading screen says is on its way, and what follows. */
export function openingText(progress){
  const left=OPENING.map(id=>progress.get(id)).filter(p=>p?.state==="loading");
  return left.length?"正在下載："+left[0].label+(left[1]?"。同時："+left[1].label:""):"正在組裝座艙…";
}
/** The small status after opening: {text, action} or null. action: "retry" | "apply" | null. */
export function statusText(progress,{trouble=null,seconds=null}={}){
  const {failed,offered,loading}=progress;
  if(loading.length){
    if(trouble)return {text:trouble+"。會自動繼續",action:null};
    const sizes=progress.all(),outside=loading.some(p=>["horizon","airport","ground"].includes(p.id));
    return {text:(outside?"機場與清晰圖片下載中":"清晰圖片下載中")+(sizes?" "+mb(sizes.received)+"／"+mb(sizes.total)+" MB":"")+(sizes&&seconds!==null?"，"+timeText(seconds):""),action:null};
  }
  if(failed.length)return {text:"沒有載入成功："+failed.map(p=>p.label).join("、"),action:failed.some(p=>p.retry)?"retry":null};
  if(offered.length)return {text:offered.map(p=>p.label).join("、")+"已下載，重新載入 3D 畫面即可套用",action:"apply"};
  return null;
}
/**
 * What the card in the notes says about the outside views: {text, share, failed} or null. share: 0 to 1, null while the
 * size is unknown. A failure stays until it is tried again or put aside.
 */
export function outsideText(progress,trouble=null){
  const parts=ON_DEMAND.map(progress.get).filter(Boolean),loading=parts.filter(p=>p.state==="loading"),failed=parts.filter(p=>p.state==="failed");
  if(loading.length){
    const p=loading.find(p=>value(p.received)<value(p.total))||loading[0],total=value(p.total),got=value(p.received);
    const doing=!total?"正在準備：":got<total?"正在下載：":"正在處理：";
    return {text:doing+p.label+(total&&got<total?" "+mb(got)+"／"+mb(total)+" MB":"")+(trouble?"。"+trouble+"，會自動再試":""),share:total?got/total:null,failed:false};
  }
  return failed.length?{text:"沒有載入成功："+failed.map(p=>p.label+"（"+p.reason+"）").join("、"),share:null,failed:true}:null;
}
/** One line per part for the diagnostics, meant to be read from a screenshot. */
export function partText(p){
  if(p.state==="failed")return "失敗："+p.reason;
  if(p.state==="waiting")return "已下載，尚未套用";
  if(p.state==="loading"){const total=value(p.total),got=value(p.received);return !total?"下載中":got<total?"下載中 "+mb(got)+"／"+mb(total)+" MB":"已下載，處理中";}
  return p.note||"正常";
}
