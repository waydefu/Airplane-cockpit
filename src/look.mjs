// SPDX-License-Identifier: GPL-2.0-only
// Mouse, touch and wheel for looking around inside the flight deck. The rules are in look-logic.mjs.
import {turnPose,zoomPose,radiansPerPixel} from "./look-logic.mjs";
const WHEEL_ZOOM=.0012,LINE_PIXELS=16;
const GLIDE_DECAY=7,GLIDE_STOP=.02,GLIDE_WINDOW=80; // per second, radians per second, milliseconds
/**
 * pose: the array of views.mjs, changed in place. onStart() runs before a movement begins, onChange() after each step.
 * isStill(): true when the picture must not glide on after a drag (reduced motion).
 * grab: false = one finger points where to look (drag right, look right); true = the scene is dragged along instead.
 */
export function createLook({element,pose,onStart,onChange,isStill,grab=false}){
  const pointers=new Map(); // id -> {x,y}
  let enabled=true,yawSpeed=0,pitchSpeed=0,lastMove=0,spread=0;
  const stop=()=>{yawSpeed=pitchSpeed=0;};
  // Distance of a point from the middle of the picture, which the interface may have shifted (pose 7 and 8).
  const fromCentre=(clientX,clientY)=>{
    const box=element.getBoundingClientRect();
    return [clientX-box.left-box.width/2+pose[7],clientY-box.top-box.height/2+pose[8]];
  };
  const middle=()=>{
    let x=0,y=0;for(const p of pointers.values()){x+=p.x;y+=p.y;}
    return [x/pointers.size,y/pointers.size];
  };
  const fingerSpread=()=>{
    const [a,b]=pointers.values();
    return b?Math.hypot(a.x-b.x,a.y-b.y):0;
  };
  function down(e){
    if(!enabled)return;
    stop();
    if(!pointers.size)onStart();
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});spread=fingerSpread();
    try{element.setPointerCapture(e.pointerId);}catch{} // the pointer may be gone already
  }
  function move(e){
    const p=pointers.get(e.pointerId);
    if(!p||!enabled)return;
    const [oldX,oldY]=middle();p.x=e.clientX;p.y=e.clientY;const [x,y]=middle();
    // Two fingers only zoom when one finger points: a turn against the fingers would pull the zoomed part away from them.
    const way=grab?-1:pointers.size>1?0:1;
    const scale=way*radiansPerPixel(pose[6],element.clientHeight),yaw=(x-oldX)*scale,pitch=-(y-oldY)*scale;
    turnPose(pose,yaw,pitch);
    const now=fingerSpread();
    if(now>0&&spread>0){zoomPose(pose,now/spread,...fromCentre(x,y),element.clientHeight);stop();}
    else{
      const seconds=Math.max(.004,(e.timeStamp-lastMove)/1000),share=seconds<.1?.5:1;
      yawSpeed+=(yaw/seconds-yawSpeed)*share;pitchSpeed+=(pitch/seconds-pitchSpeed)*share;
    }
    spread=now;lastMove=e.timeStamp;onChange();
  }
  function up(e){
    if(!pointers.delete(e.pointerId))return;
    spread=fingerSpread();
    if(pointers.size||isStill()||e.timeStamp-lastMove>GLIDE_WINDOW)stop();
  }
  function wheel(e){
    e.preventDefault();
    if(!enabled)return;
    stop();onStart();
    const pixels=e.deltaY*(e.deltaMode===1?LINE_PIXELS:e.deltaMode===2?element.clientHeight:1);
    // Touchpads report a pinch as small wheel steps with Ctrl held.
    zoomPose(pose,Math.exp(-pixels*WHEEL_ZOOM*(e.ctrlKey?8:1)),...fromCentre(e.clientX,e.clientY),element.clientHeight);
    onChange();
  }
  const noMenu=e=>e.preventDefault();
  const listeners=[["pointerdown",down],["pointermove",move],["pointerup",up],["pointercancel",up],["lostpointercapture",up],
    ["wheel",wheel,{passive:false}],["contextmenu",noMenu]];
  for(const [type,handler,options] of listeners)element.addEventListener(type,handler,options);
  return {
    stop,
    get enabled(){return enabled;},
    set enabled(on){enabled=on;if(!on){stop();pointers.clear();}},
    set grab(on){grab=!!on;stop();},
    /** Lets the picture glide on after a flick. Call once per frame with seconds. */
    update(dt){
      if(pointers.size||(!yawSpeed&&!pitchSpeed))return;
      turnPose(pose,yawSpeed*dt,pitchSpeed*dt);
      const keep=Math.exp(-GLIDE_DECAY*dt);yawSpeed*=keep;pitchSpeed*=keep;
      if(Math.hypot(yawSpeed,pitchSpeed)<GLIDE_STOP)stop();
      onChange();
    },
    dispose(){for(const [type,handler,options] of listeners)element.removeEventListener(type,handler,options);pointers.clear();}
  };
}
