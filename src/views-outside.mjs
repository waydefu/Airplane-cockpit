// SPDX-License-Identifier: GPL-2.0-only
// The views from outside the aircraft, in the shape of views.mjs: p position, t look-at target (cockpit metres,
// +x aft, +y up, +z to the left wing), f vertical field of view for a landscape picture.
// `orbit` limits how near and far the camera may go. `radius` is the size of the circle around the target that must stay
// in the picture; a view without it shows the whole aircraft. `tall` replaces p and t on a phone held upright, where only
// a direction between nose and wing keeps the aircraft narrow enough (see fitPose in outside-logic.mjs).
// `area` is the place in the picker, which is laid out like the aircraft from above (styles.css .map-outside).
import {writePose} from "./views.mjs";
import {fitPose} from "./outside-logic.mjs";
import {WALK_VIEWS} from "./walk-views.mjs";
const outside=(area,title,p,t,f,[min,max],{radius,tall}={})=>
  Object.freeze({title,area,place:"outside",p,t,f,orbit:Object.freeze({min,max}),radius,tall:tall&&Object.freeze({p:tall[0],t:tall[1]})});
// The stops of the walk-round are views like these, but only the walk leads there: they are inherited, so nobody who goes through the list,
// the picker for example, finds them.
export const outsideViews=Object.freeze(Object.assign(Object.create(WALK_VIEWS),{
  outFrontLeft:outside("fl","左前方",[-14,-1.2,13],[6,-1.2,0],50,[8,58],{tall:[[-9,1.5,26],[16.5,-.5,0]]}),
  outFront:outside("fr","正前方",[-23.5,-1.6,1.2],[8,-.6,0],48,[10,58],{radius:8,tall:[[-29,-1.6,2.2],[8,-.6,0]]}),
  outEngine:outside("en","引擎近看",[4.5,-2.2,11.5],[11,-2.3,5.6],45,[4,14],{radius:2}),
  outWing:outside("wg","機翼與襟翼",[27.5,3.2,15.5],[16.5,-1.1,7.5],50,[6,30],{radius:5}),
  // At the height of the tail cone: the terminal and the apron lie behind the exhaust of the APU, or its hot air would not show.
  outTail:outside("tl","機尾",[43,1.9,14],[34,2.2,0],48,[10,45],{radius:7,tall:[[45,1.9,13],[34,2.2,0]]}),
  outTerminal:outside("tm","右側",[2,3,-27],[14,-.5,0],50,[10,58],{tall:[[-10,5,-26],[16.5,-.5,0]]})
}));
/** They can be gone back to all the same, see state-save-logic.mjs. */
export const WALK_NAMES=Object.freeze(Object.keys(WALK_VIEWS));
export const isOutside=id=>id in outsideViews;
/**
 * Pose (see views.mjs) of an outside view on a picture of this shape (width/height). Returns the limits of its orbit.
 * own: the user has walked to the place in `out` and stays there; only the field of view follows the shape.
 */
export function writeOutsidePose(out,id,aspect,{own=false}={}){
  const view=outsideViews[id],place=out.slice(0,6);
  writePose(out,view);fitPose(view,aspect,out);
  if(own)place.forEach((v,i)=>{out[i]=v;});
  return view.orbit;
}
