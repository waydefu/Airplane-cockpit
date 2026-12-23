// SPDX-License-Identifier: GPL-2.0-only
// When the kept picture of the flight deck is made anew, and for which direction. Plain logic: runs in node, no GL.
//
// Two pictures: `front` is shown, `back` is being made, one strip a frame. A picture covers more than the view, so that the
// head can turn on; while it turns, the next one is made ahead of the movement and is finished before the present one ends.
import {covers} from "./pose.mjs";
const RAD=Math.PI/180,near=(a,b,e)=>Math.abs(a-b)<e;
export const STRIPS=4;
/** Room around the view in degrees each side, and pixels per screen pixel. FAST: nobody can read while the picture flies past. */
export const QUIET={name:"quiet",yaw:6,pitch:3,density:1},FAST={name:"fast",yaw:13,pitch:7,density:.6};
const MOST=[1.34,1.14]; // no kept picture is larger than this many times the screen, however far the user has zoomed in
export const capacity=(width,height)=>[Math.ceil(width*MOST[0])+4,Math.ceil(height*MOST[1])+4];
const FAST_FROM=1.2; // degrees a frame, 72 a second
/** Size of the kept picture for a view: tangents and pixels. In the quiet kind one kept pixel is one screen pixel. */
export function extent(view,width,height,kind){
  const room=(t,deg,most)=>Math.min(most/kind.density,Math.tan(Math.min(Math.atan(t)+deg*RAD,81*RAD))/t);
  const size=(n,t,deg,most)=>n*kind.density+2*Math.ceil(n*kind.density*(room(t,deg,most)-1)/2),w=Math.round(size(width,view.tx,kind.yaw,MOST[0])),h=Math.round(size(height,view.ty,kind.pitch,MOST[1]));
  const even=(n,full)=>kind.density===1?n+((n-full)&1):n;const W=even(w,width),H=even(h,height);
  return {width:W,height:H,tx:view.tx*W/(width*kind.density),ty:view.ty*H/(height*kind.density)};
}
export function createKeeper({strips=STRIPS}={}){
  let front=null,back=null,last=null,speed=[0,0],still=0,stale=false,count=null;
  const reset=()=>{front=back=last=null;speed=[0,0];still=0;stale=false;count={frames:0,strips:0,pictures:0,rush:0,pixels:0};};reset();
  /** A pose for a picture that is ready in `wait` frames: turned ahead as far as the view at that time still fits in. */
  function ahead(view,ex,wait){
    const from={...view,yaw:view.yaw+speed[0]*wait,pitch:view.pitch+speed[1]*wait},size=Math.hypot(...speed);
    if(size<1e-3)return {yaw:view.yaw,pitch:view.pitch};
    // The view of one frame earlier has to fit too: a movement that slows down must not fall out at the back.
    const first={...from,yaw:from.yaw-speed[0],pitch:from.pitch-speed[1]};
    for(let deg=30;deg>0;deg-=1){const k={yaw:from.yaw+speed[0]/size*deg,pitch:from.pitch+speed[1]/size*deg,...ex};if(covers(k,from,.004)&&covers(k,first,.004))return {yaw:k.yaw,pitch:k.pitch};}
    return {yaw:from.yaw,pitch:from.pitch};
  }
  return {
    reset,get front(){return front;},get back(){return back;},get count(){return count;},get speed(){return speed;},
    /** Something on the flight deck looks different: light, a lamp, a switch. now: it must be seen in the very next picture. */
    dirty(now=false){stale=true;if(now)front=null;if(back)back=null;},
    /**
     * view: {yaw, pitch, tx, ty}; width, height: of the screen picture. Returns {draw: [{picture, strip}], swap}: strips to draw
     * before this frame; `front` is what to show after them.
     */
    frame(view,width,height){
      count.frames++;
      if(last){const d=[view.yaw-last.yaw,view.pitch-last.pitch];speed=[(speed[0]+d[0]*2)/3,(speed[1]+d[1]*2)/3];if(near(d[0],0,1e-4)&&near(d[1],0,1e-4)&&near(view.ty,last.ty,1e-5)){still++;if(still>1)speed=[0,0];}else still=0;}
      const zoomed=last&&!near(view.ty,last.ty,1e-5);last={...view};
      const fast=Math.hypot(...speed)>FAST_FROM,kind=fast?FAST:QUIET,draw=[],todo=[];
      const density=k=>k?(k.width/k.tx)/(width/view.tx):0;
      const good=k=>!!k&&k.view===width+"x"+height&&covers(k,view,1e-4)&&density(k)>(k.kind==="fast"?.35:.8);
      const start=(wait,pose)=>{const ex=extent(view,width,height,kind);return {...ex,...(pose||ahead(view,ex,wait)),kind:kind.name,view:width+"x"+height,done:0,strips};};
      const finish=k=>{while(k.done<strips)todo.push([k,k.done++]);};
      const aligned=k=>!!k&&k.kind==="quiet"&&near(k.yaw,view.yaw,1e-6)&&near(k.pitch,view.pitch,1e-6)&&near(density(k),1,1e-6);
      if(!good(front)){ // nothing to show: everything at once, the dear case
        count.rush++;
        if(!(back&&good(back)&&!zoomed)){back=start(0,still>1||count.pictures===0?{yaw:view.yaw,pitch:view.pitch}:null);if(!good(back))back=start(0,{yaw:view.yaw,pitch:view.pitch});}
        finish(back);
      }else{
        const step=fast?2:1,wait=strips/step,later={...view,yaw:view.yaw+speed[0]*(wait+2),pitch:view.pitch+speed[1]*(wait+2)};
        if(back&&still>1&&!aligned(back)&&!stale)back=null; // the head has stopped: the next one is the exact one
        if(!back&&(stale||(still>1?!aligned(front):!covers(front,later,1e-4)||(!fast&&front.kind==="fast"))))back=start(wait-1,still>1?{yaw:view.yaw,pitch:view.pitch}:null);
        if(back)for(let i=0;i<step&&back.done<strips;i++)todo.push([back,back.done++]);
      }
      for(const [picture,strip] of todo){draw.push({picture,strip});count.strips++;count.pixels+=picture.width*picture.height/strips;}
      let swap=false;
      if(back&&back.done===strips){if(good(back)||!good(front)){front=back;swap=true;count.pictures++;stale=false;}back=null;}
      return {draw,swap,aligned:aligned(front)};
    }
  };
}
