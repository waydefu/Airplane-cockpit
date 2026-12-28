// SPDX-License-Identifier: GPL-2.0-only
// What has arrived, what is missing and why, and the sentences that say so. No DOM: tested in Node.
export const LABELS=Object.freeze({code:"3D 程式",model:"座艙外形與面板",surfaces:"座艙材質與陰影",light:"面板上的窗光",controls:"按鈕動畫與燈號",
  horizon:"遠山與地形",city:"市區",airport:"機場與停放的飛機",ground:"地面",clouds:"天空與雲",sharp:"清晰的座艙圖片","outside-sharp":"清晰的窗外圖片","sky-sharp":"清晰的天空圖片",outside:"機外的飛機",covers:"蓋子裡的設備",crew:"地勤人員與車輛",apron:"停機坪近景",sound:"聲音",chatter:"隨機對話與廣播"});
const OPENING=["code","model","surfaces"]; // needed before the cockpit opens
const ASKED=["outside","covers","crew"]; // fetched when an outside view is first opened, ahead of everything else
const SCENERY=["horizon","city","airport","ground"],PICTURES=[...SCENERY,"clouds","sharp","outside-sharp","sky-sharp"]; // these arrive by themselves after the start
export const mb=bytes=>(bytes/1e6).toFixed(1);
export const speedText=speed=>speed===null?"":speed>=950e3?"每秒 "+mb(speed)+" MB":"每秒 "+Math.round(speed/1e4)*10+" KB";
export function timeText(seconds){
  if(seconds===null)return "";
  if(seconds<60)return "約 "+seconds+" 秒";
  const half=Math.round(seconds/30)/2;return "約 "+Math.floor(half)+(half%1?" 分半":" 分鐘");
}

const ARRIVED="已下載，處理中";
const value=x=>typeof x==="function"?x():x;
export function createProgress(){
  const parts=new Map(),problems=new Map();let changed=()=>{};
  const set=(id,part)=>{parts.set(id,{...part,id,label:LABELS[id]||id});changed();};
  // Messages of the browser are English; they say what a developer needs, so they stay, but not alone.
  const reason=error=>{const text=error?.message||String(error);return /[\u4e00-\u9fff]/.test(text)?text:"程式無法處理（"+text+"）";};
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
    /** What was under way or done is gone again, for example with a lost graphics context: nothing to say about it. */
    forget(id){if(parts.delete(id))changed();},
    /** Can only be used after the 3D view has been built again. why: completes the sentence after the name of the part. */
    offer(id,why="已下載"){set(id,{state:"waiting",why,total:0,received:0});},
    /** Trouble that is no download: shown under diagnostics. */
    problem(what,error){problems.set(what,reason(error));changed();},
    clear(){for(const id of [...parts.keys()])if(!["code","sound","chatter"].includes(id))parts.delete(id);problems.clear();},
    get:id=>parts.get(id),
    get failed(){return has("failed");},
    get offered(){return has("waiting");},
    get loading(){return has("loading");},
    get list(){return [...parts.values()].sort((a,b)=>Object.keys(LABELS).indexOf(a.id)-Object.keys(LABELS).indexOf(b.id));},
    get problems(){return [...problems];},
    // {total, received} in bytes, or null until all sizes are known: a total that jumps would be no help.
    opening:()=>sum([...parts.values()].filter(p=>p.id!=="code"&&OPENING.includes(p.id))),
    all:()=>sum([...parts.values()].filter(p=>p.id!=="code"&&p.id!=="sound")),
    /** The sizes that the small status counts: what the user has just asked for, else everything, or a part that is fetched alone. */
    awaited(){
      const loading=has("loading"),asked=loading.filter(p=>ASKED.includes(p.id));
      if(asked.some(p=>p.id==="outside"))return sum(asked);
      return loading.some(p=>PICTURES.includes(p.id))?this.all():sum(loading);
    }
  };
}
/** What the loading screen says is on its way, and what follows. */
export function openingText(progress){
  const left=OPENING.map(id=>progress.get(id)).filter(p=>p?.state==="loading");
  return left.length?"正在下載："+left[0].label+(left[1]?"。同時："+left[1].label:""):"正在組裝座艙…";
}
/**
 * The small status after opening: {text, numbers, action} or null. action: "retry" | "apply" | null. numbers change all the
 * time and are therefore kept apart. What failed is said at once, also while the rest is still on its way for minutes.
 */
export function statusText(progress,{trouble=null,seconds=null}={}){
  const {failed,offered,loading}=progress,names=list=>list.map(p=>p.label).join("、");
  let text="",action=null,rest=null;
  if(failed.length){text="沒有載入成功："+names(failed);action=failed.some(p=>p.retry)?"retry":null;}
  else if(offered.length){text=[...new Set(offered.map(p=>p.why))].map(why=>names(offered.filter(p=>p.why===why))+why).join("，")+"，重新載入 3D 畫面即可套用";action="apply";}
  if(loading.length){
    const sizes=progress.awaited(),is=ids=>loading.some(p=>ids.includes(p.id)),asked=loading.filter(p=>ASKED.includes(p.id)),outside=is(["outside"]);
    const arrived=!!sizes&&sizes.total>0&&sizes.received>=sizes.total;
    // The aircraft goes ahead of everything. Its crew does not hold up the view, so what else is missing is said as well.
    const what=outside?names(asked):!is(PICTURES)?names(loading):text?"其餘":[names(asked),is(SCENERY)?"機場與清晰圖片":"清晰圖片"].filter(Boolean).join("、");
    rest=trouble?{text:trouble+"。會自動繼續",numbers:""}
      :outside&&(arrived||!sizes)?{text:"正在準備"+names(asked),numbers:""} // without sizes it has not begun: its program comes first
      :arrived?{text:what+ARRIVED,numbers:""}
      :{text:what+"下載中",
        numbers:sizes?mb(sizes.received)+"／"+mb(sizes.total)+" MB"+(seconds!==null?"，"+timeText(seconds):""):""};
  }
  if(!text&&!rest)return null;
  return {text:[text,rest?.text].filter(Boolean).join("。"),numbers:rest?.numbers||"",action};
}
/** One line per part for the diagnostics, meant to be read from a screenshot. */
export function partText(p){
  if(p.state==="failed")return "失敗："+p.reason;
  if(p.state==="waiting")return p.why+"，尚未套用";
  if(p.state==="loading"){const total=value(p.total),got=value(p.received);if(p.id==="code")return "下載中 "+got+"／"+total+" 個檔案";return !total?"下載中":got<total?"下載中 "+mb(got)+"／"+mb(total)+" MB":ARRIVED;}
  return p.note||"正常";
}
