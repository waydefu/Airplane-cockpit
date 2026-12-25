// SPDX-License-Identifier: GPL-2.0-only
// The strip of the guide, readable whatever else is open: the step, what to press and where, why, and what is being
// waited for. Folded it is a small chip. After each step it says where to look and leaves the user a pause for that; while there
// is only something to wait for it is away, and the countdown in the corner has its place (wait-chip.mjs).
// The texts come from guide.mjs and coach-logic.mjs.
import {COMING,END,JUMP,LOOK_MS,achieved,doneText,isHere,isMoved,phrases,quietNow,whereTexts} from "./coach-logic.mjs";
import {runningProcedures} from "./procedures-logic.mjs";
import {finishedText} from "./waits-logic.mjs";
import {qs} from "./ui.mjs";
const put=(id,text)=>{const el=qs(id);if(el.textContent!==text)el.textContent=text;};
/** The same, but a line breaks between two phrases rather than inside a word. */
function putPhrases(id,text,parts=phrases(text)){
  const el=qs(id);if(el.textContent===text)return;
  el.replaceChildren(...parts.map(words=>{const span=document.createElement("span");span.textContent=words;return span;}));
}

/**
 * onGo(): shows where the present step is done. onList(): the list of all steps. onFold(folded): to be remembered.
 * onOpen(): the small label was pressed, the tools of a phone are wanted again.
 * onNext(jump): the next step may be shown: update() is to be called; jump: the user has asked for it, so the picture goes there. onEnd(look): put away after the last step; look: the user goes on to the departure.
 */
export function createCoach({folded=false,onGo,onList,onFold,onOpen,onNext,onEnd}){
  const box=qs("coach"),deck=qs("simulator");
  let step=null,panel={page:null},done=null,ending=false,beside="",timer=0,quiet="",waited="",ready="",coming=false;
  function render(){
    const shown=done||(quiet?null:step)||(ending&&!step?END:null),ended=shown===END,asks=!!step&&!step.waiting&&!done; // asks: there is something to press
    // The label of a phone and the countdown are one: that carries the number then, see public/phone.css.
    put("waitStep",shown&&(folded||deck.classList.contains("is-resting"))&&shown!==END?"引導 "+(shown.index+1)+"/"+shown.total:"");
    box.hidden=!shown;
    if(!shown){box.classList.remove("is-done","is-waiting");return;}
    // On a phone nobody is urged: while its tools are put away the strip is a small label too, except for where to look after a step.
    const isAway=deck.classList.contains("is-resting"),isSmall=!ended&&(folded||isAway&&!done);
    const waits=!!step?.waiting&&!done; // is-told: the answer to the last action says what the strip says anyway
    for(const [name,on] of Object.entries({"is-done":!!done||ended,"is-here":asks&&isHere(step,panel),"is-waiting":waits,"is-folded":isSmall,
      "is-told":qs("coachSaid").textContent===shown.text}))box.classList.toggle(name,on);
    put("coachCount",shown.index+1+"/"+shown.total);
    qs("coachCount").setAttribute("aria-label",`第 ${shown.index+1} 步，共 ${shown.total} 步，`+(isSmall?"展開引導":"查看全部步驟"));
    qs("coachFold").setAttribute("aria-label",ended?"結束引導":"收起引導");
    putPhrases("coachText",done?doneText(done):shown.text);
    // A percentage that changes several times a second is not read aloud.
    qs("coachWords").setAttribute("aria-live",waits?"off":"polite");
    qs("coachWhere").hidden=!asks;
    if(asks){const {verb,goal,place}=whereTexts(step,panel);put("coachVerb",verb);put("coachLabel",step.label);put("coachGoal",goal);put("coachPlace",place);}
    put("coachWhy",done?done.look:waits?"接著："+step.label+(step.goal&&" 到 "+step.goal):ended?coming?COMING:beside+shown.why:shown.why);
    put("guideWhy",step?step.text+"："+step.why:""); // a phone has no room for the reason in the strip
    qs("coachBar").hidden=!waits||step.share===null;
    qs("coachBar").firstElementChild.style.transform="scaleX("+Math.min(1,Math.max(0,step?.share||0)).toFixed(3)+")";
    putPhrases("coachGo",ended?coming?"載入中":"準備離場":!done?"帶我去":leads()?JUMP.join(""):"繼續",done&&leads()?JUMP:undefined);qs("coachGo").disabled=!done&&(ended?coming:!asks);
  }
  /** Is there a place to go to for the next step? Not while there is only something to wait for, nor after the last one. */
  const leads=()=>!!step&&!step.waiting;
  /** The user has looked long enough: nothing moves. Or they do not want to and press: then they are taken to the next step. */
  function goOn(jump){clearTimeout(timer);done=null;render();onNext(jump);}
  const fold=on=>{folded=on;onFold(on);render();(on||!qs("coachFold").offsetParent?qs("coachCount"):qs("coachFold")).focus({preventScroll:true});};
  const isEnd=()=>ending&&!done&&!step,go=()=>done?goOn(true):isEnd()?onEnd(true):onGo();
  qs("coachGo").addEventListener("click",go);
  qs("coachWords").addEventListener("click",()=>{if(!qs("coachGo").disabled)go();});
  qs("coachCount").addEventListener("click",()=>{
    if(!box.classList.contains("is-folded"))return onList();
    onOpen();if(folded)fold(false);
  });
  qs("coachFold").addEventListener("click",()=>isEnd()?onEnd(false):fold(true));
  // What lies above the strip, the loading notes for example, keeps clear of it.
  new ResizeObserver(()=>deck.style.setProperty("--coach",box.offsetHeight?box.offsetHeight+10+"px":"0px")).observe(box);
  return {
    /** Where the strip covers the page, or null. */
    box:()=>box.offsetHeight?box.getBoundingClientRect():null,
    /**
     * next: from nextStep(), or null after the last one; then `end` says whether that is still to be told. now: {page,
     * tab, part} of the open panel. pressed: what the user has just touched. state: of the aircraft.
     * goesOn: what still goes on by itself, to be told at the end. coming: the user goes on, but the bar of the departure is still on its way. Returns the step as the rest of the page is to show it:
     * nothing of it is asked for (waiting) during the pause, or before the user goes on after a wait. moved: another button of the same step is the next one.
     */
    update(next,{now,pressed,end,state,goesOn="",coming:late=false}){
      panel=now;ending=end||late;beside=goesOn;coming=late;
      const isDone=achieved(step,next,pressed,state),before=quiet,moved=isMoved(step,next);
      if(isDone){done=step;clearTimeout(timer);timer=setTimeout(()=>goOn(false),LOOK_MS);}
      else if(pressed&&done){clearTimeout(timer);done=null;} // the user has gone on already
      quiet=quietNow(quiet,step,next,{pressed,isGoing:id=>runningProcedures(state).some(one=>one.id===id),finished:id=>finishedText(state,id)});
      if(next?.waiting)waited=next.waits;
      if(quiet!=="ready")ready="";else if(before!=="ready"){ready=finishedText(state,waited);if(done)quiet=ready="";} // it was over before anybody waited
      step=next;render();
      return step&&{...step,moved,waiting:step.waiting||!!(done||quiet)};
    },
    /** For the countdown, see update() of time-control.mjs: nothing before the user has looked. */
    get wait(){return done?{}:{wanted:step?.waits||"",ready};},
    /** The user has pressed the green countdown: the next step is shown, and they are taken there. */
    open(){quiet=ready="";render();onNext(true);},
    /** The guide was switched off or starts again: nothing to confirm. */
    clear(){clearTimeout(timer);step=done=null;ending=false;quiet=ready="";render();}
  };
}
