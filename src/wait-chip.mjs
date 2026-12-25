// SPDX-License-Identifier: GPL-2.0-only
// The small countdown in the corner and the list behind it: what goes on by itself, how long it still takes, and the ways
// to wait for it in fast time. When something is done the chip turns green and blinks softly; it never opens anything or
// moves the picture by itself. The words come from waits-logic.mjs and time-view-logic.mjs, the looks from styles.css.
import {hintFor} from "./look-hints-logic.mjs";
import {comes} from "./time-view-logic.mjs";
import {chipView} from "./waits-logic.mjs";
import {qs} from "./ui.mjs";
import {PROCEDURE_TEXT} from "./departure-texts.mjs";
const NEWS_MS=6000;    // how long the chip says that something is done for which nobody has waited, 示意
const AGAIN_MS=30000;  // and when it blinks once more, if the guide has waited for it and nobody has gone on, 示意
const READY_MS=350;    // the list opens under a finger that may tap twice
const put=(el,text)=>{if(el.textContent!==text)el.textContent=text;};

/**
 * onWait(id): the user waits for this one in fast time, or no longer. onSpeed(factor). onNext(): the guide may go on.
 * onLook({view, text}): the user wants to watch what goes on, see look-hints-logic.mjs.
 * onReady(): the chip has just turned green. onSize(): the chip or the list has come, gone or changed its size.
 */
export function createWaitChip({onWait,onSpeed,onNext,onLook,onReady,onSize}){
  const box=qs("timeBox"),chip=qs("waitChip"),list=qs("waitList"),rows=qs("waitRows"),deck=qs("simulator"),speeds=qs("timeSpeeds");
  const chips=[...speeds.querySelectorAll("[data-factor]")],lines=new Map();
  let open=false,said={list:[],stuck:[],pace:null,ready:"",wanted:""},news="",newsAt=-Infinity,due=null,again=0,fading=0,waking=0,called="",calling="",leads=false;
  /** Comes softly three times and stops, see styles.css. */
  function blink(){box.classList.remove("is-calling");void box.offsetWidth;box.classList.add("is-calling");}
  function render(){
    const now=performance.now();if(news&&now-newsAt>NEWS_MS)news="";
    const {ready,pace,wanted}=said,view=chipView({...said,news}),{tone}=view;
    due=view.shown?due??now:null;
    box.hidden=!comes(view.shown,pace,{isThere:!box.hidden,isCalled:!!(wanted||ready),ms:now-due});
    if(open&&(ready&&!leads||!said.list.length&&!said.stuck.length)){leads=!!ready;show(false);} // the next step is behind the chip
    leads=!!ready;
    for(const [name,on] of Object.entries({"is-open":open,"is-fast":pace.tone==="fast","is-limited":pace.tone==="limited","is-ready":tone==="ready","is-stuck":tone==="stuck","leads-on":leads,"is-alone":!!(wanted||ready)}))box.classList.toggle(name,on);
    if(box.hidden)box.classList.remove("is-right");
    // The bar of the departure says already what goes on: then this is only the way to faster time.
    const told=!!PROCEDURE_TEXT[said.list[0]?.id]&&tone===""&&!!qs("departBar")?.offsetHeight;box.classList.toggle("is-told",told);
    chip.hidden=open;list.hidden=!open;
    put(qs("waitName"),told?"快轉":view.name);put(qs("waitTime"),told?"":view.time);put(qs("waitMore"),view.more);put(qs("waitSpeed"),view.speed);
    chip.classList.toggle("is-counting",view.share!==null);chip.style.setProperty("--share",(view.share??0).toFixed(3));
    chip.setAttribute("aria-label",[view.name,view.time,view.speed&&"時間 "+view.speed,view.more&&"另外 "+view.more.slice(1)+" 件",qs("waitStep").offsetHeight&&qs("waitStep").textContent,ready?"":"打開清單"].filter(Boolean).join("，"));
    chip.setAttribute("aria-expanded",String(open));
    if(open)renderList();
    // Read aloud only when a wait begins and when it is over, not every second.
    const first=ready||news||(wanted&&said.list[0]?.wanted?"開始等："+view.name:"");
    if(first!==called){called=first;if(first)put(qs("waitSaid"),first);}
    const call=ready||news;
    if(call!==calling){
      calling=call;clearTimeout(again);box.classList.remove("is-calling");
      if(call){blink();if(!box.hidden)onReady();}if(ready)again=setTimeout(blink,AGAIN_MS);
    }
  }
  /** A line stays where it is while the list is open: the finger may be on its way to the button. */
  function lineOf(id){
    if(lines.has(id))return lines.get(id);
    const line=document.createElement("li"),name=document.createElement("b"),time=document.createElement("span"),button=document.createElement("button");
    button.type="button";button.addEventListener("click",()=>{show(false);onWait(id);});
    const look=document.createElement("button"),hint=hintFor(id);look.type="button";look.textContent="去看";look.hidden=!hint;
    look.addEventListener("click",()=>{show(false);onLook(hint);});line.append(name,time,look,button);rows.append(line);
    const made={line,name,time,look,button};lines.set(id,made);return made;
  }
  function renderList(){
    const {pace}=said,now=new Set();
    for(const {id,name,time,canWait,waits,wanted} of said.list){
      const line=lineOf(id);now.add(id);
      put(line.name,name);put(line.time,time+(wanted?"・下一步在等":""));line.line.classList.remove("is-stuck");
      line.button.hidden=!canWait;put(line.button,waits?"停止快轉":"等到完成");line.button.classList.toggle("is-current",waits);
      line.button.setAttribute("aria-label",name+"："+line.button.textContent);line.look.setAttribute("aria-label",name+"：去看");
    }
    for(const {id,name,reason} of said.stuck){const line=lineOf(id);now.add(id);put(line.name,name);put(line.time,reason);line.button.hidden=true;line.line.classList.add("is-stuck");}
    for(const [id,{line}] of lines)if(!now.has(id)){line.remove();lines.delete(id);}
    put(qs("timeHint"),pace.hint);
    for(const [i,{factor,chosen,free}] of pace.speeds.entries()){
      chips[i].classList.toggle("is-current",chosen);chips[i].classList.toggle("is-dim",!free);
      chips[i].setAttribute("aria-pressed",String(chosen));chips[i].setAttribute("aria-label","時間 ×"+factor+(free?"":"，"+pace.reason));
    }
  }
  /** byFinger: what lies in the list where the chip was must not get the second of two quick taps. */
  function show(on,byFinger=false){
    if(open===on)return;
    const hadFocus=box.contains(document.activeElement);
    open=on;clearTimeout(waking);
    if(!on){for(const {line} of lines.values())line.remove();lines.clear();}
    render();list.inert=on&&byFinger;
    const focus=()=>{if(hadFocus)(open?qs("waitClose"):chip).focus({preventScroll:true});};
    if(list.inert)waking=setTimeout(()=>{list.inert=false;if(open)focus();},READY_MS);else focus();
  }
  chip.addEventListener("click",e=>{
    if(said.ready){onNext();return;}
    if(said.list.length||said.stuck.length||said.pace.tone)show(true,e.detail>0); // 0: from the keyboard
    else{news="";render();}
  });
  qs("waitClose").addEventListener("click",()=>show(false));
  for(const button of chips)button.addEventListener("click",()=>{show(false);onSpeed(Number(button.dataset.factor));});
  // What stands above the strip of the guide keeps clear of this too. A list that something else has covered is not open, so
  // "back" does not close what nobody sees.
  new ResizeObserver(()=>{if(!box.offsetHeight)show(false);deck.style.setProperty("--time",box.offsetHeight?box.offsetHeight+8+"px":"0px");onSize();}).observe(box);
  return {
    /** What there is to say now: see chipView() in waits-logic.mjs. news: something has just been done, or "". */
    show(next){
      if(next.news){news=next.news;newsAt=performance.now();clearTimeout(fading);fading=setTimeout(render,NEWS_MS+50);} // nothing else may go on by then
      said=next;render();
    },
    /** Another aircraft: nothing is left to be told of the one before. */
    forget(){news="";clearTimeout(again);clearTimeout(fading);show(false);},
    box:()=>box.offsetHeight?box.getBoundingClientRect():null,
    giveWay(covers){
      if(open||!box.offsetHeight)return;
      if(!covers(box.getBoundingClientRect()))return; // it does not hop about while the user looks around
      box.classList.toggle("is-right");if(covers(box.getBoundingClientRect()))box.classList.toggle("is-right");
    },
    get isOpen(){return open;},
    close(){show(false);}
  };
}
