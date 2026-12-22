// SPDX-License-Identifier: GPL-2.0-only
import {readDirection,writeDirection,angleBetween} from "./look-logic.mjs";
import {TABLETS_ON} from "./tablet-rules-logic.mjs";
// The views from the seats and close to the panels; those from outside are in views-outside.mjs. Eye position p and
// look-at target t in the aircraft's own frame (metres, +x aft, +y up, +z to the captain's side), vertical field of view
// f in degrees, and `across`: horizontal fields that must fit as well, for something to be read, in an upright and in a broad picture. The eye must be inside the flight deck with room to turn the head all the way round: the interface never
// moves it from there. `title` is the button text and `area` its place in the picker (styles.css .map).
//
// The tablets are mounted at a slant. Seen from here, higher and a little further forward, their rows run level. They
// stand in the upper part of the picture, where neither the coach nor the buttons at the top cover them.
const TABLET_ACROSS=[20.5,33.6];
export const views=Object.freeze({
  overhead:{title:"頂部面板",area:"oh",p:[.82,.10,0],t:[.35,1.07,0],f:76},
  power:{title:"電力",area:"pw",p:[.24,.59,0],t:[.065,.99,0],f:52},
  apu:{title:"APU",area:"ap",p:[.08,.52,0],t:[-.12,.92,0],f:52},
  fcu:{title:"自動飛行面板（FCU）",area:"fc",p:[.02,.39,.02],t:[-.37,.48,.02],f:52},
  main:{title:"主儀表",area:"mn",p:[.35,.38,.02],t:[-.53,.22,0],f:74},
  captain:{title:"機長席",area:"cp",p:[.24,.62,.52],t:[-.55,.30,.35],f:76},
  mcdu:{title:"MCDU",area:"mc",p:[-.08,.30,.185],t:[-.36,-.071,.185],f:42},
  pedestal:{title:"中央操縱台",area:"pd",p:[.36,.51,.11],t:[-.14,-.10,0],f:64},
  firstOfficer:{title:"副駕駛席",area:"fo",p:[.24,.62,-.52],t:[-.55,.30,-.35],f:76},
  aftPedestal:{title:"操縱台後段",area:"af",p:[.34,.42,0],t:[.09,-.12,0],f:58},
  ...(TABLETS_ON&&{
    tablet:{title:"左平板",area:"tl",p:[.15,.71,.32],t:[-.067,.31,.909],f:19.3,across:TABLET_ACROSS},
    tabletRight:{title:"右平板",area:"tr",p:[.15,.71,-.32],t:[-.077,.311,-.902],f:19.3,across:TABLET_ACROSS}
  }),
  overview:{title:"全景",area:"ov",p:[.91,.64,.06],t:[-.3,.44,0],f:86}
});
// A pose is nine numbers: position xyz, look-at target xyz, vertical field of view, and how many CSS pixels the
// picture is shifted left and up to stay centred in the part of the canvas the interface leaves free.
export const POSE_SIZE=9;
/** Takes the id of a view in the table above, or a view. aspect: width by height of the picture. */
export function writePose(out,view,aspect=0){
  const v=view.p?view:views[view]||views.captain;
  out[0]=v.p[0];out[1]=v.p[1];out[2]=v.p[2];out[3]=v.t[0];out[4]=v.t[1];out[5]=v.t[2];out[6]=v.f;
  const across=aspect&&v.across?.[aspect<1?0:1];
  if(across)out[6]=Math.max(v.f,Math.atan(Math.tan(across*Math.PI/360)/aspect)*360/Math.PI);
  return out;
}
export const TRANSITION_MS=280;
// Interruptible camera move. start() copies the current pose, so a new view can begin mid-flight without a jump.
// step() and finish() always write the exact target pose at the end; nothing is allocated after creation.
export function createTransition(){
  const from=new Float64Array(POSE_SIZE),to=new Float64Array(POSE_SIZE),a={},b={};let begun=0,duration=0,active=false;
  return {
    get active(){return active;},
    start(current,target,ms=TRANSITION_MS){from.set(current);to.set(target);duration=ms;begun=-1;active=true;},
    step(now,out){
      if(!active)return false;
      if(begun<0)begun=now;
      const k=duration>0?(now-begun)/duration:1;
      if(k>=1){out.set(to);active=false;return true;}
      const s=Math.max(0,k),e=s*s*(3-2*s);
      for(let i=0;i<POSE_SIZE;i++)out[i]=from[i]+(to[i]-from[i])*e;
      // Turn the head instead of sliding the target, which could pass through the eye when looking back.
      readDirection(from,a);readDirection(to,b);
      writeDirection(out,a.yaw+angleBetween(a.yaw,b.yaw)*e,a.pitch+(b.pitch-a.pitch)*e,a.distance+(b.distance-a.distance)*e);
      return true;
    },
    finish(out){if(!active)return false;out.set(to);active=false;return true;},
    cancel(){active=false;}
  };
}
