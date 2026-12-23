// SPDX-License-Identifier: GPL-2.0-only
// Puts a finger or the mouse on the controls of the "系統" sheet and on the horizontal sliders. The rules are in
// panel-slide-logic.mjs; styles.css keeps the page from scrolling under a control (touch-action).
import {createSlide,rangeIntent} from "./panel-slide-logic.mjs";

/**
 * slides: from buildControlPanel(), {area, id, last, way, hold(at)}. getAt(id): the position now, 0 for a knob without
 * end. onPosition(id, index) and onSteps(id, steps): what the finger asks for.
 */
export function bindSlides(slides,{getAt,onPosition,onSteps}){
  for(const {area,id,last,way,hold} of slides){
    let slide=null,pointer=null,index=0,slid=false;
    const end=e=>{
      // A touch belongs to the element it began on, which loses it when the whole control takes it over: not the end.
      if(e.pointerId!==pointer||e.type==="lostpointercapture"&&e.target!==area)return;
      pointer=slide=null;area.classList.remove("is-held");hold(null);
    };
    area.addEventListener("pointerdown",e=>{
      slid=false;
      if(pointer!==null||e.button!==0||!e.target.closest(".body,.name"))return;
      pointer=e.pointerId;index=getAt(id);slide=createSlide({x:e.clientX,y:e.clientY,at:index,last,way});
    });
    area.addEventListener("pointermove",e=>{
      const to=e.pointerId===pointer&&slide.move(e.clientX,e.clientY);
      if(!to)return;
      if(!slid){slid=true;area.classList.add("is-held");try{area.setPointerCapture(e.pointerId);}catch{}} // the finger may be gone already
      hold(to.at);
      if(to.index===index)return;
      const steps=to.index-index;index=to.index; // asked for once, also if it is refused
      if(last===null)onSteps(id,steps);else onPosition(id,index);
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])area.addEventListener(type,end);
    // Lifted while it moves, the finger would leave the browser gliding, and a tap right after would only stop that.
    area.addEventListener("touchmove",e=>{if(slid&&pointer!==null&&e.cancelable)e.preventDefault();},{passive:false});
    // The end of a slide is not a tap on whatever lies below the finger.
    area.addEventListener("click",e=>{if(slid&&e.detail){slid=false;e.stopPropagation();}},true);
  }
}

/** Lights the groove of a slider as far as it stands; to be called whenever the page sets its value. */
export const showRange=input=>{const {min,max,value}=input;input.style.setProperty("--at",((value-min)/(max-min)).toFixed(3));};
/** Browsers move a slider as soon as it is touched. Here nothing changes until the finger goes sideways or is lifted. */
export function bindRange(input){
  let touch=null; // {id, x, y, value, intent}
  const settle=()=>{input.value=touch.value;showRange(input);};
  input.addEventListener("pointerdown",e=>{if(e.pointerType==="touch")touch={id:e.pointerId,x:e.clientX,y:e.clientY,value:input.value,intent:"wait"};},true);
  input.addEventListener("pointermove",e=>{
    if(touch?.id!==e.pointerId||touch.intent!=="wait")return;
    touch.intent=rangeIntent(e.clientX-touch.x,e.clientY-touch.y);
    if(touch.intent==="slide")input.dispatchEvent(new Event("input",{bubbles:true}));
  });
  for(const type of ["input","change"])input.addEventListener(type,e=>{
    showRange(input);
    if(!touch||touch.intent==="slide")return;
    e.stopImmediatePropagation();if(touch.intent==="scroll")settle();
  },true);
  input.addEventListener("pointercancel",e=>{ // the page scrolls now
    if(touch?.id!==e.pointerId)return;
    if(touch.intent!=="slide")settle();
    touch=null;
  });
  input.addEventListener("pointerup",e=>{
    if(touch?.id!==e.pointerId)return;
    const {intent,value}=touch;
    if(intent==="scroll")settle();
    touch=null;
    if(intent==="wait"&&input.value!==value)for(const type of ["input","change"])input.dispatchEvent(new Event(type,{bubbles:true}));
  });
}
