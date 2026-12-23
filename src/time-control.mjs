// SPDX-License-Identifier: GPL-2.0-only
// The time of the page: it owns the runner, the only one that lets time pass, and the line about it on top of the strip of
// the guide, within reach of the thumb. The line comes by itself when something begins that takes a while, counts it down,
// and lets the user wait for it in fast time or choose a speed. The words come from time-view-logic.mjs, the speed from
// time-logic.mjs. On the stand a timer carries the time. What moves the aircraft is handed in by carry(), so far only with the
// developer switch ?depart; then the pictures carry it.
import {createRunner} from "./runner.mjs";
import {advance,needsTick} from "./sim.mjs";
import {timeLimits} from "./departure-time-logic.mjs";
import {returnToStand} from "./departure-logic.mjs";
import {heldUp,runningProcedures} from "./procedures-logic.mjs";
import {comes,limitText,newsText,timeView} from "./time-view-logic.mjs";
import {chooseFactor,endWait,waitFor} from "./time-logic.mjs";
import {qs,toast} from "./ui.mjs";
const READY_MS=350,RECENT_MS=3000,REPORT_MS=250; // the choice opens under a finger that may tap twice; how long a message is read; between two reports of the pictures
const put=(id,text)=>{const el=qs(id);if(el.textContent!==text)el.textContent=text;};

/**
 * isSpeaking(), isOutside(): a voice is heard; the user looks at the aircraft from outside. onPassed({changed, said}): time has
 * passed. changed: something has changed by itself; said: the sentence for the user, or "". onSize(): the line has come or gone.
 * onChange(): the user wants another speed.
 */
export function createTimeControl({getState,isSpeaking,isOutside,onPassed,onChange,onSize}){
  let changed=false,craft=null,shownAt=0,wasMoving=false;
  const runner=createRunner({getState,running:runningProcedures,needsFrames:s=>!!craft&&craft.needsFrames(s),isMoving:s=>!!craft&&craft.isMoving(s),
    limits:(s,running)=>timeLimits(s,{running,voice:isSpeaking(),outside:isOutside()}),
    steps:{motion:(s,seconds)=>craft?.motion(s,seconds),pose:(s,out)=>craft?.pose(s,out),
      system(s,seconds){
        if(craft){changed=true;return craft.system(s,seconds);}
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
  const box=qs("timeBox"),deck=qs("simulator"),speeds=qs("timeSpeeds"),chips=[...speeds.querySelectorAll("[data-factor]")];
  let view=null,open=false,known="",wanted="",due=null,waking=0,before={factor:1,waiting:""};
  function render(){
    view=timeView(time,runningProcedures(getState()),{wanted,known,held});known=view.id;
    const now=performance.now();due=view.shown?due??now:null;
    box.hidden=!comes(view,!box.hidden,now-due);
    if(box.hidden)open=false;
    for(const [name,on] of Object.entries({"is-open":open,"is-fast":view.tone==="fast","is-limited":view.tone==="limited","is-wanted":view.wanted}))box.classList.toggle(name,on);
    put("timeWhat",view.what);put("timeHint",view.hint);
    qs("timeWait").hidden=!view.canWait||open;put("timeWait",view.waits?"停止快轉":"等到完成");
    qs("timeWords").hidden=qs("timeButton").hidden=open;speeds.hidden=!open;
    put("timeButton",view.speed);qs("timeButton").setAttribute("aria-label","時間 "+view.speed+(view.tone==="limited"?"，"+view.hint:"")+"，改變快慢");
    qs("timeButton").setAttribute("aria-expanded",String(open));
    for(const [i,{factor,chosen,free}] of view.speeds.entries()){
      chips[i].classList.toggle("is-current",chosen);chips[i].classList.toggle("is-dim",!free);
      chips[i].setAttribute("aria-pressed",String(chosen));chips[i].setAttribute("aria-label","時間 ×"+factor+(free?"":"，"+limitText(time)));
    }
  }
  /** byFinger: the last speed lies where the button was, so the second of two quick taps must not reach it. */
  function show(on,byFinger=false){
    if(open===on)return;
    const hadFocus=box.contains(document.activeElement),focus=()=>{if(hadFocus)(on?speeds.querySelector(".is-current"):qs("timeButton")).focus({preventScroll:true});};
    open=on;render();clearTimeout(waking);speeds.inert=on&&byFinger;
    if(speeds.inert)waking=setTimeout(()=>{speeds.inert=false;if(open)focus();},READY_MS);else focus();
  }
  qs("timeButton").addEventListener("click",e=>show(true,e.detail>0)); // 0: from the keyboard
  for(const chip of chips)chip.addEventListener("click",()=>{
    const factor=Number(chip.dataset.factor);
    hold(false);chooseFactor(time,factor);show(false);onChange();
    if(factor>time.most)toast(limitText(time));
  });
  qs("timeWait").addEventListener("click",()=>{hold(false);if(view.waits)endWait(time);else waitFor(time,view.id);onChange();});
  // What stands above the strip of the guide keeps clear of this line too.
  // A line that something else has covered has no open choice, so "back" does not close what nobody sees.
  new ResizeObserver(()=>{if(!box.offsetHeight)show(false);deck.style.setProperty("--time",box.offsetHeight?box.offsetHeight+8+"px":"0px");onSize();}).observe(box);
  return {
    /** wanted: the procedure that the guide waits for, or "". */
    update(next=""){wanted=next;render();before={factor:time.factor,waiting:time.waiting};},
    /** From a timer about four times a second, with performance.now(). */
    tick:runner.tick,
    /** How many times faster than real the time runs now. */
    get factor(){return time.factor;},
    hold,
    /**
     * Another way to let time pass, for an aircraft that leaves the stand: {system, motion, pose, needsFrames, isMoving}, see
     * runner.mjs. Whoever hands it in may also stop the clock and set its speed.
     */
    carry(next){
      craft=next;
      return {time,pause:runner.pause,resume:why=>{runner.resume(why);fromNow();},choose(factor){chooseFactor(time,factor);onChange();}};
    },
    /** The runner for the pictures, or null while nothing moves the aircraft. */
    get moving(){return craft&&runner;},
    /**
     * The state is another one: nothing is owed to it or compared with the one before, and it begins in real time. No button
     * leads away from the stand yet, so a save that is under way comes back to it.
     */
    jumped(){
      const s=getState();if(!craft&&s.departure.stage!=="parked")returnToStand(s);
      runner.jumped();chooseFactor(time,1);said="";fromNow();
    },
    /** Something in the cockpit was pressed, or the page is hidden: nobody waits any longer. */
    stopWaiting(){if(time.waiting)endWait(time);show(false);},
    get isOpen(){return open;},
    close(){show(false);}
  };
}
