// SPDX-License-Identifier: GPL-2.0-only
// Looking around inside the flight deck: turning the head, zooming and gliding on after a flick. The rules are in
// look-logic.mjs; which finger does it is decided in gesture-logic.mjs and told by pointer.mjs.
import {dragPose,turnPose,zoomPose,radiansPerPixel,readDirection,levelShare,angleBetween} from "./look-logic.mjs";
const WHEEL_ZOOM=.0012;
const GLIDE_DECAY=7,GLIDE_STOP=.02,GLIDE_WINDOW=80; // per second, radians per second, milliseconds
/**
 * pose: the array of views.mjs, changed in place. size(): {width,height} of the picture in CSS pixels. onChange() runs
 * after each step. isStill(): true when the picture must not glide on after a drag (reduced motion).
 * grab: false = one finger points where to look (drag right, look right); true = the scene is dragged along instead.
 */
export function createLook({pose,size,onChange,isStill,grab=false}){
  let dragging=false,yawSpeed=0,pitchSpeed=0,lastMove=0;
  const before={},after={}; // reused, so that dragging allocates nothing
  const stop=()=>{yawSpeed=pitchSpeed=0;};
  // Distance of a point from the middle of the picture, which the interface may have shifted (pose 7 and 8).
  const zoomAt=(factor,x,y)=>{const {width,height}=size();zoomPose(pose,factor,x-width/2+pose[7],y-height/2+pose[8],height);};
  return {
    stop,
    /** The picture glides this fast, in CSS pixels a second. */
    get speed(){
      if(!yawSpeed&&!pitchSpeed)return 0;
      return Math.hypot(yawSpeed*levelShare(readDirection(pose,before).pitch),pitchSpeed)/radiansPerPixel(pose[6],size().height);
    },
    set grab(on){grab=!!on;stop();},
    /** A finger starts to look around; time in milliseconds, as for the next two. */
    begin(time){stop();dragging=true;lastMove=time;},
    /** It moved by so many CSS pixels. */
    drag(dx,dy,time){
      const way=grab?-1:1;
      readDirection(pose,before);dragPose(pose,way*dx,way*dy,size().height);readDirection(pose,after);
      const seconds=Math.max(.004,(time-lastMove)/1000),share=seconds<.1?.5:1;
      yawSpeed+=(angleBetween(before.yaw,after.yaw)/seconds-yawSpeed)*share; // as far as the head really turned
      pitchSpeed+=((after.pitch-before.pitch)/seconds-pitchSpeed)*share;
      lastMove=time;onChange();
    },
    /** The finger is gone. mayGlide: it was lifted, not lost. */
    end(time,mayGlide){dragging=false;if(!mayGlide||isStill()||time-lastMove>GLIDE_WINDOW)stop();},
    /** Two fingers: their middle moved by dx, dy to x, y and they spread by the factor. */
    pinch(dx,dy,factor,x,y){
      // They only zoom when one finger points: a turn against the fingers would pull the zoomed part away from them.
      if(grab)dragPose(pose,-dx,-dy,size().height);
      zoomAt(factor,x,y);stop();onChange();
    },
    /** Mouse wheel over (x, y), in pixels. */
    wheel(pixels,x,y){stop();zoomAt(Math.exp(-pixels*WHEEL_ZOOM),x,y);onChange();},
    /** Lets the picture glide on after a flick. Call once per frame with seconds. */
    update(dt){
      if(dragging||(!yawSpeed&&!pitchSpeed))return;
      turnPose(pose,yawSpeed*dt,pitchSpeed*dt);
      const keep=Math.exp(-GLIDE_DECAY*dt);yawSpeed*=keep;pitchSpeed*=keep;
      if(Math.hypot(yawSpeed,pitchSpeed)<GLIDE_STOP)stop();
      onChange();
    }
  };
}
