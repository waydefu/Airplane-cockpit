// SPDX-License-Identifier: GPL-2.0-only
// The only listener for mouse, pen and touch on the 3D picture. gesture-logic.mjs decides what a finger does; here it is
// carried out: finding the control under it, pressing, selecting, sliding, coming closer and looking around.
import {controlById} from "./controls.mjs";
import {PICK_RADIUS} from "./interaction.mjs";
import {createGesture,createDoubleTap,tapMeaning,HOLD_MS,SLOP} from "./gesture-logic.mjs";
import {createSlide,createWheel,roomOf,slideAxis,withinRoom} from "./grip-logic.mjs";
const HINT_MS=1500,LINE_PIXELS=16,PINCH_WHEEL=8; // touchpads report a pinch as small wheel steps with Ctrl held
const tagText=(control,isSelected)=>control.label+(control.unavailable?" · 尚未實作":!control.grip?"":isSelected?" · 滑動調整":" · 點一下再滑動");
/**
 * cameras: see viewer-camera.mjs. isUsable(): false while loading or testing. isOutside(): the picture is outside, where
 * OrbitControls moves the camera and only taps are read here; tapOutside(x, y) gets them in CSS pixels.
 * on: {act(id), turn(id, steps), select(id | null), notify(text), tag(text | null, x, y), part(name, x, y)}; `turn` comes for
 * every step. part (optional) is asked about a tap on a part that is no control: true if the part is operated by touch
 * itself, like a tablet, so that quick taps all count and nothing else follows; else what to say about it, or "".
 */
export function createPointer({canvas,cameras,isUsable,isOutside,tapOutside,getState,on}){
  const {look,pose}=cameras,isSecond=createDoubleTap(),wheel=createWheel(),ring={};
  let tools=null,selected=null,press=null,held=null,slide=null,timer=0,box=null; // tools: see start()
  const size=()=>({width:canvas.clientWidth,height:canvas.clientHeight});
  const at=e=>({x:e.clientX-box.left,y:e.clientY-box.top});

  /** The control under the press. The GPU has been asked when the finger came down; its answer can be read only once. */
  function pressed(){
    if(press.hit===undefined){press.hit=tools.picker.end();press.control=press.hit?.control?controlById(press.hit.control):null;}
    return press.control;
  }
  /** From where the control can be pressed safely, or null if it can be pressed now. Only fingers are that wide. */
  function closer(){
    const control=pressed();
    if(press.closer===undefined)press.closer=press.touch&&!control.grip&&!control.unavailable?tools.places.closer(control.id,getState(),pose,size(),press.x,press.y):null;
    return press.closer;
  }
  function endPress(){
    clearTimeout(timer);on.tag(null);
    if(held){tools.feel.hold(held,false);held=null;}
  }
  function select(id){
    if(id===selected)return;
    selected=id;slide=null;tools?.markers.select(id);
    if(id)tools.feel.selected();
    on.select(id);
  }
  const inRing=(x,y)=>{
    if(!selected)return false;
    tools.places.ring(selected,getState(),pose,size(),ring);
    return Math.hypot(x-ring.x,y-ring.y)<=ring.radius;
  };
  const gesture=createGesture({
    hold(){
      if(press.outside)return;
      const control=pressed();if(!control)return;
      on.tag(tagText(control,control.id===selected),press.x,press.y);
      if(!control.grip&&!closer()){held=control.id;tools.feel.hold(held,true);}
    },
    cancel:endPress,
    tap(tap){
      if(press.outside){endPress();if(isOutside())tapOutside(tap.x,tap.y);return;}
      const control=pressed();
      const told=!control&&press.hit?on.part?.(press.hit.name,tap.x,tap.y):"";
      if(told===true){isSecond(tap,true);endPress();return;}
      switch(tapMeaning({control,crowded:!!control&&!!closer(),selected:selected!==null,second:isSecond(tap,!!control)})){
        case "operate":held=null;endPress();select(null);on.act(control.id);break; // act() lets the button come up again
        case "select":endPress();select(control.id);break;
        case "approach":endPress();select(null);cameras.comeCloser(press.closer,{x:tap.x+box.left,y:tap.y+box.top});on.notify("已拉近，再點一次操作");break;
        case "reset":endPress();select(null);cameras.home();break;
        case "close":endPress();select(null);if(told)on.notify(told);break;
        default:
          endPress();tools.markers.showAll(HINT_MS);
          if(press.hit)on.notify(told||press.hit.name+" · 此部件僅供檢視（尚未接入控制功能）");
      }
    },
    slideStart(dx,dy,x,y){
      const {grip}=controlById(selected);
      slide=createSlide(slideAxis(grip,tools.places.travel(selected,getState(),pose,size()),dx,dy),x,y);
    },
    slide(x,y){
      if(!slide)return; // it has been put away in the meantime
      const steps=slide.to(x,y,roomOf(controlById(selected).grip,getState()));
      if(steps)on.turn(selected,steps);
    },
    slideEnd(){slide=null;},
    lookStart(time){if(!isOutside())look.begin(time);},
    look(dx,dy,time){if(!isOutside())look.drag(dx,dy,time);},
    lookEnd(time,mayGlide){if(!isOutside())look.end(time,mayGlide);},
    zoom(dx,dy,factor,x,y){if(!isOutside())look.pinch(dx,dy,factor,x,y);}
  });

  function down(e){
    if(!isUsable()||!tools)return;
    if(gesture.state==="idle"){
      box=canvas.getBoundingClientRect();
      const {x,y}=at(e),touch=e.pointerType==="touch",outside=isOutside(),inert=e.button!==0||!outside&&cameras.moving;
      if(!outside)cameras.halt();
      press={x,y,touch,outside,hit:undefined,control:null,closer:undefined};
      if(!inert&&!outside)tools.picker.begin(x,y,PICK_RADIUS[e.pointerType]||PICK_RADIUS.mouse);
      gesture.down({id:e.pointerId,x,y,time:e.timeStamp,slop:SLOP[e.pointerType]||SLOP.other,inert,inGrip:!inert&&!outside&&inRing(x,y)});
      if(!inert)timer=setTimeout(()=>gesture.tick(Infinity),HOLD_MS);
    }else gesture.down({id:e.pointerId,...at(e),time:e.timeStamp});
    if(!isOutside())try{canvas.setPointerCapture(e.pointerId);}catch{} // the pointer may be gone already
  }
  const move=e=>{if(gesture.state!=="idle"){const {x,y}=at(e);gesture.move(e.pointerId,x,y,e.timeStamp);}};
  const up=e=>{if(gesture.state!=="idle"){const {x,y}=at(e);gesture.up(e.pointerId,x,y,e.timeStamp);}};
  const lost=e=>gesture.cancel(e.pointerId,e.timeStamp);
  function roll(e){
    e.preventDefault();
    if(!isUsable()||!tools||isOutside()||gesture.state!=="idle")return;
    box=canvas.getBoundingClientRect();cameras.halt();
    const {x,y}=at(e),pixels=e.deltaY*(e.deltaMode===1?LINE_PIXELS:e.deltaMode===2?canvas.clientHeight:1);
    if(!inRing(x,y)){look.wheel(pixels*(e.ctrlKey?PINCH_WHEEL:1),x,y);return;}
    const {grip}=controlById(selected),steps=withinRoom(wheel(pixels,slideAxis(grip,tools.places.travel(selected,getState(),pose,size()),0,-1)),roomOf(grip,getState()));
    if(steps)on.turn(selected,steps);
  }
  // After a touch the browser sends a click to whatever lies there by then: the bar that this very tap has opened.
  const noClick=e=>{if(e.cancelable)e.preventDefault();};
  const noMenu=e=>e.preventDefault(),reset=()=>gesture.reset(),page=canvas.ownerDocument;
  const listeners=[["pointerdown",down],["pointermove",move],["pointerup",up],["pointercancel",lost],["lostpointercapture",lost],
    ["wheel",roll,{passive:false}],["touchend",noClick,{passive:false}],["contextmenu",noMenu]];
  for(const [type,handler,options] of listeners)canvas.addEventListener(type,handler,options);
  page?.addEventListener("visibilitychange",reset);
  return {
    /** The cockpit is there: {picker, places, markers, feel}. picker.begin(x, y, radius); feel: see feedback.mjs. */
    start(ready){tools=ready;},
    /** Selects a control for turning, or none. */
    select,
    /** Another view: forgets the fingers and puts everything away. */
    leave(){reset();select(null);tools?.markers.clear();},
    /** A control is selected, or a finger is on the picture: it may not move by itself now. */
    get inHand(){return selected!==null||gesture.state!=="idle";},
    /** Turns the head if a control is not in the free part of the picture, a box {left, top, right, bottom}. */
    bringIn(id,free){
      const to=tools?.places.clear(id,getState(),null,cameras.goal,size(),free);
      if(to)cameras.turnTo(to);
    },
    /**
     * The same for the selected control, which must not lie behind parts of the interface either: `boxes`, their places on
     * the page or null. cover: how much of the picture the dock and the panel take, {right, bottom}. id: another control that is
     * asked for; the head turns to it only if it is in the picture, and not under a finger.
     */
    keepClear(boxes,cover,id=selected){
      if(!id||!tools||id!==selected&&gesture.state!=="idle")return;
      const {left,top,width,height}=canvas.getBoundingClientRect(),free={left:0,top:0,right:width-cover.right,bottom:height-cover.bottom};
      const covers=boxes.filter(Boolean).map(b=>({left:b.left-left,right:b.right-left,top:b.top-top,bottom:b.bottom-top}));
      if(id!==selected){const {x,y}=tools.places.ring(id,getState(),cameras.goal,size());if(x<0||x>free.right||y<0||y>free.bottom)return;}
      const to=tools.places.clear(id,getState(),covers,cameras.goal,size(),free);
      if(to)cameras.turnTo(to);
    },
    dispose(){
      reset();for(const [type,handler,options] of listeners)canvas.removeEventListener(type,handler,options);
      page?.removeEventListener("visibilitychange",reset);
    }
  };
}
