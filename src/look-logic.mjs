// SPDX-License-Identifier: GPL-2.0-only
// Looking around from a seat, without three.js: the eye stays where the view put it and only the head turns.
//
// A pose is the array of views.mjs: eye xyz, look-at target xyz, vertical field of view in degrees. All positions are
// in the aircraft's own frame (+x aft, +y up, +z to the captain's side). If the aircraft ever moves, the outside world
// is moved around it (see syncOutsideCamera in viewer.mjs), so the eye travels with the flight deck by itself.
const DEG=Math.PI/180;
export const LOOK_LIMITS=Object.freeze({pitchDown:-80*DEG,pitchUp:85*DEG,fovMin:8,fovMax:90});
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

/** Writes {yaw,pitch,distance} of the line of sight into `out`, angles in radians. Pitch is positive upwards. */
export function readDirection(pose,out={}){
  const x=pose[3]-pose[0],y=pose[4]-pose[1],z=pose[5]-pose[2];
  out.distance=Math.hypot(x,y,z);
  out.yaw=Math.atan2(z,x);out.pitch=Math.atan2(y,Math.hypot(x,z));
  return out;
}
/** Points the pose along yaw and pitch. The eye is not touched. */
export function writeDirection(pose,yaw,pitch,distance){
  const level=Math.cos(pitch)*distance;
  pose[3]=pose[0]+Math.cos(yaw)*level;pose[4]=pose[1]+Math.sin(pitch)*distance;pose[5]=pose[2]+Math.sin(yaw)*level;
  return pose;
}
/** Shortest signed way from one angle to another. */
export function angleBetween(from,to){
  const d=(to-from)%(2*Math.PI);
  return d>Math.PI?d-2*Math.PI:d<-Math.PI?d+2*Math.PI:d;
}
const direction={yaw:0,pitch:0,distance:0}; // reused, so that dragging allocates nothing
export function turnPose(pose,yaw,pitch){
  readDirection(pose,direction);
  return writeDirection(pose,direction.yaw+yaw,clamp(direction.pitch+pitch,LOOK_LIMITS.pitchDown,LOOK_LIMITS.pitchUp),direction.distance);
}
/** Radians per CSS pixel in the middle of the picture: what is under the finger stays under it. */
export const radiansPerPixel=(fov,height)=>2*Math.tan(fov*DEG/2)/Math.max(1,height);
// Seen steeply from below or above, a turn moves the picture sideways by only the cosine of the elevation. Dragging
// makes up for that; the limit keeps the head from spinning when looking straight up.
const LEVEL_MIN=.35;
export const levelShare=pitch=>Math.max(LEVEL_MIN,Math.cos(pitch));
/** Turns the head by a movement of the finger in CSS pixels: the picture moves as far as the finger, in any view. */
export function dragPose(pose,dx,dy,height){
  const scale=radiansPerPixel(pose[6],height);
  return turnPose(pose,dx*scale/levelShare(readDirection(pose,direction).pitch),-dy*scale);
}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
/**
 * Turns the head until the direction (x, y, z) from the eye shows at `right` and `up` from the middle of the picture,
 * given as tangents: CSS pixels times radiansPerPixel(). Exact at any elevation, as far as the head can turn.
 */
export function aimPose(pose,x,y,z,right,up){
  const {pitch,distance}=readDirection(pose,direction);
  // The elevation of the point is that of the pixel: sin(e) = (up cos p + sin p) / length of the ray. Solved for p.
  const sine=y/Math.hypot(x,y,z)*Math.hypot(right,up,1)/Math.hypot(up,1),asin=Math.asin(clamp(sine,-1,1)),tilt=Math.atan(up);
  const one=wrap(asin-tilt),two=wrap(Math.PI-asin-tilt),wanted=Math.abs(one-pitch)<=Math.abs(two-pitch)?one:two;
  const ahead=Math.cos(wanted)-up*Math.sin(wanted);
  return writeDirection(pose,Math.atan2(z,x)-Math.atan2(right,ahead),clamp(wanted,LOOK_LIMITS.pitchDown,LOOK_LIMITS.pitchUp),distance);
}
/**
 * Zooms by narrowing the field of view; the eye does not move, so it cannot leave the flight deck.
 * x and y are CSS pixels from the middle of the picture (right, down): that point keeps its place.
 */
export function zoomPose(pose,factor,x,y,height){
  const before=radiansPerPixel(pose[6],height);
  pose[6]=clamp(pose[6]/factor,LOOK_LIMITS.fovMin,LOOK_LIMITS.fovMax);
  const after=radiansPerPixel(pose[6],height);
  if(after===before)return pose;
  const {yaw,pitch}=readDirection(pose,direction),right=x*before,up=-y*before,level=Math.cos(pitch)-up*Math.sin(pitch);
  return aimPose(pose,Math.cos(yaw)*level-Math.sin(yaw)*right,Math.sin(pitch)+up*Math.cos(pitch),Math.sin(yaw)*level+Math.cos(yaw)*right,x*after,-y*after);
}
