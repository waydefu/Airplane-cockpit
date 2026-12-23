// SPDX-License-Identifier: GPL-2.0-only
// The one camera: an aircraft that stands or flies, and a head inside it that only turns. World axes: x east, y up, z south, metres from
// the stand. Flight-deck axes as in the repository: x aft, y up, z to the captain's side.
import {EYE} from "./shell-data.mjs";
import {PLACE} from "./state.mjs";
const RAD=Math.PI/180;
/** yaw: degrees right of the nose; fov: vertical degrees; cockpit false: nothing in front of the picture, the heaviest case. */
export const VIEWS=Object.freeze({
  seat:{title:"機長席",yaw:12,pitch:-21,fov:76,cockpit:true},
  windshield:{title:"看窗外",yaw:-3,pitch:2,fov:50,cockpit:true},
  left:{title:"左側窗",yaw:-78,pitch:2,fov:60,cockpit:true},
  right:{title:"右前方",yaw:46,pitch:0,fov:56,cockpit:true},
  open:{title:"沒有座艙",yaw:0,pitch:-2,fov:55,cockpit:false}
});
/** Places of the aircraft as a function of seconds, so that every test run is the same. The circuit is illustrative. */
export const PLACES=Object.freeze({
  stand:{title:"停機位",at:()=>({x:0,y:4,z:0,heading:PLACE.standHeading,pitch:0,roll:0})},
  runway:{title:"跑道上",at:t=>{const a=-840+(t*12)%1500,s=Math.sin(92*RAD),c=-Math.cos(92*RAD);return {x:a*s+300*c,y:4,z:a*c-300*s,heading:92,pitch:0,roll:0};}},
  low:{title:"300 呎",at:t=>circuit(t,95,.35)},
  mid:{title:"1,000 呎",at:t=>circuit(t+20,305,1)},
  high:{title:"3,000 呎",at:t=>circuit(t+40,915,1)},
  cloud:{title:"5,000 呎",at:t=>circuit(t+40,1500,1)}
});
/** A steady right turn over the town, 75 m/s, from the east end of the runway. turn 1 is a circle of 4.2 km radius. */
function circuit(t,height,turn){
  const R=4200/turn,h0=92*RAD,h=h0+t*75/R;
  return {x:1200+R*(Math.cos(h0)-Math.cos(h)),y:height,z:-300+R*(Math.sin(h0)-Math.sin(h)),heading:h/RAD,pitch:turn<1?8:3,roll:turn*8};
}
export const mul=(a,b)=>{const o=new Float64Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s;}return o;};
export function perspective(fovY,aspect,near,far){const f=1/Math.tan(fovY*RAD/2),o=new Float64Array(16);o[0]=f/aspect;o[5]=f;o[10]=(far+near)/(near-far);o[11]=-1;o[14]=2*far*near/(near-far);return o;}
/** Columns: right, up, back of a looker, and where it stands. */
export function lookMatrix(right,up,back,p){const o=new Float64Array(16);for(let i=0;i<3;i++){o[i*4]=right[i];o[i*4+1]=up[i];o[i*4+2]=back[i];}o[12]=-dot(right,p);o[13]=-dot(up,p);o[14]=-dot(back,p);o[15]=1;return o;}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const turnAbout=(v,k,a)=>{const c=Math.cos(a),s=Math.sin(a),x=cross(k,v),d=dot(k,v)*(1-c);return v.map((q,i)=>q*c+x[i]*s+k[i]*d);};
/** Axes of the aircraft in the world: aft, up, left (captain's side). */
export function airframe({heading,pitch=0,roll=0}){
  const h=heading*RAD;let forward=[Math.sin(h),0,-Math.cos(h)],left=[-Math.cos(h),0,-Math.sin(h)],up=[0,1,0];
  forward=turnAbout(forward,left,-pitch*RAD);up=turnAbout(up,left,-pitch*RAD);
  left=turnAbout(left,forward,roll*RAD);up=turnAbout(up,forward,roll*RAD); // positive roll: right wing down
  return {aft:forward.map(x=>-x),up,left,forward};
}
/** {eye, view, projection, viewProjection, cockpit matrices, fov, aspect, near, far}. head: {yaw, pitch, fov}. */
export function camera(pose,head,aspect,near=pose.y>60?6:2,far=160000){
  const a=airframe(pose),eye=[pose.x,pose.y,pose.z].map((v,i)=>v+a.aft[i]*EYE[0]+a.up[i]*EYE[1]+a.left[i]*EYE[2]);
  // the head in flight-deck axes, then in the world
  const y=head.yaw*RAD,p=head.pitch*RAD,f=[-Math.cos(y)*Math.cos(p),Math.sin(p),-Math.sin(y)*Math.cos(p)],r=[Math.sin(y),0,-Math.cos(y)],u=cross(r,f);
  const world=v=>[0,1,2].map(i=>v[0]*a.aft[i]+v[1]*a.up[i]+v[2]*a.left[i]),F=world(f),R=world(r),U=world(u);
  const projection=perspective(head.fov,aspect,near,far),view=lookMatrix(R,U,F.map(x=>-x),eye);
  const inner=mul(perspective(head.fov,aspect,.05,20),lookMatrix(r,u,f.map(x=>-x),EYE));
  return {eye,forward:F,right:R,up:U,view,projection,viewProjection:mul(projection,view),inner,fov:head.fov,aspect,near,far,pose};
}
/** The same picture as seen in a mirror lying on y = 0. Turns triangles over: the frame sets frontFace. */
export function mirrored(c){
  const flip=new Float64Array([1,0,0,0, 0,-1,0,0, 0,0,1,0, 0,0,0,1]),view=mul(c.view,flip),y=v=>[v[0],-v[1],v[2]];
  return {...c,eye:y(c.eye),forward:y(c.forward),right:y(c.right),up:y(c.up),view,viewProjection:mul(c.projection,view)};
}
