// SPDX-License-Identifier: GPL-2.0-only
// When a random radio exchange or crew announcement may come, and which one. Pure rules; chatter.mjs plays it.
import {hasDc} from "./electrical-logic.mjs";
import {engineStarting,engineTurning} from "./engine-logic.mjs";
import {between} from "./speech-logic.mjs";

export const MODES=Object.freeze({all:"全部",radio:"只有通話",cabin:"只有廣播",off:"關"});
export const TIMING=Object.freeze({
  first:[60,120],pause:[150,420],skew:1.8, // seconds of quiet before the first piece and between pieces, mostly short ones
  settle:20,                               // least quiet after anything that blocked
  step:1                                   // the most that counts of a tick which began while something still blocked
});

/**
 * What matters about the aircraft. parked: it stands at the gate and does not leave yet; without state.motion it cannot move at all.
 * warning: anything that calls for the crew with a sound or a red or amber message belongs here too.
 */
export const aircraftFacts=s=>({
  power:hasDc(s),
  parked:(!s.motion||s.motion.phase==="parked")&&(!s.departure||s.departure.stage==="parked"), // from the push-back on the tower is heard
  starting:s.apuStarting||engineStarting(s,0)||engineStarting(s,1),
  warning:s.engines.some(e=>e.fault),
  engineOff:!s.engineMasters.some(Boolean)&&!engineTurning(s,0)&&!engineTurning(s,1),
  doorOpen:s.doors.L1===1||s.doors.L4===1
});

// In the order in which they are told to the user: the first one that is true is the reason why nothing comes.
const BLOCKS=[
  ["off",f=>f.mode==="off","已關閉，不會自己播放。"],
  ["saving",f=>f.saveData,"瀏覽器開啟了省流量，不會自己播放。"],
  ["silent",f=>!f.visible||!f.audio,"聲音關閉或音量為零時不播放。"],
  ["guide",f=>f.guideStep,"逐步引導完成或關閉後，才會開始不定時播放。"],
  ["power",f=>!f.power,"飛機沒有電，不會自己播放。"],
  ["outside",f=>!f.inside,"回到座艙才聽得到。"],
  ["bare",f=>f.bare,"介面隱藏時不會自己播放。"], // the subtitle would lie across the view the user wants to see
  ["moving",f=>!f.parked,"飛機離開停機位後不播放。"],
  ["attention",f=>f.starting||f.warning,"啟動 APU、引擎或有警告時不播放。"],
  ["loading",f=>f.loading,"其他檔案下載完才會開始。"],
  ["playing",f=>f.playing,"播放中。"],
  ["again",f=>f.again,"目前適合的只有剛才那一段，不會自己重播。"]
];
const found=(facts,names)=>BLOCKS.find(([name,test])=>(!names||names.includes(name))&&test(facts));
/** Why nothing may start by itself now, or "". */
export const blockedBy=facts=>found(facts)?.[0]||"";
/** One sentence for the user: a reason by its name, and what holds now. */
export const reasonText=name=>BLOCKS.find(b=>b[0]===name)[2];
export const statusText=facts=>found(facts)?.[2]||"每隔幾分鐘會自己來一段。";
/** Why a piece must stop now, or "". asked: the user started it, so only what needs attention ends it. */
export const endedBy=(facts,asked)=>found(facts,asked?["attention","moving"]:["off","silent","power","outside","bare","moving","attention"])?.[0]||"";

const fits=(piece,f)=>(f.mode==="all"||f.mode===piece.kind)&&(piece.needs||[]).every(need=>f[need]);
/** Picks a piece that fits and has not been heard; starts over only when all that fit were heard. */
export function choose(pieces,heard,recent,f,random){
  const possible=pieces.filter(p=>fits(p,f));
  let fresh=possible.filter(p=>!heard.has(p.id));
  if(!fresh.length){
    possible.forEach(p=>heard.delete(p.id));
    fresh=possible.filter(p=>p.id!==recent[0]?.id);
    if(!fresh.length)fresh=possible;
  }
  // Preferences, each dropped when nothing is left: another theme; not the same kind three times running.
  const prefer=test=>{const some=fresh.filter(test);if(some.length)fresh=some;};
  prefer(p=>p.theme!==recent[0]?.theme);
  if(recent.length>1&&recent[0].kind===recent[1].kind)prefer(p=>p.kind!==recent[0].kind);
  return fresh[Math.min(fresh.length-1,Math.floor(random()*fresh.length))]||null;
}

/** heard: ids from an earlier visit; unknown ones are dropped. */
export function createChooser({pieces,heard=[],random=Math.random}){
  const known=new Set(heard.filter(id=>pieces.some(p=>p.id===id))),recent=[];
  let left=between(TIMING.first,random),blocked=false;
  const take=f=>{
    const piece=choose(pieces,known,recent,f,random);
    if(!piece)return null;
    known.add(piece.id);recent.unshift(piece);recent.length=Math.min(recent.length,2);
    left=between(TIMING.pause,random,TIMING.skew);
    return piece;
  };
  return {
    /**
     * Call it several times a second; returns the piece to start now, or null. Only allowed time counts: the first tick
     * after a block carries the time of the block, on a phone that was locked a whole hour in one go.
     */
    tick(seconds,f){
      if(blockedBy(f)){left=Math.max(left,TIMING.settle);blocked=true;return null;}
      left-=blocked?Math.min(seconds,TIMING.step):seconds;blocked=false;
      return left>0?null:take(f);
    },
    /** For the button: the same choice without waiting. */
    now:f=>take(f.mode==="off"?{...f,mode:"all"}:f),
    /** Only the piece that came last fits these facts, so by itself it would be heard over and over. */
    again:f=>{const possible=pieces.filter(p=>fits(p,f));return possible.length===1&&possible[0]===recent[0];},
    get heard(){return [...known];}
  };
}
