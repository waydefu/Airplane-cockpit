// SPDX-License-Identifier: GPL-2.0-only
// The time of the page: it owns the runner, the only one that lets time pass, and tells the small countdown in the corner
// (wait-chip.mjs) what goes on and how fast. The words come from waits-logic.mjs and time-view-logic.mjs, the speed from
// time-logic.mjs. On the stand a timer carries the time. What moves the aircraft is handed in by carry(); on its way the
// pictures carry the time.
import {createRunner} from "./runner.mjs";
import {advance,needsTick} from "./sim.mjs";
import {timeLimits} from "./departure-time-logic.mjs";
import {returnToStand} from "./departure-logic.mjs";
import {heldUp,runningProcedures} from "./procedures-logic.mjs";
import {limitText,newsText,paceOf} from "./time-view-logic.mjs";
import {chooseFactor,endWait,waitFor} from "./time-logic.mjs";
import {toast} from "./ui.mjs";
import {createWaitChip} from "./wait-chip.mjs";
import {finishedText,going,stuck} from "./waits-logic.mjs";
const RECENT_MS=3000,REPORT_MS=250; // how long a message is read; between two reports of the pictures

/**
 * isSpeaking(), isOutside(): a voice is heard; the user looks at the aircraft from outside. onPassed({changed, said}): time has
 * passed. changed: something has changed by itself; said: the sentence for the user, or "". onSize(): the countdown has come or
 * gone. onChange(): the user wants another speed. onNext(): what the guide has waited for is done, and the user goes on. onLook(hint): the user wants to watch something, see look-hints-logic.mjs.
 * onReady(): the countdown has just turned green, whether or not the guide has waited for it.
 */
export function createTimeControl({getState,isSpeaking,isOutside,onPassed,onChange,onSize,onNext,onLook,onReady}){
  let changed=false,craft=null,shownAt=0,wasMoving=false;
  const runner=createRunner({getState,running:runningProcedures,needsFrames:s=>!!craft&&craft.needsFrames(s),isMoving:s=>!!craft&&craft.isMoving(s),
    limits:(s,running)=>timeLimits(s,{running,voice:isSpeaking(),outside:isOutside()}),
    steps:{motion:(s,seconds)=>craft?.motion(s,seconds),pose:(s,out)=>craft?.pose(s,out),
      system(s,seconds){
        if(craft){const told=craft.system(s,seconds);if(told===null)return "";changed=true;return told;}
        if(!needsTick(s))return "";changed=true;return advance(s,seconds)?s.last:"";
      }},
    onSteps(report){
      // The page beside the picture need not follow every picture; what there is to say, and a stop, comes at once.
      const at=performance.now(),moves=!!craft&&craft.isMoving(getState());changed||=report.notes.length>0;
      if(moves&&wasMoving&&!report.texts.length&&!report.notes.length&&at-shownAt<REPORT_MS)return;
      const now={changed,said:news(report)};changed=false;shownAt=at;wasMoving=moves;onPassed(now);
    }});
  const {time}=runner;let held=false,said="",saidAt=0;
  function news(report){
    const now=performance.now(),recent=now-saidAt<RECENT_MS?said:"",text=newsText(report,before,time,{missing:heldUp(getState(),before.waiting),recent});
    if(text){said=text.replace(/。時間回到 ×\d+$/,"");saidAt=now;}
    return text;
  }
  /** The aircraft of an earlier visit stands still until hold(false). */
  function hold(on){
    if(on===held)return;
    held=on;if(on)runner.pause("resumed");else{runner.resume("resumed");fromNow();}
  }
  /** The first call only notes the time; the next one of the timer may be a quarter of a second away. */
  const fromNow=()=>runner.tick(performance.now());
  let known=[],wanted="",ready="",before={factor:1,waiting:""};
  const chip=createWaitChip({onSize,onNext,onLook,onReady,
    onWait(id){hold(false);if(time.waiting===id)endWait(time);else waitFor(time,id);onChange();},
    onSpeed(factor){hold(false);chooseFactor(time,factor);onChange();if(factor>time.most)toast(limitText(time));}});
  function render(){
    const s=getState(),list=going(runningProcedures(s),{waiting:time.waiting,wanted,known}),ids=list.map(({id})=>id);
    // The guide tells itself what it has waited for; of the rest only what is really done is news.
    const news=known.filter(id=>!ids.includes(id)).map(id=>finishedText(s,id)).find(Boolean)||"";known=ids;
    chip.show({list,stuck:stuck(s),pace:paceOf(time,{held}),ready,news:ready?"":news,wanted});
  }
  return {
    /** From the strip of the guide, see coach.mjs. wanted: the procedure that it waits for; ready: what is said once that is done; or "". */
    update(guide={}){({wanted="",ready=""}=guide);render();before={factor:time.factor,waiting:time.waiting};},
    /** From a timer about four times a second, with performance.now(). */
    tick:runner.tick,
    /** The procedure that the guide waits for, or "". */
    get wanted(){return wanted;},
    /** How many times faster than real the time runs now. */
    get factor(){return time.factor;},
    hold,
    /**
     * Another way to let time pass, for an aircraft that leaves the stand: {system, motion, pose, needsFrames, isMoving}, see
     * runner.mjs; system returns null when nothing went on. Whoever hands it in may also stop the clock and set its speed.
     */
    carry(next){
      craft=next;
      return {time,pause:runner.pause,resume(why){if(runner.resume(why))fromNow();},choose(factor){chooseFactor(time,factor);onChange();}};
    },
    /** For the pictures, see viewer-pose.mjs. */
    runner,
    /**
     * The state is another one: nothing is owed to it or compared with the one before, and it begins in real time. If nothing can
     * move it, a save that is under way comes back to the stand.
     */
    jumped(){
      const s=getState();if(!craft&&s.departure.stage!=="parked")returnToStand(s);
      runner.jumped();chooseFactor(time,1);said="";known=[];chip.forget();fromNow();
    },
    /** Something in the cockpit was pressed, or the page is hidden: nobody waits any longer. */
    stopWaiting(){if(time.waiting)endWait(time);chip.close();},
    get isOpen(){return chip.isOpen;},
    close:chip.close,
    /** Where the countdown covers the page, or null. */
    box:chip.box,
    /** In the other corner while something important lies under the usual one: covers(rect). */
    giveWay:chip.giveWay
  };
}
