// SPDX-License-Identifier: GPL-2.0-only
// Directions, the test's head movements, and what a kept picture has to cover. No three.js: runs in node.
const RAD=Math.PI/180;
/** Eye and look-at of the game's views (views.mjs), reduced to what is measured here. */
export const VIEWS={
  captain:{title:"機長席",p:[.24,.62,.52],t:[-.55,.30,.35],f:76},
  main:{title:"主儀表",p:[.35,.38,.02],t:[-.53,.22,0],f:74},
  overhead:{title:"頂部面板",p:[.82,.10,0],t:[.35,1.07,0],f:76},
  outside:{title:"看窗外",p:[.24,.62,.52],t:[-.56,.60,.50],f:50},
  side:{title:"左側窗",p:[.24,.62,.52],t:[.10,.60,1.30],f:60}
};
export function poseOf(id){const {p,t,f}=VIEWS[id],x=t[0]-p[0],y=t[1]-p[1],z=t[2]-p[2];return {eye:p,yaw:Math.atan2(z,x)/RAD,pitch:Math.atan2(y,Math.hypot(x,z))/RAD,fov:f};}
/** Columns of a head's rotation: right, up, back; yaw and pitch in degrees as in look-logic.mjs (+x aft, +y up, +z captain's side). */
export function axes(yaw,pitch){
  const a=yaw*RAD,b=pitch*RAD,f=[Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)],r=[-Math.sin(a),0,Math.cos(a)],u=[r[1]*f[2]-r[2]*f[1],r[2]*f[0]-r[0]*f[2],r[0]*f[1]-r[1]*f[0]];
  return {right:r,up:u,back:f.map(x=>-x)};
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
/** Does a flat picture kept at `kept` {yaw, pitch, tx, ty} hold everything a head at `view` {yaw, pitch, tx, ty} sees? slack: tangent. */
export function covers(kept,view,slack=0){
  const K=axes(kept.yaw,kept.pitch),V=axes(view.yaw,view.pitch);
  for(const sx of [-1,1])for(const sy of [-1,1]){
    const d=[0,1,2].map(i=>V.right[i]*view.tx*sx+V.up[i]*view.ty*sy-V.back[i]),z=-dot(d,K.back);
    if(z<=.05||Math.abs(dot(d,K.right))/z>kept.tx-slack||Math.abs(dot(d,K.up))/z>kept.ty-slack)return false;
  }
  return true;
}
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
/** The cases: where the head is in picture k (60 a second), and what changes. */
export const CASES=[
  {id:"still",title:"頭不動",frames:40,at:()=>[0,0]},
  {id:"slow",title:"慢慢轉頭",frames:120,at:k=>{const t=k/60;return [16*(ease(t/.25)*.125*2+Math.max(0,t-.125))*-1,2*Math.sin(t*1.5)];}},
  {id:"swipe",title:"快速滑動",frames:96,at:k=>{const t=k/60;return [-70*(ease(t/.35)-ease((t-.8)/.35)),-6*Math.sin(Math.min(1,t/.35)*Math.PI)];}},
  {id:"displays",title:"儀表一直變",frames:60,at:()=>[0,0],every:6,sun:30},
  {id:"look",title:"看窗外",view:"outside",frames:40,at:()=>[0,0]},
  {id:"night",title:"夜裡慢慢轉頭",frames:90,night:true,at:k=>{const t=k/60;return [16*(ease(t/.25)*.125*2+Math.max(0,t-.125))*-1,2*Math.sin(t*1.5)];}}
];
